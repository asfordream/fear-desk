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

export interface MonitorSnapshot {
  timestamp: string;
  durationMs: number;
  overallStatus: HealthStatus;
  services: ServiceProbeResult[];
  databases: DatabaseProbeResult[];
  system: SystemMetricsResult;
}
