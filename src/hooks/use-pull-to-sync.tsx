import { RefreshControl } from 'react-native';

import { useColours } from '@/hooks/use-theme';
import { useStore } from '@/lib/store';

// Pulling a scrolling screen down asks for a sync, the same as "Sync now" in Settings.
// Spread the result onto a ScrollView: <ScrollView refreshControl={usePullToSync()} />.
// In demo mode the store only spins briefly; it never reaches the banks.
export function usePullToSync() {
  const c = useColours();
  const { syncing, syncNow } = useStore();
  return <RefreshControl refreshing={syncing} onRefresh={syncNow} tintColor={c.accent} />;
}
