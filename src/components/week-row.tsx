import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PeriodSummary } from '@shared/budget';
import { daysBetween } from '@shared/week';

import { Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { days, money, rangeLabel, weekdayLabel } from '@/lib/money';

import { Bar, Num, Txt } from './ui';

/** One week of a month: everyday spending against its share of the budgets. */
export function WeekRow({ s, n, state, onPress }: { s: PeriodSummary; n: number; state: 'past' | 'now' | 'future'; onPress: () => void }) {
  const c = useColours();
  const budgeted = s.categories.filter((r) => r.budget != null).reduce((a, r) => a + r.spent, 0);
  const over = s.total_budget > 0 && budgeted > s.total_budget;
  const length = daysBetween(s.from, s.to) + 1;

  let line: string;
  if (state === 'future') line = `Starts ${weekdayLabel(s.from)} ${rangeLabel(s.from, s.from)} · ${days(length)}`;
  else {
    line = !s.total_budget ? 'No budgets set' : over ? `${money(budgeted - s.total_budget)} over` : `${money(s.total_budget - budgeted)} left`;
    if (s.bills_out > 0) line += ` · bills paid ${money(s.bills_out)}`;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Week ${n}, ${rangeLabel(s.from, s.to)}. ${money(s.everyday_out)} everyday spending${s.total_budget ? ` of ${money(s.total_budget)}` : ''}. ${line}`}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surfaceMuted : 'transparent', opacity: state === 'future' ? 0.75 : 1 }]}>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={styles.top}>
          <View style={styles.title}>
            <Txt size={14} weight="semibold">Week {n}</Txt>
            <Txt size={13} tone="muted" numberOfLines={1}>{rangeLabel(s.from, s.to)}</Txt>
            {state === 'now' && (
              <View style={[styles.pill, { backgroundColor: c.accent }]}>
                <Txt size={11} weight="semibold" style={{ color: c.ground }}>Now</Txt>
              </View>
            )}
          </View>
          <Num size={14}>
            {money(s.everyday_out)}
            {s.total_budget > 0 && <Num size={13} bold={false} tone="muted"> / {money(s.total_budget, { whole: true })}</Num>}
          </Num>
        </View>
        <Bar ratio={s.total_budget ? budgeted / s.total_budget : 0} colour={over ? c.overBar : c.accent} height={6} />
        <Txt size={12} tone={over ? 'over' : 'muted'}>{line}</Txt>
      </View>
      <SymbolView name="chevron.right" tintColor={c.textFaint} size={14} weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.md },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Space.sm },
  title: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, flexShrink: 1 },
  pill: { borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 1 },
});
