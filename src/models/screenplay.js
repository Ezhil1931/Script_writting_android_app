import { getScriptFormat, smartNextFor, nextPickerDefaultFor } from '../format/scriptFormats';

export const ELEMENTS = {
  SCENE_HEADING: 'scene_heading',
  ACTION: 'action',
  CHARACTER: 'character',
  PARENTHETICAL: 'parenthetical',
  DIALOGUE: 'dialogue',
  TRANSITION: 'transition',
  SHOT: 'shot',
  // TV (multi-camera) + stage play
  ACT_HEADING: 'act_heading',
  STAGE_DIRECTION: 'stage_direction',
  // Two-column audio-visual
  VIDEO: 'video',
  AUDIO: 'audio',
  // Audio / podcast
  EPISODE_HEADING: 'episode_heading',
  TIMECODE: 'timecode',
  SFX: 'sfx',
  MUSIC: 'music',
  NOTE: 'note',
};

export const ELEMENT_KEYS = Object.values(ELEMENTS);

export const ELEMENT_LABELS = {
  [ELEMENTS.SCENE_HEADING]: 'Scene Heading',
  [ELEMENTS.ACTION]: 'Action',
  [ELEMENTS.CHARACTER]: 'Character',
  [ELEMENTS.PARENTHETICAL]: 'Parenthetical',
  [ELEMENTS.DIALOGUE]: 'Dialogue',
  [ELEMENTS.TRANSITION]: 'Transition',
  [ELEMENTS.SHOT]: 'Shot',
  [ELEMENTS.ACT_HEADING]: 'Act Heading',
  [ELEMENTS.STAGE_DIRECTION]: 'Stage Direction',
  [ELEMENTS.VIDEO]: 'Video',
  [ELEMENTS.AUDIO]: 'Audio',
  [ELEMENTS.EPISODE_HEADING]: 'Section / Episode',
  [ELEMENTS.TIMECODE]: 'Timecode',
  [ELEMENTS.SFX]: 'SFX',
  [ELEMENTS.MUSIC]: 'Music',
  [ELEMENTS.NOTE]: 'Note',
};

// Feature-film toolbar order. Other formats list their own elements (see
// elementsForFormat in format/scriptFormats).
export const ELEMENT_TOOLBAR = [
  ELEMENTS.SCENE_HEADING,
  ELEMENTS.ACTION,
  ELEMENTS.CHARACTER,
  ELEMENTS.DIALOGUE,
  ELEMENTS.PARENTHETICAL,
  ELEMENTS.TRANSITION,
  ELEMENTS.SHOT,
];

// Smart "next element" when the user presses Enter. Dialogue continues as
// Dialogue so consecutive dialogue lines can be typed without the element
// jumping back to Action. This is the feature-film map; format-aware callers
// use nextElementFor().
export const SMART_NEXT = {
  [ELEMENTS.SCENE_HEADING]: ELEMENTS.ACTION,
  [ELEMENTS.ACTION]: ELEMENTS.ACTION,
  [ELEMENTS.CHARACTER]: ELEMENTS.DIALOGUE,
  [ELEMENTS.PARENTHETICAL]: ELEMENTS.DIALOGUE,
  [ELEMENTS.DIALOGUE]: ELEMENTS.DIALOGUE,
  [ELEMENTS.TRANSITION]: ELEMENTS.ACTION,
  [ELEMENTS.SHOT]: ELEMENTS.ACTION,
};

// Next element after Enter for the given script format.
export function nextElementFor(formatId, type) {
  return smartNextFor(formatId, type);
}

export function nextPickerElementFor(formatId, type) {
  return nextPickerDefaultFor(formatId, type);
}

// Elements whose text must be stored/exported in ALL CAPS in a film script.
export const UPPERCASE_ELEMENTS = new Set([
  ELEMENTS.SCENE_HEADING,
  ELEMENTS.CHARACTER,
  ELEMENTS.TRANSITION,
  ELEMENTS.SHOT,
]);

// Whether an element is kept in capitals for the given format. Film keeps its
// original fixed set; every other format follows its own profile.
export function isUppercaseElement(type, formatId = 'film') {
  const profile = getScriptFormat(formatId);
  if (profile.id === 'film') return UPPERCASE_ELEMENTS.has(type);
  return profile.uppercase.includes(type);
}

// Apply the correct capitalization for the element type.
export function applyCapitalization(type, text, formatId = 'film') {
  let t = typeof text === 'string' ? text : '';
  if (type === ELEMENTS.PARENTHETICAL) {
    return stripParentheses(t).toLowerCase();
  }
  if (isUppercaseElement(type, formatId)) {
    t = t.toUpperCase();
  }
  return t;
}

