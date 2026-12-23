import { StyleSheet, View } from 'react-native';

import type { Upcoming } from '@shared/recurring';

import { Space } from '@/constants/theme';
import { useMerchantLogo } from '@/hooks/use-logo';
import { dayLabel, money } from '@/lib/money';

import { MerchantTile, Num, PressableScale, Txt } from './ui';
import type { CategoryLabel } from './txn-row';

/** One payment still to come: who, when, and how much ("About" when it varies). */
export function UpcomingRow({ u, cat, onPress }: { u: Upcoming; cat: CategoryLabel; onPress: () => void }) {
  const logo = useMerchantLogo(u.name);
  const amount = (u.approx ? 'About ' : '') + money(u.amount);
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${u.name}, ${dayLabel(u.date)}, ${amount}`}
      style={styles.row}>
      <MerchantTile logo={logo} emoji={cat.emoji} colour={cat.color} size={36} />
      <View style={{ flex: 1 }}>
        <Txt weight="medium" numberOfLines={1}>{u.name}</Txt>
        <Txt size={12} tone="faint" numberOfLines={1}>{[dayLabel(u.date), cat.name, u.late ? 'running late' : null].filter(Boolean).join(' · ')}</Txt>
      </View>
      <Num size={16} bold={false}>{amount}</Num>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: 11 },
});
