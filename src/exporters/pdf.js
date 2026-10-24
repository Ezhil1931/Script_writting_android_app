import * as Print from 'expo-print';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { ELEMENTS, wrapParenthetical } from '../models/screenplay';
import { getFormat, buildCssFont } from '../format/screenplayFormats';

// A4 @72dpi — matches the sample screenplay layout.
const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN_TOP = 72; // 1 in
const MARGIN_BOTTOM = 72; // 1 in
const MARGIN_LEFT = 108; // 1.5 in — screenplay left margin
const MARGIN_RIGHT = 72; // 1 in
const TEXT_W = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT; // 415pt
const FONT_SIZE = 12;
const CHAR_W = FONT_SIZE * 0.6; // Courier 12pt fixed char width
const LINE_H = 13; // line advance, pt — single-spaced, as in the sample
// Usable height per page (pt) = A4 minus the top/bottom margins. The layout
// height of every block is computed from its real wrapped lines, so pages fill
// right up to this limit. Only a single wrapped line is held in reserve — the
// pagination estimate matches the actual rendering font-for-font, so this just
// absorbs engine line-height rounding to keep the last line inside the fixed
// A4 box; it is not a fixed content height that leaves pages half empty.
const CONTENT_H = PAGE_H - MARGIN_TOP - MARGIN_BOTTOM;
const PAGE_BUDGET = CONTENT_H - LINE_H;

// Text-column geometry for the printed page, in points, measured from the
// sample screenplay this layout is matched against. These are export-only
// values — the on-screen editor keeps its own formatting in screenplayFormats.
// Inset is measured from the 1.5 in left margin, so the printed positions are:
//   dialogue: starts ~2.5 in, ~266pt wide
//   character: starts ~3.5 in, centered over the dialogue block
//   parenthetical: starts ~3 in, centered over the dialogue block
const LAYOUT = {
  [ELEMENTS.SCENE_HEADING]: { left: 0, right: 0 },
  [ELEMENTS.ACTION]: { left: 0, right: 0 },
  [ELEMENTS.CHARACTER]: { left: 144.28, right: 144.28 },
  [ELEMENTS.PARENTHETICAL]: { left: 107.5, right: 167.4 },
  [ELEMENTS.DIALOGUE]: { left: 70.58, right: 78.22 },
  [ELEMENTS.TRANSITION]: { left: 0, right: 41.5 },
  [ELEMENTS.SHOT]: { left: 0, right: 0 },
};

// Vertical spacing for the printed page, in points, measured from the sample
// (a Scene Heading begins ~23pt below the top margin, then ~13pt to the first
// Action line, and dialogue sits ~1pt under its Character cue). These override
// the on-screen editor spacing, which stays untouched. CSS collapses adjacent
// margins, so the gap between two blocks is the larger of the previous block's
// bottom margin and the current block's top margin.
const PDF_MARGINS = {
  [ELEMENTS.SCENE_HEADING]: { top: 23.2, bottom: 13.3 },
  [ELEMENTS.ACTION]: { top: 11.5, bottom: 2 },
  [ELEMENTS.CHARACTER]: { top: 23.2, bottom: 1.3 },
  [ELEMENTS.PARENTHETICAL]: { top: 11.5, bottom: 2 },
  [ELEMENTS.DIALOGUE]: { top: 1.3, bottom: 2 },
};

// Sample prints Character cues and Parentheticals left-aligned at their column
// start (x = 252 / x = 215), exactly as the reference shows.
const PDF_ALIGN = {
  [ELEMENTS.CHARACTER]: 'left',
  [ELEMENTS.PARENTHETICAL]: 'left',
};

function pdfMargins(type) {
  return (
    PDF_MARGINS[type] || {
      top: getFormat(type).marginTop || 0,
      bottom: getFormat(type).marginBottom || 0,
    }
  );
}

// Width available to a block's text, matching renderBlock() exactly.
function widthInPx(type) {
  const l = LAYOUT[type] || { left: 0, right: 0 };
  return TEXT_W - l.left - l.right;
}

