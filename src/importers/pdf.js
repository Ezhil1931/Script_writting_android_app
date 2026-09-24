import { inflate } from 'pako';

// PDF → lines of { text, x, top, pageHeight }.
//
// Pure-JS extraction so importing works in Expo Go without a native module.
// Parses the PDF object structure, decodes content streams (Flate/ASCIIHex/
// ASCII85), walks the text-showing operators with matrix tracking, decodes
// glyphs through each font's ToUnicode CMap (or WinAnsi fallback), and groups
// the extracted items into visual lines with their horizontal + vertical
// coordinates — everything the intent-based classifier needs.

const WHITESPACE = new Set([' ', '\t', '\r', '\n', '\u000c', '\u0000']);

function isDelimiter(ch) {
  return (
    ch === '(' ||
    ch === ')' ||
    ch === '<' ||
    ch === '>' ||
    ch === '[' ||
    ch === ']' ||
    ch === '{' ||
    ch === '}' ||
    ch === '/' ||
    ch === '%'
  );
}

function latin1(bytes, start = 0, end = bytes.length) {
  let out = '';
  for (let i = start; i < end; i += 1) out += String.fromCharCode(bytes[i]);
  return out;
}

// Values stored by unmark() are plain arrays, while freshly parsed values use
// the { __array } marker. Normalize both — plus the awkward one-element case.
function asArray(value) {
  if (value && value.__array) return value.__array;
  if (Array.isArray(value)) return value;
  if (value == null) return [];
  return [value];
}

function eq(bytes, pos, keyword) {
  if (pos + keyword.length > bytes.length) return false;
  for (let i = 0; i < keyword.length; i += 1) {
    if (bytes[pos + i] !== keyword.charCodeAt(i)) return false;
  }
  return true;
}

class Tokenizer {
  constructor(bytes) {
    this.bytes = bytes;
    this.pos = 0;
  }

  skipWsAndComments() {
    const b = this.bytes;
    while (this.pos < b.length) {
      const c = b[this.pos];
      if (WHITESPACE.has(String.fromCharCode(c))) {
        this.pos += 1;
      } else if (c === 0x25) {
        // '%' comment until end of line.
        while (this.pos < b.length && b[this.pos] !== 0x0a && b[this.pos] !== 0x0d) this.pos += 1;
      } else {
        break;
      }
    }
  }

  readName() {
    // Assumes current char is '/'.
    const b = this.bytes;
    this.pos += 1;
    let out = '';
    while (this.pos < b.length) {
      const c = b[this.pos];
      const ch = String.fromCharCode(c);
      if (WHITESPACE.has(ch) || isDelimiter(ch)) break;
      if (c === 0x23) {
        // '#' hex escape
        const hex = String.fromCharCode(b[this.pos + 1], b[this.pos + 2]);
        out += String.fromCharCode(parseInt(hex, 16));
        this.pos += 3;
        continue;
      }
      out += ch;
      this.pos += 1;
    }
    return out;
  }

  readLiteralString() {
    // Assumes current char is '('.
    const b = this.bytes;
    this.pos += 1;
    let out = '';
    let depth = 1;
    while (this.pos < b.length && depth > 0) {
      const c = b[this.pos];
      if (c === 0x5c) {
        // backslash escape
        const next = b[this.pos + 1];
        if (next === 0x6e) out += '\n';
        else if (next === 0x72) out += '\r';
        else if (next === 0x74) out += '\t';
        else if (next === 0x62) out += '\b';
        else if (next === 0x66) out += '\f';
        else if (next === 0x28) out += '(';
        else if (next === 0x29) out += ')';
        else if (next === 0x5c) out += '\\';
        else if (next >= 0x30 && next <= 0x37) {
          let octal = next - 0x30;
          let k = 1;
          while (k < 3 && this.pos + 1 + k < b.length && b[this.pos + 1 + k] >= 0x30 && b[this.pos + 1 + k] <= 0x37) {
            octal = octal * 8 + (b[this.pos + 1 + k] - 0x30);
            k += 1;
          }
          this.pos += k;
          out += String.fromCharCode(octal & 0xff);
          continue;
        } else if (next === 0x0d || next === 0x0a) {
          // line continuation — skip
        } else {
          out += String.fromCharCode(next);
        }
        this.pos += 2;
        continue;
      }
      if (c === 0x28) depth += 1;
      if (c === 0x29) {
        depth -= 1;
        if (depth === 0) {
          this.pos += 1;
          break;
        }
      }
      out += String.fromCharCode(c);
      this.pos += 1;
    }
    return out;
  }

