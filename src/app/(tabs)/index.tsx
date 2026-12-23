import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { round2 } from '@shared/budget';
import { addMonths, daysBetween, monthEnd, todayLondon } from '@shared/week';

import { CategoryRow } from '@/components/category-row';
import { StillToCome } from '@/components/still-to-come';
import { useTxnLookups } from '@/components/txn-row';
import { MonthSlide } from '@/components/month-slide';
import { ReconnectBanner } from '@/components/reconnect';
import { SampleBanner } from '@/components/sample-banner';
import { SummaryCard } from '@/components/summary-card';
import { Card, CircleButton, Divider, Heading, Txt } from '@/components/ui';
import { WeekRow } from '@/components/week-row';
import { WeeksGap } from '@/components/weeks-gap';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useMonthSummary, useThisMonthStart, useWeeksOfMonth } from '@/hooks/use-period';
import { useUpcoming } from '@/hooks/use-upcoming';
import { money, monthLabel } from '@/lib/money';
import { useStore } from '@/lib/store';

export default function ThisMonth() {
  const c = useColours();
  const insets = useSafeAreaInsets();
  const { categories, syncing, syncNow, error } = useStore();
  const current = useThisMonthStart();
  const [start, setStart] = useState(current);
  const [direction, setDirection] = useState<1 | -1>(1);
  const goTo = (next: string, dir: 1 | -1) => {
    setDirection(dir);
    setStart(next);
  };
  const s = useMonthSummary(start);
  const weeks = useWeeksOfMonth(start);
  const gap = round2(weeks.reduce((a, w) => a + w.money_out, 0) - s.money_out);
  const forecast = useUpcoming(start);
  const lookups = useTxnLookups();
  const today = todayLondon();
  const isCurrent = start === current;
  const daysLeft = isCurrent ? daysBetween(today, monthEnd(start)) + 1 : null;

  const rows = categories
    .slice()
    .sort((a, b) => a.sort - b.sort)
    .map((cat) => ({ cat, row: s.categories.find((r) => r.category_id === cat.id)! }))
    .filter(({ row }) => row);
  const shown = rows.filter((r) => r.row.budget != null || r.row.spent > 0);
  const quiet = rows.filter((r) => r.row.budget == null && r.row.spent === 0);

  const over = rows.filter((r) => r.row.status === 'over');
  const near = rows.filter((r) => r.row.status === 'warning');
  // Still to come: what is due before the month ends, and what it leaves of the budgets.
  const forecastOf = (id: string) => forecast.byCategory.find((f) => f.category_id === id);
  const willGoOver = rows.filter((r) => (forecastOf(r.cat.id)?.over ?? 0) > 0 && r.row.status !== 'over');
  const dueInBudgets = forecast.byCategory.reduce((a, f) => a + f.due, 0);
  const left = s.total_budget > 0 ? s.total_budget - s.categories.reduce((a, r) => a + (r.budget != null ? r.spent : 0), 0) - dueInBudgets : null;
  const banner = over.length
    ? { tone: 'over' as const, text: over.length === 1 ? `${over[0].cat.name} is over this month's budget` : `${over.length} categories are over budget` }
    : willGoOver.length
      ? {
          tone: 'over' as const,
          text: willGoOver.length === 1
            ? `${willGoOver[0].cat.name} is on course to go ${money(forecastOf(willGoOver[0].cat.id)!.over)} over by the end of the month`
            : `${willGoOver.length} categories are on course to go over budget`,
        }
    : near.length
      ? {
          tone: 'warning' as const,
          text: near.length === 1
            ? `${near[0].cat.name} is at ${Math.round((near[0].row.ratio ?? 0) * 100)}% of this month's budget`
            : `${near.length} categories are close to their budget`,
        }
      : null;

  return (
    <ScrollView
      style={{ backgroundColor: c.ground }}
      contentContainerStyle={{ paddingTop: insets.top + Space.md, paddingHorizontal: Space.lg, paddingBottom: insets.bottom + 100 }}
      refreshControl={<RefreshControl refreshing={syncing} onRefresh={syncNow} tintColor={c.accent} />}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <MonthSlide period={start} direction={direction}>
            <View style={{ gap: 2 }}>
              <Txt size={13} weight="medium" tone="muted">{isCurrent ? 'This month' : 'Looking back'}</Txt>
              <Txt size={28} weight="bold" style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
                {monthLabel(start)}
              </Txt>
            </View>
          </MonthSlide>
        </View>
        <View style={styles.nav}>
          <CircleButton icon="chevron.left" label="Previous month" onPress={() => goTo(addMonths(start, -1), -1)} />
          <CircleButton icon="chevron.right" label="Next month" disabled={isCurrent} onPress={() => goTo(addMonths(start, 1), 1)} />
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" hitSlop={8} onPress={() => router.push('/settings')} style={styles.gear}>
            <SymbolView name="gearshape" tintColor={c.textMuted} size={22} />
          </Pressable>
        </View>
      </View>

      <SampleBanner />
      <ReconnectBanner />
      {error && (
        <Txt tone="over" size={13} style={{ marginBottom: Space.sm }}>
          Couldn’t refresh: {error}
        </Txt>
      )}
      <MonthSlide period={start} direction={direction}>
        <SummaryCard s={s} categories={categories} daysLeft={daysLeft} />

        {banner && (
          <View
            style={[
              styles.banner,
              banner.tone === 'over'
                ? { backgroundColor: c.overSoft, borderColor: c.overBar }
                : { backgroundColor: c.warningSoft, borderColor: c.warnBar },
            ]}>
            <SymbolView name="exclamationmark.triangle" tintColor={banner.tone === 'over' ? c.over : c.warning} size={17} />
            <Txt size={14} weight="medium" tone={banner.tone} style={{ flex: 1 }}>{banner.text}</Txt>
          </View>
        )}

        {isCurrent && forecast.upcoming.length > 0 && (
          <StillToCome
            upcoming={forecast.upcoming}
            spending={forecast.totals.spending}
            setAside={forecast.totals.set_aside}
            left={left}
            category={lookups.category}
            onOpen={(key) => router.push({ pathname: '/recurring/[key]', params: { key } })}
            onSeeAll={() => router.push('/upcoming')}
          />
        )}

        <Heading right={<Txt size={13} tone="muted">Everyday spending, Mon to Sun</Txt>}>Weeks</Heading>
        <Card>
          {weeks.map((w, i) => (
            <View key={w.from}>
              {i > 0 && <Divider />}
              <WeekRow
                s={w}
                n={i + 1}
                state={w.from > today ? 'future' : w.to >= today ? 'now' : 'past'}
                onPress={() => router.push({ pathname: '/week/[from]', params: { from: w.from, to: w.to } })}
              />
            </View>
          ))}
        </Card>
        <WeeksGap gap={gap} style={styles.gap} />

        <Heading
          right={
            <Pressable accessibilityRole="link" hitSlop={10} onPress={() => router.navigate('/budgets')}>
              <Txt size={14} weight="medium" tone="accent">Edit budgets</Txt>
            </Pressable>
          }>
          By category
        </Heading>
        <Card>
          {shown.map(({ cat, row }, i) => (
            <View key={cat.id}>
              {i > 0 && <Divider />}
              <CategoryRow cat={cat} row={row} forecast={isCurrent ? forecastOf(cat.id) : undefined} onPress={() => router.push({ pathname: '/category/[id]', params: { id: cat.id, month: start } })} />
            </View>
          ))}
        </Card>

        {quiet.length > 0 && (
          <Txt tone="faint" size={13} style={{ marginTop: Space.md, paddingHorizontal: 4 }}>
            Nothing spent on {quiet.map((q) => q.cat.name).join(', ')}.
          </Txt>
        )}
      </MonthSlide>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.md, marginBottom: Space.lg },
  title: { fontFamily: Fonts.numBold, letterSpacing: -0.5 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  gear: { width: 36, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  gap: { marginTop: Space.sm, paddingHorizontal: 4, lineHeight: 19 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 14, paddingVertical: 10, marginTop: Space.lg },
});
