import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { isSpending } from '@shared/budget';
import { ruleKeyFor } from '@shared/categorise';

import { SpreadSection } from '@/components/spread-section';
import { useTxnLookups } from '@/components/txn-row';
import { Button, Card, EmojiBadge, MerchantTile, Num, SectionTitle, Txt } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useLogo } from '@/hooks/use-logo';
import { useColours } from '@/hooks/use-theme';
import { SYSTEM_CATEGORIES } from '@/lib/categories';
import { dayLabel, signedMoney } from '@/lib/money';
import { useStore } from '@/lib/store';

export default function TransactionSheet() {
  const c = useColours();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { transactions, categories, accounts, rules, recategorise, setTransfer } = useStore();
  const t = transactions.find((x) => x.id === id);
  const lookups = useTxnLookups();
  const [remember, setRemember] = useState(true);
  const logo = useLogo(t?.brand_domain);
  if (!t) return <Txt style={{ padding: Space.xl }}>Transaction not found.</Txt>;
  const acct = accounts.find((a) => a.id === t.account_id);
  const choices = [...categories].sort((a, b) => a.sort - b.sort);
  const ruleKey = ruleKeyFor({ description: t.description, merchant_name: t.merchant, amount: t.amount });
  const alwaysTransfer = rules.some((r) => r.match === ruleKey && r.category_id === 'transfer');
  const own = choices.find((x) => x.id === t.category_id) ?? SYSTEM_CATEGORIES[t.category_id];

  const pick = async (categoryId: string) => {
    await recategorise(t.id, categoryId, remember);
    router.back();
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.ground }}
      contentContainerStyle={{ padding: Space.xl, paddingBottom: 60 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets>
      <View style={{ alignItems: 'center', gap: 2, marginBottom: Space.lg }}>
        {logo && own && (
          <View style={{ marginBottom: Space.md }}>
            <MerchantTile logo={logo} emoji={own.emoji} colour={own.color} size={72} />
          </View>
        )}
        <Txt size={20} weight="semibold" style={{ textAlign: 'center' }}>{t.merchant}</Txt>
        {logo && <Txt tone="faint" size={12}>{t.brand_domain}</Txt>}
        <Num size={34} tone={t.amount > 0 ? 'accent' : 'default'}>{signedMoney(t.amount)}</Num>
        <Txt tone="muted" size={13}>
          {[dayLabel(t.booking_date), acct ? `${acct.institution} ${acct.masked_identifier ?? ''}` : null, t.pending ? 'Pending' : null].filter(Boolean).join(' · ')}
        </Txt>
        <Txt tone="faint" size={12} style={{ textAlign: 'center' }}>{t.description}</Txt>
      </View>

      {t.amount < 0 && !t.is_transfer && (
        <>
          <SectionTitle>Category</SectionTitle>
          <View style={styles.grid}>
            {choices.map((cat) => {
              const selected = cat.id === t.category_id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => pick(cat.id)}
                  style={[styles.chip, { backgroundColor: selected ? cat.color + '22' : c.surface, borderColor: selected ? cat.color : c.border }]}>
                  <EmojiBadge emoji={cat.emoji} colour={cat.color} size={28} />
                  <Txt size={14} weight={selected ? 'semibold' : 'regular'} numberOfLines={1} style={{ flexShrink: 1 }}>{cat.name}</Txt>
                </Pressable>
              );
            })}
          </View>
          <SectionTitle>Set aside</SectionTitle>
          <View style={styles.grid}>
            {(['savings', 'investments'] as const).map((id) => {
              const cat = SYSTEM_CATEGORIES[id];
              const selected = id === t.category_id;
              return (
                <Pressable
                  key={id}
                  onPress={() => pick(id)}
                  style={[styles.chip, { backgroundColor: selected ? cat.color + '22' : c.surface, borderColor: selected ? cat.color : c.border }]}>
                  <EmojiBadge emoji={cat.emoji} colour={cat.color} size={28} />
                  <Txt size={14} weight={selected ? 'semibold' : 'regular'} numberOfLines={1} style={{ flexShrink: 1 }}>{cat.name}</Txt>
                </Pressable>
              );
            })}
          </View>
          <Txt size={12} tone="faint" style={{ marginTop: Space.sm, paddingHorizontal: 2 }}>
            Money set aside isn’t spending. It’s left out of Spent and Money out, and still shows in Upcoming.
          </Txt>
          <Card style={styles.toggle}>
            <View style={{ flex: 1 }}>
              <Txt weight="medium">Always use this for {t.merchant}</Txt>
              <Txt size={12} tone="muted">Also moves its other transactions, and new ones from now on.</Txt>
            </View>
            <Switch value={remember} onValueChange={setRemember} trackColor={{ true: c.accent }} />
          </Card>
        </>
      )}

      {isSpending(t) && <SpreadSection t={t} cat={lookups.category(t.category_id)} />}

      <SectionTitle>Transfer</SectionTitle>
      <Card style={styles.toggle}>
        <View style={{ flex: 1 }}>
          <Txt weight="medium">Transfer between my accounts</Txt>
          <Txt size={12} tone="muted">Transfers don’t count as spending or money in.</Txt>
        </View>
        <Switch value={t.is_transfer} onValueChange={(v) => setTransfer(t.id, v, v)} trackColor={{ true: c.accent }} />
      </Card>
      {t.is_transfer && ruleKey ? (
        <Card style={styles.toggle}>
          <View style={{ flex: 1 }}>
            <Txt weight="medium">Always do this for {t.merchant}</Txt>
            <Txt size={12} tone="muted">Also moves its other payments, and new ones from now on. Switch off for one-off payments.</Txt>
          </View>
          <Switch value={alwaysTransfer} onValueChange={(v) => setTransfer(t.id, true, v)} trackColor={{ true: c.accent }} />
        </Card>
      ) : null}

      <Button title="Done" kind="secondary" style={{ marginTop: Space.xl }} onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, borderWidth: 1, borderRadius: Radius.md, paddingVertical: 8, paddingHorizontal: 10, width: '48.5%' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.lg, marginTop: Space.md },
});
