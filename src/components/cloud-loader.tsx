// Launch screen: layered clouds rise from the bottom, then gold £ coins push
// up out of them on speed trails and settle into the app icon's three-coin
// pattern, floating gently while your month loads. A few small coins keep
// drifting up out of the clouds. With Reduce Motion on, it stays still.
// Tap anywhere to skip.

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

const MIN_SHOW_MS = 2400;

// Same teal as the native splash (app.json) and the app icon.
const SKY_TOP = [0x16, 0x86, 0x7a] as const;
const SKY_BOTTOM = [0x0a, 0x4f, 0x48] as const;
const SPLASH = '#12786D';
const BANDS = 20;

export function CloudLoader({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [minElapsed, setMinElapsed] = useState(false);
  const [laidOut, setLaidOut] = useState(false);
  const progress = useSharedValue(0);

  // Keep the native splash (flat teal) up until this screen has drawn its
  // first frame, so the hand-over is seamless.
  useEffect(() => {
    if (!laidOut) return;
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => SplashScreen.hideAsync().catch(() => {})));
    return () => cancelAnimationFrame(raf);
  }, [laidOut]);
  useEffect(() => {
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 900);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setMinElapsed(true), reduce ? 600 : MIN_SHOW_MS);
    progress.set(withDelay(reduce ? 0 : 1500, withTiming(0.75, { duration: reduce ? 300 : MIN_SHOW_MS - 1500, easing: Easing.out(Easing.cubic) })));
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

  // Coins sit around the middle-top of the screen, like the icon.
  const cx = width / 2;
  const topY = height * 0.2;
  const textTop = height * 0.507;

  return (
    <Animated.View exiting={FadeOut.duration(400)} style={[StyleSheet.absoluteFill, { zIndex: 1000 }]} onLayout={() => setLaidOut(true)}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: SPLASH }]}
        onPress={() => ready && onDone()}
        accessibilityLabel="Spendy is loading your month. Tap to skip when ready.">
        <Sky />

        <CloudLayer width={width} circles={BACK} fill="#8FCBC2" opacity={0.7} rectTop={735} delay={0} drift={7000} still={reduce} />

        {/* Coins rise from behind the middle and front clouds. */}
        <RisingCoin left={cx - 92} top={topY + 92} size={66} delay={750} bobDelay={2200} trails={[18, 41]} trailH={[80, 90]} trailW={[7, 8]} tilt={-14} still={reduce} />
        <RisingCoin left={cx - 50} top={topY} size={100} delay={500} bobDelay={1900} trails={[22, 45, 68]} trailH={[120, 135, 120]} trailW={[10, 11, 10]} tilt={0} still={reduce} />
        <RisingCoin left={cx + 50} top={topY + 72} size={52} delay={1000} bobDelay={2500} trails={[12, 34]} trailH={[70, 80]} trailW={[6, 7]} tilt={16} still={reduce} />
        {!reduce && AMBIENT.map((a, i) => <AmbientCoin key={i} {...a} left={cx + a.dx} top={height * 0.62} />)}

        <CloudLayer width={width} circles={MID} fill="#D7EEEA" opacity={1} rectTop={815} delay={100} drift={8000} still={reduce} />
        <CloudLayer width={width} circles={FRONT} fill="#F1F8F6" opacity={1} rectTop={900} delay={200} drift={9000} still={reduce} />

        <Animated.View entering={reduce ? undefined : FadeIn.delay(1500).duration(700)} style={[styles.textBlock, { top: textTop }]}>
          <Text style={styles.brand}>Spendy</Text>
          <Text style={styles.title}>Getting your month ready</Text>
          <View style={styles.track}>
            <Animated.View style={[styles.fill, barStyle]} />
          </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** Top-to-bottom teal, drawn as thin bands that fade in over the flat splash colour. */
function Sky() {
  const { height } = useWindowDimensions();
  const bands = Array.from({ length: BANDS }, (_, i) => {
    const t = i / (BANDS - 1);
    const ch = (k: 0 | 1 | 2) => Math.round(SKY_TOP[k] + (SKY_BOTTOM[k] - SKY_TOP[k]) * t);
    return `rgb(${ch(0)},${ch(1)},${ch(2)})`;
  });
  return (
    <Animated.View entering={FadeIn.duration(500)} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bands.map((col, i) => (
        <View key={i} style={{ height: height / BANDS + 1, backgroundColor: col }} />
      ))}
    </Animated.View>
  );
}

// Cloud bumps as [centre x, centre y, radius] in the icon's own units
// (a 1024 square), so the screen's clouds match the app icon.
type Puff = readonly [number, number, number];
const BACK: Puff[] = [[-10, 740, 80], [130, 715, 95], [285, 735, 70], [420, 705, 100], [585, 730, 80], [735, 710, 105], [900, 725, 85], [1050, 740, 80]];
const MID: Puff[] = [[50, 810, 85], [215, 785, 105], [375, 810, 80], [530, 793, 95], [690, 813, 78], [845, 785, 110], [1020, 803, 90]];
const FRONT: Puff[] = [[-5, 888, 95], [165, 892, 80], [320, 870, 110], [505, 888, 90], [670, 874, 105], [855, 892, 85], [1030, 878, 100]];
const BOX = 300; // px height of the cloud area
const UNIT_TOP = 560; // icon y where the cloud area starts
const SCALE = BOX / 464; // px per icon unit

