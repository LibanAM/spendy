import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { periodFlow, spreadOver } from '@shared/budget';
import { monthEnd, monthStart, todayLondon } from '@shared/week';

import { TxnRow, useTxnLookups } from '@/components/txn-row';
import { Card, Divider, Num, Txt } from '@/components/ui';
import { Fonts, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { money, monthLabel } from '@/lib/money';
import { usePullToSync } from '@/hooks/use-pull-to-sync';
import { useStore } from '@/lib/store';

/** Every payment in, or every payment out, for one month: the list behind the two boxes on the month card. */
export default function MoneyFlow() {
  const c = useColours();
  const params = useLocalSearchParams<{ kind: string; month?: string }>();
  const kind = params.kind === 'in' ? 'in' : 'out';
  const start = monthStart(params.month ?? todayLondon());
  const { transactions } = useStore();
  const pullToSync = usePullToSync();
  const lookups = useTxnLookups();

  const [order, setOrder] = useState<'newest' | 'largest'>('newest');

  const flow = useMemo(() => periodFlow(transactions, start, monthEnd(start), kind), [transactions, start, kind]);
  const rows = useMemo(
    () => (order === 'largest' ? [...flow].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount) || b.booking_date.localeCompare(a.booking_date)) : flow),
    [flow, order],
  );
  const total = rows.reduce((a, t) => a + Math.abs(t.amount), 0);
  const spread = rows.reduce((a, t) => a + (spreadOver(t) ? -t.amount : 0), 0);

  return (
    <ScrollView refreshControl={pullToSync} style={{ backgroundColor: c.ground }} contentContainerStyle={{ padding: Space.lg, paddingBottom: 80 }}>
      <Stack.Screen options={{ title: '' }} />
      <View style={styles.header}>
        <Txt size={13} weight="medium" tone="muted">{monthLabel(start)}</Txt>
        <Txt size={28} weight="bold" style={styles.title}>{kind === 'in' ? 'Money in' : 'Money out'}</Txt>
      </View>

      <Card style={styles.total}>
        <Num size={34} style={{ letterSpacing: -1, color: kind === 'in' ? c.accent : c.text }}>
          {kind === 'in' ? '+' : ''}{money(total)}
        </Num>
        <Txt size={13} tone="muted">
          {rows.length === 1 ? '1 payment' : `${rows.length} payments`}
          {kind === 'out' ? ' · transfers between your own accounts are left out' : ''}
        </Txt>
        {spread > 0 && (
          <Txt size={13} tone="muted">Includes {money(spread)} you’ve spread across months. Spent counts only this month’s share of it.</Txt>
        )}
      </Card>

      <View accessibilityRole="tablist" style={[styles.switch, { backgroundColor: c.surface, borderColor: c.border }]}>
        {(['newest', 'largest'] as const).map((o) => {
          const on = order === o;
          return (
            <Pressable
              key={o}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.option, on && { backgroundColor: c.surfaceMuted }]}
              onPress={() => setOrder(o)}>
              <Txt size={14} weight={on ? 'semibold' : 'medium'} tone={on ? 'default' : 'muted'}>{o === 'newest' ? 'Newest' : 'Largest'}</Txt>
            </Pressable>
          );
        })}
      </View>

      <Card style={{ marginTop: Space.md }}>
        {rows.length === 0 && <Txt tone="muted" style={{ padding: Space.lg }}>Nothing {kind === 'in' ? 'came in' : 'went out'} this month.</Txt>}
        {rows.map((t, i) => (
          <View key={t.id}>
            {i > 0 && <Divider />}
            <TxnRow t={t} cat={lookups.category(t.category_id)} bank={lookups.bank(t.account_id)} />
          </View>
        ))}
      </Card>
      <Txt size={12} tone="faint" style={{ marginTop: Space.md, paddingHorizontal: 4 }}>Tap a payment to see it or move it to another category.</Txt>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { gap: 2, marginBottom: Space.lg },
  title: { fontFamily: Fonts.numBold, letterSpacing: -0.5 },
  total: { padding: Space.lg, gap: 4 },
  switch: { flexDirection: 'row', marginTop: Space.md, borderWidth: 1, borderRadius: 12, padding: 3, gap: 3 },
  option: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
});