  readHexString() {
    // Assumes current char is '<' and next is not '<'.
    const b = this.bytes;
    this.pos += 1;
    let hex = '';
    while (this.pos < b.length) {
      const c = String.fromCharCode(b[this.pos]);
      if (c === '>') {
        this.pos += 1;
        break;
      }
      if (!WHITESPACE.has(c)) hex += c;
      this.pos += 1;
    }
    if (hex.length % 2 !== 0) hex += '0';
    const out = [];
    for (let i = 0; i < hex.length; i += 2) {
      out.push(parseInt(hex.substr(i, 2), 16));
    }
    return out;
  }

  readNumber() {
    const b = this.bytes;
    let start = this.pos;
    let foundDigit = false;
    while (this.pos < b.length) {
      const c = String.fromCharCode(b[this.pos]);
      if ((c >= '0' && c <= '9') || c === '.' || c === '-' || c === '+') {
        if (c >= '0' && c <= '9') foundDigit = true;
        this.pos += 1;
      } else {
        break;
      }
    }
    const raw = latin1(b, start, this.pos);
    if (!foundDigit) return null;
    const val = parseFloat(raw);
    return Number.isFinite(val) ? val : null;
  }

  readToken() {
    this.skipWsAndComments();
    if (this.pos >= this.bytes.length) return null;
    const b = this.bytes;
    const c = b[this.pos];

    if (c === 0x2f) return { type: 'name', value: this.readName() };
    if (c === 0x28) return { type: 'string', value: this.readLiteralString() };
    if (c === 0x5b) {
      this.pos += 1;
      return { type: 'op', value: '[' };
    }
    if (c === 0x5d) {
      this.pos += 1;
      return { type: 'op', value: ']' };
    }
    if (c === 0x3c) {
      if (b[this.pos + 1] === 0x3c) {
        this.pos += 2;
        return { type: 'op', value: '<<' };
      }
      return { type: 'string', value: this.readHexString() };
    }
    if (c === 0x3e) {
      if (b[this.pos + 1] === 0x3e) {
        this.pos += 2;
        return { type: 'op', value: '>>' };
      }
      this.pos += 1;
      return { type: 'op', value: '>' };
    }
    if (c >= 0x30 && c <= 0x39) {
      const num = this.readNumber();
      if (num === null) return { type: 'op', value: '' };
      // Indirect reference? "N G R"
      const save = this.pos;
      this.skipWsAndComments();
      const b2 = b;
      if (this.pos < b2.length && b2[this.pos] >= 0x30 && b2[this.pos] <= 0x39) {
        const genStart = this.pos;
        while (this.pos < b2.length) {
          const cc = String.fromCharCode(b2[this.pos]);
          if (cc >= '0' && cc <= '9') this.pos += 1;
          else break;
        }
        const gen = parseInt(latin1(b2, genStart, this.pos), 10);
        this.skipWsAndComments();
        if (this.pos < b2.length && String.fromCharCode(b2[this.pos]) === 'R') {
          this.pos += 1;
          return { type: 'ref', value: { num, gen } };
        }
        this.pos = save;
        return { type: 'number', value: num };
      }
      this.pos = save;
      return { type: 'number', value: num };
    }
    if (c === 0x2e) {
      const num = this.readNumber();
      return { type: 'number', value: num };
    }
    if (c === 0x2d || c === 0x2b) {
      const save = this.pos;
      const num = this.readNumber();
      if (num !== null && num !== undefined) return { type: 'number', value: num };
      this.pos = save;
    }

    // Bare keyword/operator — read until whitespace or delimiter.
    let start = this.pos;
    while (this.pos < b.length) {
      const cc = String.fromCharCode(b[this.pos]);
      if (WHITESPACE.has(cc) || isDelimiter(cc)) break;
      this.pos += 1;
    }
    // Never hand back a token without advancing (guards against malformed
    // input where only a delimiter remains at this position).
    if (this.pos === start) this.pos += 1;
    return { type: 'op', value: latin1(b, start, this.pos) };
  }
}