function CloudLayer({ width, circles, fill, opacity, rectTop, delay, drift, still }: { width: number; circles: Puff[]; fill: string; opacity: number; rectTop: number; delay: number; drift: number; still: boolean }) {
  const rise = useSharedValue(still ? 0 : 140);
  const x = useSharedValue(still ? 0 : -14);
  useEffect(() => {
    if (still) return;
    rise.set(withDelay(delay, withTiming(0, { duration: 1000, easing: Easing.out(Easing.cubic) })));
    x.set(withRepeat(withTiming(14, { duration: drift, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [rise, x, delay, drift, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: rise.value }, { translateX: x.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.clouds, { left: -20, width: width + 40, opacity }, style]}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: (rectTop - UNIT_TOP) * SCALE, bottom: 0, backgroundColor: fill }} />
      {circles.map(([px, py, r], i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            width: 2 * r * SCALE,
            height: 2 * r * SCALE,
            borderRadius: r * SCALE,
            left: 20 + width / 2 + (px - 512) * SCALE - r * SCALE,
            top: (py - r - UNIT_TOP) * SCALE,
            backgroundColor: fill,
          }}
        />
      ))}
    </Animated.View>
  );
}

/** A big coin on speed trails that pushes up out of the clouds and then floats. */
function RisingCoin({ left, top, size, delay, bobDelay, trails, trailH, trailW, tilt, still }: {
  left: number; top: number; size: number; delay: number; bobDelay: number; trails: number[]; trailH: number[]; trailW: number[]; tilt: number; still: boolean;
}) {
  const rise = useSharedValue(still ? 0 : 300);
  const bob = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    rise.set(withDelay(delay, withTiming(0, { duration: 1400, easing: Easing.out(Easing.exp) })));
    bob.set(withDelay(bobDelay, withRepeat(withTiming(-8, { duration: 3400, easing: Easing.inOut(Easing.sin) }), -1, true)));
  }, [rise, bob, delay, bobDelay, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: rise.value + bob.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left, top, width: size, height: size }, style]}>
      {trails.map((x, i) => (
        <Trail key={i} left={x} top={size - 4} width={trailW[i]} height={trailH[i]} />
      ))}
      <GoldCoin size={size} tilt={tilt} />
    </Animated.View>
  );
}

/** A trail fading out downwards, built from a few stacked slices (no gradient library needed). */
function Trail({ left, top, width, height }: { left: number; top: number; width: number; height: number }) {
  const n = 6;
  return (
    <View style={{ position: 'absolute', left, top, width, height, borderRadius: width / 2, overflow: 'hidden' }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ height: height / n + 1, backgroundColor: '#FFE7A3', opacity: 0.85 * (1 - i / n) }} />
      ))}
    </View>
  );
}

function GoldCoin({ size, tilt }: { size: number; tilt: number }) {
  const inner = size * 0.91;
  const ring = size * 0.72;
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size / 2, backgroundColor: '#C98A0B', alignItems: 'center', justifyContent: 'center',
        transform: [{ rotate: `${tilt}deg` }], shadowColor: '#04302B', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 6 },
      }}>
      <View style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: '#F2BC45', alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: ring, height: ring, borderRadius: ring / 2, borderWidth: Math.max(2, size * 0.04), borderColor: 'rgba(201,138,11,0.6)' }} />
        <Text style={{ fontFamily: Fonts.numBold, fontSize: size * 0.58, color: '#8A5A00', includeFontPadding: false }}>£</Text>
      </View>
    </View>
  );
}

// Small coins that keep floating up out of the clouds and fade.
const AMBIENT = [
  { dx: -125, size: 14, delay: 1600 },
  { dx: 105, size: 18, delay: 2300 },
  { dx: -5, size: 12, delay: 2900 },
  { dx: -75, size: 16, delay: 3400 },
  { dx: 60, size: 13, delay: 3900 },
];

function AmbientCoin({ left, top, size, delay }: { left: number; top: number; size: number; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withRepeat(withTiming(1, { duration: 3200, easing: Easing.out(Easing.quad) }), -1, false)));
  }, [t, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : t.value < 0.15 ? t.value / 0.15 : 1 - (t.value - 0.15) / 0.85,
    transform: [{ translateY: 40 - t.value * 230 }, { scale: 0.6 + t.value * 0.4 }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.ambient, { left, top, width: size, height: size, borderRadius: size / 2 }, style]} />;
}

const styles = StyleSheet.create({
  clouds: { position: 'absolute', bottom: 0, height: BOX, overflow: 'hidden' },
  ambient: { position: 'absolute', backgroundColor: '#F2BC45', borderWidth: 2, borderColor: '#C98A0B' },
  textBlock: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 8 },
  brand: { fontFamily: Fonts.numBold, fontSize: 34, color: '#FFFFFF', letterSpacing: -0.5 },
  title: { fontFamily: Fonts.medium, fontSize: 15, color: '#CDE9E4' },
  track: { width: 180, height: 6, borderRadius: Radius.pill, overflow: 'hidden', marginTop: 8, backgroundColor: 'rgba(255,255,255,0.22)' },
  fill: { height: '100%', borderRadius: Radius.pill, backgroundColor: '#5FD3BF' },
});
