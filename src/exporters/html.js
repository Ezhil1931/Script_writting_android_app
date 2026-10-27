// HTML export — format-aware markup and layout.
//
// AV scripts render as a real two-column table; stage directions, audio cues
// and TV act breaks each keep their conventional styling.
import { getScriptFormat, normalizeScriptFormat } from '../format/scriptFormats';
import { buildAvRows, blockText, pageMetrics } from '../format/pdfLayout';
function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function filmBlock(b) {
  const text = b.text?.trim();
  if (!text)
    return '';
  const t = escHtml(text);
  switch (b.type) {
    case 'scene_heading':
      return `  <p class="scene-heading">${t.toUpperCase()}</p>`;
    case 'action':
      return `  <p class="action">${t}</p>`;
    case 'character':
      return `  <p class="character">${t.toUpperCase()}</p>`;
    case 'parenthetical':
      return `  <p class="parenthetical">${escHtml(`(${text})`)}</p>`;
    case 'dialogue':
      return `  <p class="dialogue">${t}</p>`;
    case 'transition':
      return `  <p class="transition">${t.toUpperCase()}</p>`;
    case 'shot':
      return `  <p class="shot">${t.toUpperCase()}</p>`;
    default:
      return `  <p class="action">${t}</p>`;
  }
}
function htmlBlock(b, formatId) {
  if (formatId === 'film')
    return filmBlock(b);
  const text = blockText(b, formatId);
  if (!text.trim())
    return '';
  const f = getScriptFormat(formatId).blocks[b.type];
  const italic = (f?.italic ? ' font-style:italic;' : '') + (f?.underline ? ' text-decoration:underline;' : '');
  const indent = f
    ? ` margin-left:${Math.round(f.indentLeft * 100)}%; margin-right:${Math.round(f.indentRight * 100)}%;`
    : '';
  return `  <p class="el el-${b.type}" style="text-align:${f?.textAlign ?? 'left'};${indent}${italic}">${escHtml(text)}</p>`;
}
function buildAvBody(blocks, formatId) {
  const items = buildAvRows(blocks);
  const parts = [];
  let header = false;
  for (const item of items) {
    if (item.kind === 'full') {
      parts.push(htmlBlock(item.block, formatId));
      continue;
    }
    if (!header) {
      parts.push(`  <div class="av-head"><div>VIDEO</div><div>AUDIO</div></div>`);
      header = true;
    }
    const video = item.video ? escHtml(blockText(item.video, formatId)) : '';
    const audio = item.audio ? escHtml(blockText(item.audio, formatId)) : '';
    parts.push(`  <div class="av-row"><div class="av-cell">${video}</div><div class="av-cell">${audio}</div></div>`);
  }
  return parts.join('\n');
}
function formatCss(formatId) {
  if (formatId === 'film') {
    return `
  .scene-heading { text-transform: uppercase; font-weight: bold; margin-top: 24px; margin-bottom: 12px; }
  .action { margin-bottom: 12px; }
  .character { margin-left: 200px; margin-bottom: 0; text-transform: uppercase; }
  .parenthetical { margin-left: 160px; margin-bottom: 0; }
  .dialogue { margin-left: 120px; margin-right: 80px; margin-bottom: 12px; }
  .transition { text-align: right; text-transform: uppercase; margin-top: 12px; margin-bottom: 12px; }
  .shot { text-transform: uppercase; font-weight: bold; margin-top: 12px; margin-bottom: 6px; }`;
  }
  const page = pageMetrics(formatId);
  return `
  .el { margin: 0 0 8px; white-space: pre-wrap; font-family: 'Courier New', Courier, monospace; font-size: ${page.fontSize}pt; line-height: 1.45; }
  .el-act_heading, .el-episode_heading { text-align: center; font-weight: bold; text-transform: uppercase; margin-top: 26px; margin-bottom: 14px; }
  .el-scene_heading { font-weight: bold; text-transform: uppercase; margin-top: 22px; margin-bottom: 10px; }
  .el-character { font-weight: bold; text-transform: uppercase; margin-top: 16px; margin-bottom: 0; }
  .el-dialogue { margin-bottom: 8px; }
  .el-parenthetical { margin-bottom: 2px; }
  .el-stage_direction, .el-note { font-style: italic; }
  .el-transition { text-align: right; font-weight: bold; text-transform: uppercase; margin-top: 18px; margin-bottom: 6px; }
  .el-sfx, .el-music { font-weight: bold; text-transform: uppercase; }
  .el-timecode { font-weight: bold; }
  .av-head { display: flex; gap: 12px; margin: 18px 0 4px; padding-bottom: 3px; border-bottom: 2px solid #555; font-size: 9pt; font-weight: bold; letter-spacing: 0.6px; }
  .av-head > div, .av-row > .av-cell { flex: 1 1 50%; width: 50%; }
  .av-row { display: flex; gap: 12px; border-top: 1px solid #bbb; break-inside: avoid; }
  .av-cell { padding: 6px 8px; white-space: pre-wrap; font-family: 'Courier New', Courier, monospace; font-size: ${page.fontSize}pt; line-height: 1.45; }
  @media print { .av-row { break-inside: avoid; } }`;
}
export function generateHtml(script, blocks, formatId = 'film') {
  const fmt = normalizeScriptFormat(formatId);
  const profile = getScriptFormat(fmt);
  const title = escHtml(script.title || 'Untitled');
  const author = escHtml(script.author || '');
  const bodyLines = fmt === 'av'
    ? buildAvBody(blocks, fmt)
    : blocks.map((b) => htmlBlock(b, fmt)).filter(Boolean).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
  background: #f5f5f0;
  font-family: 'Courier New', Courier, monospace;
  font-size: 12pt;
  line-height: 1.5;
  color: #1a1a17;
  }
  .page {
  max-width: ${fmt === 'av' ? 900 : 680}px;
  margin: 40px auto;
  background: #ffffff;
  padding: 72px 72px 96px 96px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.08);
  }
  .title-block { text-align: center; margin-bottom: 72px; }
  .title-block h1 { font-size: 14pt; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; }
  .title-block .credit { margin-top: 12px; font-size: 12pt; }
  .title-block .author { font-size: 12pt; }
  ${formatCss(fmt)}
</style>
</head>
<body data-format="${fmt}">
<div class="page">
  <div class="title-block">
  <h1>${title}</h1>
  ${author ? `<p class="credit">${escHtml(profile.title.credit)}</p><p class="author">${author}</p>` : ''}
  </div>
${bodyLines}
</div>
</body>
</html>`;
}
