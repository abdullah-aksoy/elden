import DISTRICTS from '../data/districts.json';

/**
 * 81 il ve 973 ilçe uygulamanın içinde durur; ilan vermek başka bir sitenin çalışmasına bağlı değildir.
 * Kaynak: turkey-neighbourhoods 4.0.3 (MIT, github.com/muratgozel/turkey-neighbourhoods).
 */
const DATA: Record<string, string[]> = DISTRICTS;

export const PROVINCES = Object.keys(DATA);

export const districtsOf = (province: string): string[] => DATA[province] ?? [];
