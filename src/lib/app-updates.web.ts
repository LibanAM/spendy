// The web preview has no over-the-air updates.
export function useOtaUpdates(_restartNow: boolean) {
  return { updateReady: false, restart: () => {} };
}
