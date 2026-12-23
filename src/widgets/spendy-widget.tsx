import { Gauge, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  lineLimit,
  minimumScaleFactor,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { EMPTY_WIDGET, type WidgetProps } from '@/lib/widget-data';

// The home screen widget: what is left this month. It runs in its own small
// runtime, so it can only draw what it is given: everything it needs is
// declared inside this function, and the numbers arrive already formatted.
const SpendyWidget = (p: WidgetProps, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const c = dark
    ? { bg: '#1E2D2B', text: '#FFFFFF', muted: '#C9CCD2', bar: '#5FD3BF', over: '#FF9A6B', overBar: '#F7A383', warn: '#F0C87A', row: '#E8EAED' }
    : { bg: '#FFFFFF', text: '#16181D', muted: '#5B5F68', bar: '#0F6E64', over: '#B2380A', overBar: '#E0784F', warn: '#B7791F', row: '#16181D' };
  const over = p.mode === 'over';
  const none = p.mode === 'none';

  const coin = (
    <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle('#5A3E00'), frame({ width: 18, height: 18 }), background('#F2BC45', shapes.circle())]}>£</Text>
  );

  const figures = (
    <VStack alignment="leading" spacing={8}>
      <Text modifiers={[font({ size: none ? 18 : 30, weight: 'semibold', design: 'rounded' }), foregroundStyle(over ? c.over : c.text), lineLimit(1), minimumScaleFactor(0.6)]}>
        {p.amount}
      </Text>
      {!none && <Gauge value={p.ratio} modifiers={[gaugeStyle('linearCapacity'), tint(over ? c.overBar : c.bar)]} />}
      <VStack alignment="leading" spacing={1}>
        <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(c.muted), lineLimit(1), minimumScaleFactor(0.7)]}>{p.line1}</Text>
        {p.line2 !== '' && <Text modifiers={[font({ size: 11 }), foregroundStyle(c.muted), lineLimit(1)]}>{p.line2}</Text>}
      </VStack>
    </VStack>
  );

  const header = (
    <HStack spacing={6}>
      {coin}
      <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(c.muted), lineLimit(1), minimumScaleFactor(0.8)]}>{p.label}</Text>
      <Spacer />
    </HStack>
  );

  if (env.widgetFamily === 'systemMedium' && !none) {
    return (
      <HStack spacing={16} modifiers={[containerBackground(c.bg, 'widget')]}>
        <VStack alignment="leading" modifiers={[frame({ maxWidth: 140, alignment: 'leading' })]}>
          {header}
          <Spacer />
          {figures}
        </VStack>
        <VStack alignment="leading" spacing={9}>
          <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(c.muted), lineLimit(1)]}>Closest to the limit</Text>
          <Spacer />
          {p.top.map((t) => (
            <VStack key={t.name} alignment="leading" spacing={3}>
              <HStack spacing={6}>
                <Text modifiers={[font({ size: 13 })]}>{t.emoji}</Text>
                <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(c.row), lineLimit(1)]}>{t.name}</Text>
                <Spacer />
                <Text modifiers={[font({ size: 12 }), foregroundStyle(c.muted)]}>{t.pct}</Text>
              </HStack>
              <Gauge value={t.ratio} modifiers={[gaugeStyle('linearCapacity'), tint(t.tone === 'over' ? c.overBar : t.tone === 'warning' ? c.warn : t.colour)]} />
            </VStack>
          ))}
        </VStack>
      </HStack>
    );
  }

  return (
    <VStack alignment="leading" modifiers={[containerBackground(c.bg, 'widget')]}>
      {header}
      <Spacer />
      {figures}
    </VStack>
  );
};

export default createWidget('SpendyWidget', SpendyWidget, EMPTY_WIDGET);
