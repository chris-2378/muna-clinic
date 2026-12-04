import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/ui';
import type { BadgeVariant } from '@/components/ui';
import type { Priority, VisitStatus } from './data';

const PRIORITY_VARIANT: Record<Priority, BadgeVariant> = {
  emergency: 'danger',
  pregnant: 'warning',
  elderly: 'warning',
  child_under_5: 'warning',
  none: 'neutral',
};

const STATUS_VARIANT: Record<VisitStatus, BadgeVariant> = {
  waiting: 'neutral',
  vitals_done: 'info',
  in_consultation: 'success',
  waiting_for_lab: 'warning',
  done: 'success',
  no_show: 'neutral',
  cancelled: 'neutral',
};

/** Priority as text + colour (never colour alone, NFR-6). */
export async function PriorityBadge({ priority }: { priority: Priority | null }) {
  const t = await getTranslations('priority');
  const p = priority ?? 'none';
  if (p === 'none') return <span className="text-ink-muted">{t('none')}</span>;
  return <Badge variant={PRIORITY_VARIANT[p]}>{t(p)}</Badge>;
}

export async function StatusBadge({ status }: { status: VisitStatus }) {
  const t = await getTranslations('visitStatus');
  return (
    <Badge variant={STATUS_VARIANT[status]} showIcon={false}>
      {t(status)}
    </Badge>
  );
}
