import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { SYSTEM_CATEGORIES } from '@/lib/categories';
import { dayLabel, signedMoney } from '@/lib/money';
import { useStore } from '@/lib/store';
import type { Transaction } from '@/lib/types';

import { EmojiBadge, Num, Txt } from './ui';

export function TxnRow({ t, showDate = true }: { t: Transaction; showDate?: boolean }) {
  const c = useColours();
  const { categories, accounts } = useStore();
  const cat = categories.find((x) => x.id === t.category_id) ?? SYSTEM_CATEGORIES[t.category_id] ?? { name: 'Other', emoji: '📦', color: '#64748B' };
  const acct = accounts.find((a) => a.id === t.account_id);
  const muted = t.is_transfer;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: t.id } })}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surfaceMuted : 'transparent' }]}>
      <EmojiBadge emoji={cat.emoji} colour={cat.color} size={36} />
      <View style={{ flex: 1 }}>
        <Txt weight="medium" numberOfLines={1} tone={muted ? 'muted' : 'default'}>
          {t.merchant}
        </Txt>
        <Txt size={12} tone="faint" numberOfLines={1}>
          {[showDate ? dayLabel(t.booking_date) : null, cat.name, acct?.institution, t.pending ? 'Pending' : null].filter(Boolean).join(' · ')}
        </Txt>
      </View>
      <Num size={16} bold={false} tone={t.amount > 0 ? 'accent' : muted ? 'muted' : 'default'}>
        {signedMoney(t.amount)}
      </Num>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: 11 },
});
