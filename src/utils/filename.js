export function sanitizeFilename(name) {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return 'Untitled';
  return cleaned.length > 60 ? cleaned.slice(0, 60) : cleaned;
}

export function buildExportFilename(title, extension) {
  return `${sanitizeFilename(title)}.${extension}`;
}