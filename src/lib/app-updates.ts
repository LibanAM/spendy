// Over-the-air updates: Spendy checks for a newer version when it opens and
// whenever it comes back to the front. A new version downloads quietly; if
// the loading screen is still up it restarts into it at once, otherwise it
// offers a restart (and it's applied anyway the next time the app opens).
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

export function useOtaUpdates(restartNow: boolean) {
  const { isUpdatePending } = Updates.useUpdates();

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        const r = await Updates.checkForUpdateAsync();
        if (r.isAvailable) await Updates.fetchUpdateAsync();
      } catch {
        // Offline or the update server is busy: try again next time.
      } finally {
        busy = false;
      }
    };
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (isUpdatePending && restartNow) Updates.reloadAsync().catch(() => {});
  }, [isUpdatePending, restartNow]);

  return { updateReady: isUpdatePending, restart: () => Updates.reloadAsync().catch(() => {}) };
}
