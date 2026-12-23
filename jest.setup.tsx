// Shared test setup: native modules that don't exist in the test environment.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Animations: values change at once, so screens can be checked in tests.
jest.mock('react-native-reanimated', () => require('./__tests__/mocks/reanimated'));

// Haptics and SF Symbols only exist on a real iPhone.
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('expo-symbols', () => {
  const { View } = require('react-native');
  return { SymbolView: (props: object) => <View testID="symbol" {...props} /> };
});

// Face ID: succeeds by default; tests change what authenticateAsync returns.
jest.mock('expo-local-authentication', () => ({
  authenticateAsync: jest.fn(() => Promise.resolve({ success: true })),
  getEnrolledLevelAsync: jest.fn(() => Promise.resolve(2)),
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
}));

// The home screen widget only exists in a real build.
jest.mock('expo-widgets', () => ({
  createWidget: () => ({ updateTimeline: jest.fn(), updateSnapshot: jest.fn(), reload: jest.fn() }),
}));

// Navigation: record where the app tries to go; tests set globalThis.__params for the open screen.
jest.mock('expo-router', () => {
  const { View } = require('react-native');
  const router = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), navigate: jest.fn(), setParams: jest.fn() };
  const Stack: any = ({ children }: { children?: React.ReactNode }) => <View testID="stack">{children}</View>;
  Stack.Screen = (props: object) => <View testID="stack-screen" {...props} />;
  return {
    router,
    Stack,
    useLocalSearchParams: () => (globalThis as any).__params ?? {},
    ThemeProvider: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    DarkTheme: { dark: true },
    DefaultTheme: { dark: false },
  };
});

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve()),
  hideAsync: jest.fn(() => Promise.resolve()),
}));

// React Native warns that InputAccessoryView is on its way out; the Done bar still works, so keep test output quiet.
const realWarn = console.warn;
jest.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
  if (String(args[0]).includes('InputAccessoryView is deprecated')) return;
  realWarn(...args);
});

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// "Today" is fixed so tests don't depend on the date they run (the sample data and month screens follow it).
jest.mock('@shared/week', () => ({ ...jest.requireActual('@shared/week'), todayLondon: jest.fn(() => '2026-12-21'), londonHour: jest.fn(() => 12) }));
