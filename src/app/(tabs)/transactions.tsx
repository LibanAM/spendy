import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { SectionList, StyleSheet, TextInput, View, type SectionListRenderItem } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SampleBanner } from '@/components/sample-banner';
import { TxnRow, useTxnLookups } from '@/components/txn-row';
import { Txt } from '@/components/ui';
import { Fonts, Radius, Space, type Colours } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { dayLabel } from '@/lib/money';
import { useStore } from '@/lib/store';
import type { Transaction } from '@/lib/types';

type Section = { title: string; data: Transaction[] };

export default function Transactions() {
  const c = useColours();
  const insets = useSafeAreaInsets();
  const { transactions, syncing, syncNow } = useStore();
  const lookups = useTxnLookups();
  const [q, setQ] = useState('');
  // Typing stays smooth: the list filters a moment behind the search box.
  const query = useDeferredValue(q);

  const sections = useMemo<Section[]>(() => {
    const needle = query.trim().toLowerCase();
    const list = needle
      ? transactions.filter((t) =>
          `${t.merchant} ${t.description} ${lookups.category(t.category_id).name} ${Math.abs(t.amount).toFixed(2)}`
            .toLowerCase()
            .includes(needle),
        )
      : transactions;
    const byDay = new Map<string, Transaction[]>();
    for (const t of list) {
      const day = byDay.get(t.booking_date);
      if (day) day.push(t);
      else byDay.set(t.booking_date, [t]);
    }
    return [...byDay.entries()].map(([day, data]) => ({ title: dayLabel(day), data }));
  }, [transactions, lookups, query]);

  const shape = useMemo(() => rowShapes(c), [c]);

  const renderItem = useCallback<SectionListRenderItem<Transaction, Section>>(
    ({ item, index, section }) => {
      const first = index === 0;
      const last = index === section.data.length - 1;
      return (
        <View style={first && last ? shape.only : first ? shape.first : last ? shape.last : shape.middle}>
          <TxnRow t={item} cat={lookups.category(item.category_id)} bank={lookups.bank(item.account_id)} showDate={false} />
        </View>
      );
    },
    [lookups, shape],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: Section }) => (
      <Txt tone="muted" size={13} weight="semibold" style={styles.sectionHeader}>{section.title}</Txt>
    ),
    [],
  );

  return (
    <SectionList
      style={{ backgroundColor: c.ground }}
      contentContainerStyle={{ paddingTop: insets.top + Space.sm, paddingBottom: insets.bottom + 100 }}
      sections={sections}
      keyExtractor={keyOf}
      renderItem={renderItem}
      renderSectionHeader={renderSectionHeader}
      refreshing={syncing}
      onRefresh={syncNow}
      stickySectionHeadersEnabled={false}
      keyboardDismissMode="on-drag"
      initialNumToRender={14}
      maxToRenderPerBatch={20}
      updateCellsBatchingPeriod={40}
      windowSize={11}
      removeClippedSubviews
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
      ListEmptyComponent={<Txt tone="muted" style={{ padding: Space.xl, textAlign: 'center' }}>No transactions match.</Txt>}
    />
  );
}

function keyOf(t: Transaction) {
  return t.id;
}

/** The card look for each row position, built once per colour scheme. */
function rowShapes(c: Colours) {
  const hair = StyleSheet.hairlineWidth;
  const base = { backgroundColor: c.surface, marginHorizontal: Space.lg, borderColor: c.border, borderLeftWidth: hair, borderRightWidth: hair };
  const top = { borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, borderTopWidth: hair };
  const bottom = { borderBottomLeftRadius: Radius.lg, borderBottomRightRadius: Radius.lg, borderBottomWidth: hair };
  return StyleSheet.create({
    middle: base,
    first: { ...base, ...top },
    last: { ...base, ...bottom },
    only: { ...base, ...top, ...bottom },
  });
}

const styles = StyleSheet.create({
  search: { height: 42, borderRadius: Radius.md, paddingHorizontal: Space.md, fontFamily: Fonts.regular, fontSize: 15, marginBottom: Space.md },
  sectionHeader: { paddingHorizontal: Space.lg + 4, marginTop: Space.lg, marginBottom: Space.sm },
});
