import { ELEMENTS, wrapParenthetical } from '../models/screenplay';

// HTML export — valid standalone HTML file with embedded CSS
// that reproduces professional screenplay formatting in a web browser.
export function generateHtml(script, blocks) {
  const title = escHtml(script.title || 'Untitled');
  const author = escHtml(script.author || '');

  const bodyLines = blocks.map(blockToHtml).filter(Boolean).join('\n');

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
    max-width: 680px;
    margin: 40px auto;
    background: #ffffff;
    padding: 72px 72px 96px 96px;
    box-shadow: 0 2px 12px rgba(0,0,0,0.08);
  }
  .title-block {
    text-align: center;
    margin-bottom: 72px;
  }
  .title-block h1 {
    font-size: 14pt;
    font-weight: bold;
    text-transform: uppercase;
    letter-spacing: 1px;
  }
  .title-block .credit { margin-top: 12px; font-size: 12pt; }
  .title-block .author { font-size: 12pt; }
  .scene-heading {
    text-transform: uppercase;
    font-weight: bold;
    margin-top: 24px;
    margin-bottom: 12px;
  }
  .action { margin-bottom: 12px; }
  .character {
    margin-left: 200px;
    margin-bottom: 0;
    text-transform: uppercase;
  }
  .parenthetical {
    margin-left: 160px;
    margin-bottom: 0;
  }
  .dialogue {
    margin-left: 120px;
    margin-right: 80px;
    margin-bottom: 12px;
  }
  .transition {
    text-align: right;
    text-transform: uppercase;
    margin-top: 12px;
    margin-bottom: 12px;
  }
  .shot {
    text-transform: uppercase;
    font-weight: bold;
    margin-top: 12px;
    margin-bottom: 6px;
  }
</style>
</head>
<body>
<div class="page">
  <div class="title-block">
    <h1>${title}</h1>
    ${author ? `<p class="credit">Written by</p><p class="author">${author}</p>` : ''}
  </div>
${bodyLines}
</div>
</body>
</html>`;
}

function blockToHtml(b) {
  const text = b.text?.trim();
  if (!text) return '';
  const t = escHtml(text);

  switch (b.type) {
    case ELEMENTS.SCENE_HEADING:
      return `  <p class="scene-heading">${t.toUpperCase()}</p>`;
    case ELEMENTS.ACTION:
      return `  <p class="action">${t}</p>`;
    case ELEMENTS.CHARACTER:
      return `  <p class="character">${t.toUpperCase()}</p>`;
    case ELEMENTS.PARENTHETICAL:
      return `  <p class="parenthetical">${escHtml(wrapParenthetical(text))}</p>`;
    case ELEMENTS.DIALOGUE:
      return `  <p class="dialogue">${t}</p>`;
    case ELEMENTS.TRANSITION:
      return `  <p class="transition">${t.toUpperCase()}</p>`;
    case ELEMENTS.SHOT:
      return `  <p class="shot">${t.toUpperCase()}</p>`;
    default:
      return `  <p class="action">${t}</p>`;
  }
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
