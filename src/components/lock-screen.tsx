import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { useLock } from '@/lib/app-lock';

import { Button, Txt } from './ui';

/**
 * Sits over the whole app. While Spendy is locked it asks for Face ID; while
 * the app is out of the foreground (app switcher) it just hides the numbers.
 */
export function LockScreen() {
  const c = useColours();
  const { ready, locked, covered, unlock } = useLock();

  // Ask as soon as the lock screen appears. If you cancel, the button asks again.
  useEffect(() => {
    if (locked) void unlock();
  }, [locked, unlock]);

  if (!ready || !(locked || covered)) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: c.ground }]} accessibilityViewIsModal>
      <Image source={require('@/assets/images/icon.png')} style={styles.icon} accessibilityLabel="Spendy" />
      <Txt size={30} weight="bold" style={{ marginTop: Space.xl, textAlign: 'center' }}>Spendy is locked</Txt>
      <Txt tone="muted" style={{ marginTop: Space.sm, textAlign: 'center', maxWidth: 260 }}>
        Your spending stays private. Unlock to see this month.
      </Txt>
      <View style={{ flex: 1 }} />
      {locked && (
        <>
          <View style={[styles.glyph, { backgroundColor: c.surface, borderColor: c.border }]}>
            <SymbolView name="faceid" tintColor={c.accent} size={44} weight="light" />
          </View>
          <Button title="Unlock with Face ID" onPress={() => void unlock()} style={{ alignSelf: 'stretch' }} />
          <Txt tone="faint" size={13} style={{ marginTop: Space.md, textAlign: 'center' }}>
            If Face ID doesn’t work, iOS offers your passcode.
          </Txt>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingTop: 140, paddingBottom: 56, paddingHorizontal: Space.xxl, zIndex: 100 },
  icon: { width: 112, height: 112, borderRadius: 26 },
  glyph: { width: 88, height: 88, borderRadius: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: Space.xl },
});
