export type HealthStatus = "healthy" | "degraded" | "down" | "unknown";

export interface ServiceProbeResult {
  id: string;
  name: string;
  endpoint: string;
  status: HealthStatus;
  latencyMs: number | null;
  statusCode?: number;
  detail: string;
}

export interface DatabaseProbeResult {
  id: string;
  name: string;
  filePath: string;
  exists: boolean;
  integrity: "ok" | "corrupt" | "missing" | "error";
  metricLabel: string;
  metricValue: string;
  sizeKb: number;
  detail: string;
}

export interface ProcessItem {
  pid: number;
  runtime: "Node" | "Python" | "Other";
  command: string;
}

export interface SystemMetricsResult {
  platform: string;
  hostname: string;
  uptimeSeconds: number;
  cpuUsagePercent: number;
  loadAvg: [number, number, number];
  memory: {
    totalGb: number;
    usedGb: number;
    usagePercent: number;
  };
  disk: {
    mount: string;
    freeGb: number;
    totalGb: number;
    usagePercent: number;
  };
  processes: ProcessItem[];
}

export interface SchedulerProbeResult {
  enabled: boolean;
  schedule: string;
  feishuConfigured: boolean;
  launchdLoaded: boolean;
  running: boolean;
  status: HealthStatus;
  today: string;
  todayGeneration: string;
  todayDelivery: string;
  todayTradeDate?: string;
  lastAction: string;
  lastMessage: string;
  lastCheckedAt?: string;
  nextCheckAt?: string;
}

export interface MonitorSnapshot {
  timestamp: string;
  durationMs: number;
  overallStatus: HealthStatus;
  services: ServiceProbeResult[];
  databases: DatabaseProbeResult[];
  scheduler?: SchedulerProbeResult;
  system: SystemMetricsResult;
}
