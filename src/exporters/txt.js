import { ELEMENTS, wrapParenthetical } from '../models/screenplay';

// Plain text export — screenplay formatted with spacing and indentation
// that mirrors professional screenplay layout conventions.
export function generateTxt(script, blocks) {
  const lines = [];

  // Title block
  lines.push(script.title?.toUpperCase() || 'UNTITLED');
  if (script.author) lines.push(`Written by ${script.author}`);
  if (script.description) lines.push('', script.description.trim());
  lines.push('', '', '');

  for (const b of blocks) {
    const text = b.text?.trim();
    if (!text) continue;

    switch (b.type) {
      case ELEMENTS.SCENE_HEADING:
        lines.push('', text.toUpperCase(), '');
        break;
      case ELEMENTS.ACTION:
        lines.push(text, '');
        break;
      case ELEMENTS.CHARACTER:
        // Character cue: indented ~40% from left
        lines.push(`                    ${text.toUpperCase()}`);
        break;
      case ELEMENTS.PARENTHETICAL:
        lines.push(`               ${wrapParenthetical(text)}`);
        break;
      case ELEMENTS.DIALOGUE:
        // Dialogue: indented ~25% from left, wrapped at ~35 chars per line
        lines.push(`          ${text}`, '');
        break;
      case ELEMENTS.TRANSITION:
        lines.push('', `                                        ${text.toUpperCase()}`, '');
        break;
      case ELEMENTS.SHOT:
        lines.push('', text.toUpperCase(), '');
        break;
      default:
        lines.push(text, '');
    }
  }

  return lines.join('\n');
}
