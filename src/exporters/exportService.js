import { Platform, TurboModuleRegistry } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { sanitizeFilename } from '../utils/filename';
import { exportToPdf } from './pdf';
import { generateFdx } from './fdx';
import { generateFountain } from './fountain';
import { generateTxt } from './txt';
import { generateHtml } from './html';
import { generateDocx } from './docx';
import { generateProject, PROJECT_EXTENSION } from './project';
import { getScript } from '../db/scripts';
import { getLocations } from '../db/locations';
import { getProps } from '../db/props';
import { getCharacters } from '../db/characters';
import { hasCharacterProfiles } from '../format/scriptFormats';
import { getAllSceneMetadataForScript } from '../db/sceneMetadata';

export const EXPORT_FORMATS = {
  PDF: 'pdf',
  FDX: 'fdx',
  FOUNTAIN: 'fountain',
  DOCX: 'docx',
  TXT: 'txt',
  HTML: 'html',
  PROJECT: PROJECT_EXTENSION,
};

export const EXPORT_FORMAT_LIST = [
  {
    id: EXPORT_FORMATS.PDF,
    title: 'PDF',
    extension: '.pdf',
    subtitle: 'Portable Document Format',
    description: 'Professional screenplay PDF with screenplay formatting.',
    compact: false,
  },
  {
    id: EXPORT_FORMATS.FDX,
    title: 'FDX',
    extension: '.fdx',
    subtitle: 'Final Draft XML',
    description: 'XML-based screenplay document format compatible with Final Draft and other screenplay software.',
    compact: false,
  },
  {
    id: EXPORT_FORMATS.PROJECT,
    title: 'KEYSCRIPT',
    extension: '.keyscript',
    subtitle: 'Include script, characters, locations & props',
    description: 'Full project file with the script, characters, locations, props and scene notes. Re-importable in Key Scripts.',
    compact: false,
  },
  {
    id: EXPORT_FORMATS.FOUNTAIN,
    title: 'FOUNTAIN',
    extension: '.fountain',
    subtitle: 'Plain-text screenplay format',
    description: 'Plain-text screenplay markup format.',
    compact: false,
  },
  {
    id: EXPORT_FORMATS.DOCX,
    title: 'DOCX',
    extension: '.docx',
    subtitle: 'Word Document',
    description: 'Microsoft Word format.',
    compact: true,
  },
  {
    id: EXPORT_FORMATS.TXT,
    title: 'TXT',
    extension: '.txt',
    subtitle: 'Plain Text',
    description: 'Simple plain text with screenplay spacing.',
    compact: true,
  },
  {
    id: EXPORT_FORMATS.HTML,
    title: 'HTML',
    extension: '.html',
    subtitle: 'Web Page',
    description: 'Formatted HTML for web browsers.',
    compact: true,
  },
];

const MIME = {
  pdf: 'application/pdf',
  fdx: 'application/xml',
  fountain: 'text/plain',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  html: 'text/html',
  keyscript: 'application/xml',
};

// Write a text file to the app cache and confirm it exists + is readable.
// Returns the File so callers can share it.
function writeTextFile(filename, content) {
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create({ overwrite: true, intermediates: true });
  file.write(content);
  return verifyFile(file);
}

// Put a file the native side already wrote (the printed PDF) into the app
// cache under the export's filename. The copy is done natively, so a long PDF
// never passes through JavaScript.
function copyIntoCache(sourceUri, filename) {
  const source = new File(sourceUri);
  if (!source.exists) throw new Error('PDF generator produced no file.');
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  source.copySync(file);
  try {
    source.delete();
  } catch (_e) {
    // The printer's temporary file; the cache cleans it up anyway.
  }
  return verifyFile(file);
}

// Write a binary file from a raw Uint8Array (e.g. DOCX).
function writeBinaryFileFromBytes(filename, bytes) {
  if (!bytes || bytes.length === 0) throw new Error('Generator produced an empty document.');
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create({ overwrite: true, intermediates: true });
  file.write(bytes);
  return verifyFile(file);
}

