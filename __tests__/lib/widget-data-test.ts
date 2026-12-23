import { summariseMonth } from '@shared/budget';

import { buildWidgetProps, EMPTY_WIDGET, widgetTimeline } from '@/lib/widget-data';
import type { Category } from '@/lib/types';

const cat = (id: string, budget: number | null, extra: Partial<Category> = {}): Category => ({
  id, name: id[0].toUpperCase() + id.slice(1), emoji: '🛒', color: `#${id.length}00`, monthly_budget: budget, spread_monthly: false, sort: 0, builtin: false, ...extra,
});
const out = (id: string, category_id: string, amount: number) => ({ id, booking_date: '2026-12-10', amount: -amount, category_id, is_transfer: false });

const cats = [cat('groceries', 300), cat('bills', 100, { spread_monthly: true }), cat('fun', 100), cat('shop', 400), cat('other', null)];
const summary = (spend: [string, number][]) =>
  summariseMonth('2026-12-01', spend.map(([c, n], i) => out(`t${i}`, c, n)), cats, 0.8);

describe('buildWidgetProps', () => {
  it('shows what is left, how much is used and the categories closest to their limit', () => {
    const p = buildWidgetProps(summary([['groceries', 150], ['bills', 96], ['fun', 85], ['shop', 40], ['other', 500]]), cats, '2026-12-21');
    expect(p).toEqual({
      mode: 'ok',
      label: 'Left this month',
      amount: '£529.00',
      ratio: 371 / 900,
      line1: '41% used',
      line2: '11 days to go',
      top: [
        { emoji: '🛒', name: 'Bills', pct: '96%', ratio: 0.96, tone: 'warning', colour: '#500' },
        { emoji: '🛒', name: 'Fun', pct: '85%', ratio: 0.85, tone: 'warning', colour: '#300' },
        { emoji: '🛒', name: 'Groceries', pct: '50%', ratio: 0.5, tone: 'ok', colour: '#900' },
      ],
    });
  });

  it('says how much you are over, with every category past its limit in the alert colour', () => {
    const p = buildWidgetProps(summary([['groceries', 500], ['shop', 510]]), cats, '2026-12-31');
    expect(p).toEqual(expect.objectContaining({ mode: 'over', label: 'Over budget', amount: '£110.00', ratio: 1, line1: '£1,010.00 of £900.00', line2: '1 day to go' }));
    expect(p.top[0]).toEqual(expect.objectContaining({ name: 'Groceries', pct: '167%', ratio: 1, tone: 'over' }));
  });

  it('asks you to set a budget when there are none', () => {
    expect(buildWidgetProps(summariseMonth('2026-12-01', [], [cat('other', null)], 0.8), cats, '2026-12-21')).toBe(EMPTY_WIDGET);
  });

  it('leaves out budgets whose category is gone', () => {
    const p = buildWidgetProps(summary([['groceries', 10]]), [cat('groceries', 300)], '2026-12-21');
    expect(p.top.map((t) => t.name)).toEqual(['Groceries']);
  });
});

describe('a budget of £0', () => {
  it('counts as empty instead of dividing by zero', () => {
    const withFree = [...cats, cat('free', 0)];
    const p = buildWidgetProps(summariseMonth('2026-12-01', [out('a', 'groceries', 30)], withFree, 0.8), withFree, '2026-12-21');
    expect(p.top.map((t) => [t.name, t.pct])).toEqual([['Groceries', '10%'], ['Bills', '0%'], ['Fun', '0%']]);
  });
});

describe('widgetTimeline', () => {
  const props = buildWidgetProps(summary([['groceries', 10]]), cats, '2026-12-28');
  it('has an entry now and one at each midnight until the month ends, counting the days down', () => {
    const now = new Date(2026, 11, 28, 14, 30);
    const t = widgetTimeline(props, '2026-12-28', now);
    expect(t.map((e) => e.date)).toEqual([now, new Date(2026, 11, 29), new Date(2026, 11, 30), new Date(2026, 11, 31)]);
    expect(t.map((e) => e.props.line2)).toEqual(['4 days to go', '3 days to go', '2 days to go', '1 day to go']);
    expect(t[1].props.amount).toBe(props.amount);
  });
  it('is just one entry when there is nothing to count down', () => {
    expect(widgetTimeline(EMPTY_WIDGET, '2026-12-28', new Date(0))).toEqual([{ date: new Date(0), props: EMPTY_WIDGET }]);
  });
});
