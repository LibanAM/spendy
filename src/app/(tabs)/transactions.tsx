import { useMemo, useState } from 'react';
import { SectionList, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SampleBanner } from '@/components/sample-banner';
import { TxnRow } from '@/components/txn-row';
import { Txt } from '@/components/ui';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { dayLabel } from '@/lib/money';
import { useStore } from '@/lib/store';

export default function Transactions() {
  const c = useColours();
  const insets = useSafeAreaInsets();
  const { transactions, categories, syncing, syncNow } = useStore();
  const [q, setQ] = useState('');

  const sections = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const catName = (id: string) => categories.find((x) => x.id === id)?.name.toLowerCase() ?? id;
    const list = needle
      ? transactions.filter((t) => `${t.merchant} ${t.description} ${catName(t.category_id)} ${Math.abs(t.amount).toFixed(2)}`.toLowerCase().includes(needle))
      : transactions;
    const byDay = new Map<string, typeof list>();
    for (const t of list) byDay.set(t.booking_date, [...(byDay.get(t.booking_date) ?? []), t]);
    return [...byDay.entries()].map(([day, data]) => ({ title: dayLabel(day), data }));
  }, [transactions, categories, q]);

  return (
    <SectionList
      style={{ backgroundColor: c.ground }}
      contentContainerStyle={{ paddingTop: insets.top + Space.sm, paddingBottom: insets.bottom + 100 }}
      sections={sections}
      keyExtractor={(t) => t.id}
      refreshing={syncing}
      onRefresh={syncNow}
      stickySectionHeadersEnabled={false}
      keyboardDismissMode="on-drag"
      ListHeaderComponent={
        <View style={{ paddingHorizontal: Space.lg }}>
          <Txt size={30} weight="bold" style={{ marginBottom: Space.md }}>Transactions</Txt>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search merchant, category or amount"
            placeholderTextColor={c.textFaint}
            clearButtonMode="while-editing"
            style={[styles.search, { backgroundColor: c.surfaceMuted, color: c.text }]}
          />
          <SampleBanner />
        </View>
      }
      renderSectionHeader={({ section }) => (
        <Txt tone="muted" size={13} weight="semibold" style={styles.sectionHeader}>{section.title}</Txt>
      )}
      renderItem={({ item, index, section }) => (
        <View
          style={[
            { backgroundColor: c.surface, marginHorizontal: Space.lg, borderColor: c.border, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
            index === 0 && { borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, borderTopWidth: StyleSheet.hairlineWidth },
            index === section.data.length - 1 && { borderBottomLeftRadius: Radius.lg, borderBottomRightRadius: Radius.lg, borderBottomWidth: StyleSheet.hairlineWidth },
          ]}>
          <TxnRow t={item} showDate={false} />
        </View>
      )}
      ListEmptyComponent={<Txt tone="muted" style={{ padding: Space.xl, textAlign: 'center' }}>No transactions match.</Txt>}
    />
  );
}

const styles = StyleSheet.create({
  search: { height: 42, borderRadius: Radius.md, paddingHorizontal: Space.md, fontFamily: Fonts.regular, fontSize: 15, marginBottom: Space.md },
  sectionHeader: { paddingHorizontal: Space.lg + 4, marginTop: Space.lg, marginBottom: Space.sm },
});