class PdfDoc {
  constructor(bytes) {
    this.bytes = bytes;
    this.objects = new Map();
  }

  parse() {
    const b = this.bytes;
    let pos = 0;
    while (pos < b.length) {
      const headerRe = this.findObjIndex(pos);
      if (headerRe == null) break;
      const num = headerRe.num;
      const gen = headerRe.gen;
      pos = headerRe.start;

      this.pos = pos;
      const tok = new Tokenizer(b);
      tok.pos = pos;
      // Expect "N G obj"
      const nTok = this.readObjHeader(tok, num, gen);
      if (!nTok) break;

      const value = this.tryReadDict(tok);
      let stream = null;
      if (value && value.__isDict) {
        // Check for "stream"
        const save = tok.pos;
        tok.skipWsAndComments();
        if (eq(b, tok.pos, 'stream')) {
          let sp = tok.pos + 6;
          if (b[sp] === 0x0d && b[sp + 1] === 0x0a) sp += 2;
          else if (b[sp] === 0x0a) sp += 1;
          // Find endstream boundary.
          let end = sp;
          while (end + 10 <= b.length) {
            if (eq(b, end, 'endstream')) break;
            end += 1;
          }
          if (end + 10 <= b.length) {
            stream = this.decodeStream(b.slice(sp, end), value);
            tok.pos = end;
          } else {
            tok.pos = save;
          }
        } else {
          tok.pos = save;
        }
      }

      const entry = { num, gen, value: this.unmark(value), stream };
      this.objects.set(`${num}:${gen}`, entry);
      if (tok.pos <= headerRe.start) break;
      pos = tok.pos;
    }

    const catalog = this.findCatalog();
    if (!catalog) throw new Error('This PDF does not contain a page catalogue.');
    const pages = this.collectPages(catalog);
    if (pages.length === 0) throw new Error('This PDF has no pages.');
    return { pages, doc: this };
  }

  findObjIndex(from) {
    const b = this.bytes;
    for (let i = from; i < b.length; i++) {
      // seek "N G obj"
      let j = i;
      while (j < b.length && (b[j] >= 0x30 && b[j] <= 0x39)) j++;
      if (j === i) continue;
      const numStr = latin1(b, i, j);
      let k = j;
      while (k < b.length && (b[k] === 0x20 || b[k] === 0x09 || b[k] === 0x0d || b[k] === 0x0a)) k++;
      if (k < b.length && (b[k] >= 0x30 && b[k] <= 0x39)) {
        let l = k;
        while (l < b.length && (b[l] >= 0x30 && b[l] <= 0x39)) l++;
        const genStr = latin1(b, k, l);
        let m = l;
        while (m < b.length && (b[m] === 0x20 || b[m] === 0x09 || b[m] === 0x0d || b[m] === 0x0a)) m++;
        if (eq(b, m, 'obj')) {
          return { start: i, num: parseInt(numStr, 10), gen: parseInt(genStr, 10), objPos: m + 3 };
        }
      }
      i = Math.max(i, j - 1);
    }
    return null;
  }

  readObjHeader(tok, _num, _gen) {
    tok.skipWsAndComments();
    const n1 = tok.readToken();
    if (!n1 || n1.type !== 'number') return null;
    const n2 = tok.readToken();
    if (!n2 || n2.type !== 'number') return null;
    const key = tok.readToken();
    if (!key || key.type !== 'op' || key.value !== 'obj') return null;
    return true;
  }

  tryReadDict(tok) {
    const t = tok.readToken();
    if (t && t.type === 'op' && t.value === '<<') {
      return this.readDict(tok);
    }
    // Rewind not needed; caller derives stream absence from __isDict missing.
    return { __raw: t };
  }

  readDict(tok) {
    const dict = { __isDict: true };
    let done = false;
    while (!done) {
      const keyTok = tok.readToken();
      if (!keyTok) break;
      if (keyTok.type === 'op' && keyTok.value === '>>') {
        done = true;
        break;
      }
      if (keyTok.type !== 'name') {
        // Tolerate stray tokens inside dicts.
        continue;
      }
      const value = this.readValue(tok);
      dict[keyTok.value] = value;
    }
    return dict;
  }

