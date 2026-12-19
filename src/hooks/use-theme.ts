import { useColorScheme } from 'react-native';

import { Palette, type Colours } from '@/constants/theme';

export function useColours(): Colours {
  return Palette[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export function useIsDark(): boolean {
  return useColorScheme() === 'dark';
}
