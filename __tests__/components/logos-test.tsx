import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import TransactionSheet from '@/app/transaction/[id]';
import { TxnRow } from '@/components/txn-row';
import { MerchantTile } from '@/components/ui';
import { UpcomingRow } from '@/components/upcoming-row';
import { useLogo } from '@/hooks/use-logo';
import { logoUrl } from '@/lib/logos';

import { fakeSupabase, flush, renderStore, type FakeSupabase } from '../helpers';

let mockFake: FakeSupabase;
jest.mock('@/lib/supabase', () => ({ get supabase() { return mockFake.client; }, isBackendConfigured: true }));

const BASE = 'https://x.supabase.co';
const URL_OF = (d: string) => `${BASE}/storage/v1/object/public/merchant-logos/${d}.webp`;
const label = { name: 'Eating Out', emoji: '🍽️', color: '#F4A77E' };

const txn = (id: string, extra = {}) => ({
  id, account_id: 'a', booking_date: '2026-12-15', amount: '-4.50', description: 'COSTA 12', counterparty: null, merchant_name: 'Costa',
  category_id: 'eating_out', is_transfer: false, pending: false, brand_domain: 'costa.co.uk', ...extra,
});

beforeEach(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = BASE;
  mockFake = fakeSupabase();
  mockFake.tables = {
    categories: { data: [{ id: 'eating_out', name: 'Eating Out', emoji: '🍽️', color: '#F4A77E', monthly_budget: null, spread_monthly: false, sort: 0, builtin: true }] },
    transactions: { data: [txn('with'), txn('without', { brand_domain: null, merchant_name: 'Corner Shop' }), txn('gone', { brand_domain: 'unknown.com', merchant_name: 'Mystery' }), txn('cat', { category_id: 'savings', merchant_name: 'Pot' })] },
    accounts: { data: [{ id: 'a', institution: 'Lloyds', masked_identifier: null, balance: null }] },
    merchant_logos: { data: [{ domain: 'costa.co.uk' }] },
    rules: { data: [] },
    settings: { data: null },
  };
});
afterEach(() => { delete process.env.EXPO_PUBLIC_SUPABASE_URL; });

describe('logoUrl', () => {
  const held = new Set(['costa.co.uk']);
  it('gives the stored logo for a shop we hold', () => {
    expect(logoUrl('costa.co.uk', held)).toBe(URL_OF('costa.co.uk'));
    expect(logoUrl('https://www.Costa.co.uk/menu', held)).toBe(URL_OF('costa.co.uk'));
  });
  it('gives nothing for an unknown shop, no website or no backend', () => {
    expect(logoUrl('tesco.com', held)).toBeNull();
    expect(logoUrl(null, held)).toBeNull();
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    expect(logoUrl('costa.co.uk', held)).toBeNull();
  });
});

describe('MerchantTile', () => {
  it('shows just the category tile when there is no logo', async () => {
    await render(<MerchantTile logo={null} emoji="🍽️" colour="#F4A77E" />);
    expect(screen.getByText('🍽️')).toBeTruthy();
    expect(screen.queryByTestId('merchant-logo')).toBeNull();
  });
  it('shows the logo with a small category badge', async () => {
    await render(<MerchantTile logo={URL_OF('costa.co.uk')} emoji="🍽️" colour="#F4A77E" size={72} />);
    expect(screen.getByTestId('merchant-logo').props.source).toEqual([{ uri: URL_OF('costa.co.uk') }]);
    expect(screen.getByTestId('category-badge')).toBeTruthy();
    expect(screen.getByText('🍽️')).toBeTruthy();
  });
  it('falls back to the category tile if the logo will not load, and tries a different logo afresh', async () => {
    const { rerender } = await render(<MerchantTile logo={URL_OF('a.com')} emoji="🍽️" colour="#F4A77E" />);
    await fireEvent(screen.getByTestId('merchant-logo'), 'error', { nativeEvent: { error: 'nope' } });
    expect(screen.queryByTestId('merchant-logo')).toBeNull();
    expect(screen.getByText('🍽️')).toBeTruthy();
    await rerender(<MerchantTile logo={URL_OF('b.com')} emoji="🍽️" colour="#F4A77E" />);
    expect(screen.getByTestId('merchant-logo').props.source).toEqual([{ uri: URL_OF('b.com') }]);
  });
});

