import { NextRequest, NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type {
  DatabaseProbeResult,
  HealthStatus,
  MonitorSnapshot,
  ProcessItem,
  ServiceProbeResult,
  SystemMetricsResult,
} from "@/types/monitor";

export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);

async function runCmd(
  bin: string,
  args: string[],
  timeoutMs = 2000
): Promise<{ stdout: string; stderr: string }> {
  return execFileAsync(bin, args, {
    timeout: timeoutMs,
    maxBuffer: 1024 * 1024,
  });
}

async function probeHttpService(params: {
  id: string;
  name: string;
  url: string;
  method?: "GET" | "HEAD";
  timeoutMs?: number;
}): Promise<ServiceProbeResult> {
  const { id, name, url, method = "GET", timeoutMs = 2500 } = params;
  const start = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method,
      signal: controller.signal,
      cache: "no-store",
      headers: { "x-monitor-probe": "feardesk" },
    });
    const latencyMs = Math.round(performance.now() - start);
    const isOk = res.status >= 200 && res.status < 400;

    return {
      id,
      name,
      endpoint: url.replace(/^https?:\/\//, ""),
      status: isOk ? (latencyMs > 1200 ? "degraded" : "healthy") : "degraded",
      latencyMs,
      statusCode: res.status,
      detail: isOk
        ? `HTTP ${res.status} 响应正常`
        : `返回异常状态码 HTTP ${res.status}`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const message =
      err instanceof Error && err.name === "AbortError"
        ? `请求超时 (>${timeoutMs}ms)`
        : "连接被拒绝或端口未监听";
    return {
      id,
      name,
      endpoint: url.replace(/^https?:\/\//, ""),
      status: "down",
      latencyMs: latencyMs >= timeoutMs ? null : latencyMs,
      detail: message,
    };
  } finally {
    clearTimeout(timer);
  }
}

function resolveD1SqlitePath(projectRoot: string): string {
  if (process.env.FEARDESK_D1_DB_PATH) {
    return path.resolve(projectRoot, process.env.FEARDESK_D1_DB_PATH);
  }
  const d1Dir = path.join(projectRoot, ".wrangler", "state", "v3", "d1");
  if (!fs.existsSync(d1Dir)) {
    return path.join(projectRoot, ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite");
  }

  const candidates: { file: string; mtimeMs: number }[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith(".sqlite")) {
        const stat = fs.statSync(full);
        candidates.push({ file: full, mtimeMs: stat.mtimeMs });
      }
    }
  };
  walk(d1Dir);
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0]?.file ?? path.join(d1Dir, "not-found.sqlite");
}

async function querySqlite(dbPath: string, sql: string): Promise<string> {
  const { stdout } = await runCmd("sqlite3", ["-readonly", dbPath, sql], 2000);
  return stdout.trim();
}

