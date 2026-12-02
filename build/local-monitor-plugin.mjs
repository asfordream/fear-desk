import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const execFileAsync = promisify(execFile);

const reply = (res, status, value) => {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store, max-age=0',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(value));
};

async function runCmd(bin, args, timeoutMs = 3000) {
  return execFileAsync(bin, args, {
    timeout: timeoutMs,
    maxBuffer: 2 * 1024 * 1024,
  });
}

async function probeHttpService({ id, name, url, method = 'GET', headers = {}, timeoutMs = 2500 }) {
  const start = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      signal: controller.signal,
      cache: 'no-store',
      headers: { 'x-monitor-probe': 'feardesk', ...headers },
    });
    const latencyMs = Math.round(performance.now() - start);
    const isOk = res.status >= 200 && res.status < 400;
    return {
      id,
      name,
      endpoint: url.replace(/^https?:\/\//, ''),
      status: isOk ? (latencyMs > 3000 ? 'degraded' : 'healthy') : 'degraded',
      latencyMs,
      statusCode: res.status,
      detail: isOk ? `HTTP ${res.status} 响应正常` : `返回异常状态码 HTTP ${res.status}`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? `请求超时 (>${timeoutMs}ms)`
        : '连接被拒绝或端口未监听';
    return {
      id,
      name,
      endpoint: url.replace(/^https?:\/\//, ''),
      status: 'down',
      latencyMs: latencyMs >= timeoutMs ? null : latencyMs,
      detail: message,
    };
  } finally {
    clearTimeout(timer);
  }
}

function resolveD1SqlitePath(projectRoot) {
  if (process.env.FEARDESK_D1_DB_PATH) {
    return path.resolve(projectRoot, process.env.FEARDESK_D1_DB_PATH);
  }
  const d1Dir = path.join(projectRoot, '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject');
  if (!fs.existsSync(d1Dir)) {
    return path.join(projectRoot, '.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite');
  }
  const candidates = [];
  for (const entry of fs.readdirSync(d1Dir, { withFileTypes: true })) {
    if (!entry.isFile() || !/^[a-f0-9]{64}\.sqlite$/.test(entry.name)) continue;
    const full = path.join(d1Dir, entry.name);
    const stat = fs.statSync(full);
    candidates.push({ file: full, size: stat.size, mtimeMs: stat.mtimeMs });
  }
  candidates.sort((a, b) => b.size - a.size || b.mtimeMs - a.mtimeMs);
  return candidates[0]?.file ?? path.join(d1Dir, 'not-found.sqlite');
}

async function querySqlite(dbPath, sql, timeoutMs = 4000) {
  const { stdout } = await runCmd('sqlite3', ['-readonly', dbPath, sql], timeoutMs);
  return stdout.trim();
}

async function probeDatabases(projectRoot, deepCheck = false) {
  const d1Path = resolveD1SqlitePath(projectRoot);
  const obsPath = process.env.FEARDESK_OBS_DB_PATH
    ? path.resolve(projectRoot, process.env.FEARDESK_OBS_DB_PATH)
    : path.join(projectRoot, '.review-state', 'observations.sqlite');

  const checkMode = deepCheck ? 'integrity_check' : 'quick_check';

  const probeD1 = async () => {
    const relPath = path.relative(projectRoot, d1Path) || d1Path;
    if (!fs.existsSync(d1Path)) {
      return {
        id: 'd1-market',
        name: '行情 / 日报 D1 库',
        filePath: relPath,
        exists: false,
        integrity: 'missing',
        metricLabel: '最新日报日期',
        metricValue: '未找到库文件',
        sizeKb: 0,
        detail: '未检测到本地 D1 SQLite 文件',
      };
    }
    const sizeKb = Math.round(fs.statSync(d1Path).size / 1024);
    try {
      const checkRes = deepCheck
        ? await querySqlite(d1Path, 'PRAGMA quick_check;', 25000)
        : await querySqlite(d1Path, "SELECT 'ok' FROM sqlite_master LIMIT 1;", 3000);
      const isOk = checkRes.toLowerCase() === 'ok';
      let latestDate = '暂无记录';
      let matchedTable = '';
      try {
        const reportMax = await querySqlite(d1Path, 'SELECT MAX(trade_date) FROM reports;');
        if (reportMax) {
          latestDate = reportMax;
          matchedTable = 'reports.trade_date';
        }
      } catch {
        // fallback
      }
      return {
        id: 'd1-market',
        name: '行情 / 日报 D1 库',
        filePath: relPath,
        exists: true,
        integrity: isOk ? 'ok' : 'corrupt',
        metricLabel: '最新日报日期',
        metricValue: latestDate,
        sizeKb,
        detail: isOk
          ? `${deepCheck ? 'PRAGMA quick_check OK' : '只读连接正常'}${matchedTable ? ` (${matchedTable})` : ''}`
          : `校验异常: ${checkRes}`,
      };
    } catch (err) {
      return {
        id: 'd1-market',
        name: '行情 / 日报 D1 库',
        filePath: relPath,
        exists: true,
        integrity: 'error',
        metricLabel: '最新日报日期',
        metricValue: '读取失败',
        sizeKb,
        detail: err instanceof Error ? err.message : 'SQLite 查询异常',
      };
    }
  };

  const probeObs = async () => {
    const relPath = path.relative(projectRoot, obsPath) || obsPath;
    if (!fs.existsSync(obsPath)) {
      return {
        id: 'obs-rules',
        name: '观察规则库 (Observations)',
        filePath: relPath,
        exists: false,
        integrity: 'missing',
        metricLabel: '启用规则数',
        metricValue: '0 条 (库未创建)',
        sizeKb: 0,
        detail: '未找到 .review-state/observations.sqlite',
      };
    }
    const sizeKb = Math.round(fs.statSync(obsPath).size / 1024);
    try {
      const checkRes = await querySqlite(obsPath, `PRAGMA ${checkMode};`);
      const isOk = checkRes.toLowerCase() === 'ok';
      const tablesRaw = await querySqlite(
        obsPath,
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';"
      );
      const tables = tablesRaw.split('\n').map((s) => s.trim()).filter(Boolean);
      const ruleTable = tables.find((t) => /rule|watch|observation/i.test(t)) ?? tables[0];

      let activeDisplay = '0 条';
      if (ruleTable) {
        const colsRaw = await querySqlite(obsPath, `PRAGMA table_info("${ruleTable}");`);
        const cols = colsRaw.split('\n').map((l) => l.split('|')[1]).filter(Boolean);
        const total = Number(await querySqlite(obsPath, `SELECT COUNT(*) FROM "${ruleTable}";`)) || 0;
        if (cols.includes('enabled')) {
          const active = Number(
            await querySqlite(obsPath, `SELECT COUNT(*) FROM "${ruleTable}" WHERE enabled = 1 OR enabled = 'true';`)
          ) || 0;
          activeDisplay = `${active} / ${total} 条启用`;
        } else {
          activeDisplay = `${total} 条规则`;
        }
      }
      return {
        id: 'obs-rules',
        name: '观察规则库 (Observations)',
        filePath: relPath,
        exists: true,
        integrity: isOk ? 'ok' : 'corrupt',
        metricLabel: '启用规则数',
        metricValue: activeDisplay,
        sizeKb,
        detail: isOk
          ? `完整性 ${checkRes.toUpperCase()}${ruleTable ? ` (表: ${ruleTable})` : ''}`
          : `校验异常: ${checkRes}`,
      };
    } catch (err) {
      return {
        id: 'obs-rules',
        name: '观察规则库 (Observations)',
        filePath: relPath,
        exists: true,
        integrity: 'error',
        metricLabel: '启用规则数',
        metricValue: '读取失败',
        sizeKb,
        detail: err instanceof Error ? err.message : 'SQLite 查询异常',
      };
    }
  };

  return Promise.all([probeD1(), probeObs()]);
}

async function probeMacSystem(projectRoot) {
  const cpus = os.cpus();
  const coreCount = Math.max(cpus.length, 1);
  const loadAvg = os.loadavg();
  const cpuUsagePercent = Math.min(100, Math.round((loadAvg[0] / coreCount) * 100 * 10) / 10);

  const totalBytes = os.totalmem();
  const totalGb = Math.round((totalBytes / 1024 ** 3) * 10) / 10;
  let usedBytes = totalBytes - os.freemem();

  if (process.platform === 'darwin') {
    try {
      const { stdout } = await runCmd('vm_stat', [], 1500);
      const pageSizeMatch = stdout.match(/page size of (\d+) bytes/);
      const pageSize = pageSizeMatch ? Number(pageSizeMatch[1]) : 16384;
      const getPages = (label) => {
        const m = stdout.match(new RegExp(`${label}:\\s+(\\d+)\\.`));
        return m ? Number(m[1]) : 0;
      };
      const calcUsed =
        (getPages('Pages active') +
          getPages('Pages wired down') +
          getPages('Pages occupied by compressor')) *
        pageSize;
      if (calcUsed > 0 && calcUsed <= totalBytes) usedBytes = calcUsed;
    } catch {
      // fallback
    }
  }

  const usedGb = Math.round((usedBytes / 1024 ** 3) * 10) / 10;
  const memUsagePercent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0;

  let freeGb = 0;
  let diskTotalGb = 0;
  let diskUsagePercent = 0;
  try {
    const { stdout } = await runCmd('df', ['-k', '/'], 1500);
    const lines = stdout.trim().split('\n');
    const parts = lines[lines.length - 1]?.trim().split(/\s+/) ?? [];
    const totalKb = Number(parts[1]) || 0;
    const availKb = Number(parts[3]) || 0;
    const capStr = parts[4]?.replace('%', '') || '0';
    diskTotalGb = Math.round((totalKb / 1024 ** 2) * 10) / 10;
    freeGb = Math.round((availKb / 1024 ** 2) * 10) / 10;
    diskUsagePercent = Number(capStr) || 0;
  } catch {
    // ignore
  }

  const processes = [];
  try {
    const { stdout } = await runCmd('ps', ['-axo', 'pid=,comm=,args='], 1500);
    for (const raw of stdout.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const match = line.match(/^(\d+)\s+(\S+)\s+(.*)$/);
      if (!match) continue;
      const pid = Number(match[1]);
      const args = match[3];
      const isNode = /(^|\/)(node|next-server|vite|vinext|tsx)(\s|$)/i.test(args);
      const isPython = /(^|\/)(python|python3|uvicorn|gunicorn)(\s|$)/i.test(args);
      if (!isNode && !isPython) continue;
      if (/ps -axo|Cursor Helper|Code Helper/i.test(args)) continue;
      const cleanCmd = args.replace(projectRoot, '.').replace(os.homedir(), '~').slice(0, 96);
      const isFearDesk = /FearDesk|run-review-local|local-review\/service\.py|run-framework|5191|18761/i.test(args);
      processes.push({ pid, runtime: isPython ? 'Python' : 'Node', command: cleanCmd, _priority: isFearDesk ? 0 : 1 });
    }
    processes.sort((a, b) => a._priority - b._priority || a.pid - b.pid);
  } catch {
    processes.push({ pid: process.pid, runtime: 'Node', command: 'FearDesk Current Server Process', _priority: 0 });
  }

  return {
    platform: `${os.platform()} (${os.arch()})`,
    hostname: os.hostname(),
    uptimeSeconds: os.uptime(),
    cpuUsagePercent,
    loadAvg: [
      Math.round(loadAvg[0] * 100) / 100,
      Math.round(loadAvg[1] * 100) / 100,
      Math.round(loadAvg[2] * 100) / 100,
    ],
    memory: { totalGb, usedGb, usagePercent: memUsagePercent },
    disk: { mount: '/', freeGb, totalGb: diskTotalGb, usagePercent: diskUsagePercent },
    processes: processes.slice(0, 12).map(({ pid, runtime, command }) => ({ pid, runtime, command })),
  };
}

function shanghaiToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function probeScheduler(projectRoot) {
  const dailyDir = path.join(projectRoot, '.sites-runtime', 'local-daily');
  const cfg = readJsonSafe(path.join(dailyDir, 'config.json'), {});
  const state = readJsonSafe(path.join(dailyDir, 'state.json'), { occurrences: {} });
  const runtime = readJsonSafe(path.join(dailyDir, 'scheduler-runtime.json'), {});

  const feishuConfigured =
    typeof cfg.webhook === 'string' &&
    /^https:\/\/open\.feishu\.cn\/open-apis\/bot\/v2\/hook\/[a-zA-Z0-9-]+$/.test(cfg.webhook);

  let launchdLoaded = false;
  if (process.platform === 'darwin') {
    try {
      const { stdout } = await runCmd('launchctl', ['list'], 1500);
      launchdLoaded = stdout.includes('cn.feardesk.local.server');
    } catch {
      launchdLoaded = false;
    }
  }

  const today = shanghaiToday();
  const occ = state?.occurrences?.[today] ?? null;
  const enabled = runtime.enabled !== false && process.env.DISABLE_LOCAL_DAILY !== '1';
  const running = Boolean(runtime.running);
  const lastAction = String(runtime?.lastResult?.action ?? (enabled ? 'idle' : 'disabled'));
  const lastMessage = String(
    occ?.message ??
      runtime?.lastResult?.message ??
      (feishuConfigured ? '等待每日 12:00 触发或已就绪' : '未配置飞书机器人 Webhook')
  );

  let status = 'healthy';
  if (!enabled || !feishuConfigured) {
    status = 'degraded';
  } else if (occ?.generation === 'failed' || occ?.delivery === 'failed' || lastAction.includes('error') || lastAction === 'daily_failed') {
    status = 'degraded';
  }

  return {
    enabled,
    schedule: runtime.schedule || '周一至周六 12:00 (北京时间)',
    feishuConfigured,
    launchdLoaded,
    running,
    status,
    today,
    todayGeneration: occ?.generation ?? 'none',
    todayDelivery: occ?.delivery ?? 'none',
    todayTradeDate: occ?.tradeDate,
    lastAction,
    lastMessage,
    lastCheckedAt: runtime.lastCheckedAt,
    nextCheckAt: runtime.nextCheckAt,
  };
}

function triggerDailyTickAsync(projectRoot) {
  const dailyDir = path.join(projectRoot, '.sites-runtime', 'local-daily');
  const cfg = readJsonSafe(path.join(dailyDir, 'config.json'), {});
  const pyBin = cfg.python || cfg.reviewPython || '/opt/anaconda3/bin/python3';
  const scriptPath = path.join(projectRoot, 'scripts', 'local-daily.py');
  const child = spawn(pyBin, [scriptPath, 'tick'], {
    cwd: projectRoot,
    env: process.env,
    stdio: 'ignore',
  });
  child.unref();
}

export function createMonitorMiddleware(config) {
  const { projectRoot, webPort, servicePort, serviceToken } = config;
  return async (req, res, next) => {
    const reqPath = req.url?.split('?')[0] ?? '';
    if (reqPath !== '/api/monitor') return next();
    const remote = req.socket?.remoteAddress ?? '';
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote)) {
      return reply(res, 403, { error: '仅允许本机回环访问监控接口' });
    }
    if (req.method !== 'GET' && req.method !== 'POST') {
      return reply(res, 405, { error: 'Method Not Allowed' });
    }

    let action = 'probe_now';
    let deepCheck = false;
    if (req.method === 'POST') {
      try {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (typeof parsed.action === 'string') action = parsed.action;
      } catch {
        // default
      }
      deepCheck = action === 'deep_check';
      if (action === 'run_daily_tick') {
        triggerDailyTickAsync(projectRoot);
      }
    }

    const start = performance.now();
    const reviewHeaders = serviceToken ? { authorization: `Bearer ${serviceToken}` } : {};
    const [webSvc, reviewSvc, databases, scheduler, system] = await Promise.all([
      probeHttpService({
        id: 'feardesk-web',
        name: 'FearDesk 网页端',
        url: `http://127.0.0.1:${webPort}/`,
        method: 'HEAD',
        timeoutMs: 5000,
      }),
      probeHttpService({
        id: 'feardesk-review',
        name: 'FearDesk 私人核算后台',
        url: `http://127.0.0.1:${servicePort}/api/review/v1/health`,
        method: 'GET',
        headers: reviewHeaders,
        timeoutMs: 2500,
      }),
      probeDatabases(projectRoot, deepCheck),
      probeScheduler(projectRoot),
      probeMacSystem(projectRoot),
    ]);

    const services = [webSvc, reviewSvc];
    const hasDown =
      services.some((s) => s.status === 'down') ||
      databases.some((d) => d.integrity === 'corrupt');
    const hasDegraded =
      services.some((s) => s.status === 'degraded') ||
      databases.some((d) => d.integrity !== 'ok') ||
      scheduler.status === 'degraded' ||
      system.memory.usagePercent > 90 ||
      system.disk.freeGb < 5;

    const overallStatus = hasDown ? 'down' : hasDegraded ? 'degraded' : 'healthy';
    const snapshot = {
      timestamp: new Date().toISOString(),
      durationMs: Math.round(performance.now() - start),
      overallStatus,
      services,
      databases,
      scheduler,
      system,
    };

    if (req.method === 'POST') {
      return reply(res, 200, {
        ok: true,
        action,
        message:
          action === 'deep_check'
            ? '已完成全量 PRAGMA integrity_check 深度巡检'
            : action === 'run_daily_tick'
            ? '已后台触发一次收盘日报与飞书推送调度（幂等防重，请稍后刷新查看进度）'
            : '已完成手动服务探针刷新',
        snapshot,
      });
    }
    return reply(res, 200, snapshot);
  };
}

export function localMonitor() {
  return {
    name: 'feardesk-local-monitor',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use(
        createMonitorMiddleware({
          projectRoot: process.cwd(),
          webPort: Number(process.env.REVIEW_WEB_PORT ?? 5191),
          servicePort: Number(process.env.REVIEW_SERVICE_PORT ?? 18761),
          serviceToken: process.env.REVIEW_SERVICE_TOKEN ?? '',
        })
      );
    },
  };
}