// Estimate wrapped line count for pagination (must use the SAME text the PDF
// renders, including the parentheses wrapParenthetical adds).
function linesForBlock(b) {
  const text = blockText(b).trim();
  if (!text) return 0;
  const type = b.type;
  const cap = Math.max(1, Math.floor(widthInPx(type) / CHAR_W));
  const words = text.split(/\s+/);
  let lines = 1;
  let cur = 0;
  for (const w of words) {
    const token = cur === 0 ? w.length : w.length + 1;
    if (cur + token <= cap) {
      cur += token;
    } else {
      lines += 1;
      cur = Math.min(w.length, cap);
    }
  }
  return lines;
}

// Keep-together units for pagination:
//   - A Character stays with its Parenthetical/Dialogue so the cue is never
//     split from its lines across a page break.
//   - A Scene Heading is glued to the content unit that follows it, so a
//     heading is never left stranded at the very bottom of a page without its
//     scene content.
function buildUnits(blocks) {
  const units = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.type === ELEMENTS.CHARACTER) {
      const unit = [b];
      let j = i + 1;
      while (
        j < blocks.length &&
        (blocks[j].type === ELEMENTS.PARENTHETICAL || blocks[j].type === ELEMENTS.DIALOGUE)
      ) {
        unit.push(blocks[j]);
        j += 1;
      }
      units.push(unit);
      i = j;
      continue;
    }
    if (
      b.type === ELEMENTS.SCENE_HEADING &&
      i + 1 < blocks.length &&
      blocks[i + 1].type !== ELEMENTS.SCENE_HEADING
    ) {
      const unit = [b, blocks[i + 1]]; // heading + its first content block
      let j = i + 2;
      if (blocks[i + 1].type === ELEMENTS.CHARACTER) {
        while (
          j < blocks.length &&
          (blocks[j].type === ELEMENTS.PARENTHETICAL || blocks[j].type === ELEMENTS.DIALOGUE)
        ) {
          unit.push(blocks[j]);
          j += 1;
        }
      }
      units.push(unit);
      i = j;
      continue;
    }
    units.push([b]);
    i += 1;
  }
  return units;
}

// A block's text height in points: its wrapped lines at LINE_H each. Empty
// blocks contribute nothing.
function textHeight(b) {
  return linesForBlock(b) * LINE_H;
}

// Height to lay `b` onto a page after `prev` (or null = top of page). CSS
// collapses adjacent sibling margins, so the inter-block gap is the larger of
// the two touching margins — this keeps the pagination estimate equal to the
// rendered PDF instead of reserving unused space between every block.
// Height to lay `b` onto a page after `prev` (or null = top of page), in the
// same terms CSS renders: the gap between two sibling blocks is the larger of
// their touching margins (margins collapse), so a margin is never counted
// twice. The height returned covers the inter-block gap plus the block's own
// text; a block's bottom margin is only added when the next block's top margin
// is smaller than it, which is exactly the collapse rule below.
function addHeight(b, prev) {
  const f = pdfMargins(b.type);
  const top = prev
    ? Math.max(pdfMargins(prev.type).bottom || 0, f.top || 0)
    : (f.top || 0);
  return top + textHeight(b);
}

// Total height to append a whole keep-together unit after `prev` (or null =
// top of page).
function unitAddHeight(unit, prev) {
  let h = 0;
  let prevBlock = prev;
  for (const b of unit) {
    h += addHeight(b, prevBlock);
    prevBlock = b;
  }
  return h;
}

// Greedy word-wrap helper that mirrors linesForBlock() exactly (same char cap,
// same "overflowing word starts the next line" rule), so splitting a block at a
// line boundary keeps both halves' estimated line counts in sync with the PDF
// renderer.
function wrapToWordLines(words, cap) {
  const lines = [];
  let cur = 0;
  let line = [];
  for (const w of words) {
    const token = cur === 0 ? w.length : w.length + 1;
    if (cur + token <= cap) {
      cur += token;
      line.push(w);
    } else {
      if (line.length) lines.push(line);
      line = [w];
      cur = Math.min(w.length, cap);
    }
  }
  if (line.length) lines.push(line);
  return lines;
}