  readValue(tok) {
    const t = tok.readToken();
    if (!t) return null;
    switch (t.type) {
      case 'ref':
        return { __ref: t.value };
      case 'string':
        return { __string: t.value };
      case 'number':
        return t.value;
      case 'name':
        return { __name: t.value };
      case 'op':
        if (t.value === '[') {
          const arr = [];
          let closed = false;
          while (!closed) {
            const inner = tok.readToken();
            if (!inner) break;
            if (inner.type === 'op' && inner.value === ']') {
              closed = true;
            } else {
              tok.pos = this.rewindForValue(inner, tok.pos);
              const v = this.peekValue(inner);
              if (v) arr.push(v);
            }
          }
          return { __array: arr };
        }
        if (t.value === '<<') {
          return this.readDict(tok);
        }
        if (t.value === 'true') return true;
        if (t.value === 'false') return false;
        if (t.value === 'null') return null;
        return { __name: t.value };
      default:
        return null;
    }
  }

  rewindForValue(_inner, pos) {
    return pos;
  }

  peekValue(token) {
    if (!token) return null;
    if (token.type === 'ref') return { __ref: token.value };
    if (token.type === 'string') return { __string: token.value };
    if (token.type === 'number') return token.value;
    if (token.type === 'name') return { __name: token.value };
    if (token.type === 'op' && token.value === 'true') return true;
    if (token.type === 'op' && token.value === 'false') return false;
    if (token.type === 'op' && token.value === 'null') return null;
    return null;
  }

  unmark(value) {
    if (value == null) return value;
    if (value.__isDict) {
      const out = {};
      for (const k of Object.keys(value)) {
        if (k === '__isDict') continue;
        out[k] = this.unmark(value[k]);
      }
      return out;
    }
    if (value.__array) return value.__array.map((v) => this.unmark(v));
    if (value.__ref) return { __ref: value.__ref };
    if (value.__string) return { __string: value.__string };
    if (value.__name) return { __name: value.__name };
    return value;
  }

  decodeStream(raw, value) {
    const filters = this.filtersOf(value);
    let data = raw;
    for (const filter of filters) {
      if (filter === 'FlateDecode' || filter === 'Fl') {
        data = inflateToBytes(data);
      } else if (filter === 'ASCIIHexDecode' || filter === 'AHx') {
        data = asciiHexDecode(data);
      } else if (filter === 'ASCII85Decode' || filter === 'A85') {
        data = ascii85Decode(data);
      } else {
        // Unknown filter — return as-is so callers can skip gracefully.
        return data;
      }
    }
    return data;
  }

  filtersOf(value) {
    const f = value ? value['Filter'] ?? value['F'] : null;
    if (f == null) return [];
    if (f.__name) return [f.__name];
    if (typeof f === 'string') return [f];
    return asArray(f)
      .map((x) => (x && x.__name ? x.__name : String(x ?? '')).trim())
      .filter(Boolean);
  }

  resolve(value) {
    if (value && value.__ref) {
      const entry = this.objects.get(`${value.__ref.num}:${value.__ref.gen}`);
      return entry ? entry.value : null;
    }
    return value;
  }

  getStreamObj(value) {
    if (value && value.__ref) {
      const entry = this.objects.get(`${value.__ref.num}:${value.__ref.gen}`);
      return entry ? entry.stream : null;
    }
    return null;
  }

  findCatalog() {
    for (const entry of this.objects.values()) {
      const v = entry.value;
      if (v && v['Type'] && v['Type'].__name === 'Catalog') return v;
    }
    return null;
  }

  collectPages(catalog) {
    const rootPages = this.resolve(catalog['Pages']);
    const pages = [];
    const walk = (node) => {
      const dict = this.resolve(node);
      if (!dict) return;
      const type = dict['Type'] ? dict['Type'].__name : null;
      if (type === 'Page') {
        pages.push(this.pageData(dict));
        return;
      }
      const kidsArr = asArray(this.resolve(dict['Kids']));
      kidsArr.forEach((kid) => walk(kid));
    };
    walk(rootPages);
    return pages;
  }

  inherit(dict, key, parentKey) {
    let cur = dict;
    while (cur) {
      if (cur[key] != null) return cur[key];
      cur = this.resolve(cur['Parent']);
    }
    return parentKey ? this.resolve(parentKey) : null;
  }

