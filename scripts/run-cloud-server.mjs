#!/usr/bin/env node
/**
 * FearDesk Cloud Production Server & 12:00 Asia/Shanghai Daily Report + Feishu Scheduler.
 * Runs in read-only cloud dashboard mode (NEXT_PUBLIC_RUNTIME_ENV=cloud):
 * - Serves dist/server via local wrangler D1 SQLite on 127.0.0.1:$PORT (default 5192)
 * - Does NOT start private 18761 Python review backend
 * - Protects all non-GET APIs with internal CLOUD_CRON_TOKEN
 * - Runs Mon-Sat 12:00 Asia/Shanghai daily report generation + Feishu delivery (deduped per BJ day)
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.FEARDESK_CLOUD_PORT ?? process.env.PORT ?? 5192);
const cronToken = process.env.CLOUD_CRON_TOKEN || randomBytes(32).toString('hex');
const runtimeDir = resolve(root, '.sites-runtime/cloud-daily');
const stateFile = resolve(runtimeDir, 'state.json');
const schedulerEnabled = process.env.FEARDESK_CLOUD_DAILY_ENABLED !== '0';

await mkdir(runtimeDir, { recursive: true });

function beijingNowParts() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value])
  );
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: parts.weekday,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

async function readState() {
  try {
    return JSON.parse(await readFile(stateFile, 'utf8'));
  } catch {
    return {};
  }
}

async function writeState(next) {
  await writeFile(stateFile, JSON.stringify(next, null, 2), 'utf8');
}

const serverEnv = {
  ...process.env,
  NODE_ENV: 'production',
  NEXT_PUBLIC_RUNTIME_ENV: 'cloud',
  NEXT_PUBLIC_ENABLE_REVIEW: 'false',
  CLOUD_CRON_TOKEN: cronToken,
};

const web = spawn(
  process.execPath,
  [
    '--import',
    './scripts/sites-env.mjs',
    './node_modules/wrangler/bin/wrangler.js',
    'dev',
    '--config',
    'dist/server/wrangler.json',
    '--local',
    '--persist-to',
    '.wrangler/state',
    '--ip',
    '127.0.0.1',
    '--port',
    String(port),
    '--inspector-port',
    '0',
  ],
  { cwd: root, env: serverEnv, stdio: 'inherit' }
);

let stopping = false;
let dailyBusy = false;

async function callApi(path, method = 'GET', body) {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      'x-cloud-cron-token': cronToken,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(45_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json.data;
}

async function runDailyCycle(trigger) {
  if (stopping || dailyBusy || !schedulerEnabled) return;
  const bj = beijingNowParts();
  // Run Mon-Sat at or after 12:00 Asia/Shanghai
  if (bj.weekday === 'Sun' || bj.hour < 12) return;

  const state = await readState();
  if (state.lastSentDay === bj.day) return;

  dailyBusy = true;
  console.log(`[cloud-daily] ${trigger} start for BJ ${bj.day} ${bj.hour}:${String(bj.minute).padStart(2, '0')}`);
  try {
    const reqId = `cloud-${bj.day}-${Date.now()}`;
    const accepted = await callApi('/api/reports', 'POST', { action: 'generate', requestId: reqId });
    const jobId = accepted?.job?.id;
    // Continue bounded checkpoints until ready/reused/partial/failed
    for (let i = 0; i < 16; i++) {
      const status = await callApi('/api/reports', 'GET');
      const job = status?.pipeline?.jobs?.find((j) => j.id === jobId);
      if (job && ['ready', 'reused', 'partial', 'failed'].includes(job.status)) {
        console.log(`[cloud-daily] report job ${jobId} finished with status=${job.status}`);
        break;
      }
      await callApi('/api/reports', 'POST', { action: 'continue', requestId: reqId });
      await new Promise((r) => setTimeout(r, 4000));
    }

    const latestStatus = await callApi('/api/reports', 'GET');
    const current = latestStatus?.pipeline?.current;
    if (current?.id && current.complete) {
      const sent = await callApi(`/api/reports/${current.id}`, 'POST', {});
      console.log(`[cloud-daily] Feishu delivery for ${current.trade_date}:`, JSON.stringify(sent));
      await writeState({
        lastSentDay: bj.day,
        lastTradeDate: current.trade_date,
        lastReportId: current.id,
        lastResult: sent,
        updatedAt: new Date().toISOString(),
      });
    } else {
      console.log('[cloud-daily] no complete report available yet; will retry next cycle.');
    }
  } catch (err) {
    console.error('[cloud-daily] error:', err instanceof Error ? err.message : String(err));
  } finally {
    dailyBusy = false;
  }
}

const timers = [];
if (schedulerEnabled) {
  const boot = setInterval(async () => {
    if (stopping) {
      clearInterval(boot);
      return;
    }
    try {
      const r = await fetch(`http://127.0.0.1:${port}/`);
      if (r.ok) {
        clearInterval(boot);
        console.log(`[cloud-server] ready on http://127.0.0.1:${port} (cloud read-only mode, Mon-Sat 12:00 daily scheduler active)`);
        setTimeout(() => void runDailyCycle('startup'), 10_000);
        const t = setInterval(() => void runDailyCycle('scheduled'), 5 * 60_000);
        timers.push(t);
      }
    } catch {}
  }, 2000);
  timers.push(boot);
}

function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  for (const t of timers) clearInterval(t);
  web.kill(signal);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
web.on('exit', (code) => process.exit(code ?? 0));
