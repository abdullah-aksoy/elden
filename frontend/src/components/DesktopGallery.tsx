import React, { useEffect } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

type Props = {
  images: string[];
  index: number;
  onIndexChange: (index: number) => void;
};

function Arrows({ images, index, onIndexChange }: Props) {
  if (images.length < 2) return null;
  const go = (step: number) => onIndexChange((index + step + images.length) % images.length);
  return (
    <>
      <TouchableOpacity style={[styles.arrow, { left: 16 }]} onPress={() => go(-1)} accessibilityLabel="Önceki fotoğraf">
        <Ionicons name="chevron-back" size={24} color={colors.ink} />
      </TouchableOpacity>
      <TouchableOpacity style={[styles.arrow, { right: 16 }]} onPress={() => go(1)} accessibilityLabel="Sonraki fotoğraf">
        <Ionicons name="chevron-forward" size={24} color={colors.ink} />
      </TouchableOpacity>
    </>
  );
}

/** İlan sayfasının masaüstü galerisi: büyük fotoğraf, oklar ve küçük resimler. */
export function DesktopGallery({ onOpen, children, ...nav }: React.PropsWithChildren<Props & { onOpen: () => void }>) {
  const { images, index, onIndexChange } = nav;
  return (
    <View>
      <View style={styles.main}>
        {images.length > 0 ? (
          <Pressable style={styles.fill} onPress={onOpen} accessibilityLabel="Fotoğrafı büyüt">
            <Image source={{ uri: images[index] }} style={styles.fill} resizeMode="contain" />
          </Pressable>
        ) : (
          <Ionicons name="image-outline" size={64} color={colors.faint} />
        )}
        <Arrows {...nav} />
        {children}
      </View>
      {images.length > 1 ? (
        <View style={styles.thumbs}>
          {images.map((uri, i) => (
            <TouchableOpacity
              key={`${i}:${uri}`}
              onPress={() => onIndexChange(i)}
              style={[styles.thumb, i === index && styles.thumbActive]}
              accessibilityLabel={`${i + 1}. fotoğraf`}
            >
              <Image source={{ uri }} style={styles.fill} resizeMode="cover" />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Tam ekran fotoğraf; ok tuşları ve Esc ile de gezilir. */
export function DesktopImageViewer({ visible, onClose, ...nav }: Props & { visible: boolean; onClose: () => void }) {
  const { images, index, onIndexChange } = nav;

  useEffect(() => {
    if (!visible || images.length < 2) return;
    const onKey = (e: KeyboardEvent) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (step) onIndexChange((index + step + images.length) % images.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, images.length, index, onIndexChange]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.viewer}>
        <Pressable style={[styles.fill, styles.noOutline]} onPress={onClose}>
          <Image source={{ uri: images[index] }} style={styles.fill} resizeMode="contain" />
        </Pressable>
        <Arrows {...nav} />
        <TouchableOpacity style={styles.close} onPress={onClose} accessibilityLabel="Kapat">
          <Ionicons name="close" size={26} color={colors.ink} />
        </TouchableOpacity>
        <Text style={styles.counter}>
          {index + 1} / {images.length}
        </Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  // Pencere açılınca odak buraya düşer; fotoğrafın çevresinde çerçeve çizilmesin.
  noOutline: { outlineStyle: 'none' } as object,
  main: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#ececee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  thumb: {
    width: 76,
    height: 76,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbActive: { borderColor: colors.brand },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', padding: 40 },
  close: {
    position: 'absolute',
    top: 20,
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counter: { position: 'absolute', bottom: 12, alignSelf: 'center', color: colors.surface, fontSize: 14 },
});
