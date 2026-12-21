import { useEffect, useRef, type ReactNode } from 'react';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

const DISTANCE = 48;
const MS = 320;

/**
 * Slides its content in from the side you're heading towards, with a quick
 * fade, whenever `period` changes. direction 1 = forward (from the right),
 * -1 = back (from the left). Does nothing the first time it shows, or with
 * Reduce Motion on.
 */
export function MonthSlide({ period, direction, children }: { period: string; direction: 1 | -1; children: ReactNode }) {
  const reduce = useReducedMotion();
  const x = useSharedValue(0);
  const o = useSharedValue(1);
  const last = useRef(period);

  useEffect(() => {
    if (last.current === period) return;
    last.current = period;
    if (reduce) return;
    x.set(direction * DISTANCE);
    o.set(0);
    x.set(withTiming(0, { duration: MS, easing: Easing.out(Easing.cubic) }));
    o.set(withTiming(1, { duration: MS, easing: Easing.out(Easing.cubic) }));
  }, [period, direction, reduce, x, o]);

  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateX: x.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
