// Look from the design canvas: Inter for text, Space Grotesk for numbers,
// off-white ground, dark summary card, teal accent, orange for over budget.
// Every colour has a light and a dark value; the app follows the phone.

export const Palette = {
  light: {
    ground: '#F6F5F1',
    surface: '#FFFFFF',
    surfaceMuted: '#EFEDE7',
    border: '#E4E1D9',
    text: '#16181D',
    textMuted: '#6B6F78',
    textFaint: '#9A9DA4',
    accent: '#0F6E64',
    accentSoft: '#DCEFEC',
    warning: '#B7791F',
    warningSoft: '#FBF0DC',
    over: '#C2410C',
    overSoft: '#FCE7DC',
    overBar: '#F08F6A',
    warnBar: '#EDBE6A',
    warnBorder: '#EDBE6A',
    warnIcon: '#F5DFAE',
    stopSoft: '#FCE4E3',
    stopBorder: '#E8A9A6',
    stopIcon: '#F6C9C7',
    stopText: '#A12B27',
    stopSub: '#7A2A27',
    stopButton: '#C0332E',
    stopButtonText: '#FFFFFF',
    track: '#ECEAE4',
    summary: '#16181D',
    summaryText: '#FFFFFF',
    summaryMuted: '#A3A7AF',
    summaryTrack: '#2C3038',
    summaryFooter: '#0D2420',
    gold: '#E0A526',
    skyTop: '#E8F4F1',
    skyBottom: '#F6F5F1',
    cloud: '#FFFFFF',
  },
  dark: {
    ground: '#0E1013',
    surface: '#171A1F',
    surfaceMuted: '#1F232A',
    border: '#272B33',
    text: '#F2F3F5',
    textMuted: '#A0A5AE',
    textFaint: '#6E737C',
    accent: '#3CC3B2',
    accentSoft: '#12332F',
    warning: '#E6B04A',
    warningSoft: '#33280F',
    over: '#FF7A45',
    overSoft: '#3A1D10',
    overBar: '#F7A383',
    warnBar: '#F0C87A',
    warnBorder: '#5A4415',
    warnIcon: '#4A3A12',
    stopSoft: '#2E1517',
    stopBorder: '#5E2A2D',
    stopIcon: '#4A1F22',
    stopText: '#FFB4AE',
    stopSub: '#E3C3C0',
    stopButton: '#F4A09A',
    stopButtonText: '#1E0B0B',
    track: '#262A31',
    summary: '#1D3B37',
    summaryText: '#FFFFFF',
    summaryMuted: '#9FC2BC',
    summaryTrack: '#2A524C',
    summaryFooter: '#14302C',
    gold: '#F2BC45',
    skyTop: '#0F2A27',
    skyBottom: '#0E1013',
    cloud: '#22343A',
  },
} as const;

export type Colours = { [K in keyof typeof Palette.light]: string };

export const Fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  numMedium: 'SpaceGrotesk_500Medium',
  numBold: 'SpaceGrotesk_700Bold',
} as const;

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const Radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;

/** A slightly darker shade of a #RRGGBB colour: how pending money shows in a bar. */
export function darken(hex: string, factor = 0.78) {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift: number) => Math.round(((n >> shift) & 255) * factor).toString(16).padStart(2, '0');
  return `#${part(16)}${part(8)}${part(0)}`.toUpperCase();
}

/** Colour for a category's bar given its status (pastel; text uses c.over / c.warning). */
export function statusColour(c: Colours, status: 'none' | 'ok' | 'warning' | 'over', base: string) {
  if (status === 'over') return c.overBar;
  if (status === 'warning') return c.warnBar;
  return base;
}
