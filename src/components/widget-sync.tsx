import { useEffect } from 'react';

import { todayLondon } from '@shared/week';

import { useMonthSummary, useThisMonthStart } from '@/hooks/use-period';
import { useStore } from '@/lib/store';
import { buildWidgetProps } from '@/lib/widget-data';
import { pushToWidget } from '@/lib/widget-sync';

/** Keeps the home screen widget in step with this month's numbers whenever they change. */
export function WidgetSync() {
  const { ready, categories } = useStore();
  const summary = useMonthSummary(useThisMonthStart());

  useEffect(() => {
    if (!ready) return;
    const today = todayLondon();
    pushToWidget(buildWidgetProps(summary, categories, today), today);
  }, [ready, summary, categories]);

  return null;
}
