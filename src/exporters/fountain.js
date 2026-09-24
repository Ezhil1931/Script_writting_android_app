import { ELEMENTS, wrapParenthetical } from '../models/screenplay';

function upper(text) {
  return text.toUpperCase().trim();
}

function normal(text) {
  return text.trim();
}

// Fountain element rendering rules:
//  - Scene headings + shots: ALL CAPS (INT./EXT.)
//  - Character cues: ALL CAPS
//  - Parentheticals: (word) on their own line
//  - Transitions: line prefixed with > (right-aligned in Fountain)
//  - Action / dialogue: plain text
function fountainLine(b) {
  const text = b.text.trim();
  if (!text) return '';
  switch (b.type) {
    case ELEMENTS.TRANSITION:
      return `> ${upper(text)}`;
    case ELEMENTS.SCENE_HEADING:
      return upper(text);
    case ELEMENTS.CHARACTER:
      return upper(text);
    case ELEMENTS.PARENTHETICAL:
      return wrapParenthetical(text);
    default:
      return normal(text);
  }
}

export function generateFountain(script, blocks) {
  const lines = blocks.map(fountainLine).filter(Boolean);

  // Fountain requires a blank line between elements.
  const body = lines.join('\n\n');

  return `Title: ${script.title || 'Untitled'}
Credit: Written by
Author: ${script.author || 'Unknown'}
${script.description ? `\n\n${script.description.trim()}` : ''}

${body}
`;
}