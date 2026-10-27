import { Platform } from 'react-native';
import { FONT_REGULAR, FONT_BOLD, FONT_ITALIC, FONT_BOLD_ITALIC } from '../theme/fonts';
import { getScriptFormat, normalizeScriptFormat } from './scriptFormats';
import { ELEMENTS } from '../models/screenplay';

// Single source of truth for every screenplay element's paragraph formatting.
// The editor and the PDF exporter both consume this configuration so layout
// stays consistent across the whole app.
//
// Boldness conventions (standard screenplay formatting, Courier 12pt):
//   - Scene heading:  BOLD, ALL CAPS
//   - Action:         regular
//   - Character:      BOLD, ALL CAPS, centered block
//   - Parenthetical:  regular, lower case, inside ( )
//   - Dialogue:       regular, centered block
//   - Transition:     BOLD, ALL CAPS, right-aligned
//   - Shot:           BOLD, ALL CAPS
export const SCREENPLAY_FORMATS = {
  [ELEMENTS.SCENE_HEADING]: {
    label: 'Scene Heading',
    fontFamily: FONT_BOLD,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'left',
    textTransform: 'uppercase',
    indentLeft: 0,
    indentRight: 0,
    widthFraction: 0.96,
    marginTop: 18,
    marginBottom: 4,
    lineHeight: 16,
  },
  [ELEMENTS.ACTION]: {
    label: 'Action',
    fontFamily: FONT_REGULAR,
    fontSize: 12,
    fontWeight: '400',
    textAlign: 'left',
    textTransform: 'none',
    indentLeft: 0,
    indentRight: 0,
    widthFraction: 0.96,
    marginTop: 14,
    marginBottom: 4,
    lineHeight: 16,
  },
  [ELEMENTS.CHARACTER]: {
    label: 'Character',
    fontFamily: FONT_BOLD,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    textTransform: 'uppercase',
    indentLeft: 0.28,
    indentRight: 0.28,
    widthFraction: 0.44,
    marginTop: 16,
    marginBottom: 2,
    lineHeight: 16,
  },
  [ELEMENTS.PARENTHETICAL]: {
    label: 'Parenthetical',
    fontFamily: FONT_REGULAR,
    fontSize: 12,
    fontWeight: '400',
    textAlign: 'center',
    textTransform: 'none',
    indentLeft: 0.32,
    indentRight: 0.32,
    widthFraction: 0.4,
    marginTop: 2,
    marginBottom: 2,
    lineHeight: 15,
  },
  [ELEMENTS.DIALOGUE]: {
    label: 'Dialogue',
    fontFamily: FONT_REGULAR,
    fontSize: 12,
    fontWeight: '400',
    textAlign: 'left',
    textTransform: 'none',
    indentLeft: 0.26,
    indentRight: 0.26,
    widthFraction: 0.52,
    marginTop: 2,
    marginBottom: 2,
    lineHeight: 16,
  },
  [ELEMENTS.TRANSITION]: {
    label: 'Transition',
    fontFamily: FONT_BOLD,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
    textTransform: 'uppercase',
    indentLeft: 0,
    indentRight: 0.1,
    widthFraction: 0.9,
    marginTop: 18,
    marginBottom: 4,
    lineHeight: 16,
  },
  [ELEMENTS.SHOT]: {
    label: 'Shot',
    fontFamily: FONT_BOLD,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'left',
    textTransform: 'uppercase',
    indentLeft: 0,
    indentRight: 0,
    widthFraction: 0.96,
    marginTop: 14,
    marginBottom: 4,
    lineHeight: 16,
  },
};

// Element formatting for a script format. Film uses the original map above;
// the other formats take their typography from the shared format profile and
// pick the bundled Courier Prime face (regular / bold / italic / bold italic)
// that matches the element.
const ACTION_FALLBACK = SCREENPLAY_FORMATS[ELEMENTS.ACTION];

function faceFor(bold, italic) {
  if (bold && italic) return FONT_BOLD_ITALIC;
  if (bold) return FONT_BOLD;
  if (italic) return FONT_ITALIC;
  return FONT_REGULAR;
}

const profileCache = {};

export function getFormat(type, formatId = 'film') {
  const id = normalizeScriptFormat(formatId);
  if (id === 'film') return SCREENPLAY_FORMATS[type] ?? ACTION_FALLBACK;
  const key = `${id}:${type}`;
  if (profileCache[key]) return profileCache[key];
  const p =
    getScriptFormat(id).blocks[type] ??
    getScriptFormat('film').blocks[type] ??
    getScriptFormat('film').blocks[ELEMENTS.ACTION];
  const bold = Number(p.fontWeight) >= 600;
  const italic = !!p.italic;
  const out = {
    label: p.label,
    fontFamily: faceFor(bold, italic),
    fontSize: p.fontSize,
    fontWeight: String(p.fontWeight),
    textAlign: p.textAlign,
    textTransform: p.textTransform,
    indentLeft: p.indentLeft,
    indentRight: p.indentRight,
    widthFraction: p.widthFraction,
    marginTop: p.marginTop,
    marginBottom: p.marginBottom,
    lineHeight: p.lineHeight,
    italic,
    underline: !!p.underline,
  };
  profileCache[key] = out;
  return out;
}

// Build React Native style for an element within a given page width (px).
// The custom Courier Prime font encodes its weight per file (Regular vs Bold),
// so on Android the family file alone decides the weight - an explicit
// fontWeight can make RN fall back to the system font. On iOS a weight hint is
// applied so the bold elements (Scene Heading, Character, ...) render with the
// exact same explicit weight as each other.
export function buildBlockStyle(type, pageWidth = 100, formatId = 'film') {
  const f = getFormat(type, formatId);
  return {
    fontFamily: f.fontFamily,
    fontSize: f.fontSize,
    fontWeight: Platform.OS === 'ios' ? f.fontWeight : undefined,
    textAlign: f.textAlign,
    textTransform: f.textTransform,
    lineHeight: f.lineHeight,
    paddingLeft: Math.round(pageWidth * f.indentLeft),
    paddingRight: Math.round(pageWidth * f.indentRight),
    marginTop: f.marginTop,
    marginBottom: f.marginBottom,
    ...(f.underline ? { textDecorationLine: 'underline' } : null),
  };
}

// Build a CSS font-family string for the PDF export. Every element uses the
// same single embedded base family ('CourierPrime'); the exporter's CSS
// `font-weight` then selects the matching embedded variant (regular vs bold).
// Routing Scene Heading, Character and every other element through the same
// base face guarantees their boldness is identical in the exported PDF.
export function buildCssFont() {
  return `'${FONT_REGULAR}', 'Courier Prime', Courier, monospace`;
}

// Indent helpers for the PDF exporter (Courier 12pt).
export function getIndentInInches(type, pageWidthInch) {
  const f = getFormat(type);
  return pageWidthInch * f.indentLeft;
}