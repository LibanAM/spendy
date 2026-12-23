import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DONE_BAR, KeyboardDoneBar } from '@/components/keyboard-done';
import { Bar, Button, Card, Divider, EmojiBadge, Heading, Num, Txt } from '@/components/ui';
import { Fonts, Radius, Space, statusColour } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useMonthSummary, useThisMonthStart } from '@/hooks/use-period';
import { money, parseMoney } from '@/lib/money';
import { usePullToSync } from '@/hooks/use-pull-to-sync';
import { useStore } from '@/lib/store';
import type { Category } from '@/lib/types';

export default function Budgets() {
  const c = useColours();
  const insets = useSafeAreaInsets();
  const { categories, settings } = useStore();
  const pullToSync = usePullToSync();
  const s = useMonthSummary(useThisMonthStart());
  const sorted = [...categories].sort((a, b) => a.sort - b.sort);
  const total = sorted.reduce((a, x) => a + (x.monthly_budget ?? 0), 0);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.ground }}>
      <ScrollView
        refreshControl={pullToSync}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + Space.md, paddingHorizontal: Space.lg, paddingBottom: insets.bottom + 140 }}>
        <Txt size={28} weight="bold" style={styles.title}>Budgets</Txt>
        <Txt tone="muted" style={{ marginTop: 4 }}>Monthly, from the 1st. Money in never changes them.</Txt>

        <View style={[styles.total, { backgroundColor: c.summary }]}>
          <Txt size={13} style={{ color: c.summaryMuted }}>Total monthly budget</Txt>
          <Num size={34} tone="inverse" style={{ letterSpacing: -1 }}>{money(total)}</Num>
          <Txt size={13} style={{ color: c.summaryMuted }}>About {money((total * 12) / 52, { whole: true })} a week</Txt>
        </View>

        <Heading>Categories</Heading>
        <Card>
          {sorted.map((cat, i) => {
            const row = s.categories.find((r) => r.category_id === cat.id);
            return (
              <View key={cat.id}>
                {i > 0 && <Divider />}
                <BudgetRow cat={cat} spent={row?.spent ?? 0} status={row?.status ?? 'none'} ratio={row?.ratio ?? 0} />
              </View>
            );
          })}
        </Card>

        <Button title="+  Add category" kind="secondary" style={{ marginTop: Space.lg }} onPress={() => router.push('/add-category')} />
        <Pressable accessibilityRole="link" onPress={() => router.push('/settings')} style={{ marginTop: Space.md, paddingHorizontal: 4 }}>
          <Txt tone="muted" size={13}>
            Alerts: a heads-up at {Math.round(settings.warn_at * 100)}% of a monthly budget and again if you go over.{' '}
            <Txt tone="accent" size={13} weight="medium">Change</Txt>
          </Txt>
        </Pressable>
        <Txt tone="faint" size={12} style={{ marginTop: Space.sm, paddingHorizontal: 4 }}>
          Tap an icon to change it. Clear a budget to stop tracking that category. Weekly budgets you set before were converted for you (× 52 ÷ 12).
        </Txt>
      </ScrollView>
      <KeyboardDoneBar />
    </KeyboardAvoidingView>
  );
}

function BudgetRow({ cat, spent, status, ratio }: { cat: Category; spent: number; status: 'none' | 'ok' | 'warning' | 'over'; ratio: number }) {
  const c = useColours();
  const { setBudget } = useStore();
  const [text, setText] = useState(cat.monthly_budget != null ? String(cat.monthly_budget) : '');
  const commit = () => {
    const v = text.trim() === '' ? null : parseMoney(text);
    if (v !== cat.monthly_budget) setBudget(cat.id, v);
    setText(v != null ? String(v) : '');
  };
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Change ${cat.name}'s icon, name or colour`}
        onPress={() => router.push({ pathname: '/edit-category/[id]', params: { id: cat.id } })}>
        <EmojiBadge emoji={cat.emoji} colour={cat.color} />
      </Pressable>
      <Pressable style={{ flex: 1, gap: 5 }} onPress={() => router.push({ pathname: '/category/[id]', params: { id: cat.id } })}>
        <Txt weight="semibold" size={14} numberOfLines={1}>{cat.name}</Txt>
        {cat.monthly_budget != null ? (
          <>
            <Bar ratio={ratio} colour={statusColour(c, status, cat.color)} height={5} />
            <Txt size={12} tone="muted">{money(spent)} spent this month</Txt>
          </>
        ) : (
          <Txt size={12} tone="faint">No budget</Txt>
        )}
      </Pressable>
      <View style={[styles.inputWrap, { backgroundColor: c.surfaceMuted }]}>
        <Txt tone="muted" weight="medium">£</Txt>
        <TextInput
          value={text}
          onChangeText={setText}
          onBlur={commit}
          onSubmitEditing={commit}
          keyboardType="decimal-pad"
          inputAccessoryViewID={DONE_BAR}
          returnKeyType="done"
          selectTextOnFocus
          placeholder="—"
          placeholderTextColor={c.textFaint}
          accessibilityLabel={`${cat.name} monthly budget`}
          style={[styles.input, { color: c.text }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: Fonts.numBold, letterSpacing: -0.5 },
  total: { padding: 18, marginTop: Space.lg, gap: 2, borderRadius: Radius.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.md },
  inputWrap: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.sm, paddingHorizontal: 10, width: 96, height: 44 },
  input: { flex: 1, minWidth: 0, width: 60, fontFamily: Fonts.numMedium, fontSize: 17, textAlign: 'right' },
});
