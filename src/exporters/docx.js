// DOCX export — generates a valid Open XML Word document.
// A .docx file is a ZIP archive containing XML files.
// We build the ZIP using STORED (uncompressed) entries only — no deflate
// needed, all ZIP readers and DOCX parsers accept this. No external library.

import { ELEMENTS, wrapParenthetical } from '../models/screenplay';

// ---------------------------------------------------------------------------
// Screenplay → OOXML paragraph mapping
// ---------------------------------------------------------------------------

// Indent values in twips (1 twip = 1/1440 inch).
// A standard screenplay page is formatted as:
//   Left margin: 1.5" (2160), Right margin: 1" (1440)
//   Character: indent 2.2" from left edge → 3168 twips
//   Dialogue:  indent 1.5" from left edge → 2160 twips, right indent 1.5"
//   Parenthetical: indent 1.8"

const CM_TO_TWIP = 567; // 1 cm = 567 twips
const INCH_TO_TWIP = 1440;

const INDENT = {
  character: { left: Math.round(3 * INCH_TO_TWIP) },
  dialogue: { left: Math.round(1.5 * INCH_TO_TWIP), right: Math.round(1.5 * INCH_TO_TWIP) },
  parenthetical: { left: Math.round(1.8 * INCH_TO_TWIP), right: Math.round(1.5 * INCH_TO_TWIP) },
  transition: { right: 0 },
};