// Ensure the file actually exists and has content. (It used to read the whole
// file back as base64 on the JS thread as well, which froze the app for
// seconds on a long PDF; the size check already needs read access.)
function verifyFile(file) {
  if (!file.exists) {
    throw new Error('Export file was not created in app storage.');
  }
  if (!file.size || file.size <= 0) {
    throw new Error('Export file was created but is empty.');
  }
  return file;
}

// --- Android Storage Access Framework (SAF) destination --------------------
// Non-PDF saves use the folder picker. PDFs use the document picker below.

// Ask the user for a destination folder via the native Android picker.
// Returns the selected `content://` directory URI, or `null` when the user
// dismisses the picker (which is a clean cancel, not a failure).
async function pickSafDirectory() {
  const permissions = await StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!permissions?.granted || !permissions.directoryUri) return null;
  return permissions.directoryUri;
}

// SAF document ids end with the provider's display name, URL-encoded.
function safDisplayName(uri) {
  try {
    return decodeURIComponent(String(uri).split('/').pop() || '');
  } catch (_e) {
    return '';
  }
}

// Delete any file already sitting in the target folder under the same name so a
// repeated export overwrites it instead of producing "name (1).ext" duplicates.
// Best effort: if the folder cannot be listed we still try to create the file.
function removeConflictingSafFile(dir, filename) {
  try {
    for (const entry of dir.list()) {
      if (!(entry instanceof File)) continue;
      if (safDisplayName(entry.uri) !== filename) continue;
      try {
        entry.delete();
      } catch (_e) {
        // Leave it alone; the create below will surface any real problem.
      }
    }
  } catch (_e) {
    // Folder not listable - proceed to create.
  }
}

