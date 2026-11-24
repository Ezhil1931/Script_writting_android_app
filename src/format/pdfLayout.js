// Shared print-layout engine for every script format.
//
// The PDF exporter and the live preview both consume this module, so the page
// you see in the preview is the page the exporter writes. It is pure (no
// Electron/Node/DOM access).
//
// Film geometry is unchanged from the original screenplay engine. The TV,
// AV, stage-play and audio profiles add their own margins, columns and
// typographic rules; AV documents paginate as paired VIDEO / AUDIO rows.
import { getScriptFormat, getBlockFormat as getFormat, displayBlockText, normalizeScriptFormat } from './scriptFormats';
import { wrapParenthetical } from '../models/screenplay';
export function pageMetrics(formatId = 'film') {
  const p = getScriptFormat(formatId).print;
  const textW = p.pageWidth - p.marginLeft - p.marginRight;
  const contentH = p.pageHeight - p.marginTop - p.marginBottom;
  return {
    pageW: p.pageWidth,
    pageH: p.pageHeight,
    marginTop: p.marginTop,
    marginBottom: p.marginBottom,
    marginLeft: p.marginLeft,
    marginRight: p.marginRight,
    textW,
    fontSize: p.fontSize,
    charW: p.fontSize * 0.6,
    lineH: p.lineHeight,
    contentH,
    pageBudget: contentH - p.lineHeight,
  };
}
// Text-column geometry for the printed page, in points.
export function layoutFor(formatId, type) {
  const p = getScriptFormat(formatId).print;
  return p.layout[type] ?? { left: 0, right: 0 };
}
// Vertical spacing for the printed page, in points.
export function printMarginsFor(formatId, type) {
  const p = getScriptFormat(formatId).print;
  const explicit = p.margins[type];
  if (explicit)
    return explicit;
  const f = getFormat(type, formatId);
  return { top: f.marginTop || 0, bottom: f.marginBottom || 0 };
}
export function printAlignFor(formatId, type) {
  const p = getScriptFormat(formatId).print;
  return p.align?.[type] ?? getFormat(type, formatId).textAlign;
}
// Width available to a block's text.
export function widthInPx(type, formatId = 'film') {
  const l = layoutFor(formatId, type);
  return pageMetrics(formatId).textW - l.left - l.right;
}
// Final display text for a block, applying the element transformation.
export function blockText(b, formatId = 'film') {
  const f = getFormat(b.type, formatId);
  let text = displayBlockText(b.type, b.text, normalizeScriptFormat(formatId));
  if (b.type === 'parenthetical')
    text = wrapParenthetical(b.text.trim());
  if (f.textTransform === 'uppercase')
    return text.toUpperCase();
  if (f.textTransform === 'lowercase')
    return text.toLowerCase();
  return text;
}
export function blockIsBold(type, formatId = 'film') {
  return Number(getFormat(type, formatId).fontWeight) >= 600;
}
export function blockIsItalic(type, formatId = 'film') {
  return !!getFormat(type, formatId).italic;
}
export function blockIsUnderlined(type, formatId = 'film') {
  return !!getFormat(type, formatId).underline;
}
export function wrapToWordLines(words, cap) {
  const lines = [];
  let cur = 0;
  let line = [];
  for (const w of words) {
    const token = cur === 0 ? w.length : w.length + 1;
    if (cur + token <= cap) {
      cur += token;
      line.push(w);
    }
    else {
      if (line.length)
        lines.push(line);
      line = [w];
      cur = Math.min(w.length, cap);
    }
  }
  if (line.length)
    lines.push(line);
  return lines;
}
export function linesForBlock(b, formatId = 'film') {
  const text = blockText(b, formatId).trim();
  if (!text)
    return 0;
  const cap = Math.max(1, Math.floor(widthInPx(b.type, formatId) / pageMetrics(formatId).charW));
  const words = text.split(/\s+/);
  let lines = 1;
  let cur = 0;
  for (const w of words) {
    const token = cur === 0 ? w.length : w.length + 1;
    if (cur + token <= cap) {
      cur += token;
    }
    else {
      lines += 1;
      cur = Math.min(w.length, cap);
    }
  }
  return lines;
}
function splitBlockTextLines(b, formatId, cap, firstLines) {
  const words = blockText(b, formatId).trim().split(/\s+/);
  const lines = wrapToWordLines(words, cap);
  const headWords = lines.slice(0, firstLines).flat();
  const tailWords = lines.slice(firstLines).flat();
  return {
    head: { ...b, text: headWords.join(' ') },
    tail: tailWords.length ? { ...b, text: tailWords.join(' ') } : null,
  };
}
// Keep-together units: a Character stays with its Parenthetical/Dialogue, and a
// heading stays with the content block that follows it.
function buildUnits(blocks, formatId) {
  const profile = getScriptFormat(formatId);
  const units = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.type === 'character') {
      const unit = [b];
      let j = i + 1;
      while (j < blocks.length &&
        (blocks[j].type === 'parenthetical' || blocks[j].type === 'dialogue')) {
        unit.push(blocks[j]);
        j += 1;
      }
      units.push(unit);
      i = j;
      continue;
    }
    if (b.type === profile.headingKey &&
      i + 1 < blocks.length &&
      blocks[i + 1].type !== profile.headingKey) {
      const unit = [b, blocks[i + 1]];
      let j = i + 2;
      if (blocks[i + 1].type === 'character') {
        while (j < blocks.length &&
          (blocks[j].type === 'parenthetical' || blocks[j].type === 'dialogue')) {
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
function addHeight(b, prev, formatId) {
  const m = pageMetrics(formatId);
  const f = printMarginsFor(formatId, b.type);
  const top = prev
    ? Math.max(printMarginsFor(formatId, prev.type).bottom || 0, f.top || 0)
    : f.top || 0;
  return top + linesForBlock(b, formatId) * m.lineH;
}
function unitAddHeight(unit, prev, formatId) {
  let h = 0;
  let prevBlock = prev;
  for (const b of unit) {
    h += addHeight(b, prevBlock, formatId);
    prevBlock = b;
  }
  return h;
}
// Split a Dialogue that overflows a page, keeping its first lines behind.
function splitDialogueOverflow(unit, used, last, formatId) {
  const m = pageMetrics(formatId);
  const dialIdx = unit.findIndex((b) => b.type === 'dialogue');
  if (dialIdx === -1)
    return null;
  const placed = [];
  let prev = last;
  let u = used;
  for (let k = 0; k < dialIdx; k++) {
    const h = addHeight(unit[k], prev, formatId);
    if (u + h > m.pageBudget)
      return null;
    u += h;
    placed.push(unit[k]);
    prev = unit[k];
  }
  const dial = unit[dialIdx];
  const dialLines = linesForBlock(dial, formatId);
  const gap = prev
    ? Math.max(printMarginsFor(formatId, prev.type).bottom || 0, printMarginsFor(formatId, 'dialogue').top || 0)
    : printMarginsFor(formatId, 'dialogue').top || 0;
  const availLines = Math.floor((m.pageBudget - u - gap) / m.lineH);
  if (availLines < 1 || availLines >= dialLines)
    return null;
  const cap = Math.max(1, Math.floor(widthInPx('dialogue', formatId) / m.charW));
  const { head, tail } = splitBlockTextLines(dial, formatId, cap, availLines);
  const rest = [tail, ...unit.slice(dialIdx + 1)].filter(Boolean);
  return { placed: [...placed, head], rest };
}
function splitOversizedBlock(b, formatId) {
  const m = pageMetrics(formatId);
  const totalLines = Math.max(1, linesForBlock(b, formatId));
  const linesPerPage = Math.max(1, Math.floor((m.pageBudget - 2 * m.lineH) / m.lineH));
  const parts = Math.ceil(totalLines / linesPerPage);
  const wordsArr = blockText(b, formatId).trim().split(/\s+/);
  const per = Math.max(1, Math.ceil(wordsArr.length / parts));
  const out = [];
  for (let i = 0; i < wordsArr.length; i += per) {
    out.push({ ...b, text: wordsArr.slice(i, i + per).join(' ') });
  }
  return out;
}
// Fallback safety: split a keep-together unit taller than a whole page.
function splitOversizedUnits(units, formatId) {
  const m = pageMetrics(formatId);
  const out = [];
  for (const unit of units) {
    if (unitAddHeight(unit, null, formatId) <= m.pageBudget) {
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
      const h = addHeight(b, last, formatId);
      if (piece.length && usedH + h > m.pageBudget)
        flush();
      if (addHeight(b, null, formatId) > m.pageBudget) {
        const frags = splitOversizedBlock(b, formatId);
        for (const fb of frags) {
          if (!piece.length) {
            piece = [fb];
            usedH = addHeight(fb, null, formatId);
            last = fb;
          }
          else {
            const add = addHeight(fb, last, formatId);
            if (usedH + add > m.pageBudget)
              flush();
            if (piece.length) {
              piece.push(fb);
              usedH += add;
              last = fb;
            }
            else {
              piece = [fb];
              usedH = addHeight(fb, null, formatId);
              last = fb;
            }
          }
        }
        flush();
      }
      else {
        piece.push(b);
        usedH += h;
        last = b;
      }
    }
    flush();
  }
  return out;
}
export function paginate(blocks, formatId = 'film') {
  const m = pageMetrics(formatId);
  const units = splitOversizedUnits(buildUnits(blocks, formatId), formatId);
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
      used += addHeight(b, last, formatId);
      last = b;
    }
    current.push(...unit);
  };
  let i = 0;
  while (i < units.length) {
    const unit = units[i];
    if (used + unitAddHeight(unit, last, formatId) > m.pageBudget) {
      const split = splitDialogueOverflow(unit, used, last, formatId);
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
/** Pair consecutive VIDEO / AUDIO blocks into side-by-side rows. */
export function buildAvRows(blocks) {
  const items = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.type === 'video') {
      if (i + 1 < blocks.length && blocks[i + 1].type === 'audio') {
        items.push({ kind: 'row', video: b, audio: blocks[i + 1] });
        i += 2;
      }
      else {
        items.push({ kind: 'row', video: b });
        i += 1;
      }
      continue;
    }
    if (b.type === 'audio') {
      items.push({ kind: 'row', audio: b });
      i += 1;
      continue;
    }
    items.push({ kind: 'full', block: b });
    i += 1;
  }
  return items;
}
export function avColumnWidth(formatId = 'av') {
  const p = getScriptFormat(formatId).print;
  const m = pageMetrics(formatId);
  return (m.textW - (p.columnGap ?? 12)) / 2;
}
// Two-column page geometry, shared by the paginator below and BOTH renderers
// (PDF export and in-app preview), so the page breaks they draw are exactly
// the ones counted here: nothing runs into the bottom margin or gets cut.
export const AV_CELL_PAD_X = 7;
export const AV_CELL_PAD_Y = 3;
// VIDEO / AUDIO header: one 9pt label line, its padding, rule and gap.
export const AV_HEADER_LINE_H = 11;
export const AV_HEADER_H = AV_HEADER_LINE_H + 2 + 1 + 4;
// The thin rule above every row (counted as a full point, to be safe).
const AV_ROW_RULE = 1;
function avCellTextWidth(formatId) {
  return avColumnWidth(formatId) - AV_CELL_PAD_X * 2;
}
function avCellLines(b, formatId) {
  if (!b)
    return 0;
  const m = pageMetrics(formatId);
  const text = blockText(b, formatId).trim();
  if (!text)
    return 0;
  const cap = Math.max(1, Math.floor(avCellTextWidth(formatId) / m.charW));
  return wrapToWordLines(text.split(/\s+/), cap).length;
}
// Space above an item, as the renderers draw it: two full-width blocks share
// the larger of their margins; a row has no margin of its own, so after a
// full-width block it gets that block's bottom margin.
export function avGapBefore(item, prev, formatId = 'av') {
  if (item.kind === 'full') {
    const top = printMarginsFor(formatId, item.block.type).top || 0;
    if (prev?.kind === 'full')
      return Math.max(printMarginsFor(formatId, prev.block.type).bottom || 0, top);
    return top;
  }
  return prev?.kind === 'full' ? printMarginsFor(formatId, prev.block.type).bottom || 0 : 0;
}
function avItemHeight(item, prev, formatId, withHeader = false) {
  const m = pageMetrics(formatId);
  const gap = avGapBefore(item, prev, formatId);
  if (item.kind === 'full')
    return gap + linesForBlock(item.block, formatId) * m.lineH;
  const lines = Math.max(1, avCellLines(item.video, formatId), avCellLines(item.audio, formatId));
  return gap + (withHeader ? AV_HEADER_H : 0) + AV_ROW_RULE + AV_CELL_PAD_Y * 2 + lines * m.lineH;
}
function chunkLines(text, cap, chunkSize) {
  if (!text)
    return [];
  const lines = wrapToWordLines(text.split(/\s+/), cap);
  const out = [];
  for (let i = 0; i < lines.length; i += chunkSize) {
    out.push(lines.slice(i, i + chunkSize).flat().join(' '));
  }
  return out.length ? out : [text];
}
function splitAvRow(row, formatId) {
  if (row.kind !== 'row')
    return [row];
  const m = pageMetrics(formatId);
  const cap = Math.max(1, Math.floor(avCellTextWidth(formatId) / m.charW));
  // A piece must fit a page together with the header, rule and padding.
  const perChunk = Math.max(
    1,
    Math.floor((m.pageBudget - AV_HEADER_H - AV_ROW_RULE - AV_CELL_PAD_Y * 2) / m.lineH)
  );
  const videoChunks = row.video
    ? chunkLines(blockText(row.video, formatId), cap, perChunk)
    : [];
  const audioChunks = row.audio
    ? chunkLines(blockText(row.audio, formatId), cap, perChunk)
    : [];
  const count = Math.max(videoChunks.length, audioChunks.length, 1);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const video = row.video && videoChunks[i] ? { ...row.video, text: videoChunks[i] } : undefined;
    const audio = row.audio && audioChunks[i] ? { ...row.audio, text: audioChunks[i] } : undefined;
    if (video || audio)
      out.push({ kind: 'row', video, audio });
  }
  return out.length ? out : [row];
}
export function paginateAv(blocks, formatId = 'av') {
  const m = pageMetrics(formatId);
  const headingKey = getScriptFormat(formatId).headingKey;
  // Empty full-width lines draw nothing in the preview; leave them out so
  // both renderers lay out the same items.
  const items = buildAvRows(blocks).filter(
    (it) => it.kind !== 'full' || blockText(it.block, formatId).trim()
  );
  const pages = [];
  let current = [];
  let used = 0;
  let prev = null;
  let headerOnPage = false;
  const push = () => {
    if (current.length) {
      pages.push({ items: current });
      current = [];
      used = 0;
      prev = null;
      headerOnPage = false;
    }
  };
  // Height of an item placed next on the current page (the first row of a
  // page also carries the VIDEO / AUDIO header).
  const heightHere = (item) =>
    avItemHeight(item, prev, formatId, item.kind === 'row' && !headerOnPage);
  for (let idx = 0; idx < items.length; idx += 1) {
    let remaining = [items[idx]];
    while (remaining.length) {
      const item = remaining.shift();
      let h = heightHere(item);
      // A whole row (or line) that does not fit goes to the next page — it is
      // never cut in half. A scene heading also moves on when the row after
      // it would not fit, so a heading never sits alone at a page bottom.
      let need = h;
      const next = items[idx + 1];
      if (item.kind === 'full' && item.block.type === headingKey && next && !remaining.length) {
        need += avItemHeight(next, item, formatId, next.kind === 'row' && !headerOnPage);
      }
      if (used + need > m.pageBudget && current.length) {
        push();
        h = heightHere(item);
      }
      if (h > m.pageBudget && item.kind === 'row') {
        const pieces = splitAvRow(item, formatId);
        if (pieces.length > 1) {
          remaining = [...pieces, ...remaining];
          continue;
        }
      }
      if (h > m.pageBudget && item.kind === 'full') {
        const frags = splitOversizedBlock(item.block, formatId).map((block) => ({ kind: 'full', block }));
        if (frags.length > 1) {
          remaining = [...frags, ...remaining];
          continue;
        }
      }
      current.push(item);
      used += h;
      prev = item;
      if (item.kind === 'row') headerOnPage = true;
    }
  }
  push();
  return pages;
}
