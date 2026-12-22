import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { todayLondon } from '@shared/week';

import { Button, Card, Txt } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { buildCsv, csvFilename, EXPORT_RANGES, exportWindow, selectForExport, shareCsv, transactionsLabel, type ExportRange } from '@/lib/export';
import { dayLabel, signedMoney } from '@/lib/money';
import { useStore } from '@/lib/store';

export default function ExportSheet() {
  const c = useColours();
  const { transactions, categories, accounts } = useStore();
  const [range, setRange] = useState<ExportRange>('month');
  const [includeIn, setIncludeIn] = useState(true);
  const [busy, setBusy] = useState(false);
  const today = todayLondon();

  // What each choice would export, so the list can show real counts.
  const counts = useMemo(
    () => Object.fromEntries(EXPORT_RANGES.map((r) => [r.key, selectForExport(transactions, exportWindow(r.key, today), includeIn).length])) as Record<ExportRange, number>,
    [transactions, includeIn, today],
  );
  const win = exportWindow(range, today);
  const chosen = useMemo(() => selectForExport(transactions, win, includeIn), [transactions, win, includeIn]);
  const catName = (id: string, transfer: boolean) => (transfer ? 'Transfer' : (categories.find((x) => x.id === id)?.name ?? 'Other'));

  const run = async () => {
    setBusy(true);
    try {
      await shareCsv(buildCsv(chosen, categories, accounts), csvFilename(win));
    } catch (e) {
      Alert.alert('Couldn’t export', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: c.ground }} contentContainerStyle={{ padding: Space.xl, paddingBottom: 60, gap: Space.md }}>
      <Txt size={22} weight="bold">Export to spreadsheet</Txt>
      <Txt tone="muted" size={14}>
        Choose what to include. Spendy makes a CSV file and opens the share sheet, so you can save it to Files, AirDrop it or send it to yourself.
      </Txt>

      <View style={{ gap: Space.sm }}>
        {EXPORT_RANGES.map((r) => {
          const selected = r.key === range;
          const detail = exportWindow(r.key, today).detail;
          return (
            <Pressable
              key={r.key}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={r.label}
              onPress={() => setRange(r.key)}
              style={[styles.option, { backgroundColor: selected ? c.accentSoft : c.surface, borderColor: selected ? c.accent : c.border }]}>
              <View style={{ flex: 1 }}>
                <Txt weight="medium">{r.label}</Txt>
                <Txt size={13} tone="muted">{r.key === 'all' ? detail : `${detail} · ${transactionsLabel(counts[r.key])}`}</Txt>
              </View>
              {selected ? (
                <View style={[styles.tick, { backgroundColor: c.accent }]}>
                  <SymbolView name="checkmark" tintColor={c.ground} size={12} weight="bold" />
                </View>
              ) : (
                <View style={[styles.tick, { borderWidth: 2, borderColor: c.textFaint }]} />
              )}
            </Pressable>
          );
        })}
      </View>

      <View style={styles.toggle}>
        <View style={{ flex: 1 }}>
          <Txt weight="medium">Include money in</Txt>
          <Txt size={13} tone="muted">Turn off for spending only</Txt>
        </View>
        <Switch accessibilityLabel="Include money in" value={includeIn} onValueChange={setIncludeIn} trackColor={{ true: c.accent }} />
      </View>

      <Card style={{ padding: Space.md }}>
        <Txt size={12} weight="semibold" tone="muted" style={{ marginBottom: 4 }}>What the file looks like</Txt>
        <PreviewRow cells={['Date', 'Description', 'Category', 'Amount']} head />
        {chosen.slice(0, 3).map((t) => (
          <PreviewRow key={t.id} cells={[dayLabel(t.booking_date).replace(/^\w+ /, ''), t.merchant, catName(t.category_id, t.is_transfer), signedMoney(t.amount)]} />
        ))}
        {chosen.length === 0 && <Txt size={12} tone="muted" style={{ paddingVertical: 8 }}>Nothing in this range yet.</Txt>}
        <Txt size={11} tone="muted" style={{ marginTop: 6 }}>
          Also in the file: merchant, account, bank and whether it is a bill. Money out is negative, money in is positive.
        </Txt>
      </Card>

      <Button
        title={chosen.length === 0 ? 'Nothing to export' : busy ? 'Making your file…' : `Export ${transactionsLabel(chosen.length)}`}
        disabled={chosen.length === 0 || busy}
        onPress={run}
      />
    </ScrollView>
  );
}

function PreviewRow({ cells, head }: { cells: string[]; head?: boolean }) {
  const c = useColours();
  return (
    <View style={[styles.previewRow, { borderBottomColor: c.border }]}>
      {cells.map((x, i) => (
        <Txt
          key={i}
          size={11}
          weight={head ? 'semibold' : 'regular'}
          tone={head ? 'muted' : 'default'}
          numberOfLines={1}
          style={[i === 1 ? { flex: 1 } : i === 2 ? { width: 82 } : i === 0 ? { width: 48 } : { width: 62, textAlign: 'right' }]}>
          {x}
        </Txt>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: Space.md, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, borderRadius: Radius.md, borderWidth: 1 },
  tick: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: Space.md, minHeight: 44 },
  previewRow: { flexDirection: 'row', gap: 8, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
});
