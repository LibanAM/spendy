// Launch screen: soft clouds drift across the sky and gold £ coins float up
// behind the app icon while your week loads. With Reduce Motion on, it stays
// still. Tap anywhere to skip.

import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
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

export function CloudLoader({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const c = useColours();
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [minElapsed, setMinElapsed] = useState(false);
  const progress = useSharedValue(0);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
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

  return (
    <Animated.View exiting={FadeOut.duration(400)} style={[StyleSheet.absoluteFill, { zIndex: 1000 }]}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: c.skyBottom, experimental_backgroundImage: `linear-gradient(180deg, ${c.skyTop}, ${c.skyBottom})` }]}
        onPress={() => ready && onDone()}
        accessibilityLabel="Spendy is loading your week. Tap to skip when ready.">
        <Cloud colour={c.cloud} top={height * 0.12} size={1.1} duration={26000} delay={0} width={width} still={reduce} />
        <Cloud colour={c.cloud} top={height * 0.24} size={0.7} duration={34000} delay={-12000} width={width} still={reduce} />
        <Cloud colour={c.cloud} top={height * 0.62} size={0.9} duration={30000} delay={-6000} width={width} still={reduce} />
        <Cloud colour={c.cloud} top={height * 0.76} size={1.3} duration={40000} delay={-22000} width={width} still={reduce} />

        <View style={styles.centre}>
          <View style={styles.coinField} pointerEvents="none">
            {COINS.map((coin, i) => (
              <Coin key={i} {...coin} colour={c.gold} still={reduce} />
            ))}
          </View>
          <View style={[styles.icon, { shadowColor: c.accent }]}>
            <Image source={require('@/assets/images/logo.png')} style={styles.logo} accessibilityIgnoresInvertColors />
          </View>
          <Text style={[styles.brand, { color: c.text }]}>Spendy</Text>
          <Text style={[styles.title, { color: c.textMuted }]}>Getting your week ready</Text>
          <View style={[styles.track, { backgroundColor: c.track }]}>
            <Animated.View style={[styles.fill, { backgroundColor: c.accent }, barStyle]} />
          </View>
        </View>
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
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 },
  coinField: { position: 'absolute', width: 1, height: 1, top: '50%', marginTop: -60, alignItems: 'center', justifyContent: 'center' },
  coin: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#C98A0B' },
  icon: {
    width: 96, height: 96, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
    shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 10 },
  },
  logo: { width: 96, height: 96, borderRadius: 22 },
  brand: { fontFamily: Fonts.numBold, fontSize: 30, marginBottom: -14 },
  title: { fontFamily: Fonts.medium, fontSize: 16 },
  track: { width: 180, height: 6, borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
});