// Parentheticals store the *inner* text (no brackets); the editor renders
// fixed ( ) characters around it and exports re-add them per-format.
export function stripParentheses(text) {
  if (typeof text !== 'string') return '';
  let t = text.trim();
  if (t.startsWith('(') && t.endsWith(')')) {
    t = t.slice(1, -1).trim();
  }
  return t;
}

export function wrapParenthetical(text) {
  return `(${stripParentheses(text)})`;
}

let blockSeq = 0;

export function createBlock(type = ELEMENTS.ACTION, text = '', formatId = 'film') {
  blockSeq += 1;
  return {
    id: `blk_${Date.now().toString(36)}_${(Math.random() * 1e9) | 0}_${blockSeq}`,
    type,
    text: applyCapitalization(type, text, formatId),
  };
}

export function parseBlocks(content, formatId = 'film') {
  if (!Array.isArray(content)) return [];
  return content.map((b) => ({
    id: String(b?.id ?? createBlock().id),
    type: ELEMENT_KEYS.includes(b?.type) ? b.type : ELEMENTS.ACTION,
    text:
      b?.type === ELEMENTS.PARENTHETICAL
        ? stripParentheses(b?.text)
        : applyCapitalization(b?.type, typeof b?.text === 'string' ? b.text : '', formatId),
    ...(typeof b?.name === 'string' && b.name.trim() ? { name: b.name } : {}),
  }));
}

export function serialiseBlocks(blocks) {
  return blocks.map((b) => {
    const out = { id: b.id, type: b.type, text: b.text };
    if (typeof b.name === 'string' && b.name.trim()) out.name = b.name;
    return out;
  });
}

export function countWords(blocks) {
  return blocks.reduce((sum, b) => {
    const words = b.text.trim().split(/\s+/).filter(Boolean).length;
    return sum + words;
  }, 0);
}

// Page estimate from the format's own print geometry (film matches the old
// fixed-width estimate closely enough for a card label).
export function estimatePages(blocks, formatId = 'film') {
  const p = getScriptFormat(formatId).print;
  const textW = p.pageWidth - p.marginLeft - p.marginRight;
  const charW = p.fontSize * 0.6;
  const contentH = p.pageHeight - p.marginTop - p.marginBottom;
  const linesPerPage = Math.max(1, Math.floor(contentH / p.lineHeight));
  const lines = blocks.reduce((sum, b) => {
    const layout = p.layout[b.type] || { left: 0, right: 0 };
    const width = Math.max(charW, textW - layout.left - layout.right);
    const cap = Math.max(1, Math.floor(width / charW));
    const words = b.text.trim().split(/\s+/).filter(Boolean);
    let count = 1;
    let cur = 0;
    for (const w of words) {
      const token = cur === 0 ? w.length : w.length + 1;
      if (cur + token <= cap) cur += token;
      else {
        count += 1;
        cur = Math.min(w.length, cap);
      }
    }
    return sum + count;
  }, 0);
  return Math.max(1, Math.ceil(lines / linesPerPage));
}

export function toPlainText(blocks) {
  return blocks.map((b) => b.text).join('\n').trim();
}

// Collect the unique character names appearing in the current screenplay,
// preserving the order of first appearance and skipping duplicates.
// Names are already stored uppercased; a parenthetical extension like
// "(V.O.)" after a name is trimmed so JOHN (V.O.) and JOHN match.
export function extractCharacters(blocks) {
  const seen = new Set();
  const characters = [];
  for (const block of blocks || []) {
    if (block.type !== ELEMENTS.CHARACTER) continue;
    const raw = typeof block.text === 'string' ? block.text.trim() : '';
    if (!raw) continue;
    const name = raw.split(/[(\[]/)[0].trim();
    if (!name) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    characters.push(name);
  }
  return characters;
}

// Find all case-insensitive occurrences of a query across the entire
// screenplay, returning { blockIndex, start, end } ranges per match.
export function findMatches(blocks, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !Array.isArray(blocks)) return [];
  const matches = [];
  blocks.forEach((block, blockIndex) => {
    const text = typeof block.text === 'string' ? block.text : '';
    if (!text) return;
    const lower = text.toLowerCase();
    let from = 0;
    while (from <= lower.length) {
      const idx = lower.indexOf(q, from);
      if (idx === -1) break;
      matches.push({ blockIndex, start: idx, end: idx + q.length });
      from = idx + q.length;
    }
  });
  return matches;
}

// Split a block's text into segments, alternating normal and matched pieces,
// so the editor can render subtle highlights without editing the text.
export function buildSearchSegments(text, ranges) {
  const segments = [];
  let cursor = 0;
  for (const r of ranges || []) {
    if (r.start > cursor) segments.push({ text: text.slice(cursor, r.start), match: false });
    segments.push({
      text: text.slice(r.start, r.end),
      match: true,
      start: r.start,
      end: r.end,
    });
    cursor = r.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments;
}