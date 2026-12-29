import React, { useEffect, useRef } from 'react';

type Props = { url: string; onResult: (ok: boolean) => void };

/** WebView tarayıcıda çalışmaz; ödeme iframe'de açılır, sonuç sayfası mesajla haber verir. */
export function PaymentFrame({ url, onResult }: Props) {
  const onResultRef = useRef(onResult);
  useEffect(() => {
    onResultRef.current = onResult;
  });
  useEffect(() => {
    const listener = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== 'elden-payment') return;
      onResultRef.current(event.data.ok === true);
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, []);
  return <iframe src={url} title="PayTR ödeme" style={{ width: '100%', height: '100%', border: 0 }} />;
}
