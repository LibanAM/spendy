import { render } from '@testing-library/react-native';

import { WidgetSync } from '@/components/widget-sync';
import { StoreProvider } from '@/lib/store';

import { flush } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));
const mockPush = jest.fn();
jest.mock('@/lib/widget-sync', () => ({ pushToWidget: (...a: unknown[]) => mockPush(...a) }));

describe('WidgetSync', () => {
  beforeEach(() => jest.clearAllMocks());
  it('keeps the widget in step with this month', async () => {
    await render(<StoreProvider><WidgetSync /></StoreProvider>);
    await flush();
    expect(mockPush).toHaveBeenCalled();
    const [props, today] = mockPush.mock.calls.at(-1)!;
    expect(today).toBe('2026-12-21');
    expect(props).toEqual(expect.objectContaining({ mode: 'ok', label: 'Left this month', line2: '11 days to go' }));
  });
});