function xmlEscape(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function indentXml(left = 0, right = 0) {
  if (!left && !right) return '';
  const parts = [];
  if (left) parts.push(`w:left="${left}"`);
  if (right) parts.push(`w:right="${right}"`);
  return `<w:ind ${parts.join(' ')}/>`;
}

function makeParagraph(text, opts = {}) {
  const {
    bold = false,
    allCaps = false,
    italic = false,
    center = false,
    right = false,
    indent = null,
    spaceBefore = 0,
    spaceAfter = 120,
    fontSize = 24, // half-points: 24 = 12pt
  } = opts;

  const runProps = [
    `<w:sz w:val="${fontSize}"/>`,
    `<w:szCs w:val="${fontSize}"/>`,
    bold ? '<w:b/><w:bCs/>' : '',
    allCaps ? '<w:caps/>' : '',
    italic ? '<w:i/><w:iCs/>' : '',
  ].filter(Boolean).join('');

  const jc = center ? '<w:jc w:val="center"/>'
    : right ? '<w:jc w:val="right"/>'
    : '';

  const spacing = `<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}"/>`;
  const indXml = indent ? indentXml(indent.left || 0, indent.right || 0) : '';

  const safeText = xmlEscape(text);

  return `<w:p>
  <w:pPr>${jc}${spacing}${indXml}<w:rPr>${runProps}</w:rPr></w:pPr>
  <w:r><w:rPr>${runProps}</w:rPr><w:t xml:space="preserve">${safeText}</w:t></w:r>
</w:p>`;
}

function blockToParagraph(b) {
  const text = b.text?.trim();
  if (!text) return '';

  switch (b.type) {
    case ELEMENTS.SCENE_HEADING:
      return makeParagraph(text.toUpperCase(), { bold: true, spaceBefore: 240, spaceAfter: 0 });
    case ELEMENTS.ACTION:
      return makeParagraph(text, { spaceBefore: 0, spaceAfter: 120 });
    case ELEMENTS.CHARACTER:
      return makeParagraph(text.toUpperCase(), {
        indent: INDENT.character, spaceBefore: 120, spaceAfter: 0,
      });
    case ELEMENTS.PARENTHETICAL:
      return makeParagraph(wrapParenthetical(text), {
        indent: INDENT.parenthetical, spaceBefore: 0, spaceAfter: 0,
      });
    case ELEMENTS.DIALOGUE:
      return makeParagraph(text, {
        indent: INDENT.dialogue, spaceBefore: 0, spaceAfter: 120,
      });
    case ELEMENTS.TRANSITION:
      return makeParagraph(text.toUpperCase(), {
        allCaps: true, right: true, spaceBefore: 120, spaceAfter: 120,
      });
    case ELEMENTS.SHOT:
      return makeParagraph(text.toUpperCase(), { bold: true, spaceBefore: 120, spaceAfter: 0 });
    default:
      return makeParagraph(text);
  }
}

// ---------------------------------------------------------------------------
// Build the document.xml body
// ---------------------------------------------------------------------------

function buildDocumentXml(script, blocks) {
  const titlePara = makeParagraph((script.title || 'Untitled').toUpperCase(), {
    bold: true, center: true, fontSize: 28, spaceBefore: 0, spaceAfter: 120,
  });
  const authorPara = script.author
    ? makeParagraph(`Written by ${script.author}`, { center: true, spaceAfter: 480 })
    : '';

  const bodyParas = blocks.map(blockToParagraph).filter(Boolean).join('\n');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas"
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
  mc:Ignorable="w14 w15 wp14">
<w:body>
<w:sectPr>
  <w:pgSz w:w="12240" w:h="15840"/>
  <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="2160"
           w:header="720" w:footer="720" w:gutter="0"/>
</w:sectPr>
${titlePara}
${authorPara}
${bodyParas}
</w:body>
</w:document>`;
}

// ---------------------------------------------------------------------------
// ZIP / DOCX assembly
// All strings are UTF-8 encoded. Each file entry uses the DEFLATE method (8)
// or STORED (0) for very small entries. CRC32 and sizes are computed per-entry.
// ---------------------------------------------------------------------------

function crc32(buf) {
  // Standard CRC-32 lookup table
  let table;
  if (!crc32._table) {
    table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[i] = c;
    }
    crc32._table = table;
  }
  table = crc32._table;
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function str2bytes(s) {
  // UTF-8 encode
  const enc = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) { enc.push(c); }
    else if (c < 0x800) { enc.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f)); }
    else { enc.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f)); }
  }
  return new Uint8Array(enc);
}

function u16le(n) { return [(n) & 0xff, (n >> 8) & 0xff]; }
function u32le(n) {
  n = n >>> 0;
  return [(n) & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff];
}

function buildZip(entries) {
  // entries: [{ name: string, data: Uint8Array }]
  // All entries use STORED (method 0) — no compression, universally supported.
  const localHeaders = [];
  const centralDirs = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = str2bytes(entry.name);
    const data = entry.data;
    const crc = crc32(data);
    const method = 0; // STORED

    // Local file header
    const local = [
      0x50, 0x4b, 0x03, 0x04, // signature
      0x14, 0x00,             // version needed: 20
      0x00, 0x00,             // general flag
      0x00, 0x00,             // compression method: STORED
      0x00, 0x00,             // last mod time
      0x00, 0x00,             // last mod date
      ...u32le(crc),
      ...u32le(data.length),  // compressed size = uncompressed size
      ...u32le(data.length),
      ...u16le(nameBytes.length),
      0x00, 0x00,             // extra field length
      ...nameBytes,
      ...data,
    ];

    // Central directory entry
    const central = [
      0x50, 0x4b, 0x01, 0x02,
      0x14, 0x00,
      0x14, 0x00,
      0x00, 0x00,
      0x00, 0x00,             // STORED
      0x00, 0x00,
      0x00, 0x00,
      ...u32le(crc),
      ...u32le(data.length),
      ...u32le(data.length),
      ...u16le(nameBytes.length),
      0x00, 0x00,
      0x00, 0x00,
      0x00, 0x00,
      0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      ...u32le(offset),
      ...nameBytes,
    ];

    offset += local.length;
    localHeaders.push(local);
    centralDirs.push(central);
  }

  const centralStart = offset;
  const centralSize = centralDirs.reduce((s, d) => s + d.length, 0);

  const eocd = [
    0x50, 0x4b, 0x05, 0x06,
    0x00, 0x00,
    0x00, 0x00,
    ...u16le(entries.length),
    ...u16le(entries.length),
    ...u32le(centralSize),
    ...u32le(centralStart),
    0x00, 0x00,
  ];

  const all = [
    ...localHeaders.flat(),
    ...centralDirs.flat(),
    ...eocd,
  ];

  return new Uint8Array(all);
}

// ---------------------------------------------------------------------------
// DOCX file manifest
// ---------------------------------------------------------------------------

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml"
    ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
    Target="word/document.xml"/>
</Relationships>`;

const WORD_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>`;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function generateDocx(script, blocks) {
  const docXml = buildDocumentXml(script, blocks);

  const entries = [
    { name: '[Content_Types].xml', data: str2bytes(CONTENT_TYPES) },
    { name: '_rels/.rels', data: str2bytes(RELS) },
    { name: 'word/document.xml', data: str2bytes(docXml) },
    { name: 'word/_rels/document.xml.rels', data: str2bytes(WORD_RELS) },
  ];

  return buildZip(entries);
}
