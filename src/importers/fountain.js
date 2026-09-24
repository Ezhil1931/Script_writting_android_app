import { ELEMENTS, createBlock } from '../models/screenplay';

// Fountain → internal blocks.
//
// Covers the commonly-used Fountain syntax:
//   - Title page metadata (Title:/Credit:/Author:/etc)
//   - Forced scene headings (leading dot) and INT./EXT./EST. headings
//   - Characters (ALL CAPS cues followed by a blank or speech)
//   - Parentheticals, dialogue, action
//   - Transitions (forced `>` or ALL CAPS … TO:)
//   - Best-effort Shot detection for camera directions
//   - Boneyard comments and [[notes]] are skipped
//
// Returns { blocks, meta } so the caller can prefer an explicit Title:/Author:
// from the file over the filename.

const META_KEYS = new Set([
  'Title',
  'Credit',
  'Author',
  'Source',
  'Revision',
  'Draft date',
  'Draft Date',
  'Contact',
  'Notes',
  'Copyright',
  'Date',
]);

const SCENE_PREFIX =
  /^\s*\.?\s*((INT|EXT|INT\.\/EXT|EXT\.\/INT|INT\/EXT|EST|EST\/INT|I\/E|INT\.EXT)\b|\b(INT|EXT|EST)\.)/i;

const CONTINUOUS = /^\s*\.?\s*(INT|EXT|INT\.\/EXT|EXT\.\/INT|INT\/EXT|EST|EST\/INT|I\/E|INT\.EXT)\.?\s/;

const SCENE_TIME = /\b(DAY|NIGHT|MORNING|AFTERNOON|EVENING|DUSK|DAWN|CONTINUOUS|LATER|THE NEXT DAY)\b\.?$/;

const TRANSITION_VERBS = /^(FADE|CUT|DISSOLVE|SMASH|MATCH)\s/;
const SHOT_PREFIXES = [
  'ANGLE ON',
  'BIRD\'S EYE',
  'CLOSE ON',
  'CLOSE UP',
  'EXTREME CLOSE UP',
  'TIGHT ON',
  'INSERT',
  'POV',
  'OVER THE SHOULDER',
  'WIDE',
  'EXTREME WIDE',
  'LOW ANGLE',
  'HIGH ANGLE',
  'AERIAL',
  'CRANE',
  'DOLLY',
  'PAN',
  'TRACKING',
  'WHIP PAN',
  'ZERO IN',
  'ESTABLISHING SHOT',
  'REVERSE',
  'TWO SHOT',
];

const SHOT_SHORTER = {
  'POV.': true,
  'INSERT.': true,
  'CLOSE-UP:': true,
  'CLOSE-UP.': true,
  'POV:': true,
};

function isAllCaps(line) {
  const letters = line.replace(/[^A-Za-z]/g, '');
  return letters.length > 0 && line === line.toUpperCase();
}

function hasLowercase(line) {
  return /[a-z]/.test(line);
}

function stripNotesAndBoneyard(text) {
  let out = text.replace(/\/\*[\s\S]*?\*\//g, '');
  out = out.replace(/\[\[[\s\S]*?\]\]/g, '');
  return out;
}

function isSceneHeading(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith('.')) {
    // Forced heading: dot + at least one letter of content.
    return trimmed.slice(1).replace(/\s/g, '').length > 0;
  }
  if (!isAllCaps(trimmed)) return false;
  if (CONTINUOUS.test(trimmed)) return true;
  if (SCENE_PREFIX.test(trimmed)) return true;
  // Unmarked all-caps heading, e.g. "THE HOUSE - MORNING".
  return SCENE_TIME.test(trimmed);
}

function isTransition(line, force) {
  if (force) {
    const inner = line.trim().replace(/^>\s*/, '');
    return inner.length > 0;
  }
  const trimmed = line.trim();
  if (!isAllCaps(trimmed)) return false;
  if (transitionsToEnd(trimmed)) return true;
  if (trimmed.endsWith('TO:')) return true;
  if (TRANSITION_VERBS.test(trimmed) && /TO:|OUT\.?|IN\.?|THROUGH/i.test(trimmed)) return true;
  return false;
}

function transitionsToEnd(line) {
  return /^(FADE OUT|FADE IN|DISSOLVE TO|CUT TO|SMASH CUT TO)$/.test(line.trim());
}

