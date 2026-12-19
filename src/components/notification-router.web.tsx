// Push notifications are iPhone-only; nothing to route on web previews.
export function NotificationRouter(_: { enabled: boolean }) {
  return null;
}
