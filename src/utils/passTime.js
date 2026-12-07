export const MAX_PASS_MS = 24 * 3600 * 1000;
export const MAX_PASS_SECONDS = 24 * 3600;
export const REWARD_MS = 8 * 3600 * 1000;
export const MAX_ADS_PER_CYCLE = 3;
export const COOLDOWN_MS = 3 * 60 * 1000;
export const CLOCK_TOLERANCE_MS = 60 * 1000;

export function remainingMs(expiry, now) {
  if (!Number.isFinite(expiry)) return 0;
  return Math.min(MAX_PASS_MS, Math.max(0, expiry - now));
}

export function remainingSeconds(expiry, now) {
  return Math.ceil(remainingMs(expiry, now) / 1000);
}

export function formatPassTime(seconds) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
}

export function formatPassShort(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export function cooldownRemainingMs(lastAdWatchedAt, now) {
  if (!Number.isFinite(lastAdWatchedAt) || lastAdWatchedAt <= 0) return 0;
  return Math.max(0, COOLDOWN_MS - (now - lastAdWatchedAt));
}