async function probeDatabases(deepCheck = false): Promise<DatabaseProbeResult[]> {
  const projectRoot = process.cwd();
  const d1Path = resolveD1SqlitePath(projectRoot);
  const obsPath = process.env.FEARDESK_OBS_DB_PATH
    ? path.resolve(projectRoot, process.env.FEARDESK_OBS_DB_PATH)
    : path.join(projectRoot, ".review-state", "observations.sqlite");

  const checkMode = deepCheck ? "integrity_check" : "quick_check";

  const probeD1 = async (): Promise<DatabaseProbeResult> => {
    const relPath = path.relative(projectRoot, d1Path) || d1Path;
    if (!fs.existsSync(d1Path)) {
      return {
        id: "d1-market",
        name: "行情 / 日报 D1 库",
        filePath: relPath,
        exists: false,
        integrity: "missing",
        metricLabel: "最新日报日期",
        metricValue: "未找到库文件",
        sizeKb: 0,
        detail: "未检测到本地 D1 SQLite 文件",
      };
    }

    const sizeKb = Math.round(fs.statSync(d1Path).size / 1024);
    try {
      const checkRes = await querySqlite(d1Path, `PRAGMA ${checkMode};`);
      const isOk = checkRes.toLowerCase() === "ok";

      const tablesRaw = await querySqlite(
        d1Path,
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%';"
      );
      const tables = tablesRaw.split("\n").map((s) => s.trim()).filter(Boolean);

      let latestDate = "暂无记录";
      let matchedTable = "";

      const prioritized = [
        ...tables.filter((t) => /report|daily|brief|review/i.test(t)),
        ...tables.filter((t) => !/report|daily|brief|review/i.test(t)),
      ];

      for (const tbl of prioritized) {
        const colsRaw = await querySqlite(d1Path, `PRAGMA table_info("${tbl}");`);
        const dateCol = colsRaw
          .split("\n")
          .map((line) => line.split("|")[1])
          .find((col) =>
            col && /^(report_date|trade_date|market_date|date|as_of_date|day)$/i.test(col)
          );

        if (dateCol) {
          const maxVal = await querySqlite(
            d1Path,
            `SELECT MAX("${dateCol}") FROM "${tbl}";`
          );
          if (maxVal) {
            latestDate = maxVal;
            matchedTable = `${tbl}.${dateCol}`;
            break;
          }
        }
      }

      return {
        id: "d1-market",
        name: "行情 / 日报 D1 库",
        filePath: relPath,
        exists: true,
        integrity: isOk ? "ok" : "corrupt",
        metricLabel: "最新日报日期",
        metricValue: latestDate,
        sizeKb,
        detail: isOk
          ? `完整性 ${checkRes.toUpperCase()}${matchedTable ? ` (${matchedTable})` : ""}`
          : `校验异常: ${checkRes}`,
      };
    } catch (err) {
      return {
        id: "d1-market",
        name: "行情 / 日报 D1 库",
        filePath: relPath,
        exists: true,
        integrity: "error",
        metricLabel: "最新日报日期",
        metricValue: "读取失败",
        sizeKb,
        detail: err instanceof Error ? err.message : "SQLite 查询异常",
      };
    }
  };

  const probeObs = async (): Promise<DatabaseProbeResult> => {
    const relPath = path.relative(projectRoot, obsPath) || obsPath;
    if (!fs.existsSync(obsPath)) {
      return {
        id: "obs-rules",
        name: "观察规则库 (Observations)",
        filePath: relPath,
        exists: false,
        integrity: "missing",
        metricLabel: "启用规则数",
        metricValue: "0 条 (库未创建)",
        sizeKb: 0,
        detail: "未找到 .review-state/observations.sqlite",
      };
    }

    const sizeKb = Math.round(fs.statSync(obsPath).size / 1024);
    try {
      const checkRes = await querySqlite(obsPath, `PRAGMA ${checkMode};`);
      const isOk = checkRes.toLowerCase() === "ok";

      const tablesRaw = await querySqlite(
        obsPath,
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';"
      );
      const tables = tablesRaw.split("\n").map((s) => s.trim()).filter(Boolean);
      const ruleTable =
        tables.find((t) => /rule|watch|observation/i.test(t)) ?? tables[0];

      let activeDisplay = "0 条";
      if (ruleTable) {
        const colsRaw = await querySqlite(obsPath, `PRAGMA table_info("${ruleTable}");`);
        const cols = colsRaw.split("\n").map((l) => l.split("|")[1]).filter(Boolean);
        const totalStr = await querySqlite(obsPath, `SELECT COUNT(*) FROM "${ruleTable}";`);
        const total = Number(totalStr) || 0;

        if (cols.includes("enabled")) {
          const activeStr = await querySqlite(
            obsPath,
            `SELECT COUNT(*) FROM "${ruleTable}" WHERE enabled = 1 OR enabled = 'true';`
          );
          activeDisplay = `${Number(activeStr) || 0} / ${total} 条启用`;
        } else if (cols.includes("is_active")) {
          const activeStr = await querySqlite(
            obsPath,
            `SELECT COUNT(*) FROM "${ruleTable}" WHERE is_active = 1;`
          );
          activeDisplay = `${Number(activeStr) || 0} / ${total} 条启用`;
        } else if (cols.includes("status")) {
          const activeStr = await querySqlite(
            obsPath,
            `SELECT COUNT(*) FROM "${ruleTable}" WHERE LOWER(status) IN ('active', 'enabled', 'on');`
          );
          activeDisplay = `${Number(activeStr) || 0} / ${total} 条启用`;
        } else {
          activeDisplay = `${total} 条规则`;
        }
      }

      return {
        id: "obs-rules",
        name: "观察规则库 (Observations)",
        filePath: relPath,
        exists: true,
        integrity: isOk ? "ok" : "corrupt",
        metricLabel: "启用规则数",
        metricValue: activeDisplay,
        sizeKb,
        detail: isOk
          ? `完整性 ${checkRes.toUpperCase()}${ruleTable ? ` (表: ${ruleTable})` : ""}`
          : `校验异常: ${checkRes}`,
      };
    } catch (err) {
      return {
        id: "obs-rules",
        name: "观察规则库 (Observations)",
        filePath: relPath,
        exists: true,
        integrity: "error",
        metricLabel: "启用规则数",
        metricValue: "读取失败",
        sizeKb,
        detail: err instanceof Error ? err.message : "SQLite 查询异常",
      };
    }
  };

  return Promise.all([probeD1(), probeObs()]);
}