describe('logos in the app', () => {
  it('loads which logos we hold, and shows them on payments', async () => {
    function Probe() {
      const logo = useLogo('costa.co.uk');
      const none = useLogo('tesco.com');
      return <Text testID="probe">{`${logo}|${none}`}</Text>;
    }
    const { store } = await renderStore(
      <>
        <Probe />
        <TxnRow t={{ id: 'with', account_id: 'a', booking_date: '2026-12-15', amount: -4.5, description: 'COSTA', merchant: 'Costa', category_id: 'eating_out', is_transfer: false, pending: false, brand_domain: 'costa.co.uk' }} cat={label} />
        <TxnRow t={{ id: 'no', account_id: 'a', booking_date: '2026-12-15', amount: -4.5, description: 'CORNER', merchant: 'Corner Shop', category_id: 'eating_out', is_transfer: false, pending: false, brand_domain: null }} cat={label} />
      </>,
    );
    await flush();
    expect(store().transactions).toHaveLength(4);
    expect(screen.getByTestId('probe').props.children).toBe(`${URL_OF('costa.co.uk')}|null`);
    expect(screen.getAllByTestId('merchant-logo')).toHaveLength(1);
  });

  it('shows a logo on an Upcoming payment by matching its name to a past payment', async () => {
    const u = (name: string) => ({ key: name, name, category_id: 'bills', date: '2026-12-22', amount: 5, approx: false, late: false });
    await renderStore(
      <>
        <UpcomingRow u={u('Costa')} cat={label} onPress={jest.fn()} />
        <UpcomingRow u={u('Somebody else')} cat={label} onPress={jest.fn()} />
      </>,
    );
    await flush();
    expect(screen.getAllByTestId('merchant-logo')).toHaveLength(1);
  });

  it('shows no logos in sample mode', async () => {
    mockFake.session = null;
    await renderStore(<TxnRow t={{ id: 'x', account_id: 'a', booking_date: '2026-12-15', amount: -4.5, description: 'COSTA', merchant: 'Costa', category_id: 'eating_out', is_transfer: false, pending: false, brand_domain: 'costa.co.uk' }} cat={label} />);
    await flush();
    expect(screen.queryByTestId('merchant-logo')).toBeNull();
  });

  it('copes with logos that cannot be read', async () => {
    mockFake.tables.merchant_logos = { data: null };
    await renderStore(<TxnRow t={{ id: 'x', account_id: 'a', booking_date: '2026-12-15', amount: -4.5, description: 'COSTA', merchant: 'Costa', category_id: 'eating_out', is_transfer: false, pending: false, brand_domain: 'costa.co.uk' }} cat={label} />);
    await flush();
    expect(screen.queryByTestId('merchant-logo')).toBeNull();
  });
});

describe('payment detail', () => {
  const open = async (id: string) => {
    (globalThis as any).__params = { id };
    await renderStore(<TransactionSheet />);
    await flush();
  };
  it('puts the shop logo and website at the top', async () => {
    await open('with');
    expect(screen.getByTestId('merchant-logo').props.source).toEqual([{ uri: URL_OF('costa.co.uk') }]);
    expect(screen.getByText('costa.co.uk')).toBeTruthy();
    expect(screen.getByText('Costa')).toBeTruthy();
  });
  it('uses a built-in category for the badge too', async () => {
    mockFake.tables.merchant_logos = { data: [{ domain: 'costa.co.uk' }] };
    mockFake.tables.transactions = { data: [txn('cat', { category_id: 'savings', merchant_name: 'Pot' })] };
    await open('cat');
    expect(screen.getByTestId('merchant-logo')).toBeTruthy();
    expect(screen.getByTestId('category-badge')).toBeTruthy();
  });
  it('leaves the top as it was with no logo, or when the category is unknown', async () => {
    await open('without');
    expect(screen.queryByTestId('merchant-logo')).toBeNull();
    expect(screen.queryByText('costa.co.uk')).toBeNull();
    mockFake.tables.transactions = { data: [txn('odd', { category_id: 'ghost' })] };
    await open('odd');
    expect(screen.queryByTestId('merchant-logo')).toBeNull();
  });
});
