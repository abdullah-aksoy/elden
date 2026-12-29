import type { MapArea } from '../types';

export type MapSelection = { city: string; district: string | null };

export type ListingMapProps = {
  areas: MapArea[];
  /** Süzgeçte seçili il; harita ona yaklaşır. */
  focus: string | null;
  onSelect: (area: MapSelection) => void;
};
