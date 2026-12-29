import { isAxiosError } from 'axios';

/** Sunucunun Türkçe hata metnini verir; yoksa bağlantı hatasını ya da `fallback` metnini. */
export function errorMessage(err: unknown, fallback: string): string {
  if (!isAxiosError(err)) return fallback;
  if (!err.response) return 'Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.';
  const detail = (err.response.data as { detail?: unknown } | undefined)?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail.trim();
  if (Array.isArray(detail)) {
    const text = detail.map((x: { msg?: unknown }) => (typeof x?.msg === 'string' ? x.msg : '')).filter(Boolean);
    if (text.length) return text.join(' ');
  }
  return fallback;
}
