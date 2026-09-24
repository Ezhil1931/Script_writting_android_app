import { ELEMENTS, createBlock } from '../models/screenplay';

// Small, dependency-free XML helpers scoped to what FDX files actually contain:
// tags, quoted attributes, and text runs. This avoids shipping a full XML
// parser into the app bundle and keeps parsing deterministic.

const PARAGRAPH_RE = /<Paragraph\b([^>]*)>([\s\S]*?)<\/Paragraph>/g;
const TEXT_RE = /<Text\b[^>]*>([\s\S]*?)<\/Text>/g;

function decodeEntities(value) {
  return String(value)
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseAttributes(tag) {
  const attrs = {};
  const re = /([A-Za-z_][A-Za-z0-9_.]*)=(["'])(.*?)\2/g;
  let m;
  while ((m = re.exec(tag)) !== null) {
    attrs[m[1]] = decodeEntities(m[3]);
  }
  return attrs;
}

function normalizeText(value) {
  return String(value).replace(/\s+/g, ' ').trim();
}

// Final Draft paragraph Type values → internal element. Narrative types that
// are not part of the screenplay body (cast lists, notes…) are ignored; title
// page types are handled as Script Details, not body content.
const TYPE_MAP = {
  'Scene Heading': ELEMENTS.SCENE_HEADING,
  Action: ELEMENTS.ACTION,
  General: ELEMENTS.ACTION,
  Character: ELEMENTS.CHARACTER,
  Parenthetical: ELEMENTS.PARENTHETICAL,
  Dialogue: ELEMENTS.DIALOGUE,
  Transition: ELEMENTS.TRANSITION,
  Shot: ELEMENTS.SHOT,
};

// Paragraph types that carry no screenplay body content and are skipped.
const IGNORED_TYPES = new Set([
  'Cast List',
  'Character List',
  'Heading',
  'Actor',
  'V.O.',
  'General Note',
  'Sub Header',
]);

// Title-page paragraph types held as Script Details (title / author /
// description) rather than screenplay elements.
const META_TYPES = new Set(['Title', 'Author', 'Synopsis']);

export function parseFdx(text) {
  const source = String(text ?? '');
  if (!/<\/?FinalDraft\b/i.test(source) && !/<Paragraph\b/i.test(source)) {
    throw new Error('This file does not look like a Final Draft (FDX) document.');
  }

  const blocks = [];
  const meta = {};
  let match;
  while ((match = PARAGRAPH_RE.exec(source)) !== null) {
    const attrs = parseAttributes(match[1]);
    const body = match[2];

    const rawType = (attrs.Type || '').trim();
    if (META_TYPES.has(rawType)) {
      let metaText = [];
      let textMatch;
      const textRe = new RegExp(TEXT_RE.source, 'g');
      while ((textMatch = textRe.exec(body)) !== null) {
        metaText.push(decodeEntities(textMatch[1]));
      }
      const value = normalizeText(metaText.join(' '));
      if (!value) continue;
      if (rawType === 'Title') meta.title = value;
      else if (rawType === 'Author') meta.author = value;
      else if (rawType === 'Synopsis') meta.description = value;
      continue;
    }
    if (IGNORED_TYPES.has(rawType)) continue;
    const type = TYPE_MAP[rawType];
    if (!type) {
      // Unknown Final Draft paragraph types still contain playwright text;
      // fall back to Action so no dialogue/scene copy is lost on import.
      if (!rawType) continue;
      if (rawType.startsWith('Cast') || rawType.startsWith('Character') || rawType.startsWith('Actor')) {
        continue;
      }
    }

    let textParts = [];
    let textMatch;
    const textRe = new RegExp(TEXT_RE.source, 'g');
    while ((textMatch = textRe.exec(body)) !== null) {
      textParts.push(decodeEntities(textMatch[1]));
    }
    let content = normalizeText(textParts.join(' '));
    if (!content) continue;

    const safeType = type ?? ELEMENTS.ACTION;
    if (safeType === ELEMENTS.PARENTHETICAL) {
      // Parentheticals may be stored with or without surrounding brackets.
      if (content.startsWith('(') && content.endsWith(')')) {
        content = content.slice(1, -1).trim();
      }
    }
    blocks.push(createBlock(safeType, content));
  }

  if (blocks.length === 0) {
    throw new Error('The FDX file contains no readable screenplay elements.');
  }

  return { blocks, meta };
}