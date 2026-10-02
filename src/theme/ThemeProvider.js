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

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { paletteFor, PALETTES } from './colors';

const STORAGE_KEY = 'theme_mode';

// Sentinel for "nothing stored yet", which is what makes the app follow the
// system. It is never exposed through `useTheme()`.
const FOLLOW_SYSTEM = null;

// Used before the provider is mounted (font loading) and by `useTheme()` when
// called outside it, so a component never has to guard against a null palette.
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
  const systemScheme = useColorScheme();

  // `null` until the saved choice has been read; see FOLLOW_SYSTEM above.
  const [storedMode, setStoredMode] = useState(FOLLOW_SYSTEM);
  const restored = useRef(false);

  useEffect(() => {
    let active = true;
    database
      .getFirstAsync(`SELECT value FROM app_state WHERE key = ?`, STORAGE_KEY)
      .then((row) => {
        if (!active) return;
        // 'dark' / 'light' are written below; anything else (or a missing row)
        // means "never chosen", so the system decides.
        if (row && (row.value === 'dark' || row.value === 'light')) setStoredMode(row.value);
      })
      .catch(() => {})
      .then(() => {
        if (active) restored.current = true;
      });
    return () => {
      active = false;
    };
  }, [database]);

  const mode =
    storedMode ?? (systemScheme === 'dark' ? 'dark' : 'light');
  const isDark = mode === 'dark';
  const colors = paletteFor(mode);

  const setMode = useCallback(
    (next) => {
      const value = next === 'dark' ? 'dark' : 'light';
      setStoredMode(value);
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

  // Hold the tree back until the saved choice is known, but paint the page in
  // the theme we would use anyway so the launch transition is seamless.
  const isRestored = restored.current;
  if (!isRestored) {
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
 * inside it — `colors` from `useTheme()` is captured once per render and the
 * memo below only re-runs the factory when the palette object itself changes,
 * i.e. when the theme is switched.
 *
 *     const styles = useThemedStyles((c) => ({ card: { backgroundColor: c.surface } }));
 *
 * Put it in a small module-level `useStyles()` wrapper when several components
 * in one file share the same stylesheet, so the factory is not duplicated.
 */
export function useThemedStyles(factory) {
  const { colors } = useTheme();
  return useMemo(() => StyleSheet.create(factory(colors)), [colors, factory]);
}

const styles = StyleSheet.create({
  hold: { flex: 1 },
});
