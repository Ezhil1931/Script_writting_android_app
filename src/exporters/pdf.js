import * as Print from 'expo-print';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { ELEMENTS, wrapParenthetical } from '../models/screenplay';
import { getFormat, buildCssFont } from '../format/screenplayFormats';

// US Letter @72dpi.
const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN_TOP = 72; // 1 in
const MARGIN_BOTTOM = 72; // 1 in
const MARGIN_LEFT = 108; // 1.5 in — screenplay left margin
const MARGIN_RIGHT = 72; // 1 in
const TEXT_W = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT; // 432pt == 6 in
const FONT_SIZE = 12;
const CHAR_W = FONT_SIZE * 0.6; // Courier 12pt fixed char width
const LINE_H = 14; // line advance, pt
const LINES_PER_PAGE = Math.floor((PAGE_H - MARGIN_TOP - MARGIN_BOTTOM) / LINE_H);

function widthInPx(type) {
  const f = getFormat(type);
  const usable = TEXT_W * (f.widthFraction || 1);
  return usable - TEXT_W * (f.indentLeft || 0) - TEXT_W * (f.indentRight || 0);
}

// Estimate wrapped line count for pagination (matches the PDF rendering).
function linesForBlock(b) {
  if (!b.text.trim()) return 0;
  const type = b.type;
  const cap = Math.max(1, Math.floor(widthInPx(type) / CHAR_W));
  const words = b.text.trim().split(/\s+/);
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

// Keep a Character + its Parenthetical/Dialogue together across page breaks.
function groupBlocks(blocks) {
  const groups = [];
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
      groups.push(unit);
      i = j;
      continue;
    }
    groups.push([b]);
    i += 1;
  }
  return groups;
}

function paginate(blocks) {
  const groups = groupBlocks(blocks);
  const pages = [];
  let current = [];
  let used = 0;
  const pushPage = () => {
    if (current.length) {
      pages.push(current);
      current = [];
      used = 0;
    }
  };
  for (const unit of groups) {
    const unitLines = unit.reduce((s, b) => s + linesForBlock(b), 0) + Math.max(0, unit.length - 1) * 0.5;
    const unitHasDialogue = unit.some((b) => b.type === ELEMENTS.DIALOGUE);
    if (used + unitLines > LINES_PER_PAGE) {
      const smallEnough = unitLines <= LINES_PER_PAGE - 2;
      const wouldOrphanHeading = unit[0].type === ELEMENTS.SCENE_HEADING;
      const wouldBreakDialogue = unitHasDialogue && used > 2;
      if (smallEnough && (wouldOrphanHeading || wouldBreakDialogue || used === 0)) {
        pushPage();
        current = [...unit];
        used = unitLines;
        continue;
      }
      pushPage();
    }
    current.push(...unit);
    used += unitLines;
  }
  pushPage();
  return pages;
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
  const usableW = TEXT_W - TEXT_W * (f.indentLeft || 0) - TEXT_W * (f.indentRight || 0);
  const indentPx = Math.round(TEXT_W * (f.indentLeft || 0));
  const isBold = Number(f.fontWeight) >= 600;
  return `<div class="blk" style="
    font-family:${buildCssFont(b.type)};
    font-size:${FONT_SIZE}pt;
    font-weight:${isBold ? 'bold' : 'normal'};
    line-height:${LINE_H}pt;
    text-align:${f.textAlign};
    margin-left:${indentPx}pt;
    width:${Math.round(usableW)}pt;
    margin-top:${f.marginTop}pt;
    margin-bottom:${f.marginBottom}pt;
    white-space:pre-wrap;
  ">${escapeHtml(blockText(b))}</div>`;
}

function renderPage(page, pageNo, showNumber) {
  const body = page.map(renderBlock).join('\n');
  return `<div class="page" style="
      width:${PAGE_W}pt; height:${PAGE_H}pt;
      position:relative; page-break-after:always;
      padding:${MARGIN_TOP}pt ${MARGIN_RIGHT}pt ${MARGIN_BOTTOM}pt ${MARGIN_LEFT}pt;
      box-sizing:border-box;
      overflow:hidden;
    ">
    ${body}
    ${
      showNumber
        ? `<div class="pageNum" style="
        position:absolute; top:36pt; right:${MARGIN_RIGHT}pt;
        font-family:${buildCssFont(ELEMENTS.ACTION)};
        font-size:10pt; color:#000;
      ">${pageNo}.</div>`
        : ''
    }
  </div>`;
}

function renderTitlePage(script) {
  const title = script.title || 'Untitled';
  return `<div class="titlePage" style="
      width:${PAGE_W}pt; height:${PAGE_H}pt; page-break-after:always;
      display:flex; flex-direction:column; justify-content:center; align-items:center;
      text-align:center; padding:72pt;
      font-family:${buildCssFont(ELEMENTS.ACTION)};
    ">
    <div style="font-family:${buildCssFont(ELEMENTS.ACTION)}; font-weight:bold; font-size:20pt; margin-bottom:24pt;">${escapeHtml(title)}</div>
    <div style="font-family:${buildCssFont(ELEMENTS.ACTION)}; font-size:12pt; margin-bottom:18pt;">Written by</div>
    <div style="font-family:${buildCssFont(ELEMENTS.ACTION)}; font-size:12pt; text-decoration:underline;">${escapeHtml(script.author || '')}</div>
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

async function buildHtml(script, blocks) {
  const fontCss = await loadFontCss();
  const pages = paginate(blocks);
  // First screenplay page is unnumbered, like a professional draft.
  const pagesHtml = pages.map((p, i) => renderPage(p, i + 1, i > 0)).join('\n');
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

export async function exportToPdf(script, blocks) {
  if (!blocks || blocks.length === 0) {
    throw new Error('This script has no content to export.');
  }
  const html = await buildHtml(script, blocks);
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