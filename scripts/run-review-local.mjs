import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import net from 'node:net';
import {migrateLocalSignals} from './local-signal-migrations.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const source = resolve(process.env.REVIEW_LEDGER_PROJECT ?? resolve(root, 'review-ledger'));
const localRuntime = await readFile(resolve(root,'.sites-runtime/local-daily/config.json'),'utf8').then(JSON.parse).catch(()=>({}));
async function resolveReviewPython() {
  const candidates = [
    process.env.REVIEW_PYTHON,
    localRuntime.reviewPython,
    resolve(source, '.venv/bin/python'),
    '/opt/anaconda3/bin/python3',
    'python3',
  ].filter(Boolean);
  for (const bin of candidates) {
    try {
      if (bin.startsWith('/')) await access(bin);
      execFileSync(bin, ['-c', 'import fastapi, uvicorn'], { stdio: 'ignore', timeout: 3000 });
      return bin;
    } catch {}
  }
  return resolve(source, '.venv/bin/python');
}
const python = await resolveReviewPython();
const state = resolve(process.env.REVIEW_STATE ?? resolve(root, '.review-state'));
let brokerPython=process.env.REVIEW_BROKER_PYTHON;
if(!brokerPython){
  try{const config=JSON.parse(await readFile(resolve(state,'runtime.json'),'utf8'));if(typeof config.broker_python==='string')brokerPython=config.broker_python;}catch{}
}
if (!brokerPython) {
  try {
    const found=JSON.parse(execFileSync('python3',['-c','import importlib.util,json,sys; print(json.dumps({"executable":sys.executable,"sdk":importlib.util.find_spec("futu") is not None}))'],{encoding:'utf8',timeout:3000}));
    if(found.sdk)brokerPython=found.executable;
  } catch {}
}
const webPort = Number(process.env.REVIEW_WEB_PORT ?? 5191);
const servicePort = Number(process.env.REVIEW_SERVICE_PORT ?? 18761);
if (![webPort, servicePort].every(p => Number.isInteger(p) && p >= 1024 && p <= 65535) || webPort === servicePort) throw new Error('无效服务端口');
await access(resolve(source, 'src/review/accounting.py'));
if (python.startsWith('/')) await access(python);
for (const port of [webPort, servicePort]) {
  await new Promise((ok, fail) => { const server = net.createServer(); server.once('error', () => fail(new Error(`端口 ${port} 已占用；没有停止或修改旧服务`))); server.listen(port, '127.0.0.1', () => server.close(ok)); });
}
await mkdir(state, { recursive: true, mode: 0o700 });
try {
  const migration = await migrateLocalSignals(root);
  if (migration.applied) console.log(`本地信号数据库已备份并升级 ${migration.applied} 项结构迁移。`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('本地信号数据库结构不是已知的完整版本')) {
    console.warn(`[warn] ${message}；继续以现有本地信号数据库启动。`);
  } else {
    throw error;
  }
}
const bootstrap = randomBytes(32).toString('hex');
const serviceToken = randomBytes(32).toString('hex');
const env = { ...process.env, NODE_TLS_REJECT_UNAUTHORIZED:'1', NODE_USE_SYSTEM_CA:'1', NODE_EXTRA_CA_CERTS:'/etc/ssl/cert.pem', ...(brokerPython?{REVIEW_BROKER_PYTHON:brokerPython}:{}), PYTHONPATH: [resolve(source, 'src'), resolve(root, 'local-review')].join(':'), REVIEW_BOOTSTRAP: bootstrap,
  REVIEW_SERVICE_TOKEN: serviceToken, REVIEW_STATE: state, REVIEW_WEB_PORT: String(webPort), REVIEW_SERVICE_PORT: String(servicePort) };
const children = [];
const timers = [];
let dailyChild = null;
let dailyRunning = false;
let stopping = false;
function stop(code = 0) {
  if (stopping) return; stopping = true;
  for (const timer of timers) { clearInterval(timer); clearTimeout(timer); }
  if (dailyChild && !dailyChild.killed) dailyChild.kill('SIGTERM');
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => {
    if (dailyChild && !dailyChild.killed) dailyChild.kill('SIGKILL');
    for (const child of children) child.kill('SIGKILL');
    process.exit(code);
  }, 2000).unref();
}
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => stop());
function start(executable,args) {
  const child = spawn(executable,args,{ cwd: root, env, stdio: ['ignore','pipe','pipe'] }); children.push(child);
  // Keep output small; do not print credentials or full request URLs.
  child.stderr.on('data', data => { const value = String(data).replaceAll(bootstrap,'[redacted]').replaceAll(serviceToken,'[redacted]'); process.stderr.write(value.slice(0,1800)); });
  child.on('error', () => { console.error('子服务启动失败'); stop(1); });
  child.on('exit', code => { if (!stopping) { console.error(`子服务退出 (${code})`); stop(code || 1); } });
}
start(python,[resolve(root,'local-review/service.py')]);
start(process.execPath,[resolve(root,'scripts/run-framework.mjs'),'dev','--host','127.0.0.1','--port',String(webPort),'--strictPort']);

