import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** value: sunucuda saklanan ad; label: dar yerlerde gösterilen kısa ad. */
export const CATEGORIES: { value: string; label: string; icon: IconName }[] = [
  { value: 'Elektronik', label: 'Elektronik', icon: 'laptop' },
  { value: 'Ev & Yaşam', label: 'Ev & Yaşam', icon: 'home' },
  { value: 'Moda & Aksesuar', label: 'Moda', icon: 'shirt' },
  { value: 'Araç & Yedek Parça', label: 'Araç', icon: 'car' },
  { value: 'Hobi & Oyun', label: 'Hobi', icon: 'game-controller' },
  { value: 'Spor & Outdoor', label: 'Spor', icon: 'bicycle' },
  { value: 'Kitap & Müzik', label: 'Kitap & Müzik', icon: 'book' },
  { value: 'Bebek & Çocuk', label: 'Bebek & Çocuk', icon: 'happy' },
  { value: 'Diğer', label: 'Diğer', icon: 'ellipsis-horizontal' },
];

export const CONDITIONS = ['yeni', 'az kullanılmış', 'kullanılmış', 'tamir edilmiş', 'tamir gerekli'];

export const SORTS = [
  { id: 'new', name: 'En yeni' },
  { id: 'price_asc', name: 'Fiyat artan' },
  { id: 'price_desc', name: 'Fiyat azalan' },
] as const;
export type SortId = (typeof SORTS)[number]['id'];

export const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
