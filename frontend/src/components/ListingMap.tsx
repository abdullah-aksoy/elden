import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { getBackendBaseUrl } from '../lib/backendUrl';
import { colors } from '../theme';
import type { ListingMapProps } from './listingMapTypes';

/** Site ile aynı harita sayfası; telefonda WebView içinde açılır. */
export function ListingMap({ areas, focus, onSelect }: ListingMapProps) {
  const ref = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const base = getBackendBaseUrl();

  const push = useCallback(() => {
    ref.current?.injectJavaScript(`window.setAreas(${JSON.stringify({ areas, focus })}); true;`);
  }, [areas, focus]);
  useEffect(() => {
    if (ready) push();
  }, [ready, push]);

  return (
    <WebView
      ref={ref}
      style={styles.map}
      source={{ uri: `${base}/harita/index.html` }}
      onMessage={({ nativeEvent }) => {
        const message = JSON.parse(nativeEvent.data);
        if (message.type === 'ready') setReady(true);
        if (message.type === 'select') onSelect({ city: message.city, district: message.district });
      }}
      onLoadStart={() => setReady(false)}
      onShouldStartLoadWithRequest={({ url }) => {
        if (url.startsWith(`${base}/harita/`)) return true;
        void Linking.openURL(url);
        return false;
      }}
      setSupportMultipleWindows={false}
      renderError={() => (
        <View style={styles.error}>
          <Text style={styles.errorText}>Harita yüklenemedi. İnternetinizi kontrol edin.</Text>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, backgroundColor: '#e4eaee' },
  error: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.page },
  errorText: { color: colors.text, fontSize: 15 },
});
