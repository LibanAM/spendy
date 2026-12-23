import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { todayLondon } from '@shared/week';

import { BankStatusLabel, ReconnectButton, ReconnectedToast } from '@/components/reconnect';
import { Button, Card, Divider, EmojiBadge, Num, SectionTitle, Txt } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useColours, useIsDark } from '@/hooks/use-theme';
import { LOCK_AFTER_OPTIONS, useLock } from '@/lib/app-lock';
import { signInWithApple, signOut } from '@/lib/auth';
import { bankStatuses } from '@/lib/banks';
import { money } from '@/lib/money';
import { enablePush, pushPermission, type PushState } from '@/lib/notifications';
import { useStore } from '@/lib/store';
import { isBackendConfigured } from '@/lib/supabase';

const ENDUTE_PORTAL = 'https://endute.com/connect';

export default function Settings() {
  const c = useColours();
  const dark = useIsDark();
  const { source, demo, setDemo, userId, accounts, lastSync, syncing, syncNow, settings, updateSettings, categories, deleteCategory, error } = useStore();
  const [push, setPush] = useState<PushState>('undetermined');
  const [busy, setBusy] = useState(false);
  const lock = useLock();
  // The bank you just came back from reconnecting, for a few seconds.
  const [recent, setRecent] = useState<string | null>(null);
  const banks = bankStatuses(accounts, todayLondon());
  const reconnected = recent && banks.find((b) => b.institution === recent)?.kind === 'ok' ? recent : null;

  useEffect(() => {
    if (!recent) return;
    const t = setTimeout(() => setRecent(null), 8000);
    return () => clearTimeout(t);
  }, [recent]);

  const reconnect = async (institution: string) => {
    await WebBrowser.openBrowserAsync(ENDUTE_PORTAL);
    await syncNow(); // picks up the new renewal date and fills in the missed days
    setRecent(institution);
  };

  useEffect(() => {
    pushPermission().then(setPush).catch(() => {});
  }, []);

  const pct = Math.round(settings.warn_at * 100);
  const custom = categories.filter((x) => !x.builtin);

  const turnOnPush = async () => {
    try {
      setPush(await enablePush(userId));
    } catch (e) {
      Alert.alert('Couldn’t turn on alerts', e instanceof Error ? e.message : String(e));
    }
  };

  const turnOnLock = async (on: boolean) => {
    try {
      const result = await lock.setEnabled(on);
      if (result === 'unavailable') {
        Alert.alert('Set a passcode first', 'Face ID lock needs a passcode on this iPhone. Add one in iPhone Settings → Face ID & Passcode.');
      }
    } catch (e) {
      Alert.alert('Couldn’t change Face ID lock', e instanceof Error ? e.message : String(e));
    }
  };

  const chooseLockAfter = () =>
    Alert.alert('Lock after', 'How long Spendy can be out of sight before it asks for Face ID.', [
      ...LOCK_AFTER_OPTIONS.map((o) => ({ text: o.label, onPress: () => void lock.setAfter(o.seconds) })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  const switchDemo = async (on: boolean) => {
    try {
      await setDemo(on);
    } catch (e) {
      Alert.alert('Couldn’t change demo mode', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <ScrollView style={{ backgroundColor: c.ground }} contentContainerStyle={{ padding: Space.lg, paddingBottom: 80 }}>
      <SectionTitle>Demo mode</SectionTitle>
      <Card style={demo ? { borderColor: c.warnBorder } : undefined}>
        <View style={styles.setting}>
          <EmojiBadge emoji="🎬" colour={demo ? c.warning : c.accent} size={34} />
          <View style={{ flex: 1 }}>
            <Txt weight="medium">{demo ? 'Demo mode is on' : 'Demo mode'}</Txt>
            <Txt size={12} tone="muted">
              {demo
                ? 'You’re seeing made-up data. Your real transactions and balances are hidden.'
                : 'Show made-up data instead of your own, to show Spendy to friends.'}
            </Txt>
          </View>
          <Switch accessibilityLabel="Demo mode" value={demo} onValueChange={switchDemo} trackColor={{ true: c.accent }} />
        </View>
      </Card>
      <Txt tone="faint" size={12} style={styles.note}>
        {demo
          ? 'Budget alerts and bank reminders are paused until you turn this off. Edits you make are kept in the demo only.'
          : 'Your real data stays hidden and untouched while it’s on. It stays on if you close the app.'}
      </Txt>

      <SectionTitle>Account</SectionTitle>
      <Card style={{ padding: Space.lg, gap: Space.md }}>
        {demo ? (
          <Txt>Demo mode is on, so your own account isn’t shown. Turn it off to see it again.</Txt>
        ) : source === 'live' ? (
          <>
            <Txt>Signed in. Your data syncs from your banks every 4 hours.</Txt>
            <Button title="Sign out" kind="secondary" onPress={signOut} />
          </>
        ) : isBackendConfigured ? (
          <>
            <Txt>Sign in to see your own transactions instead of the sample data.</Txt>
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={Radius.md}
              style={{ height: 50 }}
              onPress={async () => {
                setBusy(true);
                try {
                  await signInWithApple();
                } catch (e) {
                  const code = (e as { code?: string }).code;
                  if (code !== 'ERR_REQUEST_CANCELED') Alert.alert('Sign in failed', e instanceof Error ? e.message : String(e));
                } finally {
                  setBusy(false);
                }
              }}
            />
            {busy && <Txt tone="muted" size={13}>Signing in…</Txt>}
          </>
        ) : (
          <Txt tone="muted">
            Sample mode. The backend isn’t connected to this build yet, so the app is showing made-up data. Budgets and categories you set here are saved on the phone.
          </Txt>
        )}
      </Card>

      {reconnected && <ReconnectedToast institution={reconnected} />}
      <SectionTitle right={demo ? undefined : <Pressable onPress={() => WebBrowser.openBrowserAsync(ENDUTE_PORTAL)}><Txt tone="accent" weight="semibold" size={13}>Link a bank</Txt></Pressable>}>
        Linked banks
      </SectionTitle>
      <Card>
        {accounts.map((a, i) => {
          const bank = banks.find((b) => b.institution === a.institution)!;
          const needsAction = bank.kind !== 'ok' && bank.firstAccountId === a.id;
          return (
            <View key={a.id}>
              {i > 0 && <Divider />}
              <View style={styles.bank}>
                <View style={styles.bankRow}>
                  <EmojiBadge emoji={a.account_type === 'credit_card' ? '💳' : '🏦'} colour={c.accent} size={38} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View>
                      <Txt weight="medium">{a.institution}</Txt>
                      <Txt size={12} tone="muted">
                        {[a.name, a.masked_identifier].filter(Boolean).join(' ')}
                      </Txt>
                    </View>
                    <BankStatusLabel bank={bank} catchingUp={bank.institution === recent && bank.kind === 'ok'} />
                  </View>
                  {a.balance != null && <Num size={15} bold={false}>{money(a.balance)}</Num>}
                </View>
                {needsAction && <ReconnectButton bank={bank} onPress={() => reconnect(bank.institution)} />}
              </View>
            </View>
          );
        })}
      </Card>
      <Txt tone="faint" size={12} style={styles.note}>
        UK banks ask you to confirm access every 90 days. Tapping Reconnect opens Endute, where it takes about a minute and the bank’s own login page is used if needed. The app never sees your bank password.
        {lastSync ? ` Last synced ${new Date(lastSync).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.` : ''}
      </Txt>
      <Button title={demo ? 'Sync paused in demo mode' : syncing ? 'Syncing…' : 'Sync now'} kind="secondary" disabled={syncing || demo} onPress={syncNow} />
      {error && <Txt tone="over" size={13} style={{ marginTop: Space.sm }}>{error}</Txt>}

      <SectionTitle>Alerts</SectionTitle>
      <Card>
        {push !== 'granted' && (
          <>
            <View style={styles.setting}>
              <View style={{ flex: 1 }}>
                <Txt weight="medium">Notifications are off</Txt>
                <Txt size={12} tone="muted">{push === 'denied' ? 'Turn them on in iPhone Settings → Notifications.' : 'Allow them to get budget alerts.'}</Txt>
              </View>
              {push !== 'denied' && (
                <Pressable onPress={turnOnPush}>
                  <Txt tone="accent" weight="semibold">Turn on</Txt>
                </Pressable>
              )}
            </View>
            <Divider />
          </>
        )}
        <View style={styles.setting}>
          <View style={{ flex: 1 }}>
            <Txt weight="medium">Heads-up at {pct}%</Txt>
            <Txt size={12} tone="muted">A warning when a category reaches this much of its budget.</Txt>
          </View>
          <Stepper value={pct} onChange={(v) => updateSettings({ warn_at: v / 100 })} />
        </View>
        <Divider />
        <View style={styles.setting}>
          <Txt weight="medium" style={{ flex: 1 }}>Send heads-up alerts</Txt>
          <Switch value={settings.notify_warning} onValueChange={(v) => updateSettings({ notify_warning: v })} trackColor={{ true: c.accent }} />
        </View>
        <Divider />
        <View style={styles.setting}>
          <Txt weight="medium" style={{ flex: 1 }}>Send over-budget alerts</Txt>
          <Switch value={settings.notify_over} onValueChange={(v) => updateSettings({ notify_over: v })} trackColor={{ true: c.accent }} />
        </View>
        <Divider />
        <View style={styles.setting}>
          <View style={{ flex: 1 }}>
            <Txt weight="medium">Bank reconnect reminders</Txt>
            <Txt size={12} tone="muted">A notification 10, 3 and 1 days before a bank needs reconnecting, then when one stops updating and every 3 days until it is fixed.</Txt>
          </View>
          <Switch accessibilityLabel="Bank reconnect reminders" value={settings.notify_reconnect} onValueChange={(v) => updateSettings({ notify_reconnect: v })} trackColor={{ true: c.accent }} />
        </View>
      </Card>
      <Txt tone="faint" size={12} style={styles.note}>
        Budget alerts are about monthly budgets and are sent once per category per month. Reconnect reminders are sent in the daytime, never overnight.
      </Txt>

      <SectionTitle>Privacy</SectionTitle>
      <Card>
        <View style={styles.setting}>
          <View style={{ flex: 1 }}>
            <Txt weight="medium">Face ID lock</Txt>
            <Txt size={12} tone="muted">Ask for Face ID when you open Spendy. Your passcode works too.</Txt>
          </View>
          <Switch accessibilityLabel="Face ID lock" value={lock.enabled} onValueChange={turnOnLock} trackColor={{ true: c.accent }} />
        </View>
        {lock.enabled && (
          <>
            <Divider />
            <Pressable accessibilityRole="button" accessibilityLabel="Lock after" onPress={chooseLockAfter} style={styles.setting}>
              <Txt weight="medium" style={{ flex: 1 }}>Lock after</Txt>
              <Txt tone="muted">{LOCK_AFTER_OPTIONS.find((o) => o.seconds === lock.after)!.label}</Txt>
              <SymbolView name="chevron.right" tintColor={c.textFaint} size={14} weight="semibold" />
            </Pressable>
          </>
        )}
      </Card>
      <Txt tone="faint" size={12} style={styles.note}>
        {lock.enabled ? 'Spendy also hides its numbers in the app switcher.' : 'Turn this on to keep your spending private if someone picks up your phone.'}
      </Txt>

      <SectionTitle>Your data</SectionTitle>
      <Card>
        <Pressable accessibilityRole="button" accessibilityLabel="Export to spreadsheet" onPress={() => router.push('/export')} style={styles.setting}>
          <EmojiBadge emoji="📤" colour={c.accent} size={34} />
          <View style={{ flex: 1 }}>
            <Txt weight="medium">Export to spreadsheet</Txt>
            <Txt size={12} tone="muted">CSV for Numbers, Excel or Google Sheets</Txt>
          </View>
          <SymbolView name="chevron.right" tintColor={c.textFaint} size={14} weight="semibold" />
        </Pressable>
      </Card>

      {custom.length > 0 && (
        <>
          <SectionTitle>Your categories</SectionTitle>
          <Card>
            {custom.map((cat, i) => (
              <View key={cat.id}>
                {i > 0 && <Divider />}
                <View style={styles.acct}>
                  <EmojiBadge emoji={cat.emoji} colour={cat.color} size={34} />
                  <Txt weight="medium" style={{ flex: 1 }}>{cat.name}</Txt>
                  <Pressable
                    onPress={() =>
                      Alert.alert(`Delete ${cat.name}?`, 'Its transactions move to Other.', [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Delete', style: 'destructive', onPress: () => deleteCategory(cat.id) },
                      ])
                    }>
                    <Txt tone="over" weight="medium">Delete</Txt>
                  </Pressable>
                </View>
              </View>
            ))}
          </Card>
        </>
      )}

      <SectionTitle>About</SectionTitle>
      <Card>
        <Pressable accessibilityRole="link" accessibilityLabel="Shop logos, provided by Logo.dev" onPress={() => WebBrowser.openBrowserAsync('https://logo.dev')} style={styles.setting}>
          <View style={{ flex: 1 }}>
            <Txt weight="medium">Shop logos</Txt>
            <Txt size={12} tone="muted">Logos provided by Logo.dev</Txt>
          </View>
          <SymbolView name="chevron.right" tintColor={c.textFaint} size={14} weight="semibold" />
        </Pressable>
      </Card>

      <Txt tone="faint" size={12} style={[styles.note, { textAlign: 'center', marginTop: Space.xl }]}>
        {demo ? 'Demo mode' : source === 'sample' ? 'Sample data' : 'Live data'} · Follows your iPhone’s light or dark mode
      </Txt>
    </ScrollView>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const c = useColours();
  const btn = (label: string, next: number, disabled: boolean) => (
    <Pressable
      accessibilityLabel={label === '−' ? 'Lower' : 'Higher'}
      disabled={disabled}
      onPress={() => onChange(next)}
      style={[styles.stepBtn, { backgroundColor: c.surfaceMuted, opacity: disabled ? 0.4 : 1 }]}>
      <Txt size={18} weight="semibold">{label}</Txt>
    </Pressable>
  );
  return (
    <View style={styles.stepper}>
      {btn('−', value - 5, value <= 50)}
      <Num size={16} style={{ width: 44, textAlign: 'center' }}>{value}%</Num>
      {btn('+', value + 5, value >= 95)}
    </View>
  );
}

const styles = StyleSheet.create({
  acct: { flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.lg },
  bank: { padding: Space.lg, gap: Space.md },
  bankRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.md },
  setting: { flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.lg },
  note: { marginTop: Space.sm, marginBottom: Space.md, paddingHorizontal: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
