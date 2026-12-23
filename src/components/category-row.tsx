import { StyleSheet, View } from 'react-native';

import type { CategoryPeriod } from '@shared/budget';
import type { CategoryForecast } from '@shared/recurring';

import { darken, Space, statusColour } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { money } from '@/lib/money';
import type { Category } from '@/lib/types';

import { Bar, EmojiBadge, Num, PressableScale, Txt } from './ui';

export function CategoryRow({ cat, row, forecast, onPress }: { cat: Category; row: CategoryPeriod; /** Payments still due this month, and where the category will end up. */ forecast?: CategoryForecast; onPress?: () => void }) {
  const c = useColours();
  const colour = statusColour(c, row.status, cat.color);
  const left = row.budget != null ? row.budget - row.spent : null;
  const pending = row.pending ?? 0;
  const pendingText = pending > 0 ? `${money(pending)} pending` : null;
  const willBeOver = !!forecast && forecast.over > 0;
  const more = forecast && row.budget
    ? willBeOver
      ? { ratio: 1, colour: c.overBar }
      : { ratio: forecast.due / row.budget, colour: cat.color, opacity: 0.5 }
    : undefined;
  const note = forecast
    ? [
        pendingText,
        row.status === 'over'
          ? `${money(-left!)} over · ${money(forecast.due)} still due`
          : `${money(forecast.due)} still due · ${willBeOver ? `${money(forecast.over)} over by month end` : `${money(forecast.budget - forecast.forecast)} to spare`}`,
      ].filter(Boolean).join(' · ')
    : null;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${cat.name}, ${money(row.spent)} spent${row.budget ? ` of ${money(row.budget)}` : ''}${pendingText ? `, ${pendingText}` : ''}`}
      style={styles.row}>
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
            <Bar ratio={row.ratio ?? 0} colour={colour} more={more} pending={pending > 0 && row.spent > 0 ? { share: pending / row.spent, colour: darken(colour) } : undefined} />
            {note ? (
              <Txt size={12} tone={row.status === 'over' || willBeOver ? 'over' : 'muted'} weight="semibold">{note}</Txt>
            ) : (
              <Txt size={12} tone={row.status === 'over' ? 'over' : row.status === 'warning' ? 'warning' : 'muted'} weight={row.status === 'ok' ? 'regular' : 'semibold'}>
                {left! < 0 ? `${money(-left!)} over` : `${money(left!)} left`}
                {row.status === 'warning' ? ` · ${Math.round((row.ratio ?? 0) * 100)}% used` : ''}
                {pendingText ? ` · ${pendingText}` : ''}
              </Txt>
            )}
          </>
        ) : (
          <Txt size={12} tone="faint">No budget set</Txt>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: Space.md },
  top: { flexDirection: 'row', alignItems: 'baseline' },
});
