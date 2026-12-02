import AdvisorDesk from '@/components/advisor-desk';
import { LocalOnlyGuard } from '@/components/local-only-guard';
import { ENABLE_REVIEW } from '@/lib/runtime-mode';
import '../review/review.css';

export default function AdvisorPage() {
  if (!ENABLE_REVIEW) return <LocalOnlyGuard title="开仓决策" />;
  return <AdvisorDesk />;
}
