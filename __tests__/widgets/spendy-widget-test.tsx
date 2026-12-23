import { render, screen } from '@testing-library/react-native';
import { createElement, type ReactElement } from 'react';

import type { WidgetProps } from '@/lib/widget-data';

// The widget draws with SwiftUI components that only exist inside the widget
// extension. Here they become plain views so the layout can be checked.
jest.mock('@expo/ui/swift-ui', () => {
  const { Text: RNText, View } = require('react-native');
  const box = (name: string) => ({ children, ...p }: { children?: React.ReactNode }) => <View testID={name} {...p}>{children}</View>;
  return {
    VStack: box('vstack'), HStack: box('hstack'), Spacer: () => null,
    Text: ({ children }: { children?: React.ReactNode }) => <RNText>{children}</RNText>,
    Gauge: ({ value, modifiers }: { value: number; modifiers: { tint?: string }[] }) => <View testID="gauge" accessibilityValue={{ now: value }} accessibilityHint={JSON.stringify(modifiers)} />,
  };
});
jest.mock('@expo/ui/swift-ui/modifiers', () => {
  const mod = (name: string) => (...args: unknown[]) => ({ name, args });
  return {
    background: mod('background'), containerBackground: mod('containerBackground'), font: mod('font'), foregroundStyle: mod('foregroundStyle'),
    frame: mod('frame'), gaugeStyle: mod('gaugeStyle'), lineLimit: mod('lineLimit'), minimumScaleFactor: mod('minimumScaleFactor'),
    tint: (c: string) => ({ tint: c }), shapes: { circle: () => 'circle' },
  };
});
let initialProps!: WidgetProps;
jest.mock('expo-widgets', () => ({
  createWidget: (_name: string, component: unknown, initial: unknown) => {
    (globalThis as any).__widgetInitial = initial;
    return component;
  },
}));

import SpendyWidget from '@/widgets/spendy-widget';

// The build turns the widget function into plain source text that the widget
// extension evaluates with the SwiftUI pieces in scope. Do the same here, with
// only those names available, so anything that leaked in from outside the
// function would fail the test just as it would on the phone.
const ui = require('@expo/ui/swift-ui');
const modifiers = require('@expo/ui/swift-ui/modifiers');
const scope = {
  _jsx: (type: unknown, { children, ...props }: { children?: unknown }, key?: string) => createElement(type as string, { ...props, key }, children as never),
  _jsxs: (type: unknown, { children, ...props }: { children?: unknown[] }, key?: string) => createElement(type as string, { ...props, key }, ...((children ?? []) as never[])),
  ...ui,
  ...modifiers,
};
initialProps = (globalThis as any).__widgetInitial;
const source = SpendyWidget as unknown as string;
const widget = new Function(...Object.keys(scope), `return (${source});`)(...Object.values(scope)) as (p: WidgetProps, e: object) => ReactElement;
const draw = (props: WidgetProps, env: object) => widget(props, env);

const top = [
  { emoji: '💡', name: 'Bills', pct: '96%', ratio: 0.96, tone: 'warning' as const, colour: '#B3A6E0' },
  { emoji: '🎬', name: 'Fun', pct: '120%', ratio: 1, tone: 'over' as const, colour: '#EBA0C6' },
  { emoji: '🛍️', name: 'Shopping', pct: '55%', ratio: 0.55, tone: 'ok' as const, colour: '#EBCB6E' },
];
const ok: WidgetProps = { mode: 'ok', label: 'Left this month', amount: '£585.71', ratio: 0.74, line1: '74% used', line2: '11 days to go', top };
const tints = () => screen.getAllByTestId('gauge').map((g) => JSON.parse(g.props.accessibilityHint).find((m: { tint?: string }) => m.tint).tint);

describe('Spendy widget', () => {
  it('is registered with an empty starting layout', () => {
    expect(typeof source).toBe('string');
    expect(initialProps.mode).toBe('none');
  });

  it('small: shows what is left, a bar and the days to go', async () => {
    await render(draw(ok, { colorScheme: 'light', widgetFamily: 'systemSmall' }));
    for (const t of ['Left this month', '£585.71', '74% used', '11 days to go', '£']) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.queryByText('Closest to the limit')).toBeNull();
    expect(tints()).toEqual(['#0F6E64']);
  });

  it('small, dark: uses the dark colours', async () => {
    await render(draw(ok, { colorScheme: 'dark', widgetFamily: 'systemSmall' }));
    expect(tints()).toEqual(['#5FD3BF']);
  });

  it('small, over budget: draws the amount and bar in the alert colours', async () => {
    await render(draw({ ...ok, mode: 'over', label: 'Over budget', amount: '£42.10', ratio: 1, line1: '£2,319.10 of £2,277' }, { colorScheme: 'light', widgetFamily: 'systemSmall' }));
    expect(screen.getByText('Over budget')).toBeTruthy();
    expect(tints()).toEqual(['#E0784F']);
  });

  it('medium: adds the three categories closest to the limit, coloured by how full they are', async () => {
    await render(draw(ok, { colorScheme: 'light', widgetFamily: 'systemMedium' }));
    expect(screen.getByText('Closest to the limit')).toBeTruthy();
    for (const t of ['Bills', '96%', 'Fun', '120%', 'Shopping', '55%']) expect(screen.getByText(t)).toBeTruthy();
    expect(tints()).toEqual(['#0F6E64', '#B7791F', '#E0784F', '#EBCB6E']);
  });

  it('shows a plain message when there are no budgets, at any size', async () => {
    const none: WidgetProps = { mode: 'none', label: 'Spendy', amount: 'No budgets yet', ratio: 0, line1: 'Set one in Budgets', line2: '', top: [] };
    await render(draw(none, { colorScheme: 'light', widgetFamily: 'systemMedium' }));
    expect(screen.getByText('No budgets yet')).toBeTruthy();
    expect(screen.getByText('Set one in Budgets')).toBeTruthy();
    expect(screen.queryByTestId('gauge')).toBeNull();
    expect(screen.queryByText('Closest to the limit')).toBeNull();
  });
});