// Divide a block's text at the end of its `firstLines`-th wrapped line,
// returning a head block (stays on this page) and a tail block (continues on
// the next page).
function splitBlockTextLines(b, cap, firstLines) {
  const words = blockText(b).trim().split(/\s+/);
  const lines = wrapToWordLines(words, cap);
  const headWords = lines.slice(0, firstLines).flat();
  const tailWords = lines.slice(firstLines).flat();
  return {
    head: { ...b, text: headWords.join(' ') },
    tail: tailWords.length ? { ...b, text: tailWords.join(' ') } : null,
  };
}

// When a keep-together unit (Character cue + Dialogue, or a lone Dialogue)
// overflows the current page, split the Dialogue at the last line that fits so
// its first part stays at the bottom of this page and the rest starts the next
// page. Returns null when nothing can be split off safely — the whole unit then
// moves to the next page, keeping Scene Heading and Character-cue units atomic.
function splitDialogueOverflow(unit, used, last) {
  const dialIdx = unit.findIndex((b) => b.type === ELEMENTS.DIALOGUE);
  if (dialIdx === -1) return null;
  const placed = [];
  let prev = last;
  let u = used;
  for (let k = 0; k < dialIdx; k++) {
    const h = addHeight(unit[k], prev);
    if (u + h > PAGE_BUDGET) return null;
    u += h;
    placed.push(unit[k]);
    prev = unit[k];
  }
  const dial = unit[dialIdx];
  const dialLines = linesForBlock(dial);
  const gap = prev
    ? Math.max(pdfMargins(prev.type).bottom || 0, pdfMargins(ELEMENTS.DIALOGUE).top || 0)
    : pdfMargins(ELEMENTS.DIALOGUE).top || 0;
  const availLines = Math.floor((PAGE_BUDGET - u - gap) / LINE_H);
  if (availLines < 1 || availLines >= dialLines) return null;
  const cap = Math.max(1, Math.floor(widthInPx(ELEMENTS.DIALOGUE) / CHAR_W));
  const { head, tail } = splitBlockTextLines(dial, cap, availLines);
  const rest = [tail, ...unit.slice(dialIdx + 1)];
  return { placed: [...placed, head], rest };
}

function paginate(blocks) {
  const units = splitOversizedUnits(buildUnits(blocks));
  const pages = [];
  let current = [];
  let used = 0;
  let last = null;

  const pushPage = () => {
    if (current.length) {
      pages.push(current);
      current = [];
      used = 0;
      last = null;
    }
  };

  const placeUnit = (unit) => {
    for (const b of unit) {
      used += addHeight(b, last);
      last = b;
    }
    current.push(...unit);
  };

  let i = 0;
  while (i < units.length) {
    const unit = units[i];
    // Move to the next page only when the current page is actually full.
    // Scene Heading and Character-cue units are atomic (heading + its content,
    // cue + its dialogue), so a heading is never left stranded at the very
    // bottom of a page and a cue is never split from its first line. A long
    // Dialogue, however, splits across the break: the lines that fit stay at
    // the bottom of this page and the remainder starts the next page instead
    // of the whole Dialogue being pushed over.
    if (used + unitAddHeight(unit, last) > PAGE_BUDGET) {
      const split = splitDialogueOverflow(unit, used, last);
      if (split) {
        placeUnit(split.placed);
        pushPage();
        placeUnit(split.rest);
        i += 1;
        continue;
      }
      pushPage();
    }
    placeUnit(unit);
    i += 1;
  }
  pushPage();
  return pages;
}