function isShot(line) {
  const trimmed = line.trim();
  if (!isAllCaps(trimmed)) return false;
  const upper = trimmed.replace(/\.$/, '.');
  for (const prefix of SHOT_PREFIXES) {
    const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}\\b`);
    if (re.test(upper)) return true;
  }
  return SHOT_SHORTER[upper] === true;
}

function isCharacter(line, nextNonBlank, prevBlank) {
  if (!prevBlank) return false;
  const trimmed = line.trim();
  if (!isAllCaps(trimmed)) return false;
  if (hasLowercase(trimmed)) return false;
  if (isSceneHeading(trimmed) || isTransition(trimmed, false) || isShot(trimmed)) return false;
  if (/^THE END\.?$/i.test(trimmed)) return false;
  // Character cues do not end with sentence punctuation.
  if (/[.!?]\s*$/.test(trimmed) && !/\)\s*$/.test(trimmed)) return false;

  const extension = /^(.*?)(\s*\([A-Z0-9.\-\s']+\))\s*$/.exec(trimmed);
  const name = (extension ? extension[1] : trimmed).trim();
  const compact = name.replace(/[\s']/g, '');
  if (compact.length < 2 || compact.length > 24) return false;
  if (!/^[A-Z][A-Z0-9.' \-]*$/.test(name)) return false;

  // Must be followed by speech, a parenthetical, a blank line, or another cue.
  if (!nextNonBlank) return true;
  if (isSceneHeading(nextNonBlank) || isTransition(nextNonBlank, false)) return false;
  if (/^\s*\([^)]*\)\s*$/.test(nextNonBlank)) return true;
  if (isAllCaps(nextNonBlank.trim())) return true;
  return true;
}

function splitMetaAndBody(text) {
  const lines = stripNotesAndBoneyard(text).split(/\r?\n/);
  const meta = {};
  let firstPlain = null;
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const keyMatch = /^([A-Za-z][A-Za-z ]*):\s*(.*)$/.exec(line.trim());
    if (keyMatch && META_KEYS.has(keyMatch[1].trim())) {
      meta[keyMatch[1].trim()] = keyMatch[2].trim();
      index += 1;
      continue;
    }
    if (line.trim() === '') {
      if (Object.keys(meta).length > 0 || firstPlain != null) {
        index += 1;
        break;
      }
      index += 1;
      continue;
    }
    // First non-key line: title (if no Title key) or description blurb.
    firstPlain = firstPlain ?? lines.slice(index).find((l) => l.trim() !== '')?.trim();
    if (Object.keys(meta).length > 0 || SCENE_PREFIX.test(line) || isAllCaps(line.trim())) {
      // Once keys or screenplay content appears, remaining lines are body.
      break;
    }
    index += 1;
  }

  const bodyStart = index;
  const bodyLines = lines.slice(bodyStart);
  return { meta, firstPlain, bodyLines };
}

export function parseFountain(text) {
  const source = String(text ?? '');
  if (!source.trim()) {
    return { blocks: [], meta: {} };
  }

  const { meta, firstPlain, bodyLines } = splitMetaAndBody(source);
  const blocks = [];
  let pendingDialogue = false;
  let prevLineBlank = true;

  for (let i = 0; i < bodyLines.length; i += 1) {
    const raw = bodyLines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      prevLineBlank = true;
      pendingDialogue = false;
      continue;
    }

    const forcedTransition = trimmed.startsWith('>');
    const forcedHeading = trimmed.startsWith('.');

    let next = '';
    for (let j = i + 1; j < bodyLines.length; j += 1) {
      const t = bodyLines[j].trim();
      if (t) {
        next = t;
        break;
      }
    }

    if (trimmed.startsWith('#')) {
      prevLineBlank = false;
      continue;
    }
    if (trimmed.startsWith('=')) {
      prevLineBlank = false;
      continue;
    }
    if (/^={3,}\s*$/.test(trimmed)) {
      prevLineBlank = false;
      continue;
    }
    if (/^\s*>\s*<\s*$/.test(trimmed)) {
      prevLineBlank = false;
      continue;
    }

    let type;
    let text = trimmed;

    if (isTransition(trimmed, forcedTransition)) {
      type = ELEMENTS.TRANSITION;
      text = trimmed.replace(/^>\s*/, '').trim();
    } else if (isSceneHeading(trimmed)) {
      type = ELEMENTS.SCENE_HEADING;
      text = (forcedHeading ? trimmed.slice(1) : trimmed).trim();
    } else if (/^\([^)]*\)$/.test(trimmed) && pendingDialogue) {
      type = ELEMENTS.PARENTHETICAL;
      text = trimmed.slice(1, -1).trim();
    } else if (isCharacter(trimmed, next, prevLineBlank)) {
      type = ELEMENTS.CHARACTER;
    } else if (pendingDialogue && raw.slice(0, 1) === ' ') {
      // Indented continuation inside a speech block.
      type = ELEMENTS.DIALOGUE;
    } else if (pendingDialogue) {
      type = ELEMENTS.DIALOGUE;
    } else if (isShot(trimmed)) {
      type = ELEMENTS.SHOT;
    } else {
      type = ELEMENTS.ACTION;
    }

    const block = createBlock(type, text);
    blocks.push(block);

    if (type === ELEMENTS.CHARACTER) {
      pendingDialogue = true;
    } else if (type === ELEMENTS.PARENTHETICAL) {
      pendingDialogue = true;
    } else if (type === ELEMENTS.ACTION || type === ELEMENTS.SHOT) {
      pendingDialogue = false;
    } else if (type === ELEMENTS.SCENE_HEADING || type === ELEMENTS.TRANSITION) {
      pendingDialogue = false;
    } else if (type === ELEMENTS.DIALOGUE) {
      pendingDialogue = true;
    }

    prevLineBlank = false;
  }

  const metaOut = {};
  if (meta.Title) metaOut.title = meta.Title;
  if (meta.Author) metaOut.author = meta.Author;
  if (!meta.Title && firstPlain && !isSceneHeading(firstPlain)) metaOut.title = firstPlain;
  if (meta['Draft date'] || meta.Date) metaOut.description = meta['Draft date'] || `Drafted on ${meta.Date}`;

  return { blocks, meta: metaOut };
}