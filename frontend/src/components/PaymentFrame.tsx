import React from 'react';
import { WebView } from 'react-native-webview';

type Props = { url: string; onResult: (ok: boolean) => void };

/** PayTR ödeme sayfası; sonuç sayfasına geçişi adresten anlar. */
export function PaymentFrame({ url, onResult }: Props) {
  return (
    <WebView
      source={{ uri: url }}
      onNavigationStateChange={({ url: current }) => {
        if (current?.includes('/payment/success')) onResult(true);
        else if (current?.includes('/payment/fail')) onResult(false);
      }}
    />
  );
}