  pageData(dict) {
    const media = asArray(this.resolve(dict['MediaBox'] || this.inherit(dict, 'MediaBox')));
    let w = 612;
    let h = 792;
    if (media.length >= 4) {
      w = media[2] - media[0];
      h = media[3] - media[1];
    }
    // Walk parents to find Contents / Resources if not on the page itself.
    let cur = dict;
    let contents = null;
    let resources = null;
    while (cur) {
      if (contents == null) contents = cur['Contents'];
      if (resources == null) resources = cur['Resources'];
      if (contents != null && resources != null) break;
      cur = this.resolve(cur['Parent']);
    }
    const streamBytes = [];
    const contentsArr = asArray(contents);
    for (const c of contentsArr) {
      const raw = this.getStreamObj(c);
      if (raw) streamBytes.push(raw);
    }
    return {
      width: Math.max(1, w),
      height: Math.max(1, h),
      resources,
      streamBytes,
    };
  }
}

function inflateToBytes(raw) {
  try {
    const out = inflate(new Uint8Array(raw), {});
    return out;
  } catch (_e) {
    return raw;
  }
}

function asciiHexDecode(raw) {
  let hex = '';
  for (let i = 0; i < raw.length; i += 1) {
    const c = String.fromCharCode(raw[i]);
    if (c === '>') break;
    if (WHITESPACE.has(c)) continue;
    hex += c;
  }
  if (hex.length % 2 !== 0) hex += '0';
  const out = [];
  for (let i = 0; i < hex.length; i += 2) {
    out.push(parseInt(hex.substr(i, 2), 16));
  }
  return new Uint8Array(out);
}

function ascii85Decode(raw) {
  const out = [];
  let group = [];
  let ended = false;
  const flush = () => {
    if (group.length === 0) return;
    let n = 0;
    while (group.length < 5) group.push(84);
    n = ((group[0] * 85 + group[1]) * 85 + group[2]) * 85 + group[3];
    n = n * 85 + group[4];
    out.push((n >> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff);
    group = [];
  };
  for (let i = 0; i < raw.length && !ended; i += 1) {
    const c = String.fromCharCode(raw[i]);
    if (WHITESPACE.has(c)) continue;
    if (c === '~') {
      ended = true;
      break;
    }
    if (c === 'z' && group.length === 0) {
      out.push(0, 0, 0, 0);
      continue;
    }
    const val = c.charCodeAt(0) - 33;
    if (val >= 0 && val < 85) {
      group.push(val);
      if (group.length === 5) flush();
    }
  }
  // Handle remainder: 1..4 chars before '~'.
  if (group.length > 0 && !ended) {
    while (group.length < 5) group.push(84);
    flush();
  }
  return new Uint8Array(out);
}

// ---- ToUnicode CMap -------------------------------------------------------

// Structured parser: reads bfchar/bfrange entries *inside* their begin/end
// blocks so a U+XXXX run can never be mistaken for a code↔char mapping.
function parseCmap(text) {
  const map = {};

  const addRange = (lo, hi, dstInt) => {
    for (let code = lo; code <= hi && code - lo < 0x4000; code += 1) {
      map[code] = String.fromCodePoint(dstInt + (code - lo));
    }
  };

  const hexNum = (raw) => {
    const clean = String(raw || '').replace(/[^\dA-Fa-f]/g, '');
    return clean ? parseInt(clean, 16) : null;
  };

  // "<0041>" → 0x41 (string form usable for Unicode).
  const strOf = (raw) => {
    const clean = String(raw || '').replace(/[^\dA-Fa-f]/g, '');
    if (!clean) return '';
    const halves = clean.match(/.{1,4}/g) || [];
    let out = '';
    for (const part of halves) {
      try {
        out += String.fromCodePoint(parseInt(part, 16));
      } catch (_e) {
        out += String.fromCharCode(parseInt(part, 16));
      }
    }
    return out;
  };

  // Normalize into a stream of significant tokens per line.
  const tokens = [];
  for (let line of text.split(/\r?\n/)) {
    line = line.replace(/%.*$/, '').trim();
    if (!line) continue;
    let buf = '';
    const pushBuf = () => {
      if (buf) {
        tokens.push(buf);
        buf = '';
      }
    };
    for (const ch of line) {
      if (ch === '<' || ch === '>') {
        pushBuf();
        continue;
      }
      if (/\s/.test(ch)) {
        pushBuf();
        continue;
      }
      buf += ch;
    }
    pushBuf();
  }

  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (t === 'beginbfchar') {
      i += 1;
      while (i + 1 < tokens.length && tokens[i] !== 'endbfchar') {
        const lo = hexNum(tokens[i]);
        const dst = strOf(tokens[i + 1]);
        if (lo != null) map[lo] = dst || '\ufffd';
        i += 2;
      }
      i += 1;
      continue;
    }
    if (t === 'beginbfrange') {
      i += 1;
      while (i < tokens.length && tokens[i] !== 'endbfrange') {
        if (tokens[i] === '[') {
          // array form: skip balanced [...] consumed inline below
          i += 1;
          continue;
        }
        const lo = hexNum(tokens[i]);
        const hi = hexNum(tokens[i + 1]);
        if (lo != null && hi != null) {
          if (tokens[i + 2] === '[') {
            let j = i + 3;
            while (j < tokens.length && tokens[j] !== ']') {
              const dst = strOf(tokens[j]);
              if (dst) map[lo + (j - (i + 3))] = dst;
              j += 1;
            }
            i = Math.min(j + 1, tokens.length);
          } else {
            const dst = hexNum(tokens[i + 2]);
            if (dst != null && hi >= lo) addRange(lo, hi, dst);
            i += 3;
          }
        } else {
          i += 1;
        }
      }
      i += 1;
      continue;
    }
    // Bare single mapping (some producers omit the beginbfchar wrapper).
    if (i + 1 < tokens.length && /^[0-9A-Fa-f]+$/.test(t) && /^[0-9A-Fa-f]+$/.test(tokens[i + 1])) {
      const lo = hexNum(t);
      const dst = strOf(tokens[i + 1]);
      if (lo != null && dst) map[lo] = dst;
      i += 2;
      continue;
    }
    i += 1;
  }
  return map;
}

