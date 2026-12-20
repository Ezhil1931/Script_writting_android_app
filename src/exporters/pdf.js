import * as Print from 'expo-print';
import Constants from 'expo-constants';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { writeAsStringAsync } from 'expo-file-system/legacy';
import { getScriptFormat, normalizeScriptFormat } from '../format/scriptFormats';
import {
  AV_CELL_PAD_X,
  AV_CELL_PAD_Y,
  AV_HEADER_LINE_H,
  avColumnWidth,
  blockIsBold,
  blockIsItalic,
  blockIsUnderlined,
  blockText,
  layoutFor,
  pageMetrics,
  paginate,
  paginateAv,
  printAlignFor,
  printMarginsFor,
} from '../format/pdfLayout';

// PDF export for every script format. Layout and pagination come from the
// shared engine in format/pdfLayout (the same one the PC app uses), so a film,
// multi-camera, two-column AV, stage-play or audio script prints exactly the
// way it does on the desktop. The HTML is rendered to PDF with expo-print.

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Every element uses the same embedded base family; the CSS font-weight and
// font-style then pick the matching embedded face.
function buildCssFont() {
  return `'CourierPrime', 'Courier Prime', Courier, monospace`;
}

function renderBlock(b, formatId) {
  const m = pageMetrics(formatId);
  const l = layoutFor(formatId, b.type);
  const p = printMarginsFor(formatId, b.type);
  const usableW = m.textW - l.left - l.right;
  const bold = blockIsBold(b.type, formatId);
  const italic = blockIsItalic(b.type, formatId);
  return `<div class="blk" style="
    font-family:${buildCssFont()};
    font-size:${m.fontSize}pt;
    font-weight:${bold ? 'bold' : 'normal'};
    font-style:${italic ? 'italic' : 'normal'};
    text-decoration:${blockIsUnderlined(b.type, formatId) ? 'underline' : 'none'};
    line-height:${m.lineH}pt;
    text-align:${printAlignFor(formatId, b.type)};
    margin-left:${l.left}pt;
    width:${Math.round(usableW)}pt;
    margin-top:${p.top}pt;
    margin-bottom:${p.bottom}pt;
    white-space:pre-wrap;
  ">${escapeHtml(blockText(b, formatId))}</div>`;
}

// Optional page number, drawn inside the bottom margin of every content page
// (the title page stays unnumbered) so it never overlaps the script text.
function renderPageNumber(pageNumber, formatId, bottom) {
  const m = pageMetrics(formatId);
  return `<div style="
      position:absolute; left:0; right:0; bottom:${bottom}pt;
      text-align:center;
      font-family:${buildCssFont()};
      font-size:${m.fontSize}pt;
      line-height:${m.lineH}pt;
    ">${pageNumber}</div>`;
}

function pageShell(m, body, numberHtml) {
  return `<div class="page" style="
      width:${m.pageW}pt; height:${m.pageH}pt;
      position:relative; page-break-after:always;
      padding:${m.marginTop}pt ${m.marginRight}pt ${m.marginBottom}pt ${m.marginLeft}pt;
      box-sizing:border-box;
      overflow:hidden;
    ">
    ${numberHtml}
    ${body}
  </div>`;
}

function renderPage(page, pageNumber, formatId) {
  const m = pageMetrics(formatId);
  const body = page.map((b) => renderBlock(b, formatId)).join('\n');
  return pageShell(m, body, pageNumber ? renderPageNumber(pageNumber, formatId, 36) : '');
}

function renderAvCell(block, formatId, width) {
  if (!block) {
    return `<div style="width:${width}pt; box-sizing:border-box; padding:${AV_CELL_PAD_Y}pt ${AV_CELL_PAD_X}pt;"></div>`;
  }
  const bold = blockIsBold(block.type, formatId);
  const italic = blockIsItalic(block.type, formatId);
  const m = pageMetrics(formatId);
  return `<div style="
      width:${width}pt;
      box-sizing:border-box;
      padding:${AV_CELL_PAD_Y}pt ${AV_CELL_PAD_X}pt;
      font-family:${buildCssFont()};
      font-size:${m.fontSize}pt;
      font-weight:${bold ? 'bold' : 'normal'};
      font-style:${italic ? 'italic' : 'normal'};
      line-height:${m.lineH}pt;
      white-space:pre-wrap;
      vertical-align:top;
    ">${escapeHtml(blockText(block, formatId))}</div>`;
}

