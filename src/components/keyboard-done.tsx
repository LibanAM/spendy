import { InputAccessoryView, Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';

import { Txt } from './ui';

/** Give a number field `inputAccessoryViewID={DONE_BAR}` to show this bar above its keyboard. */
export const DONE_BAR = 'spendy-done';

/**
 * iOS number pads have no return key, so this puts a Done button above the
 * keyboard. Tapping it closes the keyboard, which saves the field (on blur).
 * Render it once per screen.
 */
export function KeyboardDoneBar() {
  const c = useColours();
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={DONE_BAR}>
      <View style={[styles.bar, { backgroundColor: c.surfaceMuted, borderTopColor: c.border }]}>
        <Pressable accessibilityRole="button" onPress={() => Keyboard.dismiss()} hitSlop={12} style={styles.done}>
          <Txt size={17} weight="semibold" tone="accent">Done</Txt>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'flex-end', borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: Space.lg },
  done: { height: 44, justifyContent: 'center', paddingHorizontal: Space.sm },
});
