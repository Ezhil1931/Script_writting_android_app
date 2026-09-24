import { ELEMENTS, createBlock } from '../models/screenplay';

// Converts positioned PDF text lines (as produced by extractPdfLines) into
// internal screenplay blocks using *layout + conventions*, not naive "every
// uppercase line is a character" guessing.
//
// Signals used per line:
//   - vertical gap before the line (screenplay spacing: headings/characters
//     have a paragraph gap, dialogue/parentheticals sit tight underneath)
//   - horizontal indentation (scene/action hug the left margin; character and
//     dialogue are indented/centred)
//   - capitalization + common screenplay phrasing for unambiguous detection
//   - the character → (parenthetical →) dialogue speech pattern

const GAP = 9; // pt — "new element" threshold for 12pt Courier screenplays.

// ---- First-page script details (title / author / description) -------------
//
// Screenplay PDFs usually open with a title page: a big bold centered title,
// a "Written by" key line, then the author's centered name. The page is pure
// metadata — it must become Script Details, never screenplay content. We read
// it separately, then exclude the whole title page from block classification.

const WRITTEN_BY_RE = /^\s*(written\s+by|screenplay\s+by|by)\s*[:.]?\.?\s*$/i;

// Title-page subtitle lines that are part of the title page layout but not
// the actual title (e.g. "a film", "based on the novel by …").
const TITLE_SUBTITLE_RE =
  /^(a|an)\s+(film|screenplay|story|movie|picture|feature|original)\b|\b(based\s+on|adapted\s+(from|by))\b/i;

// Approximate visual centre of a line measured in page coordinates, using the
// glyph width to estimate the text's horizontal extent.
function lineCenterX(line) {
  const w = line.pageWidth || 612;
  const size = line.fontSize || 12;
  const estWidth = (line.text || '').trim().length * size * 0.6;
  const c = (Number(line.x) || 0) + estWidth / 2;
  return { c, w };
}

// A line is "centered" when its estimated centre falls within the middle of
// the page. The slack tolerates a ragged left edge from PDF producers that do
// not exactly centre title-page text.
function isCenteredLine(line, slack = 0.16) {
  const { c, w } = lineCenterX(line);
  return c >= w * (0.5 - slack) && c <= w * (0.5 + slack);
}

