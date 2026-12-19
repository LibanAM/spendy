import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addDays } from '@shared/week';

import { CategoryRow } from '@/components/category-row';
import { SampleBanner } from '@/components/sample-banner';
import { SummaryCard } from '@/components/summary-card';
import { Card, Divider, SectionTitle, Txt } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useThisWeekStart, useWeekSummary } from '@/hooks/use-week';
import { weekLabel } from '@/lib/money';
import { useStore } from '@/lib/store';

export default function ThisWeek() {
  const c = useColours();
  const insets = useSafeAreaInsets();
  const { categories, syncing, syncNow, error } = useStore();
  const current = useThisWeekStart();
  const [start, setStart] = useState(current);
  const s = useWeekSummary(start);
  const isCurrent = start === current;

  const rows = categories
    .slice()
    .sort((a, b) => a.sort - b.sort)
    .map((cat) => ({ cat, row: s.categories.find((r) => r.category_id === cat.id)! }))
    .filter(({ row }) => row);
  const withBudget = rows.filter((r) => r.row.budget != null || r.row.spent > 0);
  const quiet = rows.filter((r) => r.row.budget == null && r.row.spent === 0);

  return (
    <ScrollView
      style={{ backgroundColor: c.ground }}
      contentContainerStyle={{ paddingTop: insets.top + Space.sm, paddingHorizontal: Space.lg, paddingBottom: insets.bottom + 100 }}
      refreshControl={<RefreshControl refreshing={syncing} onRefresh={syncNow} tintColor={c.accent} />}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Txt size={30} weight="bold">{isCurrent ? 'This week' : 'Week of'}</Txt>
          <Txt tone="muted">{weekLabel(s.week_start, s.week_end)}</Txt>
        </View>
        <Pressable accessibilityLabel="Settings" hitSlop={12} onPress={() => router.push('/settings')}>
          <SymbolView name="gearshape" tintColor={c.textMuted} size={24} />
        </Pressable>
      </View>

      <View style={styles.weekNav}>
        <Pressable accessibilityLabel="Previous week" hitSlop={10} onPress={() => setStart(addDays(start, -7))} style={styles.navBtn}>
          <SymbolView name="chevron.left" tintColor={c.accent} size={18} />
          <Txt tone="accent" weight="medium">Earlier</Txt>
        </Pressable>
        {!isCurrent && (
          <Pressable accessibilityLabel="Back to this week" hitSlop={10} onPress={() => setStart(current)} style={styles.navBtn}>
            <Txt tone="accent" weight="medium">This week</Txt>
            <SymbolView name="chevron.right" tintColor={c.accent} size={18} />
          </Pressable>
        )}
      </View>

      <SampleBanner />
      {error && (
        <Txt tone="over" size={13} style={{ marginBottom: Space.sm }}>
          Couldn’t refresh: {error}
        </Txt>
      )}
      <SummaryCard s={s} />

      <SectionTitle>Categories</SectionTitle>
      <Card>
        {withBudget.map(({ cat, row }, i) => (
          <View key={cat.id}>
            {i > 0 && <Divider />}
            <CategoryRow cat={cat} row={row} onPress={() => router.push({ pathname: '/category/[id]', params: { id: cat.id, week: start } })} />
          </View>
        ))}
      </Card>

      {quiet.length > 0 && (
        <Txt tone="faint" size={13} style={{ marginTop: Space.md, paddingHorizontal: 4 }}>
          Nothing spent on {quiet.map((q) => q.cat.name).join(', ')}.
        </Txt>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: Space.sm },
  weekNav: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Space.md },
  navBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
