import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import type { Cadence } from '@shared/recurring';
import { todayLondon } from '@shared/week';

import { DONE_BAR, KeyboardDoneBar } from '@/components/keyboard-done';
import { Button, EmojiBadge, SectionTitle, Txt } from '@/components/ui';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { SYSTEM_CATEGORIES } from '@/lib/categories';
import { dayLabel, parseDate, parseMoney } from '@/lib/money';
import { useStore } from '@/lib/store';

const REPEATS: { id: Cadence; label: string }[] = [
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'once', label: 'Once' },
];

/** For a payment the app hasn't seen yet, like a new standing order. */
export default function AddPayment() {
  const c = useColours();
  const { categories, saveRecurring } = useStore();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cadence, setCadence] = useState<Cadence>('monthly');
  const [date, setDate] = useState('');
  const [category, setCategory] = useState('bills');
  const [saving, setSaving] = useState(false);

  const choices = [
    ...categories.filter((x) => x.id === 'bills' || x.id === 'subscriptions').map((x) => ({ id: x.id, name: x.name, emoji: x.emoji, color: x.color })),
    { id: 'savings', ...SYSTEM_CATEGORIES.savings },
    { id: 'investments', ...SYSTEM_CATEGORIES.investments },
  ];
  const pounds = parseMoney(amount);
  const iso = parseDate(date);
  const canSave = name.trim().length > 0 && !!pounds && !!iso && !saving;

  const save = async () => {
    setSaving(true);
    try {
      await saveRecurring({
        key: `manual:${Date.now()}`,
        name: name.trim(),
        category_id: category,
        cadence,
        amount: pounds,
        next_date: iso,
        enabled: true,
        amount_mode: 'fixed',
        manual: true,
      });
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const input = [styles.input, { backgroundColor: c.surface, borderColor: c.border, color: c.text }];
  return (
    <ScrollView
      style={{ backgroundColor: c.ground }}
      contentContainerStyle={{ padding: Space.xl, paddingBottom: 60 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets>
      <Txt size={22} weight="bold">Add a payment</Txt>
      <Txt size={13} tone="muted" style={{ marginTop: 6 }}>
        For a payment the app hasn’t seen yet, like a new standing order. When it shows up in your bank feed, it is matched and ticked off for you.
      </Txt>

      <SectionTitle>Name</SectionTitle>
      <TextInput value={name} onChangeText={setName} placeholder="e.g. Vanguard ISA" placeholderTextColor={c.textFaint} maxLength={40} accessibilityLabel="Name" style={input} />

      <SectionTitle>Amount</SectionTitle>
      <View style={[input, styles.moneyRow]}>
        <Txt tone="muted" size={17}>£</Txt>
        <TextInput
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          inputAccessoryViewID={DONE_BAR}
          placeholder="0.00"
          placeholderTextColor={c.textFaint}
          accessibilityLabel="Amount"
          style={{ flex: 1, color: c.text, fontFamily: Fonts.numMedium, fontSize: 17 }}
        />
      </View>

      <SectionTitle>Repeats</SectionTitle>
      <View style={[styles.switch, { backgroundColor: c.surface, borderColor: c.border }]}>
        {REPEATS.map((r) => {
          const on = cadence === r.id;
          return (
            <Pressable
              key={r.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setCadence(r.id)}
              style={[styles.option, on && { backgroundColor: c.accent }]}>
              <Txt size={14} weight={on ? 'semibold' : 'medium'} style={{ color: on ? c.ground : c.text }}>{r.label}</Txt>
            </Pressable>
          );
        })}
      </View>

      <SectionTitle>Next payment</SectionTitle>
      <TextInput
        value={date}
        onChangeText={setDate}
        keyboardType="numbers-and-punctuation"
        inputAccessoryViewID={DONE_BAR}
        placeholder={`e.g. ${todayLondon().split('-').reverse().join('/')}`}
        placeholderTextColor={c.textFaint}
        accessibilityLabel="Next payment date"
        style={input}
      />
      <Txt size={12} tone="faint" style={{ marginTop: 6 }}>{iso ? dayLabel(iso) : 'Type it as day/month/year.'}</Txt>

      <SectionTitle>Category</SectionTitle>
      <View style={styles.wrap}>
        {choices.map((x) => {
          const on = category === x.id;
          return (
            <Pressable
              key={x.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setCategory(x.id)}
              style={[styles.chip, { backgroundColor: on ? x.color + '33' : c.surface, borderColor: on ? x.color : c.border }]}>
              <EmojiBadge emoji={x.emoji} colour={x.color} size={26} />
              <Txt size={14} weight={on ? 'semibold' : 'regular'}>{x.name}</Txt>
            </Pressable>
          );
        })}
      </View>
      <Txt size={12} tone="faint" style={{ marginTop: 8 }}>Savings and investments are not spending. They don’t count against a budget.</Txt>

      <Button title="Save" onPress={save} disabled={!canSave} style={{ marginTop: Space.xl }} />
      <Button title="Cancel" kind="secondary" onPress={() => router.back()} style={{ marginTop: Space.md }} />
      <KeyboardDoneBar />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  input: { height: 50, borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: Space.md, fontFamily: Fonts.regular, fontSize: 17 },
  moneyRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  switch: { flexDirection: 'row', borderWidth: 1, borderRadius: 13, padding: 3, gap: 4 },
  option: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 20, paddingVertical: 7, paddingHorizontal: 12 },
});
