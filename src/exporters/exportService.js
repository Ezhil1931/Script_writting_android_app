import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { sanitizeFilename } from '../utils/filename';
import { exportToPdf } from './pdf';
import { generateFdx } from './fdx';
import { generateFountain } from './fountain';
import { generateTxt } from './txt';
import { generateHtml } from './html';
import { generateDocx } from './docx';

export const EXPORT_FORMATS = {
  PDF: 'pdf',
  FDX: 'fdx',
  FOUNTAIN: 'fountain',
  DOCX: 'docx',
  TXT: 'txt',
  HTML: 'html',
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
    id: EXPORT_FORMATS.FOUNTAIN,
    title: 'Fountain',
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
};

// Decode a base64 payload into a Uint8Array without relying on device atob.
function base64ToBytes(base64) {
  const clean = String(base64 || '').replace(/\s/g, '');
  if (!clean) throw new Error('PDF generator produced empty data.');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const code = chars.indexOf(clean[i]);
    if (code < 0) continue;
    buffer = (buffer << 6) | code;
    bits += 6;
    if (bits >= 8) {
      bytes.push((buffer >> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

// Write a text file to the app cache and confirm it exists + is readable.
// Returns the File so callers can share it.
function writeTextFile(filename, content) {
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create({ overwrite: true, intermediates: true });
  file.write(content);
  return verifyFile(file);
}

// Write a binary file (PDF) to the app cache from decoded base64 and confirm
// it exists + is readable. Returns the File so callers can share it.
function writeBinaryFile(filename, base64) {
  const bytes = base64ToBytes(base64);
  if (bytes.length === 0) throw new Error('PDF generator produced an empty document.');
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create({ overwrite: true, intermediates: true });
  file.write(bytes);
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

// Ensure the file actually exists, has content, and can be read back.
function verifyFile(file) {
  if (!file.exists) {
    throw new Error('Export file was not created in app storage.');
  }
  if (!file.size || file.size <= 0) {
    throw new Error('Export file was created but is empty.');
  }
  // Read it back to confirm the OS grants the app read access.
  try {
    file.base64Sync();
  } catch (_e) {
    throw new Error('Export file was created but could not be read back.');
  }
  return file;
}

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
  await Sharing.shareAsync(uri, {
    mimeType: MIME[format] || 'application/octet-stream',
    dialogTitle: 'Save or share screenplay',
  });
}

// Generate the requested format as a file in app storage, verify it, then
// only after verification open the native share/save sheet. An optional
// customName overrides the default script-title filename.
export async function exportScript(script, blocks, format, customName) {
  if (!script) throw new Error('Script not found.');
  if (!blocks || blocks.length === 0) {
    throw new Error('This script has no content to export.');
  }
  const raw = sanitizeFilename(customName ?? script.title);
  const base = raw.replace(/\.(pdf|fdx|fountain|docx|txt|html)$/i, '') || 'Untitled';
  const filename = `${base}.${format}`;

  let file;
  if (format === EXPORT_FORMATS.PDF) {
    const { base64 } = await exportToPdf(script, blocks);
    file = writeBinaryFile(filename, base64);
  } else if (format === EXPORT_FORMATS.FDX) {
    file = writeTextFile(filename, generateFdx(script, blocks));
  } else if (format === EXPORT_FORMATS.FOUNTAIN) {
    file = writeTextFile(filename, generateFountain(script, blocks));
  } else if (format === EXPORT_FORMATS.TXT) {
    file = writeTextFile(filename, generateTxt(script, blocks));
  } else if (format === EXPORT_FORMATS.HTML) {
    file = writeTextFile(filename, generateHtml(script, blocks));
  } else if (format === EXPORT_FORMATS.DOCX) {
    // DOCX returns a Uint8Array (binary ZIP)
    const bytes = generateDocx(script, blocks);
    file = writeBinaryFileFromBytes(filename, bytes);
  } else {
    throw new Error('Unsupported export format.');
  }

  await shareFile(file, format);
  return filename;
}