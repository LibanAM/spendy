import { useRef, useState, type ComponentRef } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type LayoutChangeEvent } from 'react-native';

import { Fonts, Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { CATEGORY_COLOURS, CATEGORY_EMOJIS, lastEmoji } from '@/lib/categories';
import { parseMoney } from '@/lib/money';

import { DONE_BAR, KeyboardDoneBar } from './keyboard-done';
import { Button, EmojiBadge, SectionTitle, Txt } from './ui';

export interface CategoryDraft {
  name: string;
  emoji: string;
  color: string;
  monthly_budget: number | null;
}

/**
 * The add and edit sheets share this: any emoji (typed or picked), a name,
 * a monthly budget and a colour.
 */
export function CategoryForm({
  title,
  initial,
  takenNames,
  submitLabel,
  onSubmit,
  usedColours,
  onDelete,
}: {
  title: string;
  initial: CategoryDraft;
  /** Other categories' names, lower case, to stop duplicates. */
  takenNames: Set<string>;
  submitLabel: string;
  onSubmit: (d: CategoryDraft) => Promise<void>;
  /** Colours other categories already use; they're shown faded so each category can stand out. */
  usedColours?: Set<string>;
  /** When given, shows a Delete button (it should do the deleting and close the sheet). */
  onDelete?: () => Promise<void>;
}) {
  const c = useColours();
  const [name, setName] = useState(initial.name);
  const [emoji, setEmoji] = useState(initial.emoji);
  const [colour, setColour] = useState(initial.color);
  const [budget, setBudget] = useState(initial.monthly_budget != null ? String(initial.monthly_budget) : '');
  const [saving, setSaving] = useState(false);
  const emojiInput = useRef<ComponentRef<typeof TextInput>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const fieldTops = useRef<Record<string, number>>({});

  // The keyboard covers the lower half of the sheet, so when a field gets
  // focus, scroll it up to the top part of the visible area.
  const track = (key: string, e: LayoutChangeEvent) => {
    fieldTops.current[key] = e.nativeEvent.layout.y;
  };
  const reveal = (key: string) => {
    const y = fieldTops.current[key];
    if (y == null) return;
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, y - 90), animated: true }), 120);
  };

  const clash = takenNames.has(name.trim().toLowerCase());
  const canSave = name.trim().length > 0 && !clash && !!emoji && !saving;
  const swatches = CATEGORY_COLOURS.includes(colour) ? CATEGORY_COLOURS : [colour, ...CATEGORY_COLOURS];
  const used = usedColours ?? new Set<string>();

  const save = async () => {
    setSaving(true);
    try {
      await onSubmit({ name: name.trim(), emoji, color: colour, monthly_budget: budget.trim() ? parseMoney(budget) : null });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert(`Delete ${name.trim() || 'this category'}?`, 'Its transactions move to Other, and its budget is removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void onDelete?.() },
    ]);

  return (
    <ScrollView
      ref={scroll}
      style={{ backgroundColor: c.ground }}
      contentContainerStyle={{ padding: Space.xl, paddingBottom: 60 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets>
      <Txt size={22} weight="bold">{title}</Txt>

      <View style={styles.preview}>
        <Pressable accessibilityRole="button" accessibilityLabel="Type an emoji" onPress={() => emojiInput.current?.focus()}>
          <EmojiBadge emoji={emoji || '❔'} colour={colour} size={72} />
        </Pressable>
        <Txt size={18} weight="semibold" style={{ marginTop: Space.sm }}>{name.trim() || 'Category name'}</Txt>
      </View>

      <SectionTitle>Icon</SectionTitle>
      <TextInput
        ref={emojiInput}
        onFocus={() => reveal('icon')}
        onLayout={(e) => track('icon', e)}
        value={emoji}
        onChangeText={(t) => setEmoji(lastEmoji(t))}
        placeholder="Type any emoji"
        placeholderTextColor={c.textFaint}
        autoCorrect={false}
        autoCapitalize="none"
        spellCheck={false}
        accessibilityLabel="Emoji"
        style={[styles.input, styles.emojiInput, { backgroundColor: c.surface, borderColor: c.border, color: c.text }]}
      />
      <Txt size={12} tone="faint" style={{ marginTop: 6, marginBottom: Space.md }}>
        Tap the box, then the 😀 key on your keyboard to use any emoji. Or pick one:
      </Txt>
      <View style={styles.wrap}>
        {CATEGORY_EMOJIS.map((e) => (
          <Pressable
            key={e}
            accessibilityRole="button"
            accessibilityLabel={`Use ${e}`}
            onPress={() => setEmoji(e)}
            style={[styles.emoji, { backgroundColor: emoji === e ? colour + '33' : c.surface, borderColor: emoji === e ? colour : c.border }]}>
            <Text style={{ fontSize: 22 }}>{e}</Text>
          </Pressable>
        ))}
      </View>

      <SectionTitle>Name</SectionTitle>
      <TextInput
        onFocus={() => reveal('name')}
        onLayout={(e) => track('name', e)}
        value={name}
        onChangeText={setName}
        placeholder="e.g. Pets, Gifts, Travel"
        placeholderTextColor={c.textFaint}
        maxLength={30}
        accessibilityLabel="Name"
        style={[styles.input, { backgroundColor: c.surface, borderColor: c.border, color: c.text }]}
      />
      {clash && <Txt tone="over" size={12} style={{ marginTop: 4 }}>You already have a category with that name.</Txt>}

      <SectionTitle>Monthly budget (optional)</SectionTitle>
      <View onLayout={(e) => track('budget', e)} style={[styles.input, styles.moneyRow, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Txt tone="muted" size={17}>£</Txt>
        <TextInput
          onFocus={() => reveal('budget')}
          value={budget}
          onChangeText={setBudget}
          keyboardType="decimal-pad"
          inputAccessoryViewID={DONE_BAR}
          placeholder="0.00"
          placeholderTextColor={c.textFaint}
          accessibilityLabel="Monthly budget"
          style={{ flex: 1, color: c.text, fontFamily: Fonts.numMedium, fontSize: 17 }}
        />
      </View>

      <SectionTitle>Colour</SectionTitle>
      <View style={styles.wrap}>
        {swatches.map((col) => (
          <Pressable
            key={col}
            accessibilityRole="button"
            accessibilityLabel={`Colour ${col}`}
            accessibilityState={{ selected: colour === col }}
            onPress={() => setColour(col)}
            style={[
              styles.swatch,
              { backgroundColor: col, borderColor: colour === col ? c.text : 'transparent', opacity: used.has(col.toLowerCase()) && colour !== col ? 0.35 : 1 },
            ]}
          />
        ))}
      </View>
      {used.size > 0 && <Txt size={12} tone="faint" style={{ marginTop: 8 }}>Faded colours are already used by another category.</Txt>}

      <Button title={submitLabel} onPress={save} disabled={!canSave} style={{ marginTop: Space.xl }} />
      {onDelete && <Button title="Delete category" kind="danger" onPress={confirmDelete} style={{ marginTop: Space.md }} />}
      <KeyboardDoneBar />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', marginVertical: Space.lg },
  input: { height: 50, borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: Space.md, fontFamily: Fonts.regular, fontSize: 17 },
  emojiInput: { fontSize: 24, textAlign: 'center' },
  moneyRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 3 },
  emoji: { width: 46, height: 46, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
