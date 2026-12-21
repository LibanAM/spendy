import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Card, Divider, EmojiBadge, Num, SectionTitle, Txt } from '@/components/ui';
import { TxnRow, useTxnLookups } from '@/components/txn-row';
import { Fonts, Radius, Space, statusColour } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useCategoryTrend, useThisWeekStart, useWeekSummary } from '@/hooks/use-week';
import { money, parseMoney, weekLabel } from '@/lib/money';
import { useStore } from '@/lib/store';

export default function CategoryDetail() {
  const c = useColours();
  const { id, week } = useLocalSearchParams<{ id: string; week?: string }>();
  const thisWeek = useThisWeekStart();
  const start = week ?? thisWeek;
  const { categories, transactions, setBudget } = useStore();
  const cat = categories.find((x) => x.id === id);
  const s = useWeekSummary(start);
  const row = s.categories.find((r) => r.category_id === id);
  const trend = useCategoryTrend(id, start);
  const lookups = useTxnLookups();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  if (!cat || !row) return <Txt style={{ padding: Space.xl }}>Category not found.</Txt>;

  const txns = transactions.filter((t) => row.txn_ids.includes(t.id));
  const max = Math.max(...trend.map((t) => Math.max(t.spent, t.budget ?? 0)), 1);
  const colour = statusColour(c, row.status, cat.color);

  const save = async () => {
    await setBudget(cat.id, draft.trim() === '' ? null : parseMoney(draft));
    setEditing(false);
  };

  return (
    <ScrollView style={{ backgroundColor: c.ground }} contentContainerStyle={{ padding: Space.lg, paddingBottom: 80 }}>
      <Stack.Screen options={{ title: cat.name }} />
      <View style={styles.hero}>
        <EmojiBadge emoji={cat.emoji} colour={cat.color} size={56} />
        <Txt tone="muted" style={{ marginTop: Space.sm }}>{weekLabel(s.week_start, s.week_end)}</Txt>
        <Num size={38} style={{ color: colour }}>{money(row.spent)}</Num>
        <Txt tone="muted">
          {row.budget != null ? `of ${money(row.budget)} weekly budget` : 'No weekly budget'}
        </Txt>
        {cat.spread_monthly && (
          <Txt tone="faint" size={12} style={{ marginTop: 4, textAlign: 'center' }}>
            Monthly payments here are spread across the weeks (each counts 12 ÷ 52 of its amount per week).
          </Txt>
        )}
      </View>

      <Card style={{ padding: Space.lg }}>
        {editing ? (
          <View style={styles.editRow}>
            <Txt size={22} weight="semibold">£</Txt>
            <TextInput
              autoFocus
              value={draft}
              onChangeText={setDraft}
              keyboardType="decimal-pad"
              placeholder="No budget"
              placeholderTextColor={c.textFaint}
              style={[styles.input, { color: c.text, borderColor: c.border }]}
              onSubmitEditing={save}
              returnKeyType="done"
            />
            <Pressable onPress={save} hitSlop={8}>
              <Txt tone="accent" weight="semibold">Save</Txt>
            </Pressable>
          </View>
        ) : (
          <Pressable
            style={styles.editRow}
            onPress={() => {
              setDraft(row.budget != null ? String(row.budget) : '');
              setEditing(true);
            }}>
            <Txt weight="medium" style={{ flex: 1 }}>Weekly budget</Txt>
            <Num size={16}>{row.budget != null ? money(row.budget) : 'Not set'}</Num>
            <Txt tone="accent" weight="semibold">  Edit</Txt>
          </Pressable>
        )}
      </Card>

      <SectionTitle>Last 6 weeks</SectionTitle>
      <Card style={{ padding: Space.lg }}>
        <View style={styles.chart}>
          {trend.map((w) => {
            const over = w.budget != null && w.spent > w.budget;
            return (
              <View key={w.week_start} style={styles.col}>
                <Num size={11} bold={false} tone="faint">{money(w.spent, { whole: true })}</Num>
                <View style={[styles.colTrack, { backgroundColor: c.track }]}>
                  {w.budget != null && <View style={[styles.budgetLine, { bottom: `${(w.budget / max) * 100}%`, backgroundColor: c.textFaint }]} />}
                  <View
                    style={{
                      height: `${(w.spent / max) * 100}%`,
                      backgroundColor: over ? c.over : cat.color,
                      opacity: w.week_start === start ? 1 : 0.55,
                      borderRadius: 6,
                    }}
                  />
                </View>
                <Txt size={11} tone={w.week_start === start ? 'default' : 'faint'} weight={w.week_start === start ? 'semibold' : 'regular'}>
                  {new Date(w.week_start + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}
                </Txt>
              </View>
            );
          })}
        </View>
        {row.budget != null && <Txt size={12} tone="faint" style={{ marginTop: Space.sm }}>Line shows the weekly budget.</Txt>}
      </Card>

      <SectionTitle>{`Transactions (${txns.length})`}</SectionTitle>
      <Card>
        {txns.length === 0 ? (
          <Txt tone="muted" style={{ padding: Space.lg }}>Nothing spent here this week.</Txt>
        ) : (
          txns.map((t, i) => (
            <View key={t.id}>
              {i > 0 && <Divider />}
              <TxnRow t={t} cat={lookups.category(t.category_id)} bank={lookups.bank(t.account_id)} />
            </View>
          ))
        )}
      </Card>
      <Txt tone="faint" size={12} style={{ marginTop: Space.sm, paddingHorizontal: 4 }}>
        Tap a transaction to move it to another category.
      </Txt>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginBottom: Space.xl, gap: 2 },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  input: { flex: 1, fontFamily: Fonts.numMedium, fontSize: 22, borderBottomWidth: 1, paddingVertical: 4 },
  chart: { flexDirection: 'row', justifyContent: 'space-between', height: 160, alignItems: 'flex-end' },
  col: { flex: 1, alignItems: 'center', gap: 4, height: '100%' },
  colTrack: { flex: 1, width: 22, borderRadius: Radius.sm, justifyContent: 'flex-end', overflow: 'hidden' },
  budgetLine: { position: 'absolute', left: -4, right: -4, height: 2, zIndex: 2 },
});
