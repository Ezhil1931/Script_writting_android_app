// Plain text export — format-aware spacing and cue structure.
import { displayBlockText, getScriptFormat, normalizeScriptFormat } from '../format/scriptFormats';
import { wrapParenthetical } from '../models/screenplay';
function filmLine(b) {
  const text = b.text?.trim();
  if (!text)
    return [];
  switch (b.type) {
    case 'scene_heading':
      return ['', text.toUpperCase(), ''];
    case 'action':
      return [text, ''];
    case 'character':
      return [`                    ${text.toUpperCase()}`];
    case 'parenthetical':
      return [`               ${wrapParenthetical(text)}`];
    case 'dialogue':
      return [`          ${text}`, ''];
    case 'transition':
      return ['', `                                        ${text.toUpperCase()}`, ''];
    case 'shot':
      return ['', text.toUpperCase(), ''];
    default:
      return [text, ''];
  }
}
function shown(type, text, formatId) {
  return displayBlockText(type, text, formatId);
}
function wrapped(text, width) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line)
      line = word;
    else if (line.length + 1 + word.length <= width)
      line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line)
    lines.push(line);
  return lines.length ? lines : [''];
}
function twoColumn(left, right, width = 38) {
  const leftLines = left ? wrapped(left, width) : [''];
  const rightLines = right ? wrapped(right, width) : [''];
  const count = Math.max(leftLines.length, rightLines.length);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const l = (leftLines[i] ?? '').padEnd(width, ' ');
    const r = rightLines[i] ?? '';
    out.push(`${l} | ${r}`.replace(/\s+$/, ''));
  }
  return out;
}
const AV_COLUMN_WIDTH = 38;
// VIDEO | AUDIO heading with a rule under it, written once above the first row.
function avHeader() {
  const rule = '-'.repeat(AV_COLUMN_WIDTH + 1);
  return [...twoColumn('VIDEO', 'AUDIO', AV_COLUMN_WIDTH), `${rule}+${rule}`];
}
function avText(blocks, formatId) {
  const lines = [];
  let headerDone = false;
  const startRows = () => {
    if (headerDone)
      return;
    headerDone = true;
    lines.push(...avHeader());
  };
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.type === 'video') {
      startRows();
      const next = blocks[i + 1];
      const audio = next && next.type === 'audio' ? next : null;
      // A blank line after every row keeps a wrapped Video cell from running into the next pair.
      lines.push(...twoColumn(shown('video', b.text, formatId), audio ? shown('audio', audio.text, formatId) : ''), '');
      i += audio ? 2 : 1;
      continue;
    }
    if (b.type === 'audio') {
      startRows();
      lines.push(...twoColumn('', shown('audio', b.text, formatId)), '');
      i += 1;
      continue;
    }
    const text = b.text?.trim();
    if (text) {
      if (b.type === 'transition')
        lines.push('', `${' '.repeat(30)}${text.toUpperCase()}`, '');
      else if (b.type === 'note')
        lines.push(`(${text})`, '');
      else
        lines.push('', text.toUpperCase(), '');
    }
    i += 1;
  }
  return lines;
}
export function generateTxt(script, blocks, formatId = 'film') {
  const fmt = normalizeScriptFormat(formatId);
  const profile = getScriptFormat(fmt);
  const lines = [];
  lines.push(script.title?.toUpperCase() || 'UNTITLED');
  if (script.author)
    lines.push(`${profile.title.credit} ${script.author}`);
  if (script.description)
    lines.push('', script.description.trim());
  lines.push('', '', '');
  if (fmt === 'av') {
    lines.push(...avText(blocks, fmt));
    return lines.join('\n');
  }
  for (const b of blocks) {
    const text = b.text?.trim();
    if (!text)
      continue;
    if (fmt === 'film') {
      lines.push(...filmLine(b));
      continue;
    }
    const f = getFormatIndent(fmt, b.type);
    const out = shown(b.type, text, fmt);
    switch (b.type) {
      case 'act_heading':
        lines.push('', text.toUpperCase(), '');
        break;
      case 'scene_heading':
        lines.push('', text.toUpperCase(), '');
        break;
      case 'episode_heading':
        lines.push('', text.toUpperCase(), '');
        break;
      case 'stage_direction':
        lines.push(`${' '.repeat(f)}*${text}*`, '');
        break;
      case 'character':
        lines.push(`${' '.repeat(f)}${text.toUpperCase()}`);
        break;
      case 'parenthetical':
        lines.push(`${' '.repeat(f)}${wrapParenthetical(text)}`);
        break;
      case 'dialogue':
        lines.push(`${' '.repeat(f)}${text}`, '');
        break;
      case 'timecode':
        lines.push(`${' '.repeat(f)}${out}`, '');
        break;
      case 'sfx':
      case 'music':
        lines.push(`${' '.repeat(f)}${out}`, '');
        break;
      case 'note':
        lines.push(`${' '.repeat(f)}${out}`, '');
        break;
      case 'transition':
        lines.push('', `${' '.repeat(Math.max(0, 40 - text.length))}${text.toUpperCase()}`, '');
        break;
      case 'shot':
        lines.push('', text.toUpperCase(), '');
        break;
      default:
        lines.push(text, '');
    }
  }
  return lines.join('\n');
}
function getFormatIndent(fmt, type) {
  const f = getScriptFormat(fmt).blocks[type];
  return f ? Math.round((f.indentLeft || 0) * 40) : 0;
}
