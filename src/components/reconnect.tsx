// Bank reconnect reminders, as designed on the canvas: a banner on the home
// screen, and a status label, Reconnect button and "reconnected" toast in
// Settings. The push reminders themselves come from the backend.

import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { todayLondon } from '@shared/week';

import { Radius, Space } from '@/constants/theme';
import { useColours } from '@/hooks/use-theme';
import { bankStatuses, whenLabel, type BankStatus } from '@/lib/banks';
import { shortDate } from '@/lib/money';
import { useStore } from '@/lib/store';

import { Txt } from './ui';

/** Home screen: red when a bank has stopped updating, amber when one is due within 10 days. */
export function ReconnectBanner() {
  const c = useColours();
  const { accounts } = useStore();
  const banks = bankStatuses(accounts, todayLondon());
  const stopped = banks.filter((b) => b.kind === 'stopped');
  const soon = banks.filter((b) => b.kind === 'soon').sort((a, b) => a.days! - b.days!);
  if (!stopped.length && !soon.length) return null;

  let title: string;
  let sub: string;
  if (stopped.length) {
    title = stopped.length === 1 ? `${stopped[0].institution} has stopped updating` : `${stopped.length} banks have stopped updating`;
    const more = soon.length === 1 ? ` ${soon[0].institution} needs reconnecting ${whenLabel(soon[0].days!)} too.` : soon.length > 1 ? ` ${soon.length} more are due soon.` : '';
    sub = `Reconnect to catch up.${more}`;
  } else {
    title = soon.length === 1 ? `${soon[0].institution} needs reconnecting ${whenLabel(soon[0].days!)}` : `${soon.length} banks need reconnecting soon`;
    sub = 'Takes about a minute. Spendy keeps updating.';
  }
  const red = stopped.length > 0;
  const look = red
    ? { bg: c.stopSoft, border: c.stopBorder, icon: c.stopIcon, title: c.stopText, sub: c.stopSub, symbol: 'arrow.clockwise' as const }
    : { bg: c.warningSoft, border: c.warnBorder, icon: c.warnIcon, title: c.warning, sub: c.textMuted, symbol: 'clock' as const };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      onPress={() => router.push('/settings')}
      style={[styles.banner, { backgroundColor: look.bg, borderColor: look.border }]}>
      <View style={[styles.bannerIcon, { backgroundColor: look.icon }]}>
        <SymbolView name={look.symbol} tintColor={look.title} size={18} weight="semibold" />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt size={15} weight="semibold" style={{ color: look.title }}>{title}</Txt>
        <Txt size={13} style={{ color: look.sub }}>{sub}</Txt>
      </View>
      <SymbolView name="chevron.right" tintColor={look.title} size={14} weight="semibold" />
    </Pressable>
  );
}

/** Settings: where a bank is in its 90 days. Nothing for a bank with no date (sample data). */
export function BankStatusLabel({ bank, catchingUp }: { bank: BankStatus; catchingUp: boolean }) {
  const c = useColours();
  if (catchingUp) {
    return <Pill symbol="arrow.clockwise" text="Reconnected · catching up on missed days" colour={c.accent} />;
  }
  if (bank.kind === 'stopped') {
    return <Pill symbol="exclamationmark.circle" text={bank.since ? `Not updating since ${shortDate(bank.since)}` : 'Not updating'} colour={c.stopText} bg={c.stopSoft} border={c.stopBorder} bold />;
  }
  if (bank.kind === 'soon') {
    return <Pill symbol="clock" text={`Reconnect ${whenLabel(bank.days!)}`} colour={c.warning} bg={c.warningSoft} border={c.warnBorder} bold />;
  }
  if (!bank.due) return null;
  return <Pill symbol="checkmark" text={`Connected · next check ${shortDate(bank.due)}`} colour={c.accent} />;
}

function Pill({ symbol, text, colour, bg, border, bold }: { symbol: 'clock' | 'checkmark' | 'arrow.clockwise' | 'exclamationmark.circle'; text: string; colour: string; bg?: string; border?: string; bold?: boolean }) {
  return (
    <View style={[styles.pill, bg ? { backgroundColor: bg, borderColor: border, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 } : null]}>
      <SymbolView name={symbol} tintColor={colour} size={12} weight="semibold" />
      <Txt size={12} weight={bold ? 'semibold' : 'medium'} style={{ color: colour, flexShrink: 1 }}>{text}</Txt>
    </View>
  );
}

/** Settings: the Reconnect button under a bank that needs it. */
export function ReconnectButton({ bank, onPress }: { bank: BankStatus; onPress: () => void }) {
  const c = useColours();
  const stopped = bank.kind === 'stopped';
  const label = stopped ? `Reconnect ${bank.institution} now` : `Reconnect ${bank.institution}`;
  const colour = stopped ? c.stopButtonText : c.warning;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.button, stopped ? { backgroundColor: c.stopButton, borderColor: c.stopButton } : { borderColor: c.warning }]}>
      <Txt size={15} weight="semibold" style={{ color: colour }}>{label}</Txt>
      <SymbolView name="arrow.up.right.square" tintColor={colour} size={16} weight="semibold" />
    </Pressable>
  );
}

/** Settings: shown for a few seconds after a bank has been reconnected. */
export function ReconnectedToast({ institution }: { institution: string }) {
  const c = useColours();
  return (
    <View accessibilityRole="alert" style={[styles.toast, { backgroundColor: c.accentSoft, borderColor: c.accent }]}>
      <View style={[styles.tick, { backgroundColor: c.accent }]}>
        <SymbolView name="checkmark" tintColor={c.surface} size={14} weight="bold" />
      </View>
      <View style={{ flex: 1 }}>
        <Txt size={15} weight="semibold" tone="accent">{institution} reconnected</Txt>
        <Txt size={13} tone="muted">Missed transactions are being added now.</Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: Radius.lg, paddingVertical: 14, paddingLeft: 16, paddingRight: 14, minHeight: 44, marginBottom: Space.lg },
  bannerIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderRadius: 10 },
  button: { minHeight: 44, borderRadius: 12, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: Radius.md, paddingVertical: 14, paddingHorizontal: 16, marginBottom: Space.md },
  tick: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