function renderAvItem(item, formatId) {
  if (item.kind === 'full') return renderBlock(item.block, formatId);
  const p = getScriptFormat(formatId).print;
  const width = avColumnWidth(formatId);
  return `<div class="av-row" style="
      display:flex;
      align-items:flex-start;
      gap:${p.columnGap ?? 12}pt;
      border-top:0.5pt solid #b9b9b9;
      page-break-inside:avoid;
    ">
    ${renderAvCell(item.video, formatId, width)}
    ${renderAvCell(item.audio, formatId, width)}
  </div>`;
}

function avHeader(formatId) {
  const p = getScriptFormat(formatId).print;
  const width = avColumnWidth(formatId);
  return `<div style="
      display:flex;
      gap:${p.columnGap ?? 12}pt;
      margin:0 0 4pt 0;
      padding-bottom:2pt;
      border-bottom:1pt solid #7a7a7a;
      font-family:${buildCssFont()};
      font-size:9pt;
      line-height:${AV_HEADER_LINE_H}pt;
      font-weight:bold;
      letter-spacing:0.6pt;
    ">
    <div style="width:${width}pt; box-sizing:border-box; padding:0 ${AV_CELL_PAD_X}pt;">VIDEO</div>
    <div style="width:${width}pt; box-sizing:border-box; padding:0 ${AV_CELL_PAD_X}pt;">AUDIO</div>
  </div>`;
}

function renderAvPage(page, pageNumber, formatId) {
  const m = pageMetrics(formatId);
  let headerDrawn = false;
  const body = page.items
    .map((item) => {
      let html = '';
      if (!headerDrawn && item.kind === 'row') {
        html += avHeader(formatId);
        headerDrawn = true;
      }
      html += renderAvItem(item, formatId);
      return html;
    })
    .join('\n');
  return pageShell(m, body, pageNumber ? renderPageNumber(pageNumber, formatId, 24) : '');
}

function renderTitlePage(script, formatId) {
  const profile = getScriptFormat(formatId);
  const title = script.title || 'Untitled';
  const font = buildCssFont();
  // Plain block, not a flexbox: PDF print engines (Chrome/WebKit) scale the
  // whole document down to ~80% to "fit" a fixed-height flex title page,
  // shrinking every content page and leaving large white bands below the text.
  // Vertical placement is done with padding-top instead, so the export renders
  // 1:1 and content fills the A4 pages exactly.
  return `<div class="titlePage" style="
      width:${profile.print.pageWidth}pt; height:${profile.print.pageHeight}pt; page-break-after:always;
      box-sizing:border-box;
      text-align:center; padding-top:${profile.print.titleTop}pt;
      font-family:${font};
    ">
    <div style="font-family:${font}; font-weight:bold; font-size:20pt; line-height:24pt; margin-bottom:24pt;">${escapeHtml(title)}</div>
    <div style="font-family:${font}; font-size:12pt; line-height:13pt; margin-bottom:18pt;">${escapeHtml(profile.title.credit)}</div>
    <div style="font-family:${font}; font-size:12pt; line-height:13pt; text-decoration:underline;">${escapeHtml(script.author || '')}</div>
  </div>`;
}

