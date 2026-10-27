import { PALETTES } from '../theme/colors';
import { normalizeScriptFormat } from './scriptFormats';

// Per-format look for the home screen and format picker (card icon + badge).
const FORMAT_ICON = {
  film: 'document-text-outline',
  tv_multicam: 'tv-outline',
  stage: 'ticket-outline',
  av: 'albums-outline',
  audio: 'mic-outline',
};

// Film is rose, TV teal and Stage purple (same as the desktop app). AV is indigo and
// audio is green so each format reads as its own colour (soft background + deep text).
const DESKTOP_LOOK = {
  film: {
    light: { bg: '#F8E3EC', fg: '#A03562' },
    dark: { bg: '#35212B', fg: '#E58AB0' },
  },
  tv_multicam: {
    light: { bg: '#E0F0F5', fg: '#1D6A82' },
    dark: { bg: '#1E2D33', fg: '#86CBE0' },
  },
  av: {
    light: { bg: '#E4E8F8', fg: '#3B4BA0' },
    dark: { bg: '#1E2238', fg: '#9DAAF2' },
  },
  stage: {
    light: { bg: '#ECE4F3', fg: '#6A4F86' },
    dark: { bg: '#2B2433', fg: '#C7AEDD' },
  },
  audio: {
    light: { bg: '#DDF0E4', fg: '#23703F' },
    dark: { bg: '#17301F', fg: '#7FD39C' },
  },
};

export function formatLook(colors, formatId) {
  const id = normalizeScriptFormat(formatId);
  const mode = colors.background === PALETTES.dark.background ? 'dark' : 'light';
  return { ...DESKTOP_LOOK[id][mode], icon: FORMAT_ICON[id] };
}
