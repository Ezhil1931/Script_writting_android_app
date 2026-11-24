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
${titlePara}
${authorPara}
${bodyParas}
<w:sectPr>
  <w:pgSz w:w="12240" w:h="15840"/>
  <w:pgMar w:top="${margins.top}" w:right="${margins.right}" w:bottom="${margins.bottom}" w:left="${margins.left}"
       w:header="720" w:footer="720" w:gutter="0"/>
</w:sectPr>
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
// Text -> UTF-8 bytes. Uses the engine's native encoder when available (fast,
// no big temporary arrays). The fallback joins surrogate pairs into one
// 4-byte character: encoding each half on its own (as before) turned every
// emoji into invalid UTF-8, and Word then reported the file as corrupt.
function str2bytes(s) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
  const out = new Uint8Array(s.length * 4);
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const lo = s.charCodeAt(i + 1);
      if (lo >= 0xdc00 && lo <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (lo - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) {
      out[n++] = c;
    }
    else if (c < 0x800) {
      out[n++] = 0xc0 | (c >> 6);
      out[n++] = 0x80 | (c & 0x3f);
    }
    else if (c < 0x10000) {
      out[n++] = 0xe0 | (c >> 12);
      out[n++] = 0x80 | ((c >> 6) & 0x3f);
      out[n++] = 0x80 | (c & 0x3f);
    }
    else {
      out[n++] = 0xf0 | (c >> 18);
      out[n++] = 0x80 | ((c >> 12) & 0x3f);
      out[n++] = 0x80 | ((c >> 6) & 0x3f);
      out[n++] = 0x80 | (c & 0x3f);
    }
  }
  return out.subarray(0, n);
}
// Stored (uncompressed) ZIP, written straight into ONE byte buffer. The old
// version spread every file into plain number arrays and copied them several
// times ([...nameBytes, ...data], .flat(), [...all]): a long script's
// document.xml existed ~5 times in memory, which froze or crashed low-end
// phones. The bytes produced are the same.
function buildZip(entries) {
  const parts = entries.map((entry) => {
    const nameBytes = str2bytes(entry.name);
    return { nameBytes, data: entry.data, crc: crc32(entry.data) };
  });
  const LOCAL = 30;
  const CENTRAL = 46;
  const EOCD = 22;
  let total = EOCD;
  for (const p of parts) total += LOCAL + p.nameBytes.length + p.data.length + CENTRAL + p.nameBytes.length;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  let pos = 0;
  const u16 = (n) => {
    view.setUint16(pos, n, true);
    pos += 2;
  };
  const u32 = (n) => {
    view.setUint32(pos, n >>> 0, true);
    pos += 4;
  };
  const bytes = (b) => {
    out.set(b, pos);
    pos += b.length;
  };
  // Local file headers + data.
  for (const p of parts) {
    p.offset = pos;
    u32(0x04034b50);
    u16(0x14); // version needed
    u16(0); // flags
    u16(0); // method: stored
    u16(0); // time
    u16(0); // date
    u32(p.crc);
    u32(p.data.length);
    u32(p.data.length);
    u16(p.nameBytes.length);
    u16(0); // extra length
    bytes(p.nameBytes);
    bytes(p.data);
  }
  // Central directory.
  const centralStart = pos;
  for (const p of parts) {
    u32(0x02014b50);
    u16(0x14); // version made by
    u16(0x14); // version needed
    u16(0); // flags
    u16(0); // method
    u16(0); // time
    u16(0); // date
    u32(p.crc);
    u32(p.data.length);
    u32(p.data.length);
    u16(p.nameBytes.length);
    u16(0); // extra
    u16(0); // comment
    u16(0); // disk
    u16(0); // internal attrs
    u32(0); // external attrs
    u32(p.offset);
    bytes(p.nameBytes);
  }
  const centralSize = pos - centralStart;
  // End of central directory.
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(parts.length);
  u16(parts.length);
  u32(centralSize);
  u32(centralStart);
  u16(0);
  return out;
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
