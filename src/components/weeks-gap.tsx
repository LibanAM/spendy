import type { StyleProp, TextStyle } from 'react-native';

import { money } from '@/lib/money';

import { Txt } from './ui';

/**
 * A week shows a spread payment as its monthly share, but the month it was
 * paid takes all of it. When that leaves the weeks and the month apart, this
 * says by how much. `gap` is the weeks added up, less the month.
 */
export function WeeksGap({ gap, style }: { gap: number; style?: StyleProp<TextStyle> }) {
  if (!gap) return null;
  return (
    <Txt size={13} tone="muted" style={style}>
      Weeks show a spread payment as its monthly share, so they add up to {money(Math.abs(gap))} {gap < 0 ? 'less' : 'more'} than the month.
    </Txt>
  );
}
