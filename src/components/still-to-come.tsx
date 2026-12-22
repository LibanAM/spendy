import { StyleSheet, View } from 'react-native';

import type { Upcoming } from '@shared/recurring';
import { Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { money } from '@/lib/money';

import { Divider, Heading, Num, PressableScale, Txt, Card } from './ui';
import { UpcomingRow } from './upcoming-row';
import type { CategoryLabel } from './txn-row';

/** The month screen's "Still to come": what is left to pay this month, and what it leaves for everyday spending. */
export function StillToCome({
  upcoming,
  spending,
  setAside,
  left,
  category,
  onOpen,
  onSeeAll,
}: {
  upcoming: Upcoming[];
  /** Bills and subscriptions still due. */
  spending: number;
  /** Savings and investments still due. */
  setAside: number;
  /** Budget left for everyday spending once the bills are paid; null with no budgets. Negative = over. */
  left: number | null;
  category: (id: string) => CategoryLabel;
  onOpen: (key: string) => void;
  onSeeAll: () => void;
}) {
  const c = useColours();
  const parts: string[] = [];
  if (spending > 0) {
    const tail = left == null ? '' : left >= 0 ? `, so ${money(left)} of your budget is left for everyday spending` : `, which takes you ${money(-left)} over budget`;
    parts.push(`${money(spending)} of bills and subscriptions${tail}.`);
  }
  if (setAside > 0) parts.push(`${money(setAside)} goes to savings and investments.`);
  const total = spending + setAside;

  return (
    <>
      <Heading right={<Txt size={13} tone="muted">{upcoming.length === 1 ? '1 payment' : `${upcoming.length} payments`}</Txt>}>Still to come</Heading>
      <Card style={styles.card}>
        <View style={styles.top}>
          <Num size={30} style={{ letterSpacing: -0.5 }}>{money(total)}</Num>
          <Txt size={13} tone="muted">by month end</Txt>
        </View>
        <Txt size={13} tone="muted" style={{ paddingHorizontal: Space.lg, paddingBottom: Space.sm }}>{parts.join(' ')}</Txt>
        {upcoming.slice(0, 3).map((u) => (
          <View key={`${u.key}${u.date}`}>
            <Divider />
            <UpcomingRow u={u} cat={category(u.category_id)} onPress={() => onOpen(u.key)} />
          </View>
        ))}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="See all upcoming payments"
          onPress={onSeeAll}
          style={[styles.all, { borderTopColor: c.border }]}>
          <Txt weight="medium" tone="accent" size={14}>See all upcoming payments</Txt>
        </PressableScale>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg },
  top: { flexDirection: 'row', alignItems: 'baseline', gap: 10, padding: Space.lg, paddingBottom: Space.sm },
  all: { height: 46, justifyContent: 'center', paddingHorizontal: Space.lg, borderTopWidth: StyleSheet.hairlineWidth },
});
