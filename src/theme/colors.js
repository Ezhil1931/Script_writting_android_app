// colors.js — colour tokens for the two app themes.
//
// This module is pure data plus a lookup. It holds no state, registers no
// listeners and patches nothing: the active palette is chosen by
// `ThemeProvider` (see `ThemeProvider.js`) and handed to components through
// `useTheme()`. Screens then build their styles with `useThemedStyles()`, so a
// stylesheet is rebuilt from the active palette instead of being frozen at
// module load.
//
// Every token exists in both palettes under the same name, so a stylesheet can
// reference all of them without branching.

const LIGHT = {
  // Surfaces, lightest to darkest. The page is a warm paper tone and cards sit
  // on top of it, so borders and elevation read as layering rather than shadow.
  background:     '#F4F3EF',
  surface:        '#FFFFFF',
  surfaceMuted:   '#EFEDE7',
  surfacePressed: '#E4E1D8',

  // Text. `ink` is body copy, `inkMuted` secondary copy, `inkFaint` is reserved
  // for placeholders, meta rows and disabled affordances. All three clear 4.5:1
  // against every surface above.
  ink:            '#1A1916',
  inkMuted:       '#5F5D56',
  inkFaint:       '#6D6A61',

  // Hairlines and dividers. Kept low-contrast on purpose: they separate regions
  // without competing with the text sitting next to them.
  line:           '#D5D2C5',
  lineStrong:     '#B4AF9D',

  // Accent doubles as a text colour on light surfaces *and* as a button fill
  // with `surface` text on top, so it is picked to clear 4.5:1 in both roles.
  accent:         '#B3261E',
  accentSoft:     '#F9E3E1',
  accentDeep:     '#8C1D18',
  proGold:        '#805F23',
  proTint:        '#F6EEDC',

  danger:         '#A8372F',
  dangerSoft:     '#F7E4E2',
  success:        '#3D6A43',
  successSoft:    '#E3EFE1',

  // The screenplay editor gets its own near-white page so long-form script text
  // sits on a clean sheet rather than the tinted app background.
  editorPage:     '#FDFDFB',
  editorInk:      '#171614',
  editorMuted:    '#6E6B62',

  searchMatch:      'rgba(179,38,30,0.18)',
  searchMatchActive:'rgba(179,38,30,0.40)',

  // Text-selection and caret highlight. A translucent accent wash keeps the
  // selected glyphs legible instead of burying them under a solid block.
  selection:      'rgba(179,38,30,0.22)',

  scrim:          'rgba(24,22,18,0.5)',
};

// Dark theme: a deep blue-grey page with three lighter steps for cards, sheets
// and pressed states, so elevation reads without relying on shadows (which are
// nearly invisible on a dark surface). Text is near-white and accent/danger/
// success are lightened, so every foreground still clears 4.5:1 on every
// surface.
const DARK = {
  background:     '#0D0F12',
  surface:        '#171A1F',
  surfaceMuted:   '#20242B',
  surfacePressed: '#2B3038',

  ink:            '#F1F3F6',
  inkMuted:       '#B2BAC5',
  inkFaint:       '#949DA9',

  line:           '#2C323B',
  lineStrong:     '#3E4652',

  accent:         '#F2766B',
  accentSoft:     '#3A1714',
  accentDeep:     '#FFB4AB',
  proGold:        '#E6BF68',
  proTint:        '#322918',

  danger:         '#FF8E86',
  dangerSoft:     '#3B1918',
  success:        '#79D996',
  successSoft:    '#13301E',

  editorPage:     '#12151A',
  editorInk:      '#EDEFF3',
  editorMuted:    '#9AA3AF',

  searchMatch:      'rgba(242,118,107,0.26)',
  searchMatchActive:'rgba(242,118,107,0.52)',

  selection:      'rgba(242,118,107,0.30)',

  scrim:          'rgba(0,0,0,0.72)',
};

export const PALETTES = { light: LIGHT, dark: DARK };

/** The palette object for `'light'` or `'dark'`. Any other input falls back to light. */
export function paletteFor(mode) {
  return mode === 'dark' ? DARK : LIGHT;
}

// Export light palette as default colors for components that need static colors
// Debug: make sure colors is always defined
if (typeof LIGHT === 'undefined') {
  console.error('LIGHT is undefined in colors.js');
}

export const colors = LIGHT || {
  // Fallback colors if LIGHT is undefined
  background: '#F4F3EF',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEDE7',
  surfacePressed: '#E4E1D8',
  ink: '#1A1916',
  inkMuted: '#5F5D56',
  inkFaint: '#6D6A61',
  line: '#D5D2C5',
  lineStrong: '#B4AF9D',
  accent: '#B3261E',
  accentSoft: '#F9E3E1',
  accentDeep: '#8C1D18',
  danger: '#A8372F',
  dangerSoft: '#F7E4E2',
  success: '#3D6A43',
  successSoft: '#E3EFE1',
  editorPage: '#FDFDFB',
  editorInk: '#171614',
  editorMuted: '#6E6B62',
  searchMatch: 'rgba(179,38,30,0.18)',
  searchMatchActive: 'rgba(179,38,30,0.40)',
  selection: 'rgba(179,38,30,0.22)',
  scrim: 'rgba(24,22,18,0.5)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  pill: 999,
};

// Shadows are the one thing that does not flip with the theme: they are always
// black, and their only job is to lift a card off a page that is a shade darker
// or lighter than the card itself. On a dark page the elevation steps in
// `surface` / `surfaceMuted` do the separating instead.
export const shadow = {
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
};
