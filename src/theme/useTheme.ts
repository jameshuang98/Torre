import { useSyncExternalStore } from 'react';
import { currentTheme, setTheme, subscribeTheme } from './theme';

export function useTheme() {
  return { theme: useSyncExternalStore(subscribeTheme, currentTheme), setTheme };
}
