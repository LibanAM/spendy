import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { countedIn, round2, spreadOver, summariseWeek, type Counted } from '@shared/budget';
import { shareAmounts, shareDate } from '@shared/spread';
import { daysBetween, inRange, monthEnd, monthStart, todayLondon, weeksOfMonth } from '@shared/week';

import { DONE_BAR, KeyboardDoneBar } from '@/components/keyboard-done';
import { TxnRow, useTxnLookups } from '@/components/txn-row';
import { Bar, Button, Card, Divider, EmojiBadge, Heading, Num, Txt } from '@/components/ui';
import { WeeksGap } from '@/components/weeks-gap';
import { Fonts, Space, statusColour } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useCategoryTrend, useMonthSummary, useThisMonthStart } from '@/hooks/use-period';
import { days, money, monthLabel, monthName, monthShortLabel, parseMoney, rangeLabel } from '@/lib/money';
import { useStore } from '@/lib/store';
import type { Transaction } from '@/lib/types';

export default function CategoryDetail() {
  const c = useColours();
  const params = useLocalSearchParams<{ id: string; month?: string; week?: string; from?: string; to?: string }>();
  const id = params.id;
  const thisMonth = useThisMonthStart();
  const start = monthStart(params.month ?? params.week ?? thisMonth);
  const { categories, transactions, settings, setBudget } = useStore();
  const cat = categories.find((x) => x.id === id);
  const s = useMonthSummary(start);
  // Opened from a week: the top card and the transactions cover just that week.
  const { from, to } = params;
  const range = from && to ? { from, to } : null;
  const weekRow = useMemo(
    () => (from && to ? summariseWeek(from, to, transactions, categories, settings.warn_at).categories.find((r) => r.category_id === id) : undefined),
    [from, to, transactions, categories, settings.warn_at, id],
  );
  const monthRow = s.categories.find((r) => r.category_id === id);
  const row = range ? weekRow : monthRow;
  const trend = useCategoryTrend(id, start);
  const lookups = useTxnLookups();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [showAll, setShowAll] = useState(false);

  const weeks = useMemo(
    () => weeksOfMonth(start).map((w) => {
      const r = summariseWeek(w.from, w.to, transactions, categories, settings.warn_at).categories.find((x) => x.category_id === id);
      return { ...w, spent: r?.spent ?? 0, share: r?.budget ?? null };
    }),
    [start, transactions, categories, settings.warn_at, id],
  );

  if (!cat || !row || !monthRow) return <Txt style={{ padding: Space.xl }}>Category not found.</Txt>;

  const today = todayLondon();
  const isCurrent = start === thisMonth;
  const daysLeft = isCurrent && !range ? daysBetween(today, monthEnd(start)) + 1 : null;
  // A week counts a spread payment's monthly share. The month it was paid counts all of it.
  const landed: Counted<Transaction>[] = range
    ? countedIn(transactions, range.from, range.to)
    : transactions.filter((t) => inRange(t.booking_date, start, monthEnd(start)));
  const counted = landed.filter((t) => row.txn_ids.includes(t.id)).sort((a, b) => b.booking_date.localeCompare(a.booking_date));
  const txns = counted.filter((t) => !t.share || t.share.n === 1);
  const earlier = counted.filter((t) => t.share && t.share.n > 1); // shares of payments made in earlier months
  const spread = range ? [] : txns.filter((t) => spreadOver(t) > 0);
  const gap = round2(weeks.reduce((a, w) => a + w.spent, 0) - monthRow.spent);
  const shownTxns = showAll ? txns : txns.slice(0, 5);
  const colour = statusColour(c, row.status, cat.color);
  const left = row.budget != null ? row.budget - row.spent : null;

  const weekTop = Math.max(...weeks.map((w) => Math.max(w.spent, w.share ?? 0)), 1) * 1.12;
  const monthTop = Math.max(...trend.map((t) => t.spent), cat.monthly_budget ?? 0, 1) * 1.08;
  const overMonths = cat.monthly_budget ? trend.filter((t) => t.spent > cat.monthly_budget!).length : 0;

  const save = async () => {
    setEditing(false);
    await setBudget(cat.id, draft.trim() === '' ? null : parseMoney(draft));
  };

  return (
    <ScrollView style={{ backgroundColor: c.ground }} contentContainerStyle={{ padding: Space.lg, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen
        options={{
          title: '',
          headerBackTitle: 'Back',
          headerBackButtonDisplayMode: 'default',
          headerRight: () => (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push({ pathname: '/edit-category/[id]', params: { id: cat.id } })}>
              <Txt weight="medium" tone="accent">Edit</Txt>
            </Pressable>
          ),
        }}
      />
      <View style={styles.titleRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change icon, name or colour" onPress={() => router.push({ pathname: '/edit-category/[id]', params: { id: cat.id } })}>
          <EmojiBadge emoji={cat.emoji} colour={cat.color} size={48} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Txt size={28} weight="bold" style={styles.title} numberOfLines={1}>{cat.name}</Txt>
          <Txt size={13} tone="muted">{range ? rangeLabel(range.from, range.to) : monthLabel(start)}</Txt>
        </View>
      </View>

      <Card style={styles.card}>
        <View style={styles.between}>
          <Num size={34} style={{ letterSpacing: -1, color: row.status === 'over' ? c.over : c.text }}>{money(row.spent)}</Num>
          <Txt size={14} tone="muted">{row.budget != null ? `of ${money(row.budget)} ${range ? 'this week' : 'a month'}` : range ? 'No weekly share' : 'No monthly budget'}</Txt>
        </View>
        {row.budget != null && (
          <>
            <Bar ratio={row.ratio ?? 0} colour={colour} height={10} />
            <View style={styles.between}>
              <Txt size={13} weight="semibold" tone={left! < 0 ? 'over' : row.status === 'warning' ? 'warning' : 'accent'}>
                {left! < 0 ? `${money(-left!)} over` : `${money(left!)} left`}
                {daysLeft ? ` · ${days(daysLeft)} to go` : ''}
              </Txt>
              <Txt size={13} tone="muted">{Math.round((row.ratio ?? 0) * 100)}% used</Txt>
            </View>
          </>
        )}
        {cat.spread_monthly && (
          <Txt size={12} tone="faint">A monthly bill: it counts against the month, and weeks list it without a weekly budget.</Txt>
        )}
      </Card>

      {spread.map((t) => (
        <Card key={t.id} style={[styles.card, { marginTop: Space.md, gap: Space.xs }]}>
          <Txt size={14} weight="semibold">Includes all {money(-t.amount)} of {t.merchant}</Txt>
          <Txt size={13} tone="muted">
            It counts in full in the month you paid it. Weeks show {money(shareAmounts(-t.amount, spreadOver(t)).rest)} a month of it, until {monthLabel(shareDate(t.booking_date, spreadOver(t)))}.
          </Txt>
        </Card>
      ))}

      <Card style={[styles.card, { marginTop: Space.md }]}>
        {editing ? (
          <View style={styles.editRow}>
            <Txt size={22} weight="semibold">£</Txt>
            <TextInput
              autoFocus
              value={draft}
              onChangeText={setDraft}
              keyboardType="decimal-pad"
              inputAccessoryViewID={DONE_BAR}
              placeholder="No budget"
              placeholderTextColor={c.textFaint}
              style={[styles.input, { color: c.text, borderColor: c.border }]}
              onBlur={save}
              onSubmitEditing={save}
              returnKeyType="done"
              accessibilityLabel={`${cat.name} monthly budget`}
            />
            <Pressable onPress={save} hitSlop={8} accessibilityRole="button">
              <Txt tone="accent" weight="semibold">Save</Txt>
            </Pressable>
          </View>
        ) : (
          <Pressable
            style={styles.editRow}
            accessibilityRole="button"
            onPress={() => {
              setDraft(cat.monthly_budget != null ? String(cat.monthly_budget) : '');
              setEditing(true);
            }}>
            <Txt weight="medium" style={{ flex: 1 }}>Monthly budget</Txt>
            <Num size={16}>{cat.monthly_budget != null ? money(cat.monthly_budget) : 'Not set'}</Num>
            <Txt tone="accent" weight="semibold">  Edit</Txt>
          </Pressable>
        )}
      </Card>

      <Card style={[styles.card, { marginTop: Space.md }]}>
        <View style={styles.between}>
          <Txt size={14} weight="semibold">Week by week</Txt>
          {!cat.spread_monthly && cat.monthly_budget != null && <Txt size={12} tone="muted">Line: that week’s share</Txt>}
        </View>
        <View style={styles.weekChart}>
          {weeks.map((w) => {
            const future = w.from > today;
            return (
              <Pressable
                key={w.from}
                style={styles.weekCol}
                accessibilityRole="button"
                accessibilityLabel={`${w.from.slice(8).replace(/^0/, '')} to ${w.to.slice(8).replace(/^0/, '')}: ${money(w.spent)}`}
                onPress={() => router.push({ pathname: '/week/[from]', params: { from: w.from, to: w.to } })}>
                <Txt size={11} tone="muted">{w.spent ? money(w.spent, { whole: true }) : ''}</Txt>
                <View style={styles.weekBox}>
                  <View style={{ width: '100%', height: Math.max(3, (w.spent / weekTop) * 72), borderRadius: 4, backgroundColor: future || !w.spent ? c.track : w.share != null && w.spent > w.share ? c.overBar : cat.color }} />
                  {w.share != null && <View style={[styles.shareLine, { bottom: (w.share / weekTop) * 72, backgroundColor: c.textMuted }]} />}
                </View>
                <Txt size={11} weight="medium" tone="muted">{`${Number(w.from.slice(8))}–${Number(w.to.slice(8))}`}</Txt>
              </Pressable>
            );
          })}
        </View>
        {cat.spread_monthly ? (
          <WeeksGap gap={gap} />
        ) : gap !== 0 && (
          <Txt size={13} tone="muted">Spread payments are listed with each week’s bills, so they aren’t in these bars.</Txt>
        )}
      </Card>

      <Card style={[styles.card, { marginTop: Space.md }]}>
        <View style={styles.between}>
          <Txt size={14} weight="semibold">Last 6 months</Txt>
          {cat.monthly_budget != null && <Txt size={12} tone="muted">Line: {money(cat.monthly_budget, { whole: true })} budget</Txt>}
        </View>
        <View style={styles.monthChart}>
          {cat.monthly_budget != null && (
            <View style={[styles.budgetLine, { bottom: 22 + (cat.monthly_budget / monthTop) * 96, borderColor: c.textMuted }]} />
          )}
          {trend.map((t) => {
            const now = t.month === start;
            const over = cat.monthly_budget != null && t.spent > cat.monthly_budget;
            return (
              <View key={t.month} style={styles.monthCol}>
                <Txt size={11} tone="muted" style={{ backgroundColor: c.surface, paddingHorizontal: 2, position: 'relative', zIndex: 1 }}>{t.spent ? money(t.spent, { whole: true }) : ''}</Txt>
                <View style={{ width: '100%', height: Math.max(3, (t.spent / monthTop) * 96), borderRadius: 4, backgroundColor: over ? c.overBar : cat.color, opacity: now ? 1 : 0.55 }} />
                <Txt size={11} weight={now ? 'semibold' : 'medium'} tone={now ? 'default' : 'muted'} style={{ height: 18 }}>{monthShortLabel(t.month)}</Txt>
              </View>
            );
          })}
        </View>
        {cat.monthly_budget != null && (
          <Txt size={13} tone="muted">
            {overMonths === 0 ? `Under budget every month since ${monthName(trend[0].month)}.` : `Over budget in ${overMonths} of the last 6 months.`}
          </Txt>
        )}
      </Card>

      {earlier.length > 0 && (
        <>
          <Heading right={<Txt size={13} tone="muted">{earlier.length === 1 ? '1 payment' : `${earlier.length} payments`}</Txt>}>Spread from earlier</Heading>
          <Card>
            {earlier.map((t, i) => (
              <View key={t.id}>
                {i > 0 && <Divider />}
                <TxnRow t={t} cat={lookups.category(t.category_id)} bank={lookups.bank(t.account_id)} />
              </View>
            ))}
          </Card>
        </>
      )}

      <Heading right={<Txt size={13} tone="muted">{txns.length} {range ? 'this week' : 'this month'}</Txt>}>Transactions</Heading>
      <Card>
        {txns.length === 0 ? (
          <Txt tone="muted" style={{ padding: Space.lg }}>{range ? 'Nothing spent here this week.' : 'Nothing spent here this month.'}</Txt>
        ) : (
          shownTxns.map((t, i) => (
            <View key={t.id}>
              {i > 0 && <Divider />}
              <TxnRow t={t} cat={lookups.category(t.category_id)} bank={lookups.bank(t.account_id)} />
            </View>
          ))
        )}
      </Card>
      {!showAll && txns.length > 5 && <Button title={`Show all ${txns.length}`} kind="secondary" style={{ marginTop: Space.md }} onPress={() => setShowAll(true)} />}
      <Txt tone="faint" size={12} style={{ marginTop: Space.sm, paddingHorizontal: 4 }}>
        Tap a transaction to move it to another category.
      </Txt>
      <KeyboardDoneBar />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md, marginBottom: Space.lg },
  title: { fontFamily: Fonts.numBold, letterSpacing: -0.5 },
  card: { padding: 18, gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: Space.sm },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: 44 },
  input: { flex: 1, fontFamily: Fonts.numMedium, fontSize: 22, borderBottomWidth: 1, paddingVertical: 4 },
  weekChart: { flexDirection: 'row', gap: 14, height: 118, alignItems: 'flex-end' },
  weekCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6, height: '100%' },
  weekBox: { width: '100%', height: 72, justifyContent: 'flex-end' },
  shareLine: { position: 'absolute', left: -3, right: -3, height: 2, opacity: 0.7 },
  monthChart: { flexDirection: 'row', gap: 12, height: 140, alignItems: 'flex-end' },
  monthCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, height: '100%' },
  budgetLine: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: 2, borderStyle: 'dashed' },
});
