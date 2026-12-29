import React from 'react';
import { Image, View } from 'react-native';

type Props = {
  /** Simgenin kenar uzunluğu; yazı buna göre ölçeklenir. */
  size?: number;
  /** Renkli zemin üzerinde beyaz yazı. */
  light?: boolean;
};

/** Elden simgesi ve yazısı. */
export function Logo({ size = 36, light }: Props) {
  const height = size * 0.62;
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.26 }}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Elden"
    >
      <Image
        source={
          light ? require('../../assets/images/splash-icon.png') : require('../../assets/images/logo-mark.png')
        }
        style={{ width: size, height: size }}
      />
      <Image
        source={
          light ? require('../../assets/images/wordmark-white.png') : require('../../assets/images/wordmark.png')
        }
        style={{ height, width: height * (502 / 152) }}
        resizeMode="contain"
      />
    </View>
  );
}
