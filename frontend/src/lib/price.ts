/** "1.500" ve "1500,50" yazımlarını sayıya çevirir. */
export function parsePrice(raw: string): number | null {
  const n = Number(raw.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return raw.trim() && Number.isFinite(n) && n >= 0 ? n : null;
}

export const formatPrice = (price: number) => `${price.toLocaleString('tr-TR')} ₺`;
