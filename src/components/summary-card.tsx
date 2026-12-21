import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PeriodSummary } from '@shared/budget';

import { Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { days, money } from '@/lib/money';
import type { Category } from '@/lib/types';

import { Num, PressableScale, Txt } from './ui';

const GOOD = '#8FE3D3';

/**
 * The dark card at the top of the month and week screens. A month shows all
 * spending; a week shows everyday spending (bills are listed separately).
 */
export function SummaryCard({
  s,
  categories,
  daysLeft,
  children,
}: {
  s: PeriodSummary;
  categories: Category[];
  /** Days left in the month, today included; null for a past month. */
  daysLeft?: number | null;
  children?: ReactNode;
}) {
  const c = useColours();
  const month = s.kind === 'month';
  const budgeted = s.categories.filter((r) => r.budget != null);
  const spentInBudgets = budgeted.reduce((a, r) => a + r.spent, 0);
  const left = s.total_budget - spentInBudgets;
  const over = budgeted.filter((r) => r.status === 'over').length;
  const pct = s.total_budget ? Math.round((spentInBudgets / s.total_budget) * 100) : 0;
  const scale = Math.max(s.total_budget, spentInBudgets) || 1;
  const colourOf = new Map(categories.map((x) => [x.id, x.color]));
  const segments = budgeted.filter((r) => r.spent > 0).map((r) => ({ id: r.category_id, w: r.spent / scale, colour: colourOf.get(r.category_id) ?? c.textMuted }));

  const leftText = !s.total_budget
    ? 'No budgets set yet'
    : (left >= 0 ? `${money(left)} left` : `${money(-left)} over`) + (daysLeft ? ` · ${days(daysLeft)} to go` : '');
  const usedText = s.total_budget
    ? `${pct}% used` + (!month && over ? ` · ${over} ${over === 1 ? 'category' : 'categories'} over` : '')
    : '';

  return (
    <View style={[styles.card, { backgroundColor: c.summary }]}>
      <View style={styles.body}>
        <View style={styles.row}>
          <Txt size={13} style={{ color: c.summaryMuted }}>{month ? 'Spent this month' : 'Everyday spending'}</Txt>
          {s.total_budget > 0 && <Txt size={13} style={{ color: c.summaryMuted }}>of {money(s.total_budget)}</Txt>}
        </View>
        <Num size={40} tone="inverse" style={{ marginTop: 4, letterSpacing: -1 }}>
          {money(month ? s.money_out : s.everyday_out)}
        </Num>
        <View
          style={[styles.track, { backgroundColor: c.summaryTrack }]}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: Math.min(pct, 100) }}>
          {segments.map((x) => (
            <View key={x.id} style={{ width: `${x.w * 100}%`, backgroundColor: x.colour }} />
          ))}
        </View>
        <View style={styles.row}>
          <Txt size={13} weight="medium" style={{ color: left < 0 ? c.overBar : GOOD, flexShrink: 1 }}>{leftText}</Txt>
          <Txt size={13} style={{ color: c.summaryMuted }}>{usedText}</Txt>
        </View>
        {children}
      </View>
      {month && (
        <View style={[styles.footer, { backgroundColor: c.summaryFooter }]}>
          <FlowHalf label="Money in" amount={s.money_in} kind="in" month={s.from} />
          <FlowHalf label="Money out" amount={s.money_out} kind="out" month={s.from} />
        </View>
      )}
    </View>
  );
}

/** One half of the card's footer: opens every payment in or out for that month. */
function FlowHalf({ label, amount, kind, month }: { label: string; amount: number; kind: 'in' | 'out'; month: string }) {
  const c = useColours();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label} ${money(amount)}. Show all.`}
      onPress={() => router.push({ pathname: '/money/[kind]', params: { kind, month } })}
      style={styles.half}>
      <View style={styles.halfLabel}>
        <SymbolView name={kind === 'in' ? 'arrow.down.left' : 'arrow.up.right'} tintColor={GOOD} size={13} weight="semibold" />
        <Txt size={12} style={{ color: c.summaryMuted, letterSpacing: 0.3 }}>{label}</Txt>
      </View>
      <Num size={20} tone="inverse" numberOfLines={1} adjustsFontSizeToFit style={{ letterSpacing: -0.3 }}>{money(amount)}</Num>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, overflow: 'hidden' },
  body: { padding: 18, gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: Space.sm },
  track: { height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row' },
  footer: { flexDirection: 'row' },
  half: { flex: 1, flexBasis: 0, gap: 4, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 16, minHeight: 64 },
  halfLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
