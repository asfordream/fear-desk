import ReviewDesk from '@/components/review-desk';
import { LocalOnlyGuard } from '@/components/local-only-guard';
import { ENABLE_REVIEW } from '@/lib/runtime-mode';
import './review.css';

export default function ReviewPage() {
  if (!ENABLE_REVIEW) return <LocalOnlyGuard title="复盘总览" />;
  return <ReviewDesk />;
}
