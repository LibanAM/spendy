import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useStore } from '@/lib/store';

import { Txt } from './ui';

/** Top of Home and Transactions: says the data is made up, and (in demo mode) how to turn that off. */
export function SampleBanner() {
  const c = useColours();
  const { source, demo } = useStore();
  if (source !== 'sample') return null;

  if (demo) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Demo mode. Showing made-up data. Turn off in Settings"
        onPress={() => router.push('/settings')}
        style={[styles.banner, styles.demo, { backgroundColor: c.warningSoft, borderColor: c.warning }]}>
        <View style={[styles.pill, { backgroundColor: c.warning }]}>
          <Txt size={11} weight="bold" style={{ color: c.ground, letterSpacing: 0.5 }}>DEMO</Txt>
        </View>
        <Txt size={13} style={{ flex: 1 }}>
          <Txt size={13} weight="semibold">Demo mode.</Txt> Showing made-up data.
        </Txt>
        <Txt size={13} tone="accent" weight="semibold">Turn off</Txt>
      </Pressable>
    );
  }

  return (
    <Pressable onPress={() => router.push('/settings')} style={[styles.banner, { backgroundColor: c.accentSoft }]}>
        <Txt size={13} tone="accent" weight="medium">
          Showing sample data. Link your banks in Settings to see your own.
        </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: Radius.md, padding: Space.md, marginBottom: Space.md },
  demo: { flexDirection: 'row', alignItems: 'center', gap: Space.md, borderWidth: 1 },
  pill: { borderRadius: Radius.pill, paddingHorizontal: Space.sm, paddingVertical: 3 },
});
