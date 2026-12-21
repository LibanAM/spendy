import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, EmojiBadge, SectionTitle, Txt } from '@/components/ui';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { CATEGORY_COLOURS, CATEGORY_EMOJIS } from '@/lib/categories';
import { parseMoney } from '@/lib/money';
import { useStore } from '@/lib/store';

export default function AddCategory() {
  const c = useColours();
  const { addCategory, categories } = useStore();
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [colour, setColour] = useState(CATEGORY_COLOURS[(categories.length + 3) % CATEGORY_COLOURS.length]);
  const [emoji, setEmoji] = useState('🎁');
  const [saving, setSaving] = useState(false);

  const clash = categories.some((x) => x.name.toLowerCase() === name.trim().toLowerCase());
  const canSave = name.trim().length > 0 && !clash && !saving;

  const save = async () => {
    setSaving(true);
    try {
      await addCategory({ name, emoji, color: colour, monthly_budget: budget.trim() ? parseMoney(budget) : null });
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: c.ground }} contentContainerStyle={{ padding: Space.xl, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Txt size={22} weight="bold">New category</Txt>

      <View style={styles.preview}>
        <EmojiBadge emoji={emoji} colour={colour} size={64} />
        <Txt size={18} weight="semibold" style={{ marginTop: Space.sm }}>{name.trim() || 'Category name'}</Txt>
      </View>

      <SectionTitle>Name</SectionTitle>
      <TextInput
        value={name}
        onChangeText={setName}
        autoFocus
        placeholder="e.g. Pets, Gifts, Travel"
        placeholderTextColor={c.textFaint}
        maxLength={30}
        style={[styles.input, { backgroundColor: c.surface, borderColor: c.border, color: c.text }]}
      />
      {clash && <Txt tone="over" size={12} style={{ marginTop: 4 }}>You already have a category with that name.</Txt>}

      <SectionTitle>Monthly budget (optional)</SectionTitle>
      <View style={[styles.input, styles.moneyRow, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Txt tone="muted" size={17}>£</Txt>
        <TextInput
          value={budget}
          onChangeText={setBudget}
          keyboardType="decimal-pad"
          placeholder="0.00"
          placeholderTextColor={c.textFaint}
          style={{ flex: 1, color: c.text, fontFamily: Fonts.numMedium, fontSize: 17 }}
        />
      </View>

      <SectionTitle>Colour</SectionTitle>
      <View style={styles.wrap}>
        {CATEGORY_COLOURS.map((col) => (
          <Pressable
            key={col}
            accessibilityLabel={`Colour ${col}`}
            onPress={() => setColour(col)}
            style={[styles.swatch, { backgroundColor: col, borderColor: colour === col ? c.text : 'transparent' }]}
          />
        ))}
      </View>

      <SectionTitle>Icon</SectionTitle>
      <View style={styles.wrap}>
        {CATEGORY_EMOJIS.map((e) => (
          <Pressable
            key={e}
            onPress={() => setEmoji(e)}
            style={[styles.emoji, { backgroundColor: emoji === e ? colour + '33' : c.surface, borderColor: emoji === e ? colour : c.border }]}>
            <Text style={{ fontSize: 22 }}>{e}</Text>
          </Pressable>
        ))}
      </View>

      <Button title="Add category" onPress={save} disabled={!canSave} style={{ marginTop: Space.xl }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', marginVertical: Space.lg },
  input: { height: 50, borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: Space.md, fontFamily: Fonts.regular, fontSize: 17 },
  moneyRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 38, height: 38, borderRadius: 19, borderWidth: 3 },
  emoji: { width: 46, height: 46, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
