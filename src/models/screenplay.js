export const ELEMENTS = {
  SCENE_HEADING: 'scene_heading',
  ACTION: 'action',
  CHARACTER: 'character',
  PARENTHETICAL: 'parenthetical',
  DIALOGUE: 'dialogue',
  TRANSITION: 'transition',
  SHOT: 'shot',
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
};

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
// jumping back to Action.
export const SMART_NEXT = {
  [ELEMENTS.SCENE_HEADING]: ELEMENTS.ACTION,
  [ELEMENTS.ACTION]: ELEMENTS.ACTION,
  [ELEMENTS.CHARACTER]: ELEMENTS.DIALOGUE,
  [ELEMENTS.PARENTHETICAL]: ELEMENTS.DIALOGUE,
  [ELEMENTS.DIALOGUE]: ELEMENTS.DIALOGUE,
  [ELEMENTS.TRANSITION]: ELEMENTS.ACTION,
  [ELEMENTS.SHOT]: ELEMENTS.ACTION,
};

// Elements whose text must be stored/exported in ALL CAPS.
export const UPPERCASE_ELEMENTS = new Set([
  ELEMENTS.SCENE_HEADING,
  ELEMENTS.CHARACTER,
  ELEMENTS.TRANSITION,
  ELEMENTS.SHOT,
]);

export function isUppercaseElement(type) {
  return UPPERCASE_ELEMENTS.has(type);
}

// Apply the correct capitalization for the element type.
export function applyCapitalization(type, text) {
  let t = typeof text === 'string' ? text : '';
  if (type === ELEMENTS.PARENTHETICAL) {
    return stripParentheses(t).toLowerCase();
  }
  if (isUppercaseElement(type)) {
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

export function createBlock(type = ELEMENTS.ACTION, text = '') {
  blockSeq += 1;
  return {
    id: `blk_${Date.now().toString(36)}_${(Math.random() * 1e9) | 0}_${blockSeq}`,
    type,
    text: applyCapitalization(type, text),
  };
}

export function parseBlocks(content) {
  if (!Array.isArray(content)) return [];
  return content
    .map((b) => ({
      id: String(b?.id ?? createBlock().id),
      type: ELEMENT_KEYS.includes(b?.type) ? b.type : ELEMENTS.ACTION,
      text:
        b?.type === ELEMENTS.PARENTHETICAL
          ? stripParentheses(b?.text)
          : applyCapitalization(b?.type, typeof b?.text === 'string' ? b.text : ''),
      ...(typeof b?.name === 'string' && b.name.trim() ? { name: b.name } : {}),
    }))
    .filter((b) => b.text.length > 0 || true);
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

export function estimatePages(blocks) {
  const lines = blocks.reduce((sum, b) => {
    const charsPerLine = b.type === ELEMENTS.DIALOGUE ? 34 : b.type === ELEMENTS.CHARACTER ? 22 : 60;
    const wrapped = Math.ceil((b.text.length || 1) / charsPerLine);
    return sum + Math.max(1, wrapped);
  }, 0);
  return Math.max(1, Math.ceil(lines / 54));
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