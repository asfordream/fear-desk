import type { Metadata } from "next";
import { MonitorDesk } from "@/components/monitor-desk";

export const metadata: Metadata = {
  title: "服务与系统监控台 · FearDesk",
  description: "FearDesk 本地服务连通性、SQLite 完整性与 macOS 系统资源监控",
};

export default function MonitorPage() {
  return <MonitorDesk />;
}
