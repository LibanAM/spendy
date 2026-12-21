import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Keyboard, Platform, Text, useColorScheme } from 'react-native';

import { DONE_BAR, KeyboardDoneBar } from '@/components/keyboard-done';
import { MonthSlide } from '@/components/month-slide';
import { SampleBanner } from '@/components/sample-banner';
import { Palette, statusColour } from '@/constants/theme';
import { useColours, useIsDark } from '@/hooks/use-theme';

import { renderStore } from '../helpers';

jest.mock('@/lib/supabase', () => ({ supabase: null, isBackendConfigured: false }));
jest.mock('react-native/Libraries/Utilities/useColorScheme');

const scheme = (v: 'dark' | 'light' | null) => (useColorScheme as jest.Mock).mockReturnValue(v);

describe('theme', () => {
  it('follows the phone appearance', async () => {
    scheme('dark');
    const dark = await renderHook(() => [useColours(), useIsDark()] as const);
    expect(dark.result.current[0]).toEqual(Palette.dark);
    expect(dark.result.current[1]).toBe(true);
    scheme('light');
    const light = await renderHook(() => [useColours(), useIsDark()] as const);
    expect(light.result.current[0]).toEqual(Palette.light);
    scheme(null);
    const none = await renderHook(() => useIsDark());
    expect(none.result.current).toBe(false);
  });
  it('colours bars by status', () => {
    const c = Palette.light;
    expect(statusColour(c, 'over', '#abc')).toBe(c.overBar);
    expect(statusColour(c, 'warning', '#abc')).toBe(c.warnBar);
    expect(statusColour(c, 'ok', '#abc')).toBe('#abc');
    expect(statusColour(c, 'none', '#abc')).toBe('#abc');
  });
});

describe('KeyboardDoneBar', () => {
  it('shows a Done button on iPhone that closes the keyboard', async () => {
    scheme('light');
    jest.spyOn(console, 'warn').mockImplementation(() => {}); // InputAccessoryView deprecation notice
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    await render(<KeyboardDoneBar />);
    expect(DONE_BAR).toBe('spendy-done');
    await fireEvent.press(screen.getByText('Done'));
    expect(dismiss).toHaveBeenCalled();
  });
  it('shows nothing elsewhere', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    const r = await render(<KeyboardDoneBar />);
    expect(r.toJSON()).toBeNull();
    Platform.OS = os;
  });
});

describe('MonthSlide', () => {
  it('shows its children and animates when the month changes', async () => {
    scheme('light');
    const r = await render(<MonthSlide period="2026-12-01" direction={1}><Text>Dec</Text></MonthSlide>);
    expect(r.getByText('Dec')).toBeTruthy();
    await r.rerender(<MonthSlide period="2026-12-01" direction={1}><Text>Dec again</Text></MonthSlide>); // same month: no slide
    await r.rerender(<MonthSlide period="2026-11-01" direction={-1}><Text>Nov</Text></MonthSlide>);
    expect(r.getByText('Nov')).toBeTruthy();
  });
  it('stands still with Reduce Motion', async () => {
    (globalThis as any).__reduceMotion = true;
    const r = await render(<MonthSlide period="a" direction={1}><Text>x</Text></MonthSlide>);
    await r.rerender(<MonthSlide period="b" direction={1}><Text>y</Text></MonthSlide>);
    (globalThis as any).__reduceMotion = false;
    expect(r.getByText('y')).toBeTruthy();
  });
});

describe('SampleBanner', () => {
  it('invites you to link your banks, and opens Settings', async () => {
    scheme('light');
    await renderStore(<SampleBanner />);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    await fireEvent.press(screen.getByText(/Showing sample data/));
    expect(router.push).toHaveBeenCalledWith('/settings');
  });
});
