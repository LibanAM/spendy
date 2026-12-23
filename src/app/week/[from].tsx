import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { countedIn } from '@shared/budget';
import { addDays, addMonths, daysBetween, daysInMonth, monthStart, todayLondon, weeksOfMonth } from '@shared/week';

import { CategoryRow } from '@/components/category-row';
import { SummaryCard } from '@/components/summary-card';
import { TxnRow, useTxnLookups } from '@/components/txn-row';
import { Button, Card, CircleButton, Divider, Heading, Num, Txt } from '@/components/ui';
import { Fonts, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useWeekSummary } from '@/hooks/use-period';
import { dayLabel, money, monthName, rangeLabel, weekdayLabel } from '@/lib/money';
import { usePullToSync } from '@/hooks/use-pull-to-sync';
import { useStore } from '@/lib/store';
import type { Transaction } from '@/lib/types';

/** One Monday-to-Sunday week of a month (cut at the month's edges). */
export default function WeekView() {
  const c = useColours();
  const params = useLocalSearchParams<{ from: string }>();
  const { categories, transactions } = useStore();
  const pullToSync = usePullToSync();
  const lookups = useTxnLookups();
  const today = todayLondon();

  const month = monthStart(params.from);
  const weeks = weeksOfMonth(month);
  const idx = Math.max(0, weeks.findIndex((w) => w.from === params.from));
  const week = weeks[idx];
  const prev = idx > 0 ? weeks[idx - 1] : weeksOfMonth(addMonths(month, -1)).at(-1)!;
  const next = idx < weeks.length - 1 ? weeks[idx + 1] : weeksOfMonth(addMonths(month, 1))[0];
  const go = (w: { from: string; to: string }) => router.setParams({ from: w.from, to: w.to });

  const s = useWeekSummary(week.from, week.to);
  const [showAll, setShowAll] = useState(false);

  const sorted = useMemo(() => [...categories].sort((a, b) => a.sort - b.sort), [categories]);
  const everyday = sorted
    .map((cat) => ({ cat, row: s.categories.find((r) => r.category_id === cat.id)! }))
    .filter(({ row }) => row && !row.monthly_only && (row.budget != null || row.spent > 0));

  // Everyday spending per day, for the little chart in the card.
  const everydayIds = new Set(s.categories.filter((r) => !r.monthly_only).flatMap((r) => r.txn_ids));
  const byId = useMemo(() => new Map(transactions.map((t) => [t.id, t])), [transactions]);
  const dayList = Array.from({ length: daysBetween(week.from, week.to) + 1 }, (_, i) => addDays(week.from, i));
  const perDay = dayList.map((d) => ({
    d,
    amount: [...everydayIds].map((id) => byId.get(id)!).filter((t) => t.booking_date === d).reduce((a, t) => a - t.amount, 0),
  }));
  const top = Math.max(...perDay.map((x) => x.amount), 1);

  const counted = countedIn(transactions, week.from, week.to);
  const bills = counted.filter((t) => s.bill_ids.includes(t.id)).sort((a, b) => b.booking_date.localeCompare(a.booking_date));
  // Later shares of a spread payment count here, but nothing was paid, so they aren't in the list of what happened.
  const inWeek = counted.filter((t) => !t.share || t.share.n === 1);
  const groups = groupByDay(inWeek);
  const visible = showAll ? groups : groups.slice(0, 2);

  return (
    <ScrollView refreshControl={pullToSync} style={{ backgroundColor: c.ground }} contentContainerStyle={{ padding: Space.lg, paddingBottom: 80 }}>
      <Stack.Screen options={{ title: '', headerBackTitle: monthName(month), headerBackButtonDisplayMode: 'default' }} />
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt size={13} weight="medium" tone="muted">Week {idx + 1} of {monthName(month)}</Txt>
          <Txt size={28} weight="bold" style={styles.title}>{rangeLabel(week.from, week.to)}</Txt>
        </View>
        <View style={styles.nav}>
          <CircleButton icon="chevron.left" label="Previous week" onPress={() => go(prev)} />
          <CircleButton icon="chevron.right" label="Next week" disabled={next.from > today} onPress={() => go(next)} />
        </View>
      </View>

      <SummaryCard s={s} categories={categories}>
        <View style={[styles.chart, { borderTopColor: c.summaryTrack }]} accessibilityLabel="Everyday spending by day">
          {perDay.map(({ d, amount }) => (
            <View key={d} style={styles.col}>
              <Txt size={11} style={{ color: c.summaryMuted }}>{amount ? money(amount, { whole: true }) : ''}</Txt>
              <View
                style={{
                  width: '100%',
                  height: amount ? Math.max(4, (amount / top) * 64) : 3,
                  borderRadius: 4,
                  backgroundColor: amount === top && amount > 0 ? '#5FD3BF' : amount ? '#3C8A7E' : c.summaryTrack,
                }}
              />
              <Txt size={11} weight="medium" style={{ color: d === today ? '#FFFFFF' : c.summaryMuted }}>{weekdayLabel(d)}</Txt>
            </View>
          ))}
        </View>
      </SummaryCard>

      <Heading right={<Txt size={13} tone="muted">{dayList.length} of {daysInMonth(month)} days of each budget</Txt>}>By category</Heading>
      <Card>
        {everyday.length === 0 && <Txt tone="muted" style={{ padding: Space.lg }}>No everyday budgets set yet.</Txt>}
        {everyday.map(({ cat, row }, i) => (
          <View key={cat.id}>
            {i > 0 && <Divider />}
            <CategoryRow cat={cat} row={row} onPress={() => router.push({ pathname: '/category/[id]', params: { id: cat.id, month, from: week.from, to: week.to } })} />
          </View>
        ))}
      </Card>

      <Heading right={<Num size={15}>{money(s.bills_out)}</Num>}>Bills this week</Heading>
      <Card>
        {bills.length === 0 ? (
          <Txt tone="muted" style={{ padding: Space.lg }}>No bills or subscriptions went out this week.</Txt>
        ) : (
          bills.map((t, i) => (
            <View key={t.id}>
              {i > 0 && <Divider />}
              <TxnRow t={t} cat={lookups.category(t.category_id)} bank={lookups.bank(t.account_id)} />
            </View>
          ))
        )}
      </Card>
      <Txt size={13} tone="muted" style={styles.note}>
        Bills, subscriptions and payments you’ve spread count against {monthName(month)}’s budgets, so rent never makes one week look over.
      </Txt>

      <Heading right={<Txt size={13} tone="muted">{inWeek.length} this week</Txt>}>Transactions</Heading>
      {inWeek.length === 0 && <Txt tone="muted">Nothing yet this week.</Txt>}
      {visible.map((g) => (
        <View key={g.day} style={{ marginBottom: Space.md }}>
          <Txt size={12} weight="semibold" tone="muted" style={{ marginBottom: 6, paddingHorizontal: 2 }}>{dayLabel(g.day)}</Txt>
          <Card>
            {g.items.map((t, i) => (
              <View key={t.id}>
                {i > 0 && <Divider />}
                <TxnRow t={t} cat={lookups.category(t.category_id)} bank={lookups.bank(t.account_id)} showDate={false} />
              </View>
            ))}
          </Card>
        </View>
      ))}
      {!showAll && groups.length > 2 && (
        <Button title={`Show all ${inWeek.length} transactions`} kind="secondary" onPress={() => setShowAll(true)} />
      )}
    </ScrollView>
  );
}

function groupByDay(txns: Transaction[]) {
  const map = new Map<string, Transaction[]>();
  for (const t of [...txns].sort((a, b) => b.booking_date.localeCompare(a.booking_date))) {
    const list = map.get(t.booking_date) ?? [];
    list.push(t);
    map.set(t.booking_date, list);
  }
  return [...map].map(([day, items]) => ({ day, items }));
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.md, marginBottom: Space.lg },
  title: { fontFamily: Fonts.numBold, letterSpacing: -0.5 },
  nav: { flexDirection: 'row', gap: Space.sm },
  chart: { flexDirection: 'row', gap: 8, height: 118, alignItems: 'flex-end', borderTopWidth: 1, paddingTop: 12 },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 5, height: '100%' },
  note: { marginTop: Space.sm, paddingHorizontal: 4, lineHeight: 19 },
});
