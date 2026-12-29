import { useCallback, useEffect, useState } from 'react';
import { offerAPI } from '../services/api';
import { wsClient } from '../services/ws';
import type { Offer } from '../types';

/** İlanın teklifleri; karşı taraf işlem yapınca kendiliğinden yenilenir. */
export function useOffers(listingId: string | undefined, enabled: boolean) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    if (!listingId || !enabled) return;
    try {
      const { data } = await offerAPI.list(listingId);
      setOffers(data);
      setLoaded(true);
    } catch (e) {
      console.error('Fetch offers error:', e);
    }
  }, [listingId, enabled]);

  useEffect(() => {
    setOffers([]);
    setLoaded(false);
    void refresh();
    return wsClient.on((evt) => {
      // 'hello': bağlantı koptuysa arada gelen teklif kaçmış olabilir.
      if (evt.type === 'hello' || (evt.type === 'offer_update' && evt.listingId === listingId)) void refresh();
    });
  }, [listingId, refresh]);

  return { offers, loaded, refresh };
}