// Extensions Android's document providers can derive from the MIME types this
// app exports. Used by safCreateMimeType below.
const MIME_EXTENSIONS = {
  'application/pdf': 'pdf',
  'application/xml': 'xml',
  'text/plain': 'txt',
  'text/html': 'html',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

// Pick the MIME type used when creating the SAF file. Android providers rebuild
// the saved display name from the MIME type: when the name's extension is not
// the MIME-derived one, the MIME extension is appended, so "My Movie.fdx" (or
// "My Movie.keyscript") saved with application/xml lands as "My Movie.fdx.xml"
// ("My Movie.keyscript.xml"). application/octet-stream is the one MIME type the
// providers treat as "no preferred extension", keeping the display name's own
// extension exactly as given. Formats whose extension already matches their
// MIME type keep the accurate MIME type.
function safCreateMimeType(filename, mimeType) {
  const expected = MIME_EXTENSIONS[mimeType];
  if (!expected) return mimeType;
  const dot = filename.lastIndexOf('.');
  const ext = dot >= 0 ? filename.slice(dot + 1).toLowerCase() : '';
  return ext === expected ? mimeType : 'application/octet-stream';
}

// Copy the generated cache file into the folder the user picked, using
// expo-file-system's Directory/File SAF API so all document providers
// (including Downloads and cloud providers, not only externalstorage) work.
async function saveToSafDirectory(directoryUri, file, filename, mimeType) {
  const dir = new Directory(directoryUri);
  removeConflictingSafFile(dir, filename);
  const targetFile = dir.createFile(filename, safCreateMimeType(filename, mimeType));
  targetFile.write(await file.bytes());
  return targetFile.uri;
}

// Formats with a custom extension that no OS MIME/UTI registry knows about
// (.fdx, .keyscript). Sharing them with a MIME/UTI that implies a different
// extension (application/xml -> .xml) lets the receiving OS or app rename or
// reclassify the file. They are shared as generic binary data instead, so the
// original extension is preserved. Everything else keeps its accurate type.
const GENERIC_SHARE_FORMATS = new Set([EXPORT_FORMATS.FDX, EXPORT_FORMATS.PROJECT]);

// Share a file via the native sheet using its local file:// URI only.
// expo-sharing needs a local file URL here; passing a content:// URI directly
// fails with "Only local file URLs are supported". The file is generated and
// verified in app storage before this runs.
async function shareFile(file, format) {
  const isAvailable = await Sharing.isAvailableAsync();
  if (!isAvailable) {
    throw new Error('Sharing is not available on this device.');
  }
  const uri = file.uri.startsWith('file://') ? file.uri : `file://${file.uri}`;

  // Custom-extension formats use a generic binary mimeType/UTI so the OS keeps
  // the .fdx / .keyscript extension intact. mimeType applies on Android, UTI on
  // iOS (public.data = generic data, which does not force another extension).
  const options = GENERIC_SHARE_FORMATS.has(format)
    ? { mimeType: 'application/octet-stream', UTI: 'public.data', dialogTitle: 'Save or share screenplay' }
    : { mimeType: MIME[format] || 'application/octet-stream', dialogTitle: 'Save or share screenplay' };

  // On Android the share call only finishes when the app the file was sent to
  // hands control back to Key Scripts — which may be much later, or never
  // (the user stays in that app, or Android recreates this screen). Waiting
  // for it kept the "Exporting…" popup on screen after the file was already
  // shared. So: wait only a moment, long enough for an immediate failure to be
  // reported as before, then treat the export as delivered. The share sheet
  // itself is not affected.
  const sharing = Sharing.shareAsync(uri, options);
  sharing.catch(() => {}); // a late error after we moved on has nobody to tell
  await Promise.race([sharing, new Promise((resolve) => setTimeout(resolve, SHARE_SETTLE_MS))]);
}

// How long the export waits for the share sheet before it counts as delivered.
const SHARE_SETTLE_MS = 1500;

// ACTION_CREATE_DOCUMENT gives write access to just the chosen file. We split
// picking the destination URI (saveDocument) from writing the bytes:
// @react-native-documents/picker's combined saveDocuments() runs a
// post-write ContentResolver metadata query inside writeDocuments that on
// some Android devices stalls long after the PDF bytes are already on disk.
// Calling saveDocument first gives an immediate cancel/URI result, and
// writing directly via expo-file-system resolves as soon as the output
// stream closes—giving real confirmation without optimistic timers.
async function writeUriBytes(targetUri, bytes, fallbackWrite) {
  try {
    new File(targetUri).write(bytes);
  } catch (error) {
    // Some SAF providers report isFile === false on a brand-new 0-byte
    // document, causing File.write to call create() (unsupported on SAF).
    if (String(error?.message || '').includes('SAF content://')) {
      return fallbackWrite();
    }
    throw error;
  }
  return null;
}

async function saveAndroidPdf(file, filename) {
  const { saveDocuments, isErrorWithCode, errorCodes } = await import('@react-native-documents/picker');
  const nativePicker = TurboModuleRegistry.get('RNDocumentPicker');

  try {
    if (!nativePicker?.saveDocument) {
      const [saved] = await saveDocuments({
        sourceUris: [file.uri],
        fileName: filename,
        mimeType: MIME.pdf,
      });
      if (saved?.error || !saved?.uri) throw new Error(saved?.error || 'PDF could not be saved.');
      return saved.name || filename;
    }

    const picked = await nativePicker.saveDocument({
      sourceUris: [file.uri],
      fileName: filename,
      mimeType: MIME.pdf,
    });
    const targetUri = picked?.uri;
    if (!targetUri) throw new Error('PDF could not be saved.');

    const bytes = await file.bytes();
    const fallbackResult = await writeUriBytes(targetUri, bytes, async () => {
      const [saved] = await nativePicker.writeDocuments({ uri: targetUri });
      if (saved?.error || !saved?.uri) throw new Error(saved?.error || 'PDF could not be saved.');
      return saved.name || filename;
    });

    return fallbackResult || filename;
  } catch (error) {
    if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) return null;
    throw error;
  }
}

