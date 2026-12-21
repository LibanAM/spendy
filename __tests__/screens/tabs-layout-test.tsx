import { render, screen } from '@testing-library/react-native';

import TabsLayout from '@/app/(tabs)/_layout';

jest.mock('expo-router/native-tabs', () => {
  const { View, Text } = require('react-native');
  const NativeTabs: any = ({ children }: { children: React.ReactNode }) => <View testID="tabs">{children}</View>;
  NativeTabs.Trigger = ({ name, children }: { name: string; children: React.ReactNode }) => <View testID={`tab-${name}`}>{children}</View>;
  NativeTabs.Trigger.Label = ({ children }: { children: string }) => <Text>{children}</Text>;
  NativeTabs.Trigger.Icon = () => null;
  return { NativeTabs };
});

it('has Month, Transactions and Budgets tabs', async () => {
  await render(<TabsLayout />);
  expect(screen.getByText('Month')).toBeTruthy();
  expect(screen.getByText('Transactions')).toBeTruthy();
  expect(screen.getByText('Budgets')).toBeTruthy();
});