function cleanMeta(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

// Inspect the first PDF page and pull out the Script Title, Author Name and
// any Description, storing them as separate Script Details (meta). Returns the
// global indexes of every title-page line in `skip` so callers never mix the
// metadata page into the screenplay content.
export function extractPdfMeta(lines) {
  const meta = {};
  const skip = new Set();

  if (!Array.isArray(lines) || lines.length === 0) {
    return { meta, skip };
  }

  const firstPage = lines[0].page ?? 0;
  const pageLines = [];
  lines.forEach((l, i) => {
    if (l.page === firstPage) pageLines.push(i);
  });

  const lineAt = (i) => lines[i];
  const significant = (l) => {
    const t = (l.text || '').trim();
    return t.length > 0 && !isPageNumber(t) && !isContinuedMarker(t);
  };

  const writtenBy = pageLines.find((i) =>
    WRITTEN_BY_RE.test((lineAt(i).text || '').trim())
  );
  const hasSceneCue = pageLines.some((i) =>
    SCENE_PREFIX.test((lineAt(i).text || '').trim())
  );
  const bigFont = pageLines.filter(
    (i) => significant(lineAt(i)) && (Number(lineAt(i).fontSize) || 0) >= 16
  );
  const centeredCount = pageLines.filter((i) => isCenteredLine(lineAt(i))).length;

  const isTitlePage =
    writtenBy != null ||
    (bigFont.length > 0 &&
      centeredCount >= 2 &&
      centeredCount >= pageLines.length * 0.5 &&
      !hasSceneCue);

  if (!isTitlePage) return { meta, skip };

  // The whole first page is metadata; never let it become screenplay content.
  pageLines.forEach((i) => skip.add(i));

  const cleanText = (i) => (lineAt(i).text || '').trim();
  let title = [];
  let author = [];
  let titleIdxs = new Set();
  let authorIdxs = new Set();

  if (writtenBy != null) {
    const wIdx = pageLines.indexOf(writtenBy);

    // Title: the centered lines directly above "Written by".
    for (let i = wIdx - 1; i >= 0; i -= 1) {
      const gi = pageLines[i];
      if (!significant(lineAt(gi)) || !isCenteredLine(lineAt(gi))) break;
      title.unshift(cleanText(gi));
      titleIdxs.add(gi);
    }
    // Some titles sit flush-left; fall back to the nearest significant line above.
    if (title.length === 0) {
      for (let i = wIdx - 1; i >= 0; i -= 1) {
        const gi = pageLines[i];
        if (significant(lineAt(gi))) {
          title.unshift(cleanText(gi));
          titleIdxs.add(gi);
          break;
        }
      }
    }

    // Author: the centered line(s) directly below "Written by".
    for (let i = wIdx + 1; i < pageLines.length; i += 1) {
      const gi = pageLines[i];
      if (!significant(lineAt(gi)) || !isCenteredLine(lineAt(gi))) break;
      const t = cleanText(gi);
      if (!WRITTEN_BY_RE.test(t)) {
        author.push(t);
        authorIdxs.add(gi);
      }
    }
  } else {
    // No "Written by" line but the page still looks like a title page
    // (big bold centered title). Use the topmost large-font line as the title
    // and the next centered line with a clear gap beneath it as the author.
    const tIdx = bigFont[0];
    title.push(cleanText(tIdx));
    titleIdxs.add(tIdx);
    const tTop = lineAt(tIdx).top;
    for (let i = pageLines.indexOf(tIdx) + 1; i < pageLines.length; i += 1) {
      const gi = pageLines[i];
      if (!significant(lineAt(gi))) continue;
      if (!isCenteredLine(lineAt(gi)) && author.length === 0) continue;
      if (lineAt(gi).top - tTop < GAP * 2 && author.length === 0) continue;
      const t = cleanText(gi);
      if (WRITTEN_BY_RE.test(t) || TITLE_SUBTITLE_RE.test(t)) continue;
      author.push(t);
      authorIdxs.add(gi);
      break;
    }
  }

  // Drop layout subtitle lines (e.g. "a film") from the collected title so the
  // stored title stays the real screenplay name, then join wrapped titles.
  const titleText = cleanMeta(
    title.filter((t) => !WRITTEN_BY_RE.test(t) && !TITLE_SUBTITLE_RE.test(t)).join(' ')
  );
  const authorText = cleanMeta(author.join(' '));

  // Description: any remaining significant lines on the title page that are
  // clearly not screenplay content (no scene cues, transitions, or character
  // cues), e.g. a logline or contact block.
  const descParts = [];
  for (const gi of pageLines) {
    if (gi === writtenBy) continue;
    if (titleIdxs.has(gi) || authorIdxs.has(gi)) continue;
    const t = cleanText(gi);
    if (!t) continue;
    if (isSceneHeading(t) || isTransition(t) || isCharacterLine(t, '', GAP)) continue;
    if (WRITTEN_BY_RE.test(t) || TITLE_SUBTITLE_RE.test(t)) continue;
    descParts.push(t);
  }
  const description = cleanMeta(descParts.join(' ')).slice(0, 500);

  if (titleText) meta.title = titleText;
  if (authorText) meta.author = authorText;
  if (description) meta.description = description;

  return { meta, skip };
}

const SCENE_PREFIX =
  /^(INT|EXT|INT\.\/EXT|EXT\.\/INT|INT\/EXT|EST|EST\/INT|I\/E|INT\.EXT)(\.|\s)/i;

const SCENE_TIME = /(DAY|NIGHT|MORNING|AFTERNOON|EVENING|DUSK|DAWN|CONTINUOUS|LATER|THE NEXT DAY|SAME TIME)\b\.?$/;

const TRANSITION_TO = /^(FADE|CUT|DISSOLVE|SMASH|MATCH|IRIS|WIPE)\s+TO:\s*$/i;
const TRANSITION_END = /^(FADE OUT|FADE IN|FADE IN\.|FADE OUT\.)$/i;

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

function isAllCaps(text) {
  const letters = text.replace(/[^A-Za-z]/g, '');
  return letters.length > 0 && text === text.toUpperCase();
}

function isParenthetical(text) {
  return /^\(([^()]*)\)$/.test(text.trim());
}

function isSceneHeading(text) {
  if (!isAllCaps(text)) return false;
  if (SCENE_PREFIX.test(text)) return true;
  return SCENE_TIME.test(text) && text.includes(' - ');
}

function isTransition(text) {
  if (!isAllCaps(text)) return false;
  const t = text.trim();
  if (TRANSITION_END.test(t)) return true;
  if (t.endsWith('TO:')) return true;
  return TRANSITION_TO.test(t);
}

function isShot(text) {
  const t = text.trim().replace(/:$/, ':');
  if (!isAllCaps(t)) return false;
  for (const prefix of SHOT_PREFIXES) {
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${escaped.split(' ').join('\\s+')}\\b`);
    if (re.test(t)) return true;
  }
  return /^(POV\.|INSERT\.|CLOSE-UP:?\.?)$/.test(t);
}

function isPageNumber(text) {
  return /^\d{1,3}\.?$/.test(text.trim()) && text.length <= 4;
}

function isContinuedMarker(text) {
  const t = text.trim().toUpperCase();
  return /^(\(?CONTINUED\)?|CONTINUED[:.]?|\(MORE\)|MORE)$/.test(t.replace(/\.$/, ''));
}

function looksShotOrSceneDir(text) {
  const t = text.trim();
  return isShot(t) || /^[\u2022*\-\u2013=]{1,3}/.test(t);
}

// Decide whether an ALL CAPS cue is a Character: short, properly-shaped,
// preceded by a paragraph gap, and followed by speech/blank/another cue.
function isCharacterLine(text, nextText, nextGap) {
  if (!isAllCaps(text)) return false;
  if (/[.!?]$/.test(text.trim()) && !/\)$/.test(text.trim())) return false;
  if (isSceneHeading(text) || isTransition(text) || isShot(text)) return false;
  if (/^(THE END|FIN|FADE OUT|FADE IN)$/i.test(text.trim())) return false;

  const trimmed = text.trim();
  const extension = /^(.*?)(\s*\([A-Z0-9.\-\s']+\))\s*$/.exec(trimmed);
  const name = (extension ? extension[1] : trimmed).trim();
  const compact = name.replace(/[\s']/g, '');
  if (compact.length < 2 || compact.length > 24) return false;
  if (!/^[A-Z][A-Z0-9.' \-]*$/.test(name)) return false;

  if (!nextText) return true;
  if (isParenthetical(nextText)) return true;
  if (isSceneHeading(nextText) || isTransition(nextText) || isShot(nextText)) return false;
  if (nextGap <= GAP) return true; // speech begins right below
  return isAllCaps(nextText.trim()); // intercut run of cues
}

export function classifyPdfLines(lines) {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new Error('No screenplay text was found in this document.');
  }

  // Left margin = dominant minimum x, measured from the whole document so the
  // indentation ratios below are relative to the screenplay text block.
  let minX = Infinity;
  for (const l of lines) {
    if (typeof l.x === 'number' && l.x < minX) minX = l.x;
  }
  if (!Number.isFinite(minX)) minX = 0;

  let lastPageKey = null;
  let lastTop = null;
  let lastType = null;
  const blocks = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const text = (line.text || '').trim();
    if (!text) continue;
    if (isPageNumber(text)) continue;
    if (isContinuedMarker(text)) continue;

    const pageKey = line.pageWidth + 'x' + line.pageHeight;
    const newPage = pageKey !== lastPageKey;
    const gapBefore = newPage || lastTop == null ? 1000 : line.top - lastTop;

    lastPageKey = pageKey;
    lastTop = line.top;

    let next = null;
    let nextGap = 1000;
    for (let j = i + 1; j < lines.length; j += 1) {
      const t = (lines[j].text || '').trim();
      if (!t || isPageNumber(t) || isContinuedMarker(t)) continue;
      next = { text: t, top: lines[j].top, pageKey: lines[j].pageWidth + 'x' + lines[j].pageHeight };
      nextGap = next.pageKey === pageKey ? next.top - line.top : 1000;
      break;
    }

    const newParagraph = gapBefore > GAP;
    const allCaps = isAllCaps(text);
    const insideSpeech = lastType === ELEMENTS.CHARACTER
      || lastType === ELEMENTS.PARENTHETICAL
      || lastType === ELEMENTS.DIALOGUE;

    let type;
    let content = text;

    if (isParenthetical(text)) {
      type = ELEMENTS.PARENTHETICAL;
      content = text.slice(1, -1).trim();
    } else if (isTransition(text)) {
      type = ELEMENTS.TRANSITION;
    } else if (isSceneHeading(text)) {
      type = ELEMENTS.SCENE_HEADING;
    } else if (newParagraph && allCaps && looksShotOrSceneDir(text)) {
      type = ELEMENTS.SHOT;
    } else if (newParagraph && allCaps && isCharacterLine(text, next ? next.text : '', nextGap)) {
      type = ELEMENTS.CHARACTER;
    } else if (insideSpeech && !newParagraph) {
      type = ELEMENTS.DIALOGUE;
    } else if (insideSpeech && newParagraph && allCaps) {
      // Speech paragraph ended; an all-caps line begins its own element.
      type = looksShotOrSceneDir(text) ? ELEMENTS.SHOT : ELEMENTS.ACTION;
    } else {
      type = ELEMENTS.ACTION;
    }

    blocks.push(createBlock(type, content));
    lastType = type;
  }

  if (blocks.length === 0) {
    throw new Error('No screenplay content could be detected in this PDF.');
  }
  return blocks;
}