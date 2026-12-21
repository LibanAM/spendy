// Launch screen: soft clouds drift across the sky and gold £ coins float up
// behind the app icon while your month loads. With Reduce Motion on, it stays
// still. Tap anywhere to skip.

import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Fonts, Radius } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';

const MIN_SHOW_MS = 1800;
/** Must match imageWidth for expo-splash-screen in app.json. */
const MARK = 200;

export function CloudLoader({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const c = useColours();
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [minElapsed, setMinElapsed] = useState(false);
  const progress = useSharedValue(0);

  const [markShown, setMarkShown] = useState(false);

  // Keep the native splash up until the mark is decoded and drawn here, so
  // there's no blank or popping frame in the hand-over. (Fallback: don't wait
  // more than a moment if the image is slow.)
  useEffect(() => {
    if (!markShown) return;
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => SplashScreen.hideAsync().catch(() => {})));
    return () => cancelAnimationFrame(raf);
  }, [markShown]);
  useEffect(() => {
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 900);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setMinElapsed(true), reduce ? 600 : MIN_SHOW_MS);
    progress.set(withTiming(0.75, { duration: MIN_SHOW_MS, easing: Easing.out(Easing.cubic) }));
    return () => clearTimeout(t);
  }, [progress, reduce]);

  useEffect(() => {
    if (ready && minElapsed) {
      progress.set(withTiming(1, { duration: 300 }));
      const t = setTimeout(onDone, 350);
      return () => clearTimeout(t);
    }
  }, [ready, minElapsed, onDone, progress]);

  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  // The mark drifts gently up and down, like it's floating on the clouds.
  const float = useSharedValue(0);
  useEffect(() => {
    if (reduce || !markShown) return;
    float.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [float, reduce, markShown]);
  const markStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -float.value * 8 }] }));

  return (
    <Animated.View exiting={FadeOut.duration(400)} style={[StyleSheet.absoluteFill, { zIndex: 1000 }]}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: c.skyTop }]}
        onPress={() => ready && onDone()}
        accessibilityLabel="Spendy is loading your month. Tap to skip when ready.">
        <Cloud colour={c.cloud} top={height * 0.12} size={1.1} duration={26000} delay={0} width={width} still={reduce} />
        <Cloud colour={c.cloud} top={height * 0.24} size={0.7} duration={34000} delay={-12000} width={width} still={reduce} />
        <Cloud colour={c.cloud} top={height * 0.62} size={0.9} duration={30000} delay={-6000} width={width} still={reduce} />
        <Cloud colour={c.cloud} top={height * 0.76} size={1.3} duration={40000} delay={-22000} width={width} still={reduce} />

        {/* Same mark, size and spot as the native splash, so launch flows straight in. */}
        <View pointerEvents="none" style={[styles.markWrap, { left: width / 2 - MARK / 2, top: height / 2 - MARK / 2 }]}>
          <View style={styles.coinField}>
            {COINS.map((coin, i) => (
              <Coin key={i} {...coin} colour={c.gold} still={reduce} />
            ))}
          </View>
          <Animated.Image
            source={require('@/assets/images/logo-mark.png')}
            style={[styles.mark, markStyle]}
            onLoad={() => setMarkShown(true)}
            accessibilityIgnoresInvertColors
          />
        </View>
        <Animated.View entering={reduce ? undefined : FadeIn.delay(150).duration(500)} style={[styles.textBlock, { top: height / 2 + MARK / 2 + 4 }]}>
          <Text style={[styles.brand, { color: c.text }]}>Spendy</Text>
          <Text style={[styles.title, { color: c.textMuted }]}>Getting your month ready</Text>
          <View style={[styles.track, { backgroundColor: c.track }]}>
            <Animated.View style={[styles.fill, { backgroundColor: c.accent }, barStyle]} />
          </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

// Coins rise from below the icon, sway a little and fade out.
const COINS = [
  { x: -70, delay: 0, size: 26, duration: 2600 },
  { x: 58, delay: 500, size: 20, duration: 2300 },
  { x: -20, delay: 1100, size: 16, duration: 2000 },
  { x: 88, delay: 1500, size: 24, duration: 2800 },
  { x: -96, delay: 1900, size: 18, duration: 2400 },
  { x: 24, delay: 2300, size: 22, duration: 2600 },
];

function Coin({ x, delay, size, duration, colour, still }: (typeof COINS)[number] & { colour: string; still: boolean }) {
  const t = useSharedValue(still ? 0.45 : 0);
  useEffect(() => {
    if (still) return;
    t.set(withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.out(Easing.quad) }), -1, false)));
  }, [t, delay, duration, still]);
  const style = useAnimatedStyle(() => ({
    opacity: still ? 0.6 : t.value < 0.15 ? t.value / 0.15 : 1 - (t.value - 0.15) / 0.85,
    transform: [
      { translateX: x + Math.sin(t.value * Math.PI * 2) * 8 },
      { translateY: 70 - t.value * 170 },
      { rotateY: `${t.value * 360}deg` },
      { scale: 0.8 + t.value * 0.3 },
    ],
  }));
  return (
    <Animated.View style={[styles.coin, { width: size, height: size, borderRadius: size / 2, backgroundColor: colour }, style]}>
      <Text style={{ fontFamily: Fonts.numBold, fontSize: size * 0.55, color: '#7A5200' }}>£</Text>
    </Animated.View>
  );
}

function Cloud({ colour, top, size, duration, delay, width, still }: { colour: string; top: number; size: number; duration: number; delay: number; width: number; still: boolean }) {
  const cloudW = 160 * size;
  const x = useSharedValue(still ? 0.3 : 0);
  const bob = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    x.set(withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false));
    bob.set(withRepeat(withTiming(1, { duration: 3200 + size * 900, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [x, bob, duration, delay, size, still]);
  // Each cloud starts part-way across (offset), then loops edge to edge.
  const offset = still ? 0 : ((-delay % duration) + duration) % duration / duration;
  const style = useAnimatedStyle(() => {
    const p = (x.value + offset) % 1;
    return { transform: [{ translateX: -cloudW + p * (width + cloudW) }, { translateY: bob.value * 6 }] };
  });
  const puff = (w: number, h: number, l: number, b: number) => (
    <View style={{ position: 'absolute', left: l * size, bottom: b * size, width: w * size, height: h * size, borderRadius: (h * size) / 2, backgroundColor: colour }} />
  );
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top, left: 0, width: cloudW, height: 70 * size, opacity: 0.9 }, style]}>
      {puff(150, 34, 5, 0)}
      {puff(64, 56, 22, 10)}
      {puff(78, 70, 62, 6)}
      {puff(48, 40, 112, 8)}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  markWrap: { position: 'absolute', width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center' },
  mark: { width: MARK, height: MARK },
  coinField: { position: 'absolute', width: 1, height: 1, top: MARK / 2, left: MARK / 2, alignItems: 'center', justifyContent: 'center' },
  coin: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#C98A0B' },
  textBlock: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 10 },
  brand: { fontFamily: Fonts.numBold, fontSize: 30 },
  title: { fontFamily: Fonts.medium, fontSize: 16, marginTop: -6 },
  track: { width: 180, height: 6, borderRadius: Radius.pill, overflow: 'hidden', marginTop: 8 },
  fill: { height: '100%', borderRadius: Radius.pill },
});
