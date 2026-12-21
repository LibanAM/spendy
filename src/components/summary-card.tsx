import { StyleSheet, View } from 'react-native';

import type { PeriodSummary } from '@shared/budget';

import { Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { money } from '@/lib/money';

import { Bar, Num, Txt } from './ui';

export function SummaryCard({ s, label }: { s: PeriodSummary; label?: string }) {
  const c = useColours();
  const budgeted = s.categories.filter((r) => r.budget != null);
  const spentInBudgets = budgeted.reduce((a, r) => a + r.spent, 0);
  const left = s.total_budget - spentInBudgets;
  const over = budgeted.filter((r) => r.status === 'over').length;
  const ratio = s.total_budget ? spentInBudgets / s.total_budget : 0;
  return (
    <View style={[styles.card, { backgroundColor: c.summary }]}>
      <Txt size={13} style={{ color: c.summaryMuted }} weight="medium">{label ?? (s.kind === 'month' ? 'Spent this month' : 'Spent this week')}</Txt>
      <Num size={40} tone="inverse" style={{ marginTop: 2 }}>{money(s.money_out)}</Num>
      <View style={{ marginTop: Space.md, marginBottom: Space.sm }}>
        <Bar ratio={ratio} colour={ratio > 1 ? c.over : '#3CC3B2'} track={c.summaryTrack} height={10} />
      </View>
      <View style={styles.row}>
        <Txt size={13} style={{ color: c.summaryMuted }}>
          {s.total_budget ? (left >= 0 ? `${money(left)} left of ${money(s.total_budget, { whole: true })}` : `${money(-left)} over ${money(s.total_budget, { whole: true })}`) : 'No budgets set yet'}
        </Txt>
        {over > 0 && (
          <View style={[styles.pill, { backgroundColor: c.over }]}>
            <Txt size={12} weight="semibold" tone="inverse">{over} over</Txt>
          </View>
        )}
      </View>
      <View style={[styles.divider, { backgroundColor: c.summaryTrack }]} />
      <View style={styles.row}>
        <Txt size={13} style={{ color: c.summaryMuted }}>Money in</Txt>
        <Num size={16} tone="inverse" bold={false}>+{money(s.money_in)}</Num>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, padding: Space.xl },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pill: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: Space.md },
});