// Fallback safety for pathological content only: a keep-together unit that is
// taller than a whole page can never fit, so split it into page-sized pieces
// (sticking the leading Scene Heading/Character cue to the first piece). Each
// piece alone fits a page, so nothing can overflow or be clipped.
function splitOversizedUnits(units) {
  const out = [];
  for (const unit of units) {
    if (unitAddHeight(unit, null) <= PAGE_BUDGET) {
      out.push(unit);
      continue;
    }
    let piece = [];
    let usedH = 0;
    let last = null;
    const flush = () => {
      if (piece.length) {
        out.push(piece);
        piece = [];
        usedH = 0;
        last = null;
      }
    };
    for (const b of unit) {
      let h = addHeight(b, last);
      if (piece.length && usedH + h > PAGE_BUDGET) flush();
      if (addHeight(b, null) > PAGE_BUDGET) {
        const frags = splitOversizedBlock(b);
        for (const fb of frags) {
          if (!piece.length) {
            piece = [fb];
            usedH = addHeight(fb, null);
            last = fb;
          } else {
            const add = addHeight(fb, last);
            if (usedH + add > PAGE_BUDGET) flush();
            if (piece.length) {
              piece.push(fb);
              usedH += add;
              last = fb;
            } else {
              piece = [fb];
              usedH = addHeight(fb, null);
              last = fb;
            }
          }
        }
        flush();
      } else {
        piece.push(b);
        usedH += h;
        last = b;
      }
    }
    flush();
  }
  return out;
}

