import { useCallback, useEffect, useRef, useState } from 'react';
import { listingAPI } from '../services/api';
import { Listing } from '../types';
import { useRequireLogin } from './useRequireLogin';

export type ListingFilters = Record<string, string | number>;

/** İlan listesini sayfa sayfa yükler; listenin sonuna gelince `loadMore` devamını getirir. */
export function useListings(filters: ListingFilters, pageSize: number) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const requireLogin = useRequireLogin();
  const key = JSON.stringify({ ...filters, limit: pageSize });
  /** `run`: eski süzgecin geç gelen yanıtını atmak için. */
  const state = useRef({ run: 0, skip: 0, hasMore: false, busy: false });

  const load = useCallback(
    async (more: boolean) => {
      const s = state.current;
      if (more && (s.busy || !s.hasMore)) return;
      const run = more ? s.run : ++s.run;
      const skip = more ? s.skip : 0;
      s.busy = true;
      if (more) setLoadingMore(true);
      try {
        const params = JSON.parse(key) as ListingFilters & { limit: number };
        const { data } = await listingAPI.getAll({ ...params, skip });
        if (run !== s.run) return;
        const page = data as Listing[];
        s.skip = skip + page.length;
        s.hasMore = page.length >= params.limit;
        // Arada yeni ilan eklendiyse sayfalar kayar; aynı ilan iki kez görünmesin.
        setListings((prev) =>
          more ? [...prev, ...page.filter((x) => !prev.some((p) => p.id === x.id))] : page,
        );
        setFailed(false);
      } catch (error) {
        console.error('Fetch listings error:', error);
        if (run === s.run && !more) setFailed(true);
      } finally {
        if (run === s.run) {
          s.busy = false;
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [key],
  );

  useEffect(() => {
    setLoading(true);
    void load(false);
  }, [load]);

  /** Sayfaya dönüldüğünde yeniler; aşağı kaydırılmış uzun listeyi başa sarmaz. */
  const refreshOnFocus = useCallback(() => {
    const s = state.current;
    if (!s.busy && s.skip > 0 && s.skip <= pageSize) void load(false);
  }, [load, pageSize]);

  const toggleFavorite = useCallback(
    async (listing: Listing) => {
      if (!requireLogin()) return;
      const { id, isFavorited } = listing;
      try {
        await (isFavorited ? listingAPI.removeFavorite(id) : listingAPI.addFavorite(id));
        setListings((prev) =>
          prev.map((x) =>
            x.id === id
              ? { ...x, isFavorited: !isFavorited, favoriteCount: x.favoriteCount + (isFavorited ? -1 : 1) }
              : x,
          ),
        );
      } catch (error) {
        console.error('Favorite error:', error);
      }
    },
    [requireLogin],
  );

  return {
    listings,
    loading,
    loadingMore,
    failed,
    refresh: useCallback(() => load(false), [load]),
    refreshOnFocus,
    loadMore: useCallback(() => void load(true), [load]),
    toggleFavorite,
  };
}
