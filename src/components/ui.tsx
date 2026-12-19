import { Pressable, StyleSheet, Text, View, type PressableProps, type TextProps, type ViewProps } from 'react-native';

import { Fonts, Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';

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

export function Bar({ ratio, colour, track, height = 8 }: { ratio: number; colour: string; track?: string; height?: number }) {
  const c = useColours();
  const w = Math.max(0, Math.min(1, ratio));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track ?? c.track, overflow: 'hidden' }}>
      <View style={{ width: `${w * 100}%`, height: '100%', borderRadius: height, backgroundColor: colour }} />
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

export function EmojiBadge({ emoji, colour, size = 38 }: { emoji: string; colour: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2.6, backgroundColor: colour + '22', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.48 }}>{emoji}</Text>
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
  button: { height: 52, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Space.lg },
});
