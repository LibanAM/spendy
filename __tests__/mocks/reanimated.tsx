// A small stand-in for react-native-reanimated: values change at once and
// animated styles are just computed, so the screens can be rendered and
// checked in tests. Set globalThis.__reduceMotion = true to test Reduce Motion.
import { useRef } from 'react';
import { Image, Text, View } from 'react-native';

const chain: any = new Proxy(function () { return chain; }, { get: () => chain, apply: () => chain });

function useSharedValue<T>(init: T) {
  const ref = useRef<{ value: T; get(): T; set(v: T): void } | null>(null);
  if (!ref.current) {
    const box = {
      value: init,
      get: () => box.value,
      set: (v: T) => { box.value = v; },
    };
    ref.current = box;
  }
  return ref.current;
}

export default {
  View, Text, Image,
  createAnimatedComponent: (c: unknown) => c,
};
export const Easing = chain;
export const FadeIn = chain;
export const FadeOut = chain;
export { useSharedValue };
export const useAnimatedStyle = (fn: () => object) => fn();
export const useReducedMotion = () => (globalThis as any).__reduceMotion === true;
// Tests can set globalThis.__timingValue to make every animation land part-way.
export const withTiming = (to: unknown) => ((globalThis as any).__timingValue ?? to);
export const withDelay = (_ms: number, v: unknown) => v;
export const withRepeat = (v: unknown) => v;
