import { MonitorDesk } from '@/components/monitor-desk';
import { LocalOnlyGuard } from '@/components/local-only-guard';
import { ENABLE_REVIEW } from '@/lib/runtime-mode';

export default function MonitorPage() {
  if (!ENABLE_REVIEW) return <LocalOnlyGuard title="系统监控" />;
  return <MonitorDesk />;
}
