import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { upcomingPayments, type AmountMode, type RecurringItem, type RecurringSetting } from '@shared/recurring';
import { addMonths, todayLondon } from '@shared/week';

import { useTxnLookups } from '@/components/txn-row';
import { Button, Card, EmojiBadge, Num, Txt } from '@/components/ui';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useRecurringItems } from '@/hooks/use-upcoming';
import { dayLabel, money, monthShortLabel, ordinal } from '@/lib/money';
import { useStore } from '@/lib/store';

const GOOD = '#8FE3D3';
const REPEATS = { weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly', once: 'Once' } as const;
const MODES: { mode: AmountMode; label: string }[] = [
  { mode: 'average', label: 'Average of last 3' },
  { mode: 'last', label: 'Last payment' },
];

/** What is saved about an item: only what you changed matters for a spotted payment; a hand-added one keeps everything. */
function settingOf(item: RecurringItem, patch: Partial<RecurringSetting>): RecurringSetting {
  return {
    key: item.key,
    name: item.manual ? item.name : null,
    category_id: item.manual ? item.category_id : null,
    cadence: item.cadence,
    amount: item.manual ? item.amount : null,
    next_date: item.manual ? item.anchor : null,
    enabled: item.enabled,
    amount_mode: item.amount_mode,
    manual: item.manual,
    ...patch,
  };
}

function Line() {
  const c = useColours();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }} />;
}

