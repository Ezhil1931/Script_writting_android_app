// Tiny in-memory clipboard for screenplay blocks copied from Past Drafts.
// Plain text is still copied to the system clipboard for other apps; this keeps
// the exact element types (scene heading, character, dialogue, action, etc.) so
// the editor can paste them back with original formatting in one tap.

let currentClip = null;
const listeners = new Set();

function notify() {
  for (const fn of listeners) fn();
}

export function setDraftClip({ label, formatId, blocks }) {
  if (!Array.isArray(blocks) || blocks.length === 0) return;
  const cleanBlocks = blocks
    .filter((b) => b && b.type)
    .map((b) => ({ type: b.type, text: String(b.text || '') }));
  if (cleanBlocks.length === 0) return;
  currentClip = {
    label: String(label || 'Draft').trim() || 'Draft',
    formatId: formatId || 'film',
    blocks: cleanBlocks,
    copiedAt: Date.now(),
  };
  notify();
}

export function getDraftClip() {
  return currentClip;
}

export function clearDraftClip() {
  if (!currentClip) return;
  currentClip = null;
  notify();
}

export function subscribeDraftClip(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
