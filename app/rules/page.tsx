import '../review/review.css';
import './rules.css';
import WatchRules from '@/components/watch-rules';
import { LocalOnlyGuard } from '@/components/local-only-guard';
import { ENABLE_REVIEW } from '@/lib/runtime-mode';

export default function RulesPage() {
  if (!ENABLE_REVIEW) return <LocalOnlyGuard title="交易规则与观察" />;
  return <WatchRules />;
}
