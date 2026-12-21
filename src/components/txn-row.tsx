import { router } from 'expo-router';
import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { SYSTEM_CATEGORIES } from '@/lib/categories';
import { dayLabel, signedMoney } from '@/lib/money';
import { useStore } from '@/lib/store';
import type { Transaction } from '@/lib/types';

import { EmojiBadge, Num, Txt } from './ui';

export interface CategoryLabel {
  name: string;
  emoji: string;
  color: string;
}

const FALLBACK: CategoryLabel = { name: 'Other', emoji: '📦', color: '#64748B' };

/**
 * Category and bank names keyed by id, built once per data change so each
 * list row is a cheap lookup instead of a search through every category.
 */
export function useTxnLookups() {
  const { categories, accounts } = useStore();
  return useMemo(() => {
    const cats = new Map<string, CategoryLabel>(Object.entries(SYSTEM_CATEGORIES));
    for (const c of categories) cats.set(c.id, { name: c.name, emoji: c.emoji, color: c.color });
    const banks = new Map(accounts.map((a) => [a.id, a.institution]));
    return {
      category: (id: string) => cats.get(id) ?? FALLBACK,
      bank: (id: string) => banks.get(id),
    };
  }, [categories, accounts]);
}

function openTxn(id: string) {
  router.push({ pathname: '/transaction/[id]', params: { id } });
}

/**
 * One transaction. Takes plain props and is memoised, so a long list only
 * re-renders the rows whose transaction or category actually changed.
 */
export const TxnRow = memo(function TxnRow({
  t,
  cat,
  bank,
  showDate = true,
}: {
  t: Transaction;
  cat: CategoryLabel;
  bank?: string;
  showDate?: boolean;
}) {
  const c = useColours();
  const muted = t.is_transfer;
  return (
    <Pressable
      onPress={() => openTxn(t.id)}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surfaceMuted : 'transparent' }]}>
      <EmojiBadge emoji={cat.emoji} colour={cat.color} size={36} />
      <View style={{ flex: 1 }}>
        <Txt weight="medium" numberOfLines={1} tone={muted ? 'muted' : 'default'}>
          {t.merchant}
        </Txt>
        <Txt size={12} tone="faint" numberOfLines={1}>
          {[showDate ? dayLabel(t.booking_date) : null, cat.name, bank, t.pending ? 'Pending' : null].filter(Boolean).join(' · ')}
        </Txt>
      </View>
      <Num size={16} bold={false} tone={t.amount > 0 ? 'accent' : muted ? 'muted' : 'default'}>
        {signedMoney(t.amount)}
      </Num>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: 11 },
});
