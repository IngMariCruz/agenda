import { Platform } from 'react-native';

/**
 * Identidad visual THEMIS (paleta «Wealth»): fondo lavanda, violeta como acento
 * principal y verde azulado, magenta y naranja como acentos de categoría.
 */
export const accents = {
  violet: '#6331A7',
  teal: '#157C8A',
  magenta: '#C14687',
  orange: '#ED8152',
  lila: '#CFB2D6',
  navy: '#4B3079',
  sage: '#469BA4',
  sun: '#F4B642',
};

export const colors = {
  brand: accents.violet,
  brandDark: accents.navy,
  brandLight: '#EDE3F7',
  brandHover: '#7240B8',
  background: '#F3E6F3',
  card: '#FDF8FD',
  ribbonBg: '#FDF8FD',
  ribbonTabsBg: '#F3E6F3',
  paneBg: '#F3E6F3',
  paneBg2: '#FDF8FD',
  border: '#E6DAE6',
  borderStrong: '#CBBACB',
  text: '#322748',
  textMuted: '#665E77',
  textSubtle: '#938AA3',
  hover: '#F1E6F4',
  selected: '#E6DAF0',
  page: '#FFFDFF',
  danger: '#D23F5B',
  focus: accents.violet,
  navBg: '#FDF8FD',
  navHover: '#F1E6F4',
  navText: '#322748',
  navIcon: '#665E77',
  shadow: accents.violet,
};

const web = Platform.OS === 'web';

/** Texto de la interfaz: Plus Jakarta Sans. */
export const font = web ? '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' : undefined;
/** Títulos: Playfair Display. */
export const headingFont = web ? '"Playfair Display", Georgia, "Times New Roman", serif' : undefined;
/** Números, fechas y horas: DM Mono. */
export const monoFont = web ? '"DM Mono", ui-monospace, "Cascadia Mono", Consolas, monospace' : undefined;

/** Fuente por defecto del contenido de las páginas. */
export const pageFont = '"Plus Jakarta Sans", system-ui, "Segoe UI", Arial, sans-serif';

export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 };

/** Sombra suave violeta de las tarjetas. */
export const cardShadow = {
  shadowColor: accents.violet,
  shadowOpacity: 0.08,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
};

/** Colores pastel para los separadores. */
export const sectionPalette: { name: string; color: string }[] = [
  { name: 'Lila', color: '#CFB2D6' },
  { name: 'Rosa', color: '#F2BFDC' },
  { name: 'Menta', color: '#A9D9DE' },
  { name: 'Durazno', color: '#F6C3A8' },
  { name: 'Violeta', color: '#C9B3EC' },
  { name: 'Verde azulado', color: '#8CC7CF' },
  { name: 'Magenta', color: '#E3A5C6' },
  { name: 'Naranja', color: '#F3A882' },
  { name: 'Sol', color: '#F6D58E' },
  { name: 'Salvia', color: '#B9DDC3' },
  { name: 'Cielo', color: '#BDD0F0' },
  { name: 'Niebla', color: '#DDD3E2' },
];

export const notebookPalette = [
  accents.violet,
  accents.teal,
  accents.magenta,
  accents.orange,
  accents.navy,
  accents.sage,
  '#8E5BC8',
  '#D66BA0',
  '#D99A2B',
  '#2F8F6F',
];

export const textColors = ['#322748', '#665E77', accents.violet, accents.navy, accents.teal, accents.magenta, accents.orange, '#D23F5B', '#2F8F6F', '#000000'];
export const highlightColors = ['#F6D58E', '#B9DDC3', '#A9D9DE', '#F2BFDC', '#F6C3A8', '#C9B3EC', '#BDD0F0', '#FFF2A8', 'transparent'];
export const penColors = ['#322748', accents.violet, accents.teal, accents.magenta, accents.orange, '#2F8F6F', '#938AA3', '#FFFFFF'];
export const highlighterColors = ['#FFE27A', '#9EE6C8', '#9FD8F0', '#F7A8D0', '#FFC48A'];

/** Fondo suave derivado de un color. */
export function tint(hex: string, alpha = 0.18) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
