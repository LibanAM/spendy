import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Platform, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextProps, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Fonts, Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * A Pressable that dips to 97% and dims to 85% while held (0.12 s), springs
 * back on release, and gives a light tap on iPhone. With Reduce Motion on it
 * only dims, and doesn't move.
 */
export function PressableScale({ style, onPressIn, onPressOut, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const down = useSharedValue(0);
  const anim = useAnimatedStyle(() => ({
    opacity: 1 - down.value * 0.15,
    transform: reduce ? [] : [{ scale: 1 - down.value * 0.03 }],
  }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        down.set(withTiming(1, { duration: 120 }));
        if (Platform.OS === 'ios') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        down.set(withTiming(0, { duration: 160 }));
        onPressOut?.(e);
      }}
      style={[style, anim]}
    />
  );
}

type Tone = 'default' | 'muted' | 'faint' | 'accent' | 'over' | 'warning' | 'inverse';

export function Txt({
  tone = 'default',
  weight = 'regular',
  size = 15,
  style,
  ...rest
}: TextProps & { tone?: Tone; weight?: 'regular' | 'medium' | 'semibold' | 'bold'; size?: number }) {
  const c = useColours();
  const colour = {
    default: c.text, muted: c.textMuted, faint: c.textFaint, accent: c.accent,
    over: c.over, warning: c.warning, inverse: c.summaryText,
  }[tone];
  return <Text {...rest} style={[{ color: colour, fontFamily: Fonts[weight], fontSize: size, lineHeight: size * 1.35 }, style]} />;
}

/** Numbers use Space Grotesk with tabular figures so columns line up. */
export function Num({ size = 17, bold = true, tone = 'default', style, ...rest }: TextProps & { size?: number; bold?: boolean; tone?: Tone }) {
  return (
    <Txt
      {...rest}
      tone={tone}
      size={size}
      style={[{ fontFamily: bold ? Fonts.numBold : Fonts.numMedium, fontVariant: ['tabular-nums'], lineHeight: size * 1.2 }, style]}
    />
  );
}

export function Card({ style, ...rest }: ViewProps) {
  const c = useColours();
  return <View {...rest} style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }, style]} />;
}

export function SectionTitle({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Txt tone="muted" weight="semibold" size={13} style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
        {children}
      </Txt>
      {right}
    </View>
  );
}

/** A section heading in the display face, with an optional control on the right. */
export function Heading({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View style={styles.heading}>
      <Txt size={18} weight="semibold" style={{ fontFamily: Fonts.numBold, letterSpacing: -0.2 }}>
        {children}
      </Txt>
      {right}
    </View>
  );
}

/** Round 44pt button with an SF Symbol, used for month and week arrows. */
export function CircleButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: SymbolViewProps['name'];
  label: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const c = useColours();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.circle,
        { borderColor: c.border, backgroundColor: pressed ? c.surfaceMuted : c.surface, opacity: disabled ? 0.4 : 1 },
      ]}>
      <SymbolView name={icon} tintColor={c.text} size={17} weight="semibold" />
    </Pressable>
  );
}

export function Bar({
  ratio, colour, track, height = 8, more, pending,
}: {
  ratio: number; colour: string; track?: string; height?: number;
  /** The end of the first stretch that is not cleared yet, as a share (0 to 1) of that stretch. Drawn darker. */
  pending?: { share: number; colour: string };
  /** A second stretch after the first, for what is still to come. */
  more?: { ratio: number; colour: string; opacity?: number };
}) {
  const c = useColours();
  const w = Math.max(0, Math.min(1, ratio));
  const w2 = more ? Math.max(0, Math.min(1 - w, more.ratio)) : 0;
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track ?? c.track, overflow: 'hidden', flexDirection: 'row' }}>
      <View style={{ width: `${w * 100}%`, height: '100%', borderRadius: height, backgroundColor: colour, overflow: 'hidden', flexDirection: 'row' }}>
        {pending && pending.share > 0 && (
          <View testID="bar-pending" style={{ marginLeft: 'auto', width: `${Math.min(1, pending.share) * 100}%`, height: '100%', backgroundColor: pending.colour }} />
        )}
      </View>
      {more && <View style={{ width: `${w2 * 100}%`, height: '100%', backgroundColor: more.colour, opacity: more.opacity ?? 1 }} />}
    </View>
  );
}

export function Button({
  title,
  kind = 'primary',
  style,
  disabled,
  ...rest
}: PressableProps & { title: string; kind?: 'primary' | 'secondary' | 'danger' }) {
  const c = useColours();
  const bg = kind === 'primary' ? c.accent : kind === 'danger' ? c.overSoft : c.surfaceMuted;
  const fg = kind === 'primary' ? '#FFFFFF' : kind === 'danger' ? c.over : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...rest}
      style={(state) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : state.pressed ? 0.85 : 1 },
        typeof style === 'function' ? style(state) : style,
      ]}>
      <Text style={{ color: fg, fontFamily: Fonts.semibold, fontSize: 16 }}>{title}</Text>
    </Pressable>
  );
}

/** A category's emoji in a soft tile, ringed in the category's colour. */
export function EmojiBadge({ emoji, colour, size = 38 }: { emoji: string; colour: string; size?: number }) {
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size / 2.8, backgroundColor: colour + '2E',
        borderWidth: 2, borderColor: colour, alignItems: 'center', justifyContent: 'center',
      }}>
      <Text style={{ fontSize: size * 0.46 }}>{emoji}</Text>
    </View>
  );
}

/**
 * A payment's picture: the shop's logo on a white tile with a small category
 * badge in the corner, or just the category tile when there is no logo (or it
 * won't load).
 */
export function MerchantTile({ logo, emoji, colour, size = 36 }: { logo: string | null; emoji: string; colour: string; size?: number }) {
  const c = useColours();
  const [broken, setBroken] = useState<string | null>(null);
  if (!logo || broken === logo) return <EmojiBadge emoji={emoji} colour={colour} size={size} />;
  const badge = Math.round(size * 0.5);
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          width: size, height: size, borderRadius: size / 2.8, backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.border, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
        }}>
        <Image
          testID="merchant-logo"
          source={{ uri: logo }}
          accessibilityIgnoresInvertColors
          contentFit="contain"
          style={{ width: size * 0.72, height: size * 0.72 }}
          onError={() => setBroken(logo)}
        />
      </View>
      <View
        testID="category-badge"
        style={{
          position: 'absolute', right: -size * 0.1, bottom: -size * 0.1, width: badge, height: badge, borderRadius: badge / 2,
          backgroundColor: colour + '66', borderWidth: 2, borderColor: c.surface, alignItems: 'center', justifyContent: 'center',
        }}>
        <Text style={{ fontSize: badge * 0.5 }}>{emoji}</Text>
      </View>
    </View>
  );
}

export function Divider() {
  const c = useColours();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: 66 }} />;
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Space.xl, marginBottom: Space.sm, paddingHorizontal: 4 },
  heading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Space.md, marginTop: Space.xl, marginBottom: Space.sm, paddingHorizontal: 2 },
  circle: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  button: { height: 52, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Space.lg },
});