// ---- Font handling --------------------------------------------------------

const WIN_ANSI_HIGH = {
  0x80: '\u20ac', 0x82: '\u201a', 0x83: '\u0192', 0x84: '\u201e', 0x85: '\u2026',
  0x86: '\u2020', 0x87: '\u2021', 0x88: '\u02c6', 0x89: '\u2030', 0x8a: '\u0160',
  0x8b: '\u2039', 0x8c: '\u0152', 0x8e: '\u017d', 0x91: '\u2018', 0x92: '\u2019',
  0x93: '\u201c', 0x94: '\u201d', 0x95: '\u2022', 0x96: '\u2013', 0x97: '\u2014',
  0x98: '\u02dc', 0x99: '\u2122', 0x9a: '\u0161', 0x9b: '\u203a', 0x9c: '\u0153',
  0x9e: '\u017e', 0x9f: '\u0178',
};
// 0x20..0x7E map to themselves; 0xA0..0xFF map to U+00A0..U+00FF.
function winAnsiChar(code) {
  if (code === 0x20) return ' ';
  if (code >= 0x21 && code <= 0x7e) return String.fromCharCode(code);
  if (code >= 0xa0 && code <= 0xff) return String.fromCharCode(code);
  if (WIN_ANSI_HIGH[code]) return WIN_ANSI_HIGH[code];
  return null;
}

function loadFontCmap(doc, fontObj) {
  const cmap = {};
  if (fontObj) {
    const toUnicode = doc.getStreamObj(fontObj['ToUnicode']);
    if (toUnicode) {
      try {
        const txt = latin1(toUnicode);
        Object.assign(cmap, parseCmap(txt));
      } catch (_e) {
        // ignore broken cmaps
      }
    }
  }
  return cmap;
}

function decodeFontString(codes, fontObj, cmap, subtype) {
  const isType0 = subtype === 'Type0';
  let out = '';
  if (isType0) {
    for (let i = 0; i + 1 < codes.length; i += 2) {
      const code = codes[i] * 256 + codes[i + 1];
      const mapped = cmap[code];
      if (mapped != null) out += mapped;
      else {
        const ch = winAnsiChar(code & 0xff);
        out += ch == null ? '\ufffd' : ch;
      }
    }
    return out;
  }
  for (const code of codes) {
    const mapped = cmap[code];
    if (mapped != null) {
      out += mapped;
    } else if (fontObj && fontObj['Encoding'] === null && false) {
      out += '\ufffd';
    } else {
      const ch = winAnsiChar(code);
      out += ch == null ? '\ufffd' : ch;
    }
  }
  return out;
}

