import { router } from 'expo-router';
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { spreadOver, type Counted } from '@shared/budget';

import { Space } from '@/constants/theme';
import { useLogo } from '@/hooks/use-logo';
import { SYSTEM_CATEGORIES } from '@/lib/categories';
import { dayLabel, money, shortDate, signedMoney } from '@/lib/money';
import { useStore } from '@/lib/store';
import type { Transaction } from '@/lib/types';

import { MerchantTile, Num, PressableScale, Txt } from './ui';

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
 * One transaction, or one month's share of a spread one. Takes plain props and
 * is memoised, so a long list only re-renders the rows whose transaction or
 * category actually changed.
 */
export const TxnRow = memo(function TxnRow({
  t,
  cat,
  bank,
  showDate = true,
}: {
  t: Counted<Transaction>;
  cat: CategoryLabel;
  bank?: string;
  showDate?: boolean;
}) {
  const muted = t.is_transfer;
  const logo = useLogo(t.brand_domain);
  const over = spreadOver(t);
  return (
    <PressableScale
      onPress={() => openTxn(t.id)}
      style={styles.row}>
      <MerchantTile logo={logo} emoji={cat.emoji} colour={cat.color} size={36} />
      <View style={{ flex: 1 }}>
        <View style={styles.name}>
          <Txt weight="medium" numberOfLines={1} tone={muted ? 'muted' : 'default'} style={{ flexShrink: 1 }}>
            {t.merchant}
          </Txt>
          {t.share && (
            <View style={[styles.pill, { borderColor: cat.color }]}>
              <Txt size={11} weight="semibold" tone="muted">Spread</Txt>
            </View>
          )}
        </View>
        <Txt size={12} tone="faint" numberOfLines={1}>
          {[
            ...(t.share
              ? [`Month ${t.share.n} of ${over}`, `${t.pending ? '' : 'paid '}${shortDate(t.share.paid)}`]
              : [showDate ? dayLabel(t.booking_date) : null, cat.name, bank]),
            t.pending ? 'Pending' : null,
          ].filter(Boolean).join(' · ')}
        </Txt>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Num size={16} bold={false} tone={t.amount > 0 ? 'accent' : muted ? 'muted' : 'default'}>
          {signedMoney(t.amount)}
        </Num>
        {over > 0 && <Txt size={12} tone="faint">{t.share ? `of ${money(t.share.total)}` : `over ${over} months`}</Txt>}
      </View>
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingHorizontal: Space.lg, paddingVertical: 11 },
  name: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  pill: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6 },
});