// Split one oversized block into several blocks, each short enough for a page.
function splitOversizedBlock(b) {
  const totalLines = Math.max(1, linesForBlock(b));
  const linesPerPage = Math.max(1, Math.floor((PAGE_BUDGET - 2 * LINE_H) / LINE_H));
  const parts = Math.ceil(totalLines / linesPerPage);
  const wordsArr = b.text.trim().split(/\s+/);
  const per = Math.max(1, Math.ceil(wordsArr.length / parts));
  const out = [];
  for (let i = 0; i < wordsArr.length; i += per) {
    out.push({ ...b, text: wordsArr.slice(i, i + per).join(' ') });
  }
  return out;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Final display text for a block, applying the element transformation.
function blockText(b) {
  const f = getFormat(b.type);
  let text = b.text.trim();
  if (b.type === ELEMENTS.PARENTHETICAL) {
    return wrapParenthetical(text);
  }
  if (f.textTransform === 'uppercase') return text.toUpperCase();
  if (f.textTransform === 'lowercase') return text.toLowerCase();
  return text;
}

function renderBlock(b) {
  const f = getFormat(b.type);
  const m = pdfMargins(b.type);
  const l = LAYOUT[b.type] || { left: 0, right: 0 };
  const usableW = TEXT_W - l.left - l.right;
  const indentPx = Math.round(l.left);
  const isBold = Number(f.fontWeight) >= 600;
  return `<div class="blk" style="
    font-family:${buildCssFont(b.type)};
    font-size:${FONT_SIZE}pt;
    font-weight:${isBold ? 'bold' : 'normal'};
    line-height:${LINE_H}pt;
    text-align:${PDF_ALIGN[b.type] || f.textAlign};
    margin-left:${indentPx}pt;
    width:${Math.round(usableW)}pt;
    margin-top:${m.top}pt;
    margin-bottom:${m.bottom}pt;
    white-space:pre-wrap;
  ">${escapeHtml(blockText(b))}</div>`;
}

// Optional page number, printed at the bottom centre of every content page
// (the title page stays unnumbered). It is drawn inside the bottom margin so
// it never overlaps the screenplay text block.
function renderPageNumber(pageNumber) {
  const font = buildCssFont(ELEMENTS.ACTION);
  return `<div style="
    position:absolute; left:0; right:0; bottom:36pt;
    text-align:center;
    font-family:${font}; font-size:10pt; line-height:12pt; color:#000;
  ">${pageNumber}</div>`;
}

function renderPage(page, pageNumber) {
  const body = page.map(renderBlock).join('\n');
  return `<div class="page" style="
      width:${PAGE_W}pt; height:${PAGE_H}pt;
      position:relative; page-break-after:always;
      padding:${MARGIN_TOP}pt ${MARGIN_RIGHT}pt ${MARGIN_BOTTOM}pt ${MARGIN_LEFT}pt;
      box-sizing:border-box;
      overflow:hidden;
    ">
    ${pageNumber ? renderPageNumber(pageNumber) : ''}
    ${body}
  </div>`;
}

function renderTitlePage(script) {
  const title = script.title || 'Untitled';
  const font = buildCssFont(ELEMENTS.ACTION);
  // Plain block, not a flexbox: PDF print engines (Chrome/WebKit) scale the
  // whole document down to ~80% to "fit" a fixed-height flex title page,
  // shrinking every content page and leaving large white bands below the text.
  // Vertical centering is done with padding-top instead, so the export renders
  // 1:1 and content fills the A4 pages exactly like the reference sample.
  return `<div class="titlePage" style="
      width:${PAGE_W}pt; height:${PAGE_H}pt; page-break-after:always;
      box-sizing:border-box;
      text-align:center; padding-top:375pt;
      font-family:${font};
    ">
    <div style="font-family:${font}; font-weight:bold; font-size:20pt; line-height:24pt; margin-bottom:24pt;">${escapeHtml(title)}</div>
    <div style="font-family:${font}; font-size:12pt; line-height:13pt; margin-bottom:18pt;">Written by</div>
    <div style="font-family:${font}; font-size:12pt; line-height:13pt; text-decoration:underline;">${escapeHtml(script.author || '')}</div>
  </div>`;
}

// Fonts embedded as base64 so the PDF looks exactly like the editor and works
// on devices that don't ship a Courier font.
async function loadFontCss() {
  const [regular, bold] = await Promise.all([
    fontBase64(require('../../assets/fonts/CourierPrime-Regular.ttf')),
    fontBase64(require('../../assets/fonts/CourierPrime-Bold.ttf')),
  ]);
  return `
    @font-face { font-family: 'CourierPrime'; src: url(data:font/truetype;charset=utf-8;base64,${regular}) format('truetype'); font-weight: normal; font-style: normal; }
    @font-face { font-family: 'CourierPrime'; src: url(data:font/truetype;charset=utf-8;base64,${bold}) format('truetype'); font-weight: bold; font-style: normal; }
    @font-face { font-family: 'CourierPrime-Bold'; src: url(data:font/truetype;charset=utf-8;base64,${bold}) format('truetype'); font-weight: bold; font-style: normal; }
  `;
}

async function fontBase64(module) {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  const file = new File(asset.localUri || asset.uri);
  if (!file.exists) throw new Error('Bundled screenwriting font is missing.');
  return file.base64();
}

async function buildHtml(script, blocks, options = null) {
  const showPageNumbers = Boolean(options?.pageNumbers);
  const fontCss = await loadFontCss();
  const pages = paginate(blocks);
  const pagesHtml = pages.map((p, i) => renderPage(p, showPageNumbers ? i + 1 : 0)).join('\n');
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      ${fontCss}
      @page { size: ${PAGE_W}pt ${PAGE_H}pt; margin: 0; }
      html, body { margin:0; padding:0; background:#fff; }
      .page { break-inside:avoid; }
    </style>
  </head>
  <body>
    ${renderTitlePage(script)}
    ${pagesHtml}
  </body>
</html>`;
}

export async function exportToPdf(script, blocks, options = null) {
  if (!blocks || blocks.length === 0) {
    throw new Error('This script has no content to export.');
  }
  const html = await buildHtml(script, blocks, options);
  // Vector/selectable HTML text → PDF. base64 lets us write the file ourselves
  // into app storage so the generated file is always verifiable + shareable.
  const { base64, uri, numberOfPages } = await Print.printToFileAsync({
    html,
    width: PAGE_W,
    height: PAGE_H,
    base64: true,
  });
  if (typeof base64 !== 'string' || base64.length === 0) {
    throw new Error('PDF generation produced an empty document.');
  }
  return { base64, uri, numberOfPages, filename: null };
}