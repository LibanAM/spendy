import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bar, Button, Card, Divider, EmojiBadge, Num, SectionTitle, Txt } from '@/components/ui';
import { Fonts, Radius, Space, statusColour } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useThisWeekStart, useWeekSummary } from '@/hooks/use-week';
import { money, parseMoney } from '@/lib/money';
import { useStore } from '@/lib/store';
import type { Category } from '@/lib/types';

export default function Budgets() {
  const c = useColours();
  const insets = useSafeAreaInsets();
  const { categories } = useStore();
  const s = useWeekSummary(useThisWeekStart());
  const sorted = [...categories].sort((a, b) => a.sort - b.sort);
  const total = sorted.reduce((a, x) => a + (x.weekly_budget ?? 0), 0);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.ground }}>
      <ScrollView
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingTop: insets.top + Space.sm, paddingHorizontal: Space.lg, paddingBottom: insets.bottom + 120 }}>
        <Txt size={30} weight="bold">Budgets</Txt>
        <Txt tone="muted">Weekly, Monday to Sunday. Money in never changes them.</Txt>

        <Card style={[styles.total, { backgroundColor: c.summary, borderColor: c.summary }]}>
          <Txt size={13} style={{ color: c.summaryMuted }}>Total weekly budget</Txt>
          <Num size={32} tone="inverse">{money(total)}</Num>
          <Txt size={13} style={{ color: c.summaryMuted }}>About {money((total * 52) / 12, { whole: true })} a month</Txt>
        </Card>

        <SectionTitle>Categories</SectionTitle>
        <Card>
          {sorted.map((cat, i) => (
            <View key={cat.id}>
              {i > 0 && <Divider />}
              <BudgetRow cat={cat} spent={s.categories.find((r) => r.category_id === cat.id)?.spent ?? 0} status={s.categories.find((r) => r.category_id === cat.id)?.status ?? 'none'} ratio={s.categories.find((r) => r.category_id === cat.id)?.ratio ?? 0} />
            </View>
          ))}
        </Card>

        <Button title="+  Add category" kind="secondary" style={{ marginTop: Space.lg }} onPress={() => router.push('/add-category')} />
        <Txt tone="faint" size={12} style={{ marginTop: Space.md, paddingHorizontal: 4 }}>
          Clear a budget to stop tracking that category. Bills and Subscriptions spread monthly payments across the weeks.
        </Txt>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function BudgetRow({ cat, spent, status, ratio }: { cat: Category; spent: number; status: 'none' | 'ok' | 'warning' | 'over'; ratio: number | null }) {
  const c = useColours();
  const { setBudget } = useStore();
  const [text, setText] = useState(cat.weekly_budget != null ? String(cat.weekly_budget) : '');
  const commit = () => {
    const v = text.trim() === '' ? null : parseMoney(text);
    if (v !== cat.weekly_budget) setBudget(cat.id, v);
    setText(v != null ? String(v) : '');
  };
  return (
    <Pressable style={styles.row} onPress={() => router.push({ pathname: '/category/[id]', params: { id: cat.id } })}>
      <EmojiBadge emoji={cat.emoji} colour={cat.color} />
      <View style={{ flex: 1, gap: 5 }}>
        <Txt weight="medium" numberOfLines={1}>{cat.name}</Txt>
        {cat.weekly_budget != null ? (
          <>
            <Bar ratio={ratio ?? 0} colour={statusColour(c, status, cat.color)} height={6} />
            <Txt size={12} tone="muted">{money(spent)} spent this week</Txt>
          </>
        ) : (
          <Txt size={12} tone="faint">No budget</Txt>
        )}
      </View>
      <View style={[styles.inputWrap, { backgroundColor: c.surfaceMuted }]}>
        <Txt tone="muted" weight="medium">£</Txt>
        <TextInput
          value={text}
          onChangeText={setText}
          onBlur={commit}
          onSubmitEditing={commit}
          keyboardType="decimal-pad"
          returnKeyType="done"
          placeholder="—"
          placeholderTextColor={c.textFaint}
          accessibilityLabel={`${cat.name} weekly budget`}
          style={[styles.input, { color: c.text }]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  total: { padding: Space.xl, marginTop: Space.lg, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.md },
  inputWrap: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.sm, paddingHorizontal: 10, width: 92, height: 40 },
  input: { flex: 1, minWidth: 0, width: 60, fontFamily: Fonts.numMedium, fontSize: 17, textAlign: 'right' },
});
