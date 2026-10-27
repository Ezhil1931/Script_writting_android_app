// Fountain export — format-aware plain-text markup.
import { displayBlockText, getScriptFormat, normalizeScriptFormat } from '../format/scriptFormats';
import { wrapParenthetical } from '../models/screenplay';
function shown(type, text, formatId) {
  const out = displayBlockText(type, text, formatId);
  const f = getScriptFormat(formatId).blocks[type];
  if (f?.textTransform === 'uppercase')
    return out.toUpperCase().trim();
  if (f?.textTransform === 'lowercase')
    return out.toLowerCase().trim();
  return out.trim();
}
function fountainLine(b, formatId) {
  const text = b.text.trim();
  if (!text)
    return '';
  if (formatId === 'film') {
    switch (b.type) {
      case 'transition':
        return `> ${text.toUpperCase()}`;
      case 'scene_heading':
        return text.toUpperCase();
      case 'character':
        return text.toUpperCase();
      case 'parenthetical':
        return wrapParenthetical(text);
      default:
        return text.trim();
    }
  }
  const out = shown(b.type, text, formatId);
  switch (b.type) {
    case 'act_heading':
      return `# ${out}`;
    case 'episode_heading':
      return `# ${out}`;
    case 'scene_heading':
      return out;
    case 'stage_direction':
      return `*${out}*`;
    case 'character':
      return out;
    case 'parenthetical':
      return wrapParenthetical(text);
    case 'transition':
      return `> ${out}`;
    case 'timecode':
      return `**${out}**`;
    case 'sfx':
    case 'music':
    case 'note':
      return out;
    case 'video':
      return `VIDEO: ${out}`;
    case 'audio':
      return `AUDIO: ${out}`;
    default:
      return out;
  }
}
export function generateFountain(script, blocks, formatId = 'film') {
  const fmt = normalizeScriptFormat(formatId);
  const profile = getScriptFormat(fmt);
  const lines = blocks.map((b) => fountainLine(b, fmt)).filter(Boolean);
  const body = lines.join('\n\n');
  return `Title: ${script.title || 'Untitled'}
Credit: ${profile.title.credit}
Author: ${script.author || 'Unknown'}
${script.description ? `\n\n${script.description.trim()}` : ''}

${body}
`;
}