// ---- Content stream text extraction --------------------------------------

function matMul(a, b) {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function extractTextFromContent(doc, page, contentBytes) {
  const items = [];
  let tm = [1, 0, 0, 1, 0, 0];
  let currentFont = null;
  let currentSize = 12;
  let leading = 16;
  let fontName = null;
  const fonts = page.fonts || {};

  const parse = new Tokenizer(new Uint8Array(contentBytes));
  const stack = [];

  const show = (codes) => {
    if (!currentFont) return;
    const text = decodeFontString(codes, currentFont.obj, currentFont.cmap, currentFont.subtype);
    if (!text) return;
    items.push({
      text,
      x: tm[4],
      y: tm[5],
      size: currentSize,
    });
    // Approximate advance for x-position tracking of subsequent strings.
    let advance = 0;
    let hasLower = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch < '\ufffd' && /[a-z]/.test(ch)) hasLower = true;
      advance += currentFont.advance || currentSize * 0.55;
    }
    if (hasLower || /[\sA-Za-z.,;:!?'"-]/.test(text)) {
      tm[4] += advance;
    }
  };

  const applyTd = (tx, ty) => {
    tm = matMul([1, 0, 0, 1, tx, -ty], tm);
  };

  let tok;
  while ((tok = parse.readToken()) !== null) {
    if (tok.type === 'name' || tok.type === 'number' || tok.type === 'string' || tok.type === 'ref') {
      stack.push(tok);
      continue;
    }
    if (tok.type === 'op') {
      const op = tok.value;
      if (op === '[') {
        stack.push({ type: 'arrayStart' });
        continue;
      }
      if (op === ']') {
        const arr = [];
        while (stack.length && stack[stack.length - 1].type !== 'arrayStart') {
          const item = stack.pop();
          if (item.type === 'string') arr.unshift({ kind: 'str', value: item.value, hex: !!item.hex });
          else if (item.type === 'number') arr.unshift({ kind: 'num', value: item.value });
        }
        stack.pop();
        stack.push({ type: 'array', items: arr });
        continue;
      }
      // Operators
      if (op === 'BT') {
        tm = [1, 0, 0, 1, 0, 0];
        stack.length = 0;
        continue;
      }
      if (op === 'ET') {
        stack.length = 0;
        continue;
      }
      if (op === 'q' || op === 'Q') continue;
      if (op === 'Tf') {
        const sizeTok = stack.pop();
        const nameTok = stack.pop();
        const size = Number(sizeTok && sizeTok.type === 'number' ? sizeTok.value : 0);
        let name = nameTok && nameTok.type === 'string'
          ? String(nameTok.value)
          : nameTok && nameTok.type === 'name'
            ? String(nameTok.value)
            : nameTok && nameTok.type === 'op' && nameTok.value !== 'obj'
              ? nameTok.value
              : null;
        if (name) fontName = name;
        else if (nameTok && nameTok.type === 'op') fontName = nameTok.value;
        currentFont = fonts[fontName] || null;
        if (size > 0) currentSize = size;
        continue;
      }
      if (op === 'TL') {
        const v = stack.pop();
        if (v && v.type === 'number') leading = v.value;
        continue;
      }
      if (op === 'Tc' || op === 'Tw' || op === 'Tz' || op === 'Ts' || op === 'Tr') {
        stack.pop();
        continue;
      }
      if (op === 'Td' || op === 'TD') {
        const ty = stack.pop();
        const tx = stack.pop();
        const dx = Number(tx && tx.type === 'number' ? tx.value : 0);
        const dy = Number(ty && ty.type === 'number' ? ty.value : 0);
        applyTd(dx, dy);
        if (op === 'TD' && dy !== 0) leading = -dy;
        continue;
      }
      if (op === 'Tm') {
        const vals = [];
        for (let i = 0; i < 6; i += 1) {
          const v = stack.pop();
          vals.unshift(Number(v && v.type === 'number' ? v.value : 0));
        }
        tm = [vals[0], vals[1], vals[2], vals[3], vals[4], vals[5]];
        continue;
      }
      if (op === 'T*') {
        applyTd(0, leading);
        continue;
      }
      if (op === 'Tj') {
        const s = stack.pop();
        if (s && s.type === 'string') show(s.value);
        continue;
      }
      if (op === "'") {
        const s = stack.pop();
        if (s && s.type === 'string') show(s.value);
        applyTd(0, leading);
        continue;
      }
      if (op === '"') {
        // aw ac string
        const s = stack.pop();
        stack.pop();
        stack.pop();
        if (s && s.type === 'string') show(s.value);
        applyTd(0, leading);
        continue;
      }
      if (op === 'TJ') {
        const s = stack.pop();
        if (s && s.type === 'array') {
          let xShift = 0;
          for (const el of s.items) {
            if (el.kind === 'str') {
              if (xShift) {
                tm[4] -= (xShift * currentSize) / 1000;
                xShift = 0;
              }
              show(el.value);
            } else if (el.kind === 'num') {
              xShift += el.value;
            }
          }
          if (xShift) tm[4] -= (xShift * currentSize) / 1000;
        }
        continue;
      }
      if (op === 'BI') {
        // Skip inline image data up to EI.
        let guard = 0;
        while (guard < 6 && tok != null) {
          tok = parse.readToken();
          if (tok && tok.type === 'op' && (tok.value === 'ID' || tok.value === 'EI')) guard += 1;
        }
        continue;
      }
      // Unknown op — clear stack args that are obviously operands.
      stack.length = 0;
    }
  }

  return items;
}