const dailyDir = resolve(root, '.sites-runtime/local-daily');
const schedulerRuntimePath = resolve(dailyDir, 'scheduler-runtime.json');
const dailyIntervalMs = Math.max(60_000, Number(process.env.LOCAL_DAILY_INTERVAL_MS ?? 300_000));
const dailyEnabled = process.env.DISABLE_LOCAL_DAILY !== '1';
const dailyPython = localRuntime.python || python;

async function writeSchedulerRuntime(patch) {
  try {
    await mkdir(dailyDir, { recursive: true, mode: 0o700 });
    const prev = await readFile(schedulerRuntimePath, 'utf8').then(JSON.parse).catch(() => ({}));
    const next = {
      ...prev,
      ...patch,
      enabled: dailyEnabled,
      schedule: process.env.LOCAL_DAILY_SKIP_FEISHU === '1'
        ? '周二至周六 09:00 (北京时间，仅更新本机行情与日报，飞书由云端 12:00 推送)'
        : '周二至周六 09:00 (北京时间)',
      intervalSeconds: Math.round(dailyIntervalMs / 1000),
      pid: process.pid,
      updatedAt: new Date().toISOString(),
    };
    await writeFile(schedulerRuntimePath, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 });
  } catch {
    // Non-fatal telemetry write error
  }
}

async function runDailyTick(trigger = 'scheduled') {
  if (!dailyEnabled || stopping || dailyRunning) return;
  dailyRunning = true;
  const startedAt = new Date().toISOString();
  await writeSchedulerRuntime({
    running: true,
    lastTrigger: trigger,
    lastStartedAt: startedAt,
    nextCheckAt: new Date(Date.now() + dailyIntervalMs).toISOString(),
  });
  let stdout = '';
  let stderr = '';
  const child = spawn(dailyPython, [resolve(root, 'scripts/local-daily.py'), 'tick'], {
    cwd: root,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  dailyChild = child;
  child.stdout.on('data', chunk => { stdout += String(chunk); });
  child.stderr.on('data', chunk => { stderr += String(chunk); });
  child.on('error', async (err) => {
    dailyRunning = false;
    dailyChild = null;
    await writeSchedulerRuntime({
      running: false,
      lastCheckedAt: new Date().toISOString(),
      lastResult: { action: 'spawn_error', message: err.message },
      nextCheckAt: new Date(Date.now() + dailyIntervalMs).toISOString(),
    });
  });
  child.on('exit', async (code) => {
    dailyRunning = false;
    dailyChild = null;
    let parsed = null;
    try {
      const trimmed = stdout.trim().split('\n').pop() ?? '';
      if (trimmed.startsWith('{')) parsed = JSON.parse(trimmed);
    } catch {}
    const lastResult = parsed ?? {
      action: code === 0 ? 'completed' : 'exit_error',
      code,
      message: stderr.trim().slice(0, 240) || `exit ${code}`,
    };
    if (lastResult.action && lastResult.action !== 'outside_window' && !String(lastResult.action).startsWith('already_')) {
      console.log(`[local-daily] ${trigger} -> ${JSON.stringify(lastResult)}`);
    }
    await writeSchedulerRuntime({
      running: false,
      lastCheckedAt: new Date().toISOString(),
      lastResult,
      nextCheckAt: new Date(Date.now() + dailyIntervalMs).toISOString(),
    });
  });
}

if (dailyEnabled) {
  await writeSchedulerRuntime({
    running: false,
    lastResult: { action: 'waiting_web_ready' },
    nextCheckAt: new Date(Date.now() + 15_000).toISOString(),
  });
  const bootPoll = setInterval(async () => {
    if (stopping) { clearInterval(bootPoll); return; }
    try {
      const res = await fetch(`http://127.0.0.1:${webPort}/`);
      if (res.ok) {
        clearInterval(bootPoll);
        const firstTimer = setTimeout(() => {
          void runDailyTick('startup');
          const periodic = setInterval(() => { void runDailyTick('scheduled'); }, dailyIntervalMs);
          timers.push(periodic);
        }, 15_000);
        timers.push(firstTimer);
      }
    } catch {}
  }, 1500);
  timers.push(bootPoll);
}

const url = `http://127.0.0.1:${webPort}/review`;
await writeFile(resolve(state,'entry-url.txt'),url+'\n',{mode:0o600});
console.log(`FearDesk 统一入口启动中：网页 ${webPort}，私人核算 ${servicePort}，内置收盘日报调度${dailyEnabled ? (process.env.LOCAL_DAILY_SKIP_FEISHU === '1' ? '已启用（周二至周六 09:00 静默入库，飞书交云端 12:00）' : '已启用（周二至周六 09:00）') : '已禁用'}。本机入口链接保存在 .review-state/entry-url.txt。`);
if (!process.argv.includes('--no-open')) {
  // Browser remains the only user entry; wait for readiness before opening.
  const ready = setInterval(async () => { try { const r=await fetch(`http://127.0.0.1:${webPort}/review`); if(r.ok) {clearInterval(ready);spawn('open',[url],{stdio:'ignore'});} } catch {} },1000);
  setTimeout(() => clearInterval(ready),60_000).unref();
}
