import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useStore } from '@/lib/store';

import { Txt } from './ui';

export function SampleBanner() {
  const c = useColours();
  const { source } = useStore();
  if (source !== 'sample') return null;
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
});
