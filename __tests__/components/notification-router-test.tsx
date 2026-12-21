import { render } from '@testing-library/react-native';
import { router } from 'expo-router';

import { NotificationRouter } from '@/components/notification-router';

let mockLast: unknown = null;
jest.mock('expo-notifications', () => ({ useLastNotificationResponse: () => mockLast }));

const tap = (url: unknown) => ({ notification: { request: { content: { data: { url } } } } });

beforeEach(() => jest.clearAllMocks());

describe('NotificationRouter', () => {
  it('opens the screen a tapped alert points to', async () => {
    mockLast = tap('/category/groceries');
    await render(<NotificationRouter enabled />);
    expect(router.push).toHaveBeenCalledWith('/category/groceries');
  });
  it('waits until the app is ready', async () => {
    mockLast = tap('/category/groceries');
    await render(<NotificationRouter enabled={false} />);
    expect(router.push).not.toHaveBeenCalled();
  });
  it('ignores alerts without a link, or none at all', async () => {
    mockLast = tap(5);
    await render(<NotificationRouter enabled />);
    mockLast = null;
    await render(<NotificationRouter enabled />);
    mockLast = { notification: { request: { content: { data: undefined } } } };
    await render(<NotificationRouter enabled />);
    expect(router.push).not.toHaveBeenCalled();
  });
});
