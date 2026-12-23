import { EMPTY_WIDGET } from '@/lib/widget-data';
import { pushToWidget } from '@/lib/widget-sync';

const mockUpdate = jest.fn();
jest.mock('@/widgets/spendy-widget', () => ({ __esModule: true, default: { updateTimeline: (...a: unknown[]) => mockUpdate(...a) } }));

describe('pushToWidget', () => {
  beforeEach(() => jest.clearAllMocks());
  it('hands the widget its timeline', () => {
    const now = new Date(2026, 11, 21, 9);
    pushToWidget(EMPTY_WIDGET, '2026-12-21', now);
    expect(mockUpdate).toHaveBeenCalledWith([{ date: now, props: EMPTY_WIDGET }]);
  });
  it('uses the current time by default', () => {
    pushToWidget(EMPTY_WIDGET, '2026-12-21');
    expect(mockUpdate.mock.calls[0][0][0].date).toBeInstanceOf(Date);
  });
  it('carries on when the widget is not there', () => {
    mockUpdate.mockImplementationOnce(() => { throw new Error('no native module'); });
    expect(() => pushToWidget(EMPTY_WIDGET, '2026-12-21')).not.toThrow();
  });
});
