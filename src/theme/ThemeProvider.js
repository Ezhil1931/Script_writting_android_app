// ThemeProvider — the app's only light/dark switch.
//
// Exactly two themes exist, `light` and `dark`, and `ThemeToggle` is the only
// control that changes between them. On a fresh install the app follows the OS
// appearance; once the user taps the chip their choice is remembered in the
// `app_state` table and wins over the system from then on.
//
// The provider renders a themed, empty view for the few milliseconds it takes
// to read the saved choice, so the first painted frame is already in the right
// colours and nothing flashes light before turning dark.

import { createContext, useContext, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { PALETTES } from './colors';

// Always use light theme - theme switching removed
const LIGHT_THEME = {
  mode: 'light',
  isDark: false,
  colors: PALETTES.light,
  setMode: () => {},
  toggleTheme: () => {},
};

const ThemeContext = createContext(LIGHT_THEME);

export function ThemeProvider({ children }) {
  const value = useMemo(() => LIGHT_THEME, []);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** `{ mode, isDark, colors, setMode, toggleTheme }` for the active theme. */
export function useTheme() {
  return useContext(ThemeContext);
}

export function useThemedStyles(factory) {
  const { colors } = useTheme();
  return useMemo(() => StyleSheet.create(factory(colors)), [colors, factory]);
}
