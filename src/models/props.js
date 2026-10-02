// Prop status — the single source of truth for the three values a prop can
// have. Everything else (lists, sheets, badges) reads its labels from here so
// a new value only has to be added in one place.
export const PROP_STATUSES = ['ready', 'not_ready', 'not_available'];

export const PROP_STATUS_LABELS = {
  ready: 'Ready',
  not_ready: 'Not Ready',
  not_available: 'Not Available',
};

export const DEFAULT_PROP_STATUS = 'not_ready';

// Anything unknown or missing (e.g. legacy 'needed' rows) reads as Not Ready.
export function normalizePropStatus(status) {
  return PROP_STATUSES.includes(status) ? status : DEFAULT_PROP_STATUS;
}

export function propStatusLabel(status) {
  return PROP_STATUS_LABELS[normalizePropStatus(status)];
}

// Ready -> Not Ready -> Not Available -> Ready
export function nextPropStatus(status) {
  const i = PROP_STATUSES.indexOf(normalizePropStatus(status));
  return PROP_STATUSES[(i + 1) % PROP_STATUSES.length];
}