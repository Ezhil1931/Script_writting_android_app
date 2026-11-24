// ThemeProvider — the app's only light/dark switch.
//
// Exactly two themes exist, `light` and `dark`, and `ThemeToggle` is the only
// control that changes between them. Light is the default; once the user turns
// dark mode on, the choice is remembered in the `app_state` table.
//
// The provider renders a themed, empty view for the few milliseconds it takes
// to read the saved choice, so the first painted frame is already in the right
// colours and nothing flashes light before turning dark.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { paletteFor, PALETTES } from './colors';

const STORAGE_KEY = 'theme_mode';

// Used by `useTheme()` when called outside the provider, so a component never
// has to guard against a null palette.
const FALLBACK_THEME = {
  mode: 'light',
  isDark: false,
  colors: PALETTES.light,
  setMode: () => {},
  toggleTheme: () => {},
};

const ThemeContext = createContext(FALLBACK_THEME);

export function ThemeProvider({ children }) {
  const database = useSQLiteContext();
  const [mode, setModeState] = useState('light');
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    let active = true;
    database
      .getFirstAsync(`SELECT value FROM app_state WHERE key = ?`, STORAGE_KEY)
      .then((row) => {
        if (active && row && row.value === 'dark') setModeState('dark');
      })
      .catch(() => {})
      .then(() => {
        if (active) setRestored(true);
      });
    return () => {
      active = false;
    };
  }, [database]);

  const isDark = mode === 'dark';
  const colors = paletteFor(mode);

  const setMode = useCallback(
    (next) => {
      const value = next === 'dark' ? 'dark' : 'light';
      setModeState(value);
      database
        .runAsync(`INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)`, STORAGE_KEY, value)
        .catch(() => {});
    },
    [database]
  );

  const toggleTheme = useCallback(() => {
    setMode(isDark ? 'light' : 'dark');
  }, [isDark, setMode]);

  const value = useMemo(
    () => ({ mode, isDark, colors, setMode, toggleTheme }),
    [mode, isDark, colors, setMode, toggleTheme]
  );

  // Hold the tree back until the saved choice is known, painted in the
  // theme we would use anyway so the launch transition is seamless.
  if (!restored) {
    return <View style={[styles.hold, { backgroundColor: colors.background }]} />;
  }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** `{ mode, isDark, colors, setMode, toggleTheme }` for the active theme. */
export function useTheme() {
  return useContext(ThemeContext);
}

/**
 * Builds a stylesheet from the active palette.
 *
 * `factory` receives the palette, so write `c.ink` rather than `colors.ink`
 * inside it. The memo re-runs the factory only when the palette object itself
 * changes, i.e. when the theme is switched. `factory` must be a stable
 * reference (module-level), not an inline function.
 *
 *     const styles = useThemedStyles((c) => ({ card: { backgroundColor: c.surface } }));
 */
export function useThemedStyles(factory) {
  const { colors } = useTheme();
  return useMemo(() => StyleSheet.create(factory(colors)), [colors, factory]);
}

const styles = StyleSheet.create({
  hold: { flex: 1 },
});
