import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CloudLoader } from '@/components/cloud-loader';
import { LockScreen } from '@/components/lock-screen';
import { NotificationRouter } from '@/components/notification-router';
import { WidgetSync } from '@/components/widget-sync';
import { Fonts, Palette, Radius } from '@/constants/theme';
import { LockProvider } from '@/lib/app-lock';
import { useOtaUpdates } from '@/lib/app-updates';
import { enablePush, pushPermission } from '@/lib/notifications';
import { StoreProvider, useStore } from '@/lib/store';

SplashScreen.preventAutoHideAsync().catch(() => {});

if (Platform.OS !== 'web') Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold,
    SpaceGrotesk_500Medium, SpaceGrotesk_700Bold,
  });
  return (
    <StoreProvider>
      <LockProvider>
        <App fontsLoaded={fontsLoaded} />
      </LockProvider>
    </StoreProvider>
  );
}

function App({ fontsLoaded }: { fontsLoaded: boolean }) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const c = Palette[scheme];
  const { ready, userId } = useStore();

  // Once signed in, keep this phone's push token saved so alerts reach it.
  useEffect(() => {
    if (!userId) return;
    pushPermission()
      .then((p) => (p === 'granted' ? enablePush(userId) : null))
      .catch(() => {});
  }, [userId]);
  const [showLoader, setShowLoader] = useState(true);
  const done = useCallback(() => setShowLoader(false), []);
  const { updateReady, restart } = useOtaUpdates(showLoader);

  // Build the screens behind the loader a moment after it is showing, not in
  // the same breath: drawing the whole month screen while the loader starts
  // up is what made the opening animation stutter.
  const [appMounted, setAppMounted] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setAppMounted(true), 700);
    return () => clearTimeout(t);
  }, [ready]);
  const insets = useSafeAreaInsets();


  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, background: c.ground, card: c.ground, text: c.text, primary: c.accent, border: c.border } };

  if (!fontsLoaded) return null; // native splash stays up until fonts are in

  return (
    <ThemeProvider value={theme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {(appMounted || !showLoader) && <Stack
        screenOptions={{
          headerTintColor: c.accent,
          headerTitleStyle: { fontFamily: Fonts.semibold, color: c.text },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: c.ground },
          contentStyle: { backgroundColor: c.ground },
          headerBackButtonDisplayMode: 'minimal',
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Month' }} />
        <Stack.Screen name="category/[id]" options={{ title: '' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen
          name="transaction/[id]"
          options={{ title: 'Transaction', presentation: 'formSheet', sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true, headerShown: false }}
        />
        <Stack.Screen
          name="add-category"
          options={{ title: 'New category', presentation: 'formSheet', sheetAllowedDetents: [0.85, 1], sheetGrabberVisible: true, headerShown: false }}
        />
        <Stack.Screen
          name="edit-category/[id]"
          options={{ title: 'Edit category', presentation: 'formSheet', sheetAllowedDetents: [0.85, 1], sheetGrabberVisible: true, headerShown: false }}
        />
        <Stack.Screen
          name="export"
          options={{ title: 'Export', presentation: 'formSheet', sheetAllowedDetents: [0.92, 1], sheetGrabberVisible: true, headerShown: false }}
        />
        <Stack.Screen name="week/[from]" options={{ title: '' }} />
        <Stack.Screen name="upcoming" options={{ title: '', headerBackTitle: 'Back', headerBackButtonDisplayMode: 'default' }} />
        <Stack.Screen name="recurring/[key]" options={{ title: '', headerBackTitle: 'Back', headerBackButtonDisplayMode: 'default' }} />
        <Stack.Screen
          name="add-payment"
          options={{ title: 'Add a payment', presentation: 'formSheet', sheetAllowedDetents: [0.9, 1], sheetGrabberVisible: true, headerShown: false }}
        />
        <Stack.Screen name="money/[kind]" options={{ title: '', headerBackTitle: 'Back', headerBackButtonDisplayMode: 'default' }} />
      </Stack>}
      <NotificationRouter enabled={!showLoader} />
      <WidgetSync />
      {updateReady && !showLoader && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="A new version of Spendy is ready. Tap to restart."
          onPress={restart}
          style={[styles.update, { bottom: insets.bottom + 64, backgroundColor: c.accent }]}>
          <Text style={{ color: scheme === 'dark' ? c.ground : '#FFFFFF', fontFamily: Fonts.semibold, fontSize: 14 }}>New version ready · Tap to restart</Text>
        </Pressable>
      )}
      {showLoader && <CloudLoader ready={ready} onDone={done} />}
      <LockScreen />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  update: { position: 'absolute', alignSelf: 'center', borderRadius: Radius.pill, paddingHorizontal: 18, paddingVertical: 10 },
});
