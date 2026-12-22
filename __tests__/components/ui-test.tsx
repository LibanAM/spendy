import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Platform, Text } from 'react-native';

import { hold } from '../helpers';
import { Bar, Button, Card, CircleButton, Divider, EmojiBadge, Heading, Num, PressableScale, SectionTitle, Txt } from '@/components/ui';

describe('ui', () => {
  it('renders text in every tone', async () => {
    for (const tone of ['default', 'muted', 'faint', 'accent', 'over', 'warning', 'inverse'] as const) {
      await render(<Txt tone={tone}>hello {tone}</Txt>);
    }
    expect(screen.getByText('hello inverse')).toBeTruthy();
    await render(<Txt>plain</Txt>);
    await render(<Num>12</Num>);
    await render(<Num bold={false} tone="accent">13</Num>);
    expect(screen.getByText('13')).toBeTruthy();
  });
  it('renders cards, headings and dividers', async () => {
    await render(<Card><Text>inside</Text></Card>);
    const a = await render(<SectionTitle right={<Text>R1</Text>}>Title</SectionTitle>);
    expect(a.getByText('R1')).toBeTruthy();
    const b = await render(<Heading right={<Text>R2</Text>}>Head</Heading>);
    expect(b.getByText('R2')).toBeTruthy();
    await render(<Divider />);
    await render(<EmojiBadge emoji="🐶" colour="#112233" />);
    await render(<EmojiBadge emoji="🐶" colour="#112233" size={50} />);
  });
  it('clamps bars', async () => {
    await render(<Bar ratio={2} colour="#000" />);
    await render(<Bar ratio={-1} colour="#000" track="#eee" height={4} />);
    await render(<Bar ratio={0.5} colour="#000" more={{ ratio: 0.9, colour: '#f00' }} />);
    await render(<Bar ratio={0.2} colour="#000" more={{ ratio: -1, colour: '#f00', opacity: 0.5 }} />);
  });
  it('has a button that can be pressed or disabled', async () => {
    const onPress = jest.fn();
    await render(<Button title="Go" onPress={onPress} />);
    await fireEvent.press(screen.getByText('Go'));
    expect(onPress).toHaveBeenCalled();
    for (const kind of ['secondary', 'danger'] as const) await render(<Button title={kind} kind={kind} style={{ margin: 1 }} />);
    await render(<Button title="fn" style={() => ({ margin: 2 })} />);
    await render(<Button title="off" disabled />);
    await render(<Button title="held" />);
    await hold(screen.getByText('held'));
  });
  it('has circle buttons', async () => {
    const onPress = jest.fn();
    await render(<CircleButton icon="chevron.left" label="Back" onPress={onPress} />);
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(onPress).toHaveBeenCalled();
    await hold(screen.getByLabelText('Back'));
    await render(<CircleButton icon="chevron.right" label="Next" disabled />);
  });
  it('has pressables that scale, tap and call through', async () => {
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    await render(<PressableScale onPressIn={onPressIn} onPressOut={onPressOut}><Text>tap</Text></PressableScale>);
    await fireEvent(screen.getByText('tap'), 'pressIn');
    await fireEvent(screen.getByText('tap'), 'pressOut');
    expect(onPressIn).toHaveBeenCalled();
    expect(onPressOut).toHaveBeenCalled();
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(Platform.OS === 'ios' ? 1 : 0);
    await render(<PressableScale><Text>bare</Text></PressableScale>);
    await fireEvent(screen.getByText('bare'), 'pressIn');
    await fireEvent(screen.getByText('bare'), 'pressOut');
    // A failed haptic tap is ignored, and Android has none.
    (Haptics.impactAsync as jest.Mock).mockRejectedValueOnce(new Error('no haptics'));
    await fireEvent(screen.getByText('bare'), 'pressIn');
    const os = Platform.OS;
    Platform.OS = 'android';
    await fireEvent(screen.getByText('bare'), 'pressIn');
    Platform.OS = os;
    (globalThis as any).__reduceMotion = true;
    await render(<PressableScale><Text>calm</Text></PressableScale>);
    (globalThis as any).__reduceMotion = false;
  });
});
