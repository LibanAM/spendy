import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

/** Tapping an overspend alert opens that category. */
export function NotificationRouter({ enabled }: { enabled: boolean }) {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = last?.notification.request.content.data?.url;
    if (enabled && typeof url === 'string') router.push(url as never);
  }, [last, enabled]);
  return null;
}
