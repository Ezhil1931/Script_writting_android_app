// DOCX export — valid Open XML Word document built with STORED (uncompressed)
// ZIP entries, no external library. Layout follows the script format; AV
// scripts become a real two-column Word table.
import { getScriptFormat, normalizeScriptFormat } from '../format/scriptFormats';
import { buildAvRows, blockText } from '../format/pdfLayout';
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
  if (!left && !right)
    return '';
  const parts = [];
  if (left)
    parts.push(`w:left="${left}"`);
  if (right)
    parts.push(`w:right="${right}"`);
  return `<w:ind ${parts.join(' ')}/>`;
}
function makeParagraph(text, opts = {}) {
  const { bold = false, allCaps = false, italic = false, center = false, right = false, indent = null, spaceBefore = 0, spaceAfter = 120, fontSize = 24, underline = false, doubleSpace = false, } = opts;
  const runProps = [
    `<w:sz w:val="${fontSize}"/>`,
    `<w:szCs w:val="${fontSize}"/>`,
    bold ? '<w:b/><w:bCs/>' : '',
    allCaps ? '<w:caps/>' : '',
    italic ? '<w:i/><w:iCs/>' : '',
    underline ? '<w:u w:val="single"/>' : '',
  ]
    .filter(Boolean)
    .join('');
  const jc = center ? '<w:jc w:val="center"/>' : right ? '<w:jc w:val="right"/>' : '';
  const lineSpacing = doubleSpace ? ' w:line="480" w:lineRule="auto"' : '';
  const spacing = `<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}"${lineSpacing}/>`;
  const indXml = indent ? indentXml(indent.left || 0, indent.right || 0) : '';
  const safeText = xmlEscape(text);
  return `<w:p>
  <w:pPr>${jc}${spacing}${indXml}<w:rPr>${runProps}</w:rPr></w:pPr>
  <w:r><w:rPr>${runProps}</w:rPr><w:t xml:space="preserve">${safeText}</w:t></w:r>
</w:p>`;
}
function pageMargins(formatId) {
  if (formatId === 'film') {
    return { top: 1440, right: 1440, bottom: 1440, left: 2160 };
  }
  if (formatId === 'av') {
    return { top: 1080, right: 1080, bottom: 1080, left: 1080 };
  }
  if (formatId === 'stage') {
    return { top: 1440, right: 1440, bottom: 1440, left: 1685 };
  }
  if (formatId === 'tv_multicam') {
    return { top: 1440, right: 1440, bottom: 1440, left: 1800 };
  }
  return { top: 1440, right: 1440, bottom: 1440, left: 1440 };
}
function contentTwips(formatId) {
  const m = pageMargins(formatId);
  return 12240 - m.left - m.right;
}
function formatIndent(formatId, type) {
  const f = getScriptFormat(formatId).blocks[type];
  if (!f || (!f.indentLeft && !f.indentRight))
    return null;
  const width = contentTwips(formatId);
  return {
    left: f.indentLeft ? Math.round(f.indentLeft * width) : undefined,
    right: f.indentRight ? Math.round(f.indentRight * width) : undefined,
  };
}
function blockToParagraph(b, formatId) {
  const text = b.text?.trim();
  if (!text)
    return '';
  if (formatId === 'film') {
    switch (b.type) {
      case 'scene_heading':
        return makeParagraph(text.toUpperCase(), { bold: true, spaceBefore: 240, spaceAfter: 0 });
      case 'action':
        return makeParagraph(text, { spaceBefore: 0, spaceAfter: 120 });
      case 'character':
        return makeParagraph(text.toUpperCase(), {
          indent: INDENT.character,
          spaceBefore: 120,
          spaceAfter: 0,
        });
      case 'parenthetical':
        return makeParagraph(`(${text})`, {
          indent: INDENT.parenthetical,
          spaceBefore: 0,
          spaceAfter: 0,
        });
      case 'dialogue':
        return makeParagraph(text, { indent: INDENT.dialogue, spaceBefore: 0, spaceAfter: 120 });
      case 'transition':
        return makeParagraph(text.toUpperCase(), {
          allCaps: true,
          right: true,
          spaceBefore: 120,
          spaceAfter: 120,
        });
      case 'shot':
        return makeParagraph(text.toUpperCase(), { bold: true, spaceBefore: 120, spaceAfter: 0 });
      default:
        return makeParagraph(text);
    }
  }
  const shown = blockText(b, formatId);
  const indent = formatIndent(formatId, b.type);
  const italic = !!getScriptFormat(formatId).blocks[b.type]?.italic;
  // Multi-cam: double-spaced, a blank line between elements, underlined headings.
  const tv = formatId === 'tv_multicam';
  const dbl = tv ? { doubleSpace: true } : {};
  const gap = (normal) => (tv ? 480 : normal);
  switch (b.type) {
    case 'act_heading':
      return makeParagraph(shown.toUpperCase(), {
        bold: true,
        center: true,
        underline: tv,
        spaceBefore: gap(360),
        spaceAfter: tv ? 0 : 240,
        ...dbl,
      });
    case 'scene_heading':
      return makeParagraph(shown.toUpperCase(), {
        bold: true,
        center: formatId === 'stage',
        underline: tv,
        spaceBefore: gap(300),
        spaceAfter: tv ? 0 : 160,
        ...dbl,
      });
    case 'episode_heading':
      return makeParagraph(shown.toUpperCase(), {
        bold: true,
        spaceBefore: 320,
        spaceAfter: 180,
      });
    case 'action':
      return makeParagraph(shown, {
        indent,
        spaceBefore: gap(0),
        spaceAfter: tv ? 0 : 120,
        ...dbl,
      });
    case 'stage_direction':
      return makeParagraph(shown, {
        indent,
        italic: true,
        spaceBefore: 160,
        spaceAfter: 80,
      });
    case 'character':
      return makeParagraph(shown.toUpperCase(), {
        indent: indent ?? INDENT.character,
        bold: true,
        spaceBefore: gap(200),
        spaceAfter: 0,
        ...dbl,
      });
    case 'parenthetical':
      return makeParagraph(`(${shown})`, {
        indent: indent ?? INDENT.parenthetical,
        spaceBefore: 0,
        spaceAfter: 0,
        ...dbl,
      });
    case 'dialogue':
      return makeParagraph(shown, {
        indent: indent ?? INDENT.dialogue,
        spaceBefore: 0,
        spaceAfter: tv ? 0 : 120,
        ...dbl,
      });
    case 'transition':
      return makeParagraph(shown.toUpperCase(), {
        allCaps: true,
        right: true,
        spaceBefore: gap(180),
        spaceAfter: tv ? 0 : 120,
        ...dbl,
      });
    case 'shot':
      return makeParagraph(shown.toUpperCase(), { bold: true, spaceBefore: 160, spaceAfter: 80 });
    case 'timecode':
      return makeParagraph(shown, { bold: true, spaceBefore: 200, spaceAfter: 40 });
    case 'sfx':
    case 'music':
      return makeParagraph(shown.toUpperCase(), {
        bold: true,
        indent,
        spaceBefore: 160,
        spaceAfter: 60,
      });
    case 'note':
      return makeParagraph(shown, {
        indent,
        italic,
        spaceBefore: 120,
        spaceAfter: 80,
      });
    default:
      return makeParagraph(shown, { indent, italic });
  }
}
/* ----------------------------------------------------- AV two-column table */
const AV_TABLE_W = 10080;
const AV_COL_W = AV_TABLE_W / 2;
function avCell(block, formatId) {
  const inner = block ? makeParagraph(blockText(block, formatId), {
    fontSize: 24,
    spaceBefore: 40,
    spaceAfter: 40,
  }) : makeParagraph('', { spaceBefore: 0, spaceAfter: 0 });
  return `<w:tc>
  <w:tcPr><w:tcW w:w="${AV_COL_W}" w:type="dxa"/><w:tcMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>
  ${inner}
</w:tc>`;
}
function avTable(rows, formatId) {
  const header = `<w:tr>
  <w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>
  ${avCell({ id: 'h1', type: 'video', text: 'VIDEO' }, formatId)}
  ${avCell({ id: 'h2', type: 'audio', text: 'AUDIO' }, formatId)}
</w:tr>`;
  const body = rows
    .map((r) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${avCell(r.video, formatId)}${avCell(r.audio, formatId)}</w:tr>`)
    .join('\n');
  return `<w:tbl>
  <w:tblPr>
  <w:tblW w:w="${AV_TABLE_W}" w:type="dxa"/>
  <w:tblBorders>
    <w:top w:val="single" w:sz="4" w:space="0" w:color="999999"/>
    <w:left w:val="single" w:sz="4" w:space="0" w:color="999999"/>
    <w:bottom w:val="single" w:sz="4" w:space="0" w:color="999999"/>
    <w:right w:val="single" w:sz="4" w:space="0" w:color="999999"/>
    <w:insideH w:val="single" w:sz="4" w:space="0" w:color="BBBBBB"/>
    <w:insideV w:val="single" w:sz="4" w:space="0" w:color="999999"/>
  </w:tblBorders>
  <w:tblLayout w:type="fixed"/>
  </w:tblPr>
  <w:tblGrid><w:gridCol w:w="${AV_COL_W}"/><w:gridCol w:w="${AV_COL_W}"/></w:tblGrid>
  ${header}
  ${body}
</w:tbl>`;
}
function avBodyXml(blocks, formatId) {
  const items = buildAvRows(blocks);
  const out = [];
  let pending = [];
  const flush = () => {
    if (!pending.length)
      return;
    out.push(avTable(pending, formatId));
    pending = [];
  };
  for (const item of items) {
    if (item.kind === 'full') {
      flush();
      const p = blockToParagraph(item.block, formatId);
      if (p)
        out.push(p);
    }
    else {
      pending.push({ video: item.video, audio: item.audio });
    }
  }
  flush();
  return out.join('\n');
}
function buildDocumentXml(script, blocks, formatId) {
  const profile = getScriptFormat(formatId);
  const margins = pageMargins(formatId);
  const titlePara = makeParagraph((script.title || 'Untitled').toUpperCase(), {
    bold: true,
    center: true,
    fontSize: 28,
    spaceBefore: 0,
    spaceAfter: 120,
  });
  const authorPara = script.author
    ? makeParagraph(`${profile.title.credit} ${script.author}`, { center: true, spaceAfter: 480 })
    : '';
  const bodyParas = formatId === 'av'
    ? avBodyXml(blocks, formatId)
    : blocks.map((b) => blockToParagraph(b, formatId)).filter(Boolean).join('\n');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas"
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
  mc:Ignorable="w14 w15 wp14">
<w:body>
<w:sectPr>
  <w:pgSz w:w="12240" w:h="15840"/>
  <w:pgMar w:top="${margins.top}" w:right="${margins.right}" w:bottom="${margins.bottom}" w:left="${margins.left}"
       w:header="720" w:footer="720" w:gutter="0"/>
</w:sectPr>
${titlePara}
${authorPara}
${bodyParas}
</w:body>
</w:document>`;
}
function crc32(buf) {
  let table;
  if (!crc32._table) {
    table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++)
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[i] = c;
    }
    crc32._table = table;
  }
  table = crc32._table;
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function str2bytes(s) {
  const enc = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) {
      enc.push(c);
    }
    else if (c < 0x800) {
      enc.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    }
    else {
      enc.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return new Uint8Array(enc);
}
function u16le(n) {
  return [n & 0xff, (n >> 8) & 0xff];
}
function u32le(n) {
  n = n >>> 0;
  return [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff];
}
function buildZip(entries) {
  const localHeaders = [];
  const centralDirs = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = str2bytes(entry.name);
    const data = entry.data;
    const crc = crc32(data);
    const local = [
      0x50, 0x4b, 0x03, 0x04,
      0x14, 0x00,
      0x00, 0x00,
      0x00, 0x00,
      0x00, 0x00,
      0x00, 0x00,
      ...u32le(crc),
      ...u32le(data.length),
      ...u32le(data.length),
      ...u16le(nameBytes.length),
      0x00, 0x00,
      ...nameBytes,
      ...data,
    ];
    const central = [
      0x50, 0x4b, 0x01, 0x02,
      0x14, 0x00,
      0x14, 0x00,
      0x00, 0x00,
      0x00, 0x00,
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
      0x00, 0x00,
      0x00, 0x00,
      0x00, 0x00,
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
  const all = [...localHeaders.flat(), ...centralDirs.flat(), ...eocd];
  return new Uint8Array(all);
}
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
export function generateDocx(script, blocks, formatId = 'film') {
  const docXml = buildDocumentXml(script, blocks, normalizeScriptFormat(formatId));
  const entries = [
    { name: '[Content_Types].xml', data: str2bytes(CONTENT_TYPES) },
    { name: '_rels/.rels', data: str2bytes(RELS) },
    { name: 'word/document.xml', data: str2bytes(docXml) },
    { name: 'word/_rels/document.xml.rels', data: str2bytes(WORD_RELS) },
  ];
  return buildZip(entries);
}
