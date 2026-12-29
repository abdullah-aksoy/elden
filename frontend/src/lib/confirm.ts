import { Alert } from 'react-native';

/** Onay sorusu; web'de aynı pencereyi alertPolyfill.web.ts çizer. */
export function confirmAction(
  title: string,
  message: string,
  action: { text: string; destructive?: boolean; onPress: () => void },
) {
  Alert.alert(title, message, [
    { text: 'İptal', style: 'cancel' },
    { text: action.text, style: action.destructive ? 'destructive' : 'default', onPress: action.onPress },
  ]);
}
