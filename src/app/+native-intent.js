const SHARE_HOST = 'expo-sharing';

export function redirectSystemPath({ path }) {
  try {
    if (path && typeof path === 'string') {
      const url = new URL(path, 'scriptwriter://app');
      if (url.hostname === SHARE_HOST) return '/import-fdx';
    }
    return path || '/';
  } catch (_e) {
    if (typeof path === 'string' && path.includes(SHARE_HOST)) return '/import-fdx';
    return path || '/';
  }
}