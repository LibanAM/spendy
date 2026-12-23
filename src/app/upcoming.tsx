import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addMonths, monthStart, todayLondon, weeksOfMonth } from '@shared/week';

import { useTxnLookups } from '@/components/txn-row';
import { UpcomingRow } from '@/components/upcoming-row';
import { Bar, Card, Divider, EmojiBadge, Num, PressableScale, Txt } from '@/components/ui';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useUpcoming } from '@/hooks/use-upcoming';
import { dayLabel, money, monthName, rangeLabel } from '@/lib/money';
import { usePullToSync } from '@/hooks/use-pull-to-sync';
import { useStore } from '@/lib/store';

/** Payments that repeat: what is still due this month, or expected next month. */
export default function UpcomingScreen() {
  const c = useColours();
  const insets = useSafeAreaInsets();
  const lookups = useTxnLookups();
  const { categories } = useStore();
  const pullToSync = usePullToSync();
  const today = todayLondon();
  const thisMonth = monthStart(today);
  const [start, setStart] = useState(thisMonth);
  const [paidOpen, setPaidOpen] = useState(false);
  const current = start === thisMonth;
  const f = useUpcoming(start);
  const open = (key: string) => router.push({ pathname: '/recurring/[key]', params: { key } });
  const weeks = weeksOfMonth(start)
    .map((w) => ({ ...w, items: f.upcoming.filter((u) => u.date >= w.from && u.date <= w.to) }))
    .filter((w) => w.items.length > 0);
  const name = monthName(start);

  return (
    <ScrollView
      refreshControl={pullToSync}
      style={{ backgroundColor: c.ground }}
      contentContainerStyle={{ paddingHorizontal: Space.lg, paddingBottom: insets.bottom + 60 }}>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt size={28} weight="bold" style={styles.title}>Upcoming</Txt>
          <Txt size={13} tone="muted">Payments that repeat, worked out from your bank history</Txt>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Add a payment" hitSlop={8} onPress={() => router.push('/add-payment')} style={styles.add}>
          <Txt weight="medium" tone="accent">+ Add</Txt>
        </Pressable>
      </View>

      <View accessibilityRole="tablist" style={[styles.switch, { backgroundColor: c.surface, borderColor: c.border }]}>
        {[{ label: 'This month', month: thisMonth }, { label: 'Next month', month: addMonths(thisMonth, 1) }].map((o) => {
          const on = start === o.month;
          return (
            <Pressable
              key={o.label}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.option, on && { backgroundColor: c.accent }]}
              onPress={() => setStart(o.month)}>
              <Txt size={14} weight={on ? 'semibold' : 'medium'} style={{ color: on ? c.ground : c.text }}>{o.label}</Txt>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.summary, { backgroundColor: c.summary }]}>
        <Txt size={13} style={{ color: c.summaryMuted }}>{current ? `Still to come in ${name}` : `Expected in ${name}`}</Txt>
        <Num size={40} tone="inverse" style={{ letterSpacing: -1 }}>{money(f.totals.total)}</Num>
        <Txt size={13} style={{ color: c.summaryMuted }}>{f.upcoming.length === 1 ? '1 payment' : `${f.upcoming.length} payments`}</Txt>
        <View style={[styles.split, { borderTopColor: c.summaryTrack }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size={12} style={{ color: c.summaryMuted }}>Bills & subscriptions</Txt>
            <Num size={16} tone="inverse">{money(f.totals.spending)}</Num>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size={12} style={{ color: c.summaryMuted }}>Savings & investments</Txt>
            <Num size={16} tone="inverse">{money(f.totals.set_aside)}</Num>
          </View>
        </View>
      </View>

      {weeks.length === 0 && <Txt tone="muted" style={{ marginTop: Space.lg, paddingHorizontal: 4 }}>Nothing else is due in {name}.</Txt>}
      {weeks.map((w) => (
        <View key={w.from}>
          <Txt tone="muted" weight="semibold" size={13} style={styles.groupTitle}>
            {today >= w.from && today <= w.to ? 'This week · ' : ''}{rangeLabel(w.from, w.to)}
          </Txt>
          <Card>
            {w.items.map((u, i) => (
              <View key={`${u.key}${u.date}`}>
                {i > 0 && <Divider />}
                <UpcomingRow u={u} cat={lookups.category(u.category_id)} onPress={() => open(u.key)} />
              </View>
            ))}
          </Card>
        </View>
      ))}

      {f.byCategory.length > 0 && (
        <>
          <Txt tone="muted" weight="semibold" size={13} style={styles.groupTitle}>Against your budgets</Txt>
          <Card style={{ paddingHorizontal: Space.lg }}>
            {f.byCategory.map((x, i) => {
              const cat = categories.find((k) => k.id === x.category_id)!;
              const willBeOver = x.over > 0;
              return (
                <View key={x.category_id} style={[styles.budgetRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
                  <View style={styles.budgetTop}>
                    <Txt weight="semibold" style={{ flex: 1 }}>{cat.emoji} {cat.name}</Txt>
                    <Num size={14}>{money(x.forecast)}</Num>
                    <Num size={14} bold={false} tone="faint"> / {money(x.budget, { whole: true })}</Num>
                  </View>
                  <Bar
                    ratio={x.spent / x.budget}
                    colour={cat.color}
                    more={willBeOver ? { ratio: 1, colour: c.overBar } : { ratio: x.due / x.budget, colour: cat.color, opacity: 0.5 }}
                  />
                  <Txt size={12} weight="medium" tone={willBeOver ? 'over' : 'muted'}>
                    {willBeOver ? `${money(x.over)} over by the end of the month` : `${money(x.budget - x.forecast)} to spare by the end of the month`}
                    {!current && x.spent > 0 ? ` · includes ${money(x.spent)} you’ve spread` : ''}
                  </Txt>
                </View>
              );
            })}
          </Card>
        </>
      )}

      {current && f.paid.list.length > 0 && (
        <>
          <PressableScale
            accessibilityRole="button"
            accessibilityState={{ expanded: paidOpen }}
            onPress={() => setPaidOpen((o) => !o)}
            style={[styles.paid, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <Txt weight="semibold">Paid so far</Txt>
              <Txt size={12} tone="muted">{f.paid.list.length === 1 ? '1 payment' : `${f.paid.list.length} payments`} · {money(f.paid.total)}</Txt>
            </View>
            <Txt tone="muted">{paidOpen ? '⌃' : '⌄'}</Txt>
          </PressableScale>
          {paidOpen && (
            <Card style={{ marginTop: Space.sm }}>
              {f.paid.list.map((p, i) => {
                const cat = lookups.category(p.category_id);
                return (
                  <View key={p.id}>
                    {i > 0 && <Divider />}
                    <View style={styles.paidRow}>
                      <EmojiBadge emoji={cat.emoji} colour={cat.color} size={32} />
                      <View style={{ flex: 1 }}>
                        <Txt weight="medium" numberOfLines={1}>{p.name}</Txt>
                        <Txt size={12} tone="faint">{dayLabel(p.date)} · {cat.name}</Txt>
                      </View>
                      <Num size={15} bold={false}>{money(p.amount)}</Num>
                    </View>
                  </View>
                );
              })}
            </Card>
          )}
        </>
      )}

      <Txt size={12} tone="faint" style={{ marginTop: Space.lg, paddingHorizontal: 4, lineHeight: 18 }}>
        Savings and investments are not spending, so they never count against a budget. They show here so you can see money leaving your account. Everyday spending like groceries is not forecast.
      </Txt>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.md, marginBottom: Space.lg },
  title: { fontFamily: Fonts.numBold, letterSpacing: -0.5 },
  add: { minHeight: 44, justifyContent: 'center' },
  switch: { flexDirection: 'row', borderWidth: 1, borderRadius: 13, padding: 3, gap: 4 },
  option: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  summary: { marginTop: Space.lg, borderRadius: Radius.lg, padding: 18, gap: 10 },
  split: { flexDirection: 'row', gap: 10, borderTopWidth: 1, paddingTop: 10, marginTop: 2 },
  groupTitle: { marginTop: Space.xl, marginBottom: Space.sm, paddingHorizontal: 2, letterSpacing: 0.2 },
  budgetRow: { gap: 6, paddingVertical: Space.md },
  budgetTop: { flexDirection: 'row', alignItems: 'baseline' },
  paid: { flexDirection: 'row', alignItems: 'center', gap: Space.md, marginTop: Space.xl, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, paddingHorizontal: Space.lg, minHeight: 56 },
  paidRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: 10 },
});
