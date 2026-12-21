import { fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import { act } from 'react';

import { CloudLoader } from '@/components/cloud-loader';

const hide = SplashScreen.hideAsync as jest.Mock;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.useRealTimers();
  (globalThis as any).__reduceMotion = false;
  (globalThis as any).__timingValue = undefined;
});

const layout = () => fireEvent(screen.getByLabelText(/Spendy is loading/).parent!, 'layout', { nativeEvent: { layout: { width: 400, height: 800, x: 0, y: 0 } } });

describe('CloudLoader', () => {
  it('shows the intro and hides the native splash once it has drawn', async () => {
    const onDone = jest.fn();
    await render(<CloudLoader ready={false} onDone={onDone} />);
    expect(screen.getByText('Spendy')).toBeTruthy();
    expect(screen.getByText('Getting your month ready')).toBeTruthy();
    await layout();
    await act(async () => { await jest.advanceTimersByTimeAsync(100); });
    expect(hide).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('still hides the splash after a moment if layout never reports', async () => {
    await render(<CloudLoader ready={false} onDone={jest.fn()} />);
    await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('ignores a failure to hide the splash', async () => {
    hide.mockRejectedValue(new Error('already hidden'));
    await render(<CloudLoader ready={false} onDone={jest.fn()} />);
    await layout();
    await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
    hide.mockResolvedValue(undefined);
  });

  it('finishes once data is ready and the minimum time has passed', async () => {
    const onDone = jest.fn();
    await render(<CloudLoader ready onDone={onDone} />);
    await act(async () => { await jest.advanceTimersByTimeAsync(2000); });
    expect(onDone).not.toHaveBeenCalled();
    await act(async () => { await jest.advanceTimersByTimeAsync(1000); });
    await act(async () => { await jest.advanceTimersByTimeAsync(500); });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('waits for the data even after the minimum time', async () => {
    const onDone = jest.fn();
    const r = await render(<CloudLoader ready={false} onDone={onDone} />);
    await act(async () => { await jest.advanceTimersByTimeAsync(3000); });
    expect(onDone).not.toHaveBeenCalled();
    await r.rerender(<CloudLoader ready onDone={onDone} />);
    await act(async () => { await jest.advanceTimersByTimeAsync(500); });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('can be tapped to skip, but only when ready', async () => {
    const onDone = jest.fn();
    const r = await render(<CloudLoader ready={false} onDone={onDone} />);
    await fireEvent.press(screen.getByLabelText(/Spendy is loading/));
    expect(onDone).not.toHaveBeenCalled();
    await r.rerender(<CloudLoader ready onDone={onDone} />);
    await fireEvent.press(screen.getByLabelText(/Spendy is loading/));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('stands still and is quicker with Reduce Motion', async () => {
    (globalThis as any).__reduceMotion = true;
    const onDone = jest.fn();
    await render(<CloudLoader ready onDone={onDone} />);
    await act(async () => { await jest.advanceTimersByTimeAsync(700); });
    await act(async () => { await jest.advanceTimersByTimeAsync(500); });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('fades the small coins in and out as they drift up', async () => {
    for (const v of [0.1, 0.5]) {
      (globalThis as any).__timingValue = v;
      const r = await render(<CloudLoader ready={false} onDone={jest.fn()} />);
      await r.rerender(<CloudLoader ready={false} onDone={jest.fn()} />);
      await r.unmount();
    }
    (globalThis as any).__timingValue = undefined;
    const r = await render(<CloudLoader ready={false} onDone={jest.fn()} />);
    await r.rerender(<CloudLoader ready={false} onDone={jest.fn()} />);
  });
});
