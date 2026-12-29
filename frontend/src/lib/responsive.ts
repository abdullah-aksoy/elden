import { Platform, useWindowDimensions } from 'react-native';

/** Bu genişlikten itibaren tarayıcıda masaüstü düzeni kullanılır. */
const DESKTOP_MIN_WIDTH = 1000;
/** Masaüstünde sayfa içeriğinin en fazla genişliği ve kenar boşluğu. */
export const PAGE_MAX_WIDTH = 1240;
export const PAGE_PADDING = 24;
/** Masaüstünde beyaz kartların durduğu sayfa zemini. */
export const PAGE_BACKGROUND = '#f7f7f8';
/** Bir seferde yüklenen ilan sayısı; masaüstünde sunucunun izin verdiği en fazla sayı. */
export const DESKTOP_LISTING_LIMIT = 50;
export const MOBILE_LISTING_LIMIT = 20;
/** Masaüstünde form sayfalarının genişliği. */
export const FORM_MAX_WIDTH = 760;
/** ScrollView kaydırma çubuğunun kapladığı yer. */
export const SCROLLBAR = 16;
const GRID_GAP = 16;

/** Telefon uygulamasında her zaman false; düzen orada hiç değişmez. */
export function useIsDesktop(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESKTOP_MIN_WIDTH;
}

/** İlan ızgarası. `sidebar`: masaüstünde yan sütunun (boşluğu dahil) genişliği. */
export function useListingGrid(sidebar = 0) {
  const { width } = useWindowDimensions();
  const isDesktop = useIsDesktop();
  if (!isDesktop) {
    const columns = Platform.OS === 'web' && width >= 700 ? 3 : 2;
    return { columns, gap: GRID_GAP, cardWidth: (width - 32 - GRID_GAP * (columns - 1)) / columns };
  }
  const available = Math.min(width - SCROLLBAR, PAGE_MAX_WIDTH) - PAGE_PADDING * 2 - sidebar;
  const columns = Math.max(2, Math.floor((available + GRID_GAP) / (210 + GRID_GAP)));
  return {
    columns,
    gap: GRID_GAP,
    cardWidth: Math.floor((available - GRID_GAP * (columns - 1)) / columns),
  };
}