// ---- Public API -----------------------------------------------------------

export function extractPdfLines(bytes) {
  if (!bytes || bytes.length === 0) {
    throw new Error('The selected file is empty.');
  }
  // Check for a PDF magic header.
  const head = latin1(bytes, 0, Math.min(bytes.length, 16));
  if (!/%PDF-/.test(head)) {
    throw new Error('This file is not a valid PDF.');
  }

  const { pages, doc } = new PdfDoc(bytes).parse();
  const allLines = [];

  pages.forEach((page, pageIndex) => {
    const resources = doc.resolve(page.resources) || {};
    const fonts = {};
    const fontDict = resources['Font'] ? doc.resolve(resources['Font']) : null;
    if (fontDict) {
      for (const key of Object.keys(fontDict)) {
        if (fontDict[key] == null) continue;
        const fontEntry = doc.resolve(fontDict[key]);
        if (fontEntry == null) continue;
        const subtype = fontEntry['Subtype']
          ? fontEntry['Subtype'].__name || String(fontEntry['Subtype'])
          : null;
        const cmap = loadFontCmap(doc, fontEntry);
        const width = fontEntry['MissingWidth'];
        fonts[key] = {
          obj: fontEntry,
          subtype,
          cmap,
          advance: typeof width === 'number' ? (width * 0.001) : null,
        };
      }
    }
    page.fonts = fonts;

    const items = [];
    for (const stream of page.streamBytes || []) {
      const got = extractTextFromContent(doc, page, stream);
      items.push(...got);
    }

    // Group per page into visual lines.
    const lineMap = new Map();
    for (const item of items) {
      const yKey = Math.round(item.y / 2) * 2;
      if (!lineMap.has(yKey)) lineMap.set(yKey, []);
      lineMap.get(yKey).push(item);
    }
    const keys = [...lineMap.keys()].sort((a, b) => b - a); // top (higher y) first
    for (const key of keys) {
      const arr = lineMap.get(key).sort((a, b) => a.x - b.x);
      const text = arr.map((i) => i.text).join('');
      if (!text.trim()) continue;
      allLines.push({
        text: text.replace(/\s+/g, ' ').trim(),
        x: arr[0].x,
        top: page.height - (arr[0].y + arr[0].size * 0.7),
        pageHeight: page.height,
        pageWidth: page.width,
        fontSize: arr[0].size,
        page: pageIndex,
      });
    }
  });

  if (allLines.length === 0) {
    throw new Error('No readable text was found in this PDF. Scanned PDFs are not supported.');
  }
  return { lines: allLines };
}