import { Pressable, StyleSheet, View } from 'react-native';

import type { CategoryPeriod } from '@shared/budget';

import { Space, statusColour } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { money } from '@/lib/money';
import type { Category } from '@/lib/types';

import { Bar, EmojiBadge, Num, Txt } from './ui';

export function CategoryRow({ cat, row, onPress }: { cat: Category; row: CategoryPeriod; onPress?: () => void }) {
  const c = useColours();
  const colour = statusColour(c, row.status, cat.color);
  const left = row.budget != null ? row.budget - row.spent : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${cat.name}, ${money(row.spent)} spent${row.budget ? ` of ${money(row.budget)}` : ''}`}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surfaceMuted : 'transparent' }]}>
      <EmojiBadge emoji={cat.emoji} colour={cat.color} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={styles.top}>
          <Txt weight="medium" style={{ flex: 1 }} numberOfLines={1}>
            {cat.name}
          </Txt>
          <Num size={16}>{money(row.spent)}</Num>
          {row.budget != null && (
            <Num size={14} bold={false} tone="faint">
              {' '}/ {money(row.budget, { whole: true })}
            </Num>
          )}
        </View>
        {row.budget != null ? (
          <>
            <Bar ratio={row.ratio ?? 0} colour={colour} />
            <Txt size={12} tone={row.status === 'over' ? 'over' : row.status === 'warning' ? 'warning' : 'muted'} weight={row.status === 'ok' ? 'regular' : 'semibold'}>
              {left! < 0 ? `${money(-left!)} over` : `${money(left!)} left`}
              {row.status === 'warning' ? ` · ${Math.round((row.ratio ?? 0) * 100)}% used` : ''}
            </Txt>
          </>
        ) : (
          <Txt size={12} tone="faint">No budget set</Txt>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.md },
  top: { flexDirection: 'row', alignItems: 'baseline' },
});
