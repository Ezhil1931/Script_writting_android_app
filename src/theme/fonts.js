// Bundled screenplay font (SIL OFL licensed):
// Courier Prime — the standard screenplay typeface, Courier-compatible.
// Loaded with expo-font so it works on Android + iOS without relying on
// device-installed fonts, and embedded into the PDF export.
export const FONT_REGULAR = 'CourierPrime';
export const FONT_BOLD = 'CourierPrime-Bold';
export const FONT_ITALIC = 'CourierPrime-Italic';
export const FONT_BOLD_ITALIC = 'CourierPrime-BoldItalic';

export const courierFonts = {
  [FONT_REGULAR]: require('../../assets/fonts/CourierPrime-Regular.ttf'),
  [FONT_BOLD]: require('../../assets/fonts/CourierPrime-Bold.ttf'),
  [FONT_ITALIC]: require('../../assets/fonts/CourierPrime-Italic.ttf'),
  [FONT_BOLD_ITALIC]: require('../../assets/fonts/CourierPrime-BoldItalic.ttf'),
};

// Map a numeric CSS weight to the bundled Courier Prime family name.
export function courierFamilyForWeight(weight) {
  return Number(weight) >= 600 ? FONT_BOLD : FONT_REGULAR;
}

// Map an italic flag + weight to the matching family.
export function courierFamilyForStyle({ weight = 400, italic = false }) {
  if (Number(weight) >= 600) return italic ? FONT_BOLD_ITALIC : FONT_BOLD;
  return italic ? FONT_ITALIC : FONT_REGULAR;
}