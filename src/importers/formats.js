// Registry of screenplay file formats the app can import.
// Detection is extension-first (the most reliable signal across pickers),
// with MIME used as a secondary hint when a name has no usable extension.

export const IMPORT_FORMATS = {
  PDF: 'pdf',
  FDX: 'fdx',
  FOUNTAIN: 'fountain',
};

export const IMPORT_FORMAT_LIST = [
  {
    id: IMPORT_FORMATS.PDF,
    title: 'PDF',
    extensions: ['pdf'],
    mimeTypes: ['application/pdf', 'application/x-pdf', 'text/pdf'],
  },
  {
    id: IMPORT_FORMATS.FDX,
    title: 'FDX',
    extensions: ['fdx'],
    mimeTypes: [
      'application/xml',
      'text/xml',
      'application/x-fdx',
      'application/final-draft',
      'text/fdx',
    ],
  },
  {
    id: IMPORT_FORMATS.FOUNTAIN,
    title: 'Fountain',
    extensions: ['fountain', 'txt', 'fountain.txt'],
    mimeTypes: [
      'text/x-fountain',
      'application/fountain',
      'text/plain',
      'text/markdown',
      'text/x-markdown',
    ],
  },
];

const EXT_TO_FORMAT = new Map();
IMPORT_FORMAT_LIST.forEach((f) => {
  f.extensions.forEach((ext) => EXT_TO_FORMAT.set(ext, f.id));
});

const MIME_TO_FORMAT = new Map();
IMPORT_FORMAT_LIST.forEach((f) => {
  f.mimeTypes.forEach((mime) => MIME_TO_FORMAT.set(mime.toLowerCase(), f.id));
});

// The list of MIME types shown in the system document picker.
export const PICKER_MIME_TYPES = IMPORT_FORMAT_LIST.flatMap((f) => f.mimeTypes);

// Resolve the import format from a picked document. Falls back to the file
// name extension, then the reported MIME type. Returns null for unsupported
// files so the caller can show a clear "unsupported file type" error.
export function detectImportFormat(name = '', mimeType = '') {
  const base = String(name || '').trim().toLowerCase();
  const cleanMime = String(mimeType || '').split(';')[0].trim().toLowerCase();

  const match = /\/([^/]+)$/.exec(base);
  if (match) {
    const ext = match[1].toLowerCase();
    if (ext === 'txt') {
      // Bare .txt files are common for Fountain screenplays. Only accept
      // plain txt when the picker also suggests a screenplay MIME type, so we
      // do not silently import random text files.
      return MIME_TO_FORMAT.get(cleanMime) === IMPORT_FORMATS.FOUNTAIN
        ? IMPORT_FORMATS.FOUNTAIN
        : null;
    }
    const found = EXT_TO_FORMAT.get(ext);
    if (found) return found;
  }

  return MIME_TO_FORMAT.get(cleanMime) ?? null;
}

// Derive a safe script title from the imported file name.
export function titleFromFilename(name = '') {
  const base = String(name || '').trim();
  const slashSplit = base.split(/[\\/]/).pop() || base;
  const dotless = slashSplit.replace(/\.[^.\/\\]*$/, '');
  return dotless.trim();
}