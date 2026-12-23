import { useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { shareAmounts, shareDate, SPREAD_MAX, SPREAD_MIN } from '@shared/spread';
import { monthEnd, monthStart, todayLondon } from '@shared/week';

import { Fonts, Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { money, monthName, monthShortLabel } from '@/lib/money';
import { useStore } from '@/lib/store';
import type { Transaction } from '@/lib/types';

import { DONE_BAR, KeyboardDoneBar } from './keyboard-done';
import type { CategoryLabel } from './txn-row';
import { Card, Num, SectionTitle, Txt } from './ui';

const CHOICES = [3, 6, 12];
const monthYear = (d: string) => `${monthShortLabel(d)} ${d.slice(0, 4)}`;

/**
 * The Spread section of a payment: count a big one, like yearly insurance,
 * a share a month instead of all in the month it was paid.
 */
export function SpreadSection({ t, cat }: { t: Transaction; cat: CategoryLabel }) {
  const c = useColours();
  const { setSpread } = useStore();
  const over = t.spread_months ?? 0;
  const [custom, setCustom] = useState(over > 0 && !CHOICES.includes(over));
  const [text, setText] = useState('');

  // The sync replaces pending payments with the final version, so a choice made now would be lost.
  if (t.pending) {
    return (
      <>
        <SectionTitle>Spread</SectionTitle>
        <Txt size={13} tone="muted" style={{ paddingHorizontal: 2 }}>You can spread this across months once it has cleared.</Txt>
      </>
    );
  }

  const choose = (months: number | null) => {
    setCustom(false);
    setSpread(t.id, months);
  };
  const saveCustom = () => {
    const n = Math.round(Number(text));
    if (n > 0) setSpread(t.id, Math.min(SPREAD_MAX, Math.max(SPREAD_MIN, n)));
    setText('');
  };

  const { first, rest } = shareAmounts(-t.amount, over || 1);
  const paidIn = monthName(t.booking_date);
  const now = monthEnd(monthStart(todayLondon()));

  return (
    <>
      <SectionTitle>Spread</SectionTitle>
      <Card style={styles.card}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Txt weight="medium">Spread across months</Txt>
            <Txt size={12} tone="muted">For a big payment that covers a whole year, like insurance.</Txt>
          </View>
          <Switch value={over > 0} onValueChange={(on) => choose(on ? 12 : null)} trackColor={{ true: c.accent }} accessibilityLabel="Spread across months" />
        </View>

        {over > 0 && (
          <>
            <View style={{ gap: Space.sm }}>
              <Txt size={13} weight="semibold" tone="muted">Number of months</Txt>
              <View style={[styles.switch, { backgroundColor: c.ground }]}>
                {[...CHOICES.map((n) => ({ label: String(n), says: `${n} months`, on: !custom && over === n, press: () => choose(n) })), { label: 'Custom', says: 'Your own number of months', on: custom, press: () => setCustom(true) }].map((o) => (
                  <Pressable
                    key={o.label}
                    accessibilityRole="button"
                    accessibilityLabel={o.says}
                    accessibilityState={{ selected: o.on }}
                    onPress={o.press}
                    style={[styles.option, o.on && { backgroundColor: c.accent }]}>
                    <Txt size={14} weight={o.on ? 'semibold' : 'medium'} style={{ color: o.on ? c.ground : c.text }}>{o.label}</Txt>
                  </Pressable>
                ))}
              </View>
              {custom && (
                <View style={styles.row}>
                  <TextInput
                    value={text}
                    onChangeText={setText}
                    onBlur={saveCustom}
                    onSubmitEditing={saveCustom}
                    keyboardType="number-pad"
                    inputAccessoryViewID={DONE_BAR}
                    returnKeyType="done"
                    maxLength={2}
                    placeholder={String(over)}
                    placeholderTextColor={c.text}
                    accessibilityLabel="Number of months"
                    style={[styles.input, { color: c.text, borderColor: c.border }]}
                  />
                  <Txt size={13} tone="muted">months, up to {SPREAD_MAX}</Txt>
                  <KeyboardDoneBar />
                </View>
              )}
            </View>

            <View style={[styles.preview, { backgroundColor: c.ground }]}>
              <View>
                <Num size={24} style={{ letterSpacing: -0.5 }}>{money(rest)} a month</Num>
                <Txt size={12} tone="muted">{over} months{first === rest ? '' : `, with ${money(first)} in the first`}</Txt>
              </View>
              <View accessibilityElementsHidden style={[styles.strip, { gap: over > 12 ? 1 : 4 }]}>
                {Array.from({ length: over }, (_, i) => shareDate(t.booking_date, i + 1)).map((d) => (
                  <View key={d} style={styles.month}>
                    <View style={[styles.bar, { borderColor: cat.color, backgroundColor: d <= now ? cat.color : cat.color + '33' }]} />
                    {over <= 12 && <Txt size={11} tone="muted">{monthShortLabel(d)[0]}</Txt>}
                  </View>
                ))}
              </View>
              <View style={styles.between}>
                <Txt size={12} tone="muted">{monthYear(t.booking_date)} (paid)</Txt>
                <Txt size={12} tone="muted">{monthYear(shareDate(t.booking_date, over))}</Txt>
              </View>
            </View>
          </>
        )}
      </Card>
      {over > 0 && (
        <Txt size={12} tone="faint" style={{ marginTop: Space.sm, paddingHorizontal: 2 }}>
          {cat.name} counts {money(rest)} a month from {paidIn}, instead of {money(-t.amount)} all at once. Money out still shows the full {money(-t.amount)} on the day it left your account.
        </Txt>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: { padding: Space.lg, gap: Space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: Space.sm },
  switch: { flexDirection: 'row', borderRadius: 13, padding: 4, gap: 4 },
  option: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  input: { width: 64, height: 44, borderWidth: 1, borderRadius: Radius.md, textAlign: 'center', fontFamily: Fonts.numMedium, fontSize: 17 },
  preview: { borderRadius: Radius.md, padding: 14, gap: 12 },
  strip: { flexDirection: 'row' },
  month: { flex: 1, alignItems: 'center', gap: 5 },
  bar: { width: '100%', height: 36, borderRadius: 4, borderWidth: 1 },
});
