import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Video, ResizeMode } from 'expo-av';
import { storyAPI } from '../../src/services/api';
import { colors } from '../../src/theme';

type Story = { id: string; listingId: string; videoUrl: string; listingTitle?: string | null };

export default function StoryViewerScreen() {
  const router = useRouter();
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(idParam) ? idParam[0] : idParam;
  const [loading, setLoading] = useState(true);
  const [story, setStory] = useState<Story | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await storyAPI.getAll();
        const s = (Array.isArray(data) ? data : []).find((x) => x.id === id);
        if (!cancelled) setStory(s ? { id: s.id, listingId: s.listingId, videoUrl: s.videoUrl, listingTitle: s.listingTitle } : null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'));

  if (loading) {
    return (
      <SafeAreaView style={styles.center} edges={['top', 'left', 'right']}>
        <ActivityIndicator size="large" color={colors.brand} />
      </SafeAreaView>
    );
  }

  if (!story) {
    return (
      <SafeAreaView style={styles.center} edges={['top', 'left', 'right']}>
        <Text style={styles.error}>Hikâye bulunamadı.</Text>
        <TouchableOpacity style={styles.close} onPress={close}>
          <Text style={styles.closeText}>Kapat</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.top}>
        <Text style={styles.topTitle} numberOfLines={1}>
          {story.listingTitle || 'Hikâye'}
        </Text>
        <TouchableOpacity onPress={() => router.replace(`/listing/${story.listingId}`)} hitSlop={12}>
          <Text style={styles.closeText}>İlana git</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={close} hitSlop={12}>
          <Text style={styles.closeText}>Kapat</Text>
        </TouchableOpacity>
      </View>
      <Video
        source={{ uri: story.videoUrl }}
        style={styles.video}
        resizeMode={ResizeMode.COVER}
        shouldPlay
        isLooping
        useNativeControls={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  error: { color: colors.surface, fontSize: 14, marginBottom: 12 },
  top: { paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20 },
  topTitle: { color: colors.surface, fontSize: 14, fontWeight: '700', flex: 1, marginRight: 10 },
  close: { marginTop: 10 },
  closeText: { color: colors.surface, fontSize: 14, fontWeight: '700' },
  video: { flex: 1 },
});

