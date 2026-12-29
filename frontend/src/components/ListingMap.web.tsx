import React, { useEffect, useRef, useState } from 'react';
import type { ListingMapProps } from './listingMapTypes';

export function ListingMap({ areas, focus, onSelect }: ListingMapProps) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  useEffect(() => {
    const listener = (event: MessageEvent) => {
      if (event.source !== ref.current?.contentWindow || event.origin !== window.location.origin) return;
      if (event.data?.type === 'ready') setReady(true);
      if (event.data?.type === 'select') onSelectRef.current({ city: event.data.city, district: event.data.district });
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, []);

  useEffect(() => {
    if (ready) ref.current?.contentWindow?.postMessage({ type: 'areas', areas, focus }, window.location.origin);
  }, [ready, areas, focus]);

  return (
    <iframe
      ref={ref}
      src="/harita/index.html"
      title="İlan haritası"
      style={{ flex: 1, width: '100%', height: '100%', border: 0, display: 'block' }}
    />
  );
}
