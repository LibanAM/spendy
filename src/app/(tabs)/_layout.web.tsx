// Web preview only (the iPhone app uses native tabs): simple JS tabs.
import { Tabs } from 'expo-router/js-tabs';

import { useColours } from '@/hooks/use-theme';

export default function TabsLayoutWeb() {
  const c = useColours();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        tabBarIconStyle: { display: 'none' },
        tabBarLabelStyle: { fontSize: 13 },
      }}>
      <Tabs.Screen name="index" options={{ title: 'This week' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Transactions' }} />
      <Tabs.Screen name="budgets" options={{ title: 'Budgets' }} />
    </Tabs>
  );
}
