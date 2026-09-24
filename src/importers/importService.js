import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { createScript, listActiveScripts, updateScriptBlocks } from '../db/scripts';
import { detectImportFormat, PICKER_MIME_TYPES, titleFromFilename, IMPORT_FORMATS } from './formats';
import { extractPdfLines } from './pdf';
import { classifyPdfLines, extractPdfMeta } from './classify';
import { parseFountain } from './fountain';
import { parseFdx } from './fdx';

// Friendly user-facing messages mapped from the low-level failure, so errors
// never surface as raw stack noise.
function friendly(message) {
  return new Error(String(message || 'Import failed. Please try again.'));
}

// Strip a URI down to a plain path for the File API.
function pathOf(uri) {
  return String(uri || '').replace(/^file:\/\//, '');
}

// Copy the picked file into app-accessible cache so every read path (bytes,
// text, existence checks) works regardless of content:// vs file:// origin.
async function ensureLocalCopy(asset) {
  const uri = asset?.uri;
  if (!uri) throw friendly('The selected file has no readable location.');
  const source = new File(uri);
  if (!source.exists) throw friendly('The selected file could not be accessed.');

  const safeName = pathOf(uri).split(/[\\/]/).pop() || asset?.name || 'import.pdf';
  const dest = new File(Paths.cache, `ks_import_${Date.now()}_${safeName}`);
  if (dest.exists) dest.delete();
  try {
    await source.copy(dest);
  } catch (_e) {
    // Direct read fallback (e.g. SAF streams that cannot be copied).
    if (source.size > 0) return source;
    throw friendly('The selected file could not be read.');
  }
  if (!dest.exists || !dest.size) {
    throw friendly('The selected file could not be read.');
  }
  return dest;
}

async function readTextFile(file) {
  try {
    const text = await file.text();
    return String(text ?? '');
  } catch (_e) {
    throw friendly('The file content could not be read.');
  }
}

async function readBinary(file) {
  try {
    return await file.bytes();
  } catch (_e) {
    throw friendly('The PDF file could not be read.');
  }
}

function parseByFormat(format, content) {
  if (format === IMPORT_FORMATS.PDF) {
    const { lines } = extractPdfLines(content);
    // First page is a title page (title / "Written by" / author) in most
    // screenplay PDFs. Read it as Script Details first, then classify only
    // the remaining screenplay content so metadata never mixes into the
    // screenplay body — scene/script order is preserved.
    const { meta, skip } = extractPdfMeta(lines);
    const contentLines = lines.filter((_, i) => !skip.has(i));
    return { blocks: classifyPdfLines(contentLines), meta };
  }
  if (format === IMPORT_FORMATS.FDX) {
    return parseFdx(content);
  }
  if (format === IMPORT_FORMATS.FOUNTAIN) {
    return parseFountain(content);
  }
  throw friendly('Unsupported file type.');
}

// Pick a screenplay document from the system picker.
export async function pickImportDocument() {
  let result;
  try {
    result = await DocumentPicker.getDocumentAsync({
      type: PICKER_MIME_TYPES,
      multiple: false,
      copyToCacheDirectory: true,
    });
  } catch (_e) {
    throw friendly('The document picker could not be opened.');
  }
  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }
  const asset = result.assets[0];
  const format = detectImportFormat(asset.name, asset.mimeType);
  if (!format) {
    throw friendly(
      `Unsupported file type. Please choose a PDF, FDX (Final Draft), or Fountain (.fountain/.txt) screenplay.`
    );
  }
  return { asset, format };
}

// Build a unique title (never overwrites an existing script).
async function uniqueTitle(db, base) {
  const cleanBase = String(base || 'Imported Script').trim();
  const existing = await listActiveScripts(db);
  const taken = new Set(existing.map((s) => (s.title || '').toLowerCase()));
  if (!taken.has(cleanBase.toLowerCase())) return cleanBase;
  let n = 2;
  while (taken.has(`${cleanBase} (${n})`.toLowerCase())) n += 1;
  return `${cleanBase} (${n})`;
}

// Full import pipeline: pick → copy → read → parse → save. Returns the saved
// script id, or null when the user cancelled the picker.
export async function importScriptFromDocumentPicker(db) {
  const picked = await pickImportDocument();
  if (!picked) return null;

  const { asset, format } = picked;
  const file = await ensureLocalCopy(asset);

  let parsed;
  try {
    parsed = parseByFormat(
      format,
      format === IMPORT_FORMATS.PDF ? await readBinary(file) : await readTextFile(file)
    );
  } catch (e) {
    if (e instanceof Error && /^The /i.test(e.message) && format === IMPORT_FORMATS.PDF) throw e;
    throw friendly(
      format === IMPORT_FORMATS.PDF
        ? (e && e.message) || 'The PDF could not be parsed.'
        : `The ${format.toUpperCase()} file could not be parsed as a screenplay.`
    );
  }

  const blocks = parsed && parsed.blocks;
  const meta = (parsed && parsed.meta) || {};

  if (!Array.isArray(blocks) || blocks.length === 0) {
    throw friendly('No screenplay content was found in the selected file.');
  }

  const prefixTitle = titleFromFilename(asset.name);
  const title = await uniqueTitle(db, meta.title || prefixTitle);

  try {
    const script = await createScript(db, {
      title,
      description: meta.description || '',
      author: meta.author || '',
    });
    await updateScriptBlocks(db, script.id, blocks);
    return script.id;
  } catch (_e) {
    throw friendly('The screenplay could not be saved to storage.');
  }
}