// Returns the filename, or null when the Android save picker is dismissed.
async function deliverFile(file, filename, format, mimeType, mode) {
  if (mode === 'share') {
    await shareFile(file, format);
    return filename;
  }

  if (Platform.OS === 'android') {
    if (format === EXPORT_FORMATS.PDF) return saveAndroidPdf(file, filename);
    const directoryUri = await pickSafDirectory();
    if (!directoryUri) return null;
    await saveToSafDirectory(directoryUri, file, filename, mimeType);
    return filename;
  }

  await shareFile(file, format);
  return filename;
}

// Generate the requested format as a file in app storage, verify it, then save
// it to the destination the user chooses: on Android that is a folder picked
// through SAF, everywhere else the existing native share/save sheet. An
// optional customName overrides the default script-title filename.
//
// mode 'save' (default) keeps the existing save-to-device flow untouched.
// mode 'share' generates the file in cache and opens the native share sheet
// (expo-sharing) so the file can be sent to any installed app.
//
// Returns the saved filename, or `null` when the user cancels the Android
// folder picker (a clean cancel, so callers must not report it as an error).
export async function exportScript(script, blocks, format, customName, mode = 'save', options = null) {
  if (!script) throw new Error('Script not found.');
  if (!blocks || blocks.length === 0) {
    throw new Error('This script has no content to export.');
  }
  const raw = sanitizeFilename(customName ?? script.title);
  const base = raw.replace(/\.(pdf|fdx|fountain|docx|txt|html|keyscript)$/i, '') || 'Untitled';
  const filename = `${base}.${format}`;

  let file;
  if (format === EXPORT_FORMATS.PDF) {
    const { uri } = await exportToPdf(script, blocks, options);
    file = copyIntoCache(uri, filename);
  } else if (format === EXPORT_FORMATS.FDX) {
    file = writeTextFile(filename, generateFdx(script, blocks, script.format));
  } else if (format === EXPORT_FORMATS.FOUNTAIN) {
    file = writeTextFile(filename, generateFountain(script, blocks, script.format));
  } else if (format === EXPORT_FORMATS.TXT) {
    file = writeTextFile(filename, generateTxt(script, blocks, script.format));
  } else if (format === EXPORT_FORMATS.HTML) {
    file = writeTextFile(filename, generateHtml(script, blocks, script.format));
  } else if (format === EXPORT_FORMATS.DOCX) {
    // DOCX returns a Uint8Array (binary ZIP)
    const bytes = generateDocx(script, blocks, script.format);
    file = writeBinaryFileFromBytes(filename, bytes);
  } else {
    throw new Error('Unsupported export format.');
  }

  const mimeType = MIME[format] || 'application/octet-stream';
  return deliverFile(file, filename, format, mimeType, mode);
}

// Export the whole project (screenplay + characters, locations, props and
// per-scene metadata) as a single .keyscript file. `db` is the SQLite context;
// `blocks` is the current editor snapshot (falls back to the stored script).
export async function exportProject(db, scriptId, blocks, customName, mode = 'save') {
  const script = await getScript(db, scriptId);
  if (!script) throw new Error('Script not found.');

  const content = blocks && blocks.length ? blocks : script.content;

  const [locations, props, characters] = await Promise.all([
    getLocations(db, scriptId),
    getProps(db, scriptId),
    hasCharacterProfiles(script.format) ? getCharacters(db, scriptId) : Promise.resolve([]),
  ]);

  const metadata = await getAllSceneMetadataForScript(db, scriptId);
  const scenes = Object.keys(metadata).map((sceneId) => ({
    sceneId,
    locationId: metadata[sceneId].locationId,
    propIds: metadata[sceneId].propIds,
    notes: metadata[sceneId].notes,
  }));

  const xml = generateProject({ script, blocks: content, characters, locations, props, scenes });

  const raw = sanitizeFilename(customName ?? script.title);
  const base = raw.replace(/\.keyscript$/i, '') || 'Untitled';
  const filename = `${base}.${PROJECT_EXTENSION}`;
  const file = writeTextFile(filename, xml);
  return deliverFile(file, filename, PROJECT_EXTENSION, MIME[PROJECT_EXTENSION], mode);
}