// Fonts embedded as base64 so the PDF looks exactly like the editor and works
// on devices that don't ship a Courier font. Only film needs the regular and
// bold faces; the other formats also use italic (stage directions, notes).
async function loadFontCss(formatId) {
  const needItalic = formatId !== 'film';
  const [regular, bold, italic, boldItalic] = await Promise.all([
    fontBase64(require('../../assets/fonts/CourierPrime-Regular.ttf')),
    fontBase64(require('../../assets/fonts/CourierPrime-Bold.ttf')),
    needItalic ? fontBase64(require('../../assets/fonts/CourierPrime-Italic.ttf')) : null,
    needItalic ? fontBase64(require('../../assets/fonts/CourierPrime-BoldItalic.ttf')) : null,
  ]);
  const face = (family, data, weight, style) =>
    `@font-face { font-family: '${family}'; src: url(data:font/truetype;charset=utf-8;base64,${data}) format('truetype'); font-weight: ${weight}; font-style: ${style}; }`;
  return [
    face('CourierPrime', regular, 'normal', 'normal'),
    face('CourierPrime', bold, 'bold', 'normal'),
    face('CourierPrime-Bold', bold, 'bold', 'normal'),
    italic ? face('CourierPrime', italic, 'normal', 'italic') : '',
    boldItalic ? face('CourierPrime', boldItalic, 'bold', 'italic') : '',
  ].join('\n    ');
}

async function fontBase64(module) {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  const file = new File(asset.localUri || asset.uri);
  if (!file.exists) throw new Error('Bundled screenwriting font is missing.');
  return file.base64();
}

async function buildHtml(script, blocks, formatId, options = null) {
  const showPageNumbers = Boolean(options?.pageNumbers);
  const fontCss = await loadFontCss(formatId);
  const m = pageMetrics(formatId);
  const profile = getScriptFormat(formatId);
  const pagesHtml = profile.print.twoColumn
    ? paginateAv(blocks, formatId)
        .map((page, i) => renderAvPage(page, showPageNumbers ? i + 1 : 0, formatId))
        .join('\n')
    : paginate(blocks, formatId)
        .map((page, i) => renderPage(page, showPageNumbers ? i + 1 : 0, formatId))
        .join('\n');
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      ${fontCss}
      @page { size: ${m.pageW}pt ${m.pageH}pt; margin: 0; }
      html, body { margin:0; padding:0; background:#fff; }
      .page { break-inside:avoid; }
      .av-row { break-inside:avoid; }
    </style>
  </head>
  <body data-format="${formatId}">
    ${renderTitlePage(script, formatId)}
    ${pagesHtml}
  </body>
</html>`;
}

export async function exportToPdf(script, blocks, destination, options = null) {
  if (!blocks || blocks.length === 0) {
    throw new Error('This script has no content to export.');
  }
  const formatId = normalizeScriptFormat(script?.format);
  const m = pageMetrics(formatId);
  const html = await buildHtml(script, blocks, formatId, options);
  const printOptions = { html, width: m.pageW, height: m.pageH };
  // Expo Go's printer can write outside the project's readable cache. Ask for
  // the PDF data in that same render rather than depending on its temporary URI.
  const includeData = Constants.executionEnvironment === 'storeClient';
  const result = await Print.printToFileAsync({ ...printOptions, base64: includeData });
  const tempUris = new Set([result.uri]);
  try {
    let data = result.base64;
    if (!data) {
      const source = result.uri ? new File(result.uri) : null;
      if (source?.exists && source.size > 0) {
        await source.copy(destination, { overwrite: true });
        return;
      }
      // Keep the normal build's fast native copy, but recover if its printer
      // also returns an unreadable URI. Reuse the HTML and print settings.
      if (!includeData) {
        const retry = await Print.printToFileAsync({ ...printOptions, base64: true });
        tempUris.add(retry.uri);
        data = retry.base64;
      }
    }
    if (!data) throw new Error('The printer returned no PDF data. Please try exporting again.');
    await writeAsStringAsync(destination.uri, data, { encoding: 'base64' });
  } finally {
    for (const uri of tempUris) {
      if (!uri || uri === destination.uri) continue;
      try {
        new File(uri).delete();
      } catch {
        // Unreadable printer files are left to the system cache.
      }
    }
  }
}