async function probeMacSystem(): Promise<SystemMetricsResult> {
  const cpus = os.cpus();
  const coreCount = Math.max(cpus.length, 1);
  const loadAvg = os.loadavg() as [number, number, number];
  const cpuUsagePercent = Math.min(
    100,
    Math.round(((loadAvg[0] / coreCount) * 100) * 10) / 10
  );

  const totalBytes = os.totalmem();
  const totalGb = Math.round((totalBytes / 1024 ** 3) * 10) / 10;
  let usedBytes = totalBytes - os.freemem();

  if (process.platform === "darwin") {
    try {
      const { stdout } = await runCmd("vm_stat", [], 1500);
      const pageSizeMatch = stdout.match(/page size of (\d+) bytes/);
      const pageSize = pageSizeMatch ? Number(pageSizeMatch[1]) : 16384;
      const getPages = (label: string) => {
        const m = stdout.match(new RegExp(`${label}:\\s+(\\d+)\\.`));
        return m ? Number(m[1]) : 0;
      };
      const active = getPages("Pages active");
      const wired = getPages("Pages wired down");
      const compressed = getPages("Pages occupied by compressor");
      const calcUsed = (active + wired + compressed) * pageSize;
      if (calcUsed > 0 && calcUsed <= totalBytes) {
        usedBytes = calcUsed;
      }
    } catch {
      // fallback
    }
  }

  const usedGb = Math.round((usedBytes / 1024 ** 3) * 10) / 10;
  const memUsagePercent = Math.round((usedBytes / totalBytes) * 1000) / 10;

  let freeGb = 0;
  let diskTotalGb = 0;
  let diskUsagePercent = 0;
  try {
    const { stdout } = await runCmd("df", ["-k", "/"], 1500);
    const lines = stdout.trim().split("\n");
    const parts = lines[lines.length - 1]?.trim().split(/\s+/) ?? [];
    const totalKb = Number(parts[1]) || 0;
    const availKb = Number(parts[3]) || 0;
    const capStr = parts[4]?.replace("%", "") || "0";
    diskTotalGb = Math.round((totalKb / 1024 ** 2) * 10) / 10;
    freeGb = Math.round((availKb / 1024 ** 2) * 10) / 10;
    diskUsagePercent = Number(capStr) || 0;
  } catch {
    // ignore
  }

  const processes: ProcessItem[] = [];
  try {
    const { stdout } = await runCmd("ps", ["-axo", "pid=,comm=,args="], 1500);
    const lines = stdout.split("\n");
    for (const raw of lines) {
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

      const cleanCmd = args
        .replace(process.cwd(), ".")
        .replace(os.homedir(), "~")
        .slice(0, 96);

      processes.push({
        pid,
        runtime: isPython ? "Python" : "Node",
        command: cleanCmd,
      });
    }
  } catch {
    processes.push({
      pid: process.pid,
      runtime: "Node",
      command: "FearDesk Current Server Process",
    });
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
    memory: {
      totalGb,
      usedGb,
      usagePercent: memUsagePercent,
    },
    disk: {
      mount: "/",
      freeGb,
      totalGb: diskTotalGb,
      usagePercent: diskUsagePercent,
    },
    processes: processes.slice(0, 12),
  };
}

async function collectMonitorSnapshot(deepCheck = false): Promise<MonitorSnapshot> {
  const start = performance.now();

  const [webSvc, reviewSvc, databases, system] = await Promise.all([
    probeHttpService({
      id: "feardesk-web",
      name: "FearDesk 网页端",
      url: "http://127.0.0.1:5191/",
      method: "HEAD",
      timeoutMs: 2000,
    }),
    probeHttpService({
      id: "feardesk-review",
      name: "FearDesk 私人核算后台",
      url: "http://127.0.0.1:18761/api/review/v1/live/watch-rules",
      method: "GET",
      timeoutMs: 2500,
    }),
    probeDatabases(deepCheck),
    probeMacSystem(),
  ]);

  const services = [webSvc, reviewSvc];

  let overallStatus: HealthStatus = "healthy";
  const hasDown =
    services.some((s) => s.status === "down") ||
    databases.some((d) => d.integrity === "corrupt");
  const hasDegraded =
    services.some((s) => s.status === "degraded") ||
    databases.some((d) => d.integrity !== "ok") ||
    system.memory.usagePercent > 90 ||
    system.disk.freeGb < 5;

  if (hasDown) overallStatus = "down";
  else if (hasDegraded) overallStatus = "degraded";

  return {
    timestamp: new Date().toISOString(),
    durationMs: Math.round(performance.now() - start),
    overallStatus,
    services,
    databases,
    system,
  };
}

export async function GET() {
  const snapshot = await collectMonitorSnapshot(false);
  return NextResponse.json(snapshot, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function POST(req: NextRequest) {
  let action = "deep_check";
  try {
    const body = (await req.json()) as { action?: unknown };
    if (body && typeof body.action === "string") {
      action = body.action;
    }
  } catch {
    // allow empty body
  }

  const snapshot = await collectMonitorSnapshot(action === "deep_check");
  return NextResponse.json(
    {
      ok: true,
      action,
      message:
        action === "deep_check"
          ? "已完成全量 PRAGMA integrity_check 深度巡检"
          : "已完成手动服务探针刷新",
      snapshot,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