/** One repeating payment: what we know about it, and how it is forecast. */
export default function RecurringDetail() {
  const c = useColours();
  const { key } = useLocalSearchParams<{ key: string }>();
  const { saveRecurring, removeRecurring } = useStore();
  const lookups = useTxnLookups();
  const item = useRecurringItems().find((i) => i.key === key);
  if (!item) return <Txt style={{ padding: Space.xl }}>Payment not found.</Txt>;

  const cat = lookups.category(item.category_id);
  const today = todayLondon();
  const next = upcomingPayments([{ ...item, enabled: true }], today, addMonths(today, 14), today)[0];
  const past = item.history.slice(0, 6).reverse();
  const tallest = Math.max(...past.map((h) => h.amount), 1);
  const modeText = item.amount_mode === 'last' ? 'the last payment' : item.amount_mode === 'fixed' ? 'the amount you set' : 'the average of the last 3 payments';
  const rhythm = `Paid ${REPEATS[item.cadence].toLowerCase()}${item.cadence === 'monthly' ? `, around the ${ordinal(item.day)}` : ''}.`;
  const save = (patch: Partial<RecurringSetting>) => saveRecurring(settingOf(item, patch));

  return (
    <ScrollView style={{ backgroundColor: c.ground }} contentContainerStyle={{ padding: Space.lg, paddingBottom: 80, gap: Space.lg }}>
      <Stack.Screen options={{ title: '' }} />
      <View style={styles.head}>
        <EmojiBadge emoji={cat.emoji} colour={cat.color} size={44} />
        <View style={{ flex: 1 }}>
          <Txt size={26} weight="bold" style={styles.title} numberOfLines={2}>{item.name}</Txt>
          <Txt size={13} tone="muted">{cat.name}{item.manual ? ' · added by you' : ''}</Txt>
        </View>
      </View>

      <View style={[styles.next, { backgroundColor: c.summary }]}>
        <Txt size={13} style={{ color: c.summaryMuted }}>Next payment</Txt>
        {next ? (
          <View style={styles.nextTop}>
            <Num size={32} tone="inverse" style={{ letterSpacing: -1, flexShrink: 1 }}>{(next.approx ? 'About ' : '') + money(next.amount)}</Num>
            <Txt size={14} weight="medium" style={{ color: GOOD }}>{dayLabel(next.date)}</Txt>
          </View>
        ) : (
          <Txt size={18} weight="semibold" tone="inverse">{item.enabled ? 'Nothing due soon' : 'Switched off'}</Txt>
        )}
        <Txt size={13} style={{ color: c.summaryMuted }}>
          {rhythm}
          {item.varies ? ` The amount varies between ${money(item.min)} and ${money(item.max)}, so the forecast uses ${modeText}.` : ''}
          {item.enabled ? '' : ' It is left out of your forecast.'}
        </Txt>
      </View>

      {past.length > 0 && (
        <Card style={{ padding: Space.lg, gap: 10 }}>
          <Txt weight="semibold" size={14}>Last {past.length === 1 ? 'payment' : `${past.length} payments`}</Txt>
          <View style={styles.bars}>
            {past.map((h) => (
              <View key={h.id} style={styles.bar}>
                <Txt size={11} tone="muted">{money(h.amount, { whole: true })}</Txt>
                <View style={{ width: '100%', height: Math.max(4, (h.amount / tallest) * 72), borderRadius: 4, backgroundColor: cat.color, opacity: h === past[past.length - 1] ? 1 : 0.55 }} />
                <Txt size={11} weight="medium">{monthShortLabel(h.date)}</Txt>
              </View>
            ))}
          </View>
        </Card>
      )}

      {item.history.length > 0 && (
        <View>
          <Txt tone="muted" weight="semibold" size={13} style={styles.groupTitle}>Payments</Txt>
          <Card>
            {item.history.slice(0, 4).map((h, i) => (
              <View key={h.id}>
                {i > 0 && <Line />}
                <View style={styles.pay}>
                  <Txt>{dayLabel(h.date)}</Txt>
                  <Num size={15}>{money(h.amount)}</Num>
                </View>
              </View>
            ))}
          </Card>
        </View>
      )}

      <View>
        <Txt tone="muted" weight="semibold" size={13} style={styles.groupTitle}>Forecast</Txt>
        <Card>
          <View style={styles.setting}>
            <Txt weight="medium" style={{ flex: 1 }}>Include in forecast</Txt>
            <Switch value={item.enabled} onValueChange={(v) => save({ enabled: v })} trackColor={{ true: c.accent }} accessibilityLabel="Include in forecast" />
          </View>
          {!item.manual && (
            <>
              <Line />
              <View style={{ padding: Space.lg, gap: Space.sm }}>
                <Txt weight="medium">Amount</Txt>
                <View style={styles.chips}>
                  {MODES.map((m) => {
                    const on = item.amount_mode === m.mode;
                    return (
                      <Pressable
                        key={m.mode}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => save({ amount_mode: m.mode })}
                        style={[styles.chip, { backgroundColor: on ? c.accent : c.surfaceMuted }]}>
                        <Txt size={14} weight={on ? 'semibold' : 'medium'} style={{ color: on ? c.ground : c.text }}>{m.label}</Txt>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </>
          )}
          <Line />
          <View style={styles.setting}>
            <Txt weight="medium" style={{ flex: 1 }}>Repeats</Txt>
            <Txt tone="muted">{REPEATS[item.cadence]}</Txt>
          </View>
        </Card>
      </View>

      {item.manual ? (
        <Button title="Delete this payment" kind="danger" onPress={async () => { await removeRecurring(item.key); router.back(); }} />
      ) : (
        <Button title="This isn't a repeating payment" kind="secondary" onPress={async () => { await save({ enabled: false }); router.back(); }} />
      )}
      <Txt size={12} tone="faint" style={{ paddingHorizontal: 4, lineHeight: 18 }}>
        {item.manual
          ? 'When this shows up in your bank feed, it is matched and ticked off for you.'
          : `We spotted this from ${item.history.length} payments, a month apart, on or near the ${ordinal(item.day)}. If you say it isn't repeating, we stop forecasting it and remember that.`}
      </Txt>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  title: { fontFamily: Fonts.numBold, letterSpacing: -0.5 },
  next: { borderRadius: Radius.lg, padding: 18, gap: 8 },
  nextTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  bars: { flexDirection: 'row', height: 120, alignItems: 'flex-end', gap: 12 },
  bar: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  groupTitle: { marginBottom: Space.sm, paddingHorizontal: 2 },
  pay: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Space.lg, paddingVertical: Space.md },
  setting: { flexDirection: 'row', alignItems: 'center', gap: Space.md, minHeight: 52, paddingHorizontal: Space.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  chip: { minHeight: 40, borderRadius: 20, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
});
