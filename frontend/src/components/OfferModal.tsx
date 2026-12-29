import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { errorMessage } from '../lib/errors';
import { formatPrice, parsePrice } from '../lib/price';
import { colors } from '../theme';

type Props = {
  visible: boolean;
  title: string;
  hint: string;
  suggestions: number[];
  onSubmit: (price: number) => Promise<unknown>;
  onClose: () => void;
};

export function OfferModal({ visible, title, hint, suggestions, onSubmit, onClose }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const price = parsePrice(text);

  useEffect(() => {
    if (!visible) return;
    setText('');
    setError('');
  }, [visible]);

  const submit = async () => {
    if (!price || busy) return;
    setBusy(true);
    setError('');
    try {
      await onSubmit(price);
      onClose();
    } catch (e) {
      setError(errorMessage(e, 'Teklif gönderilemedi.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding" enabled={Platform.OS !== 'web'}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={styles.card} onPress={() => undefined}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.hint}>{hint}</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={text}
                onChangeText={setText}
                onSubmitEditing={() => void submit()}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={colors.faint}
                accessibilityLabel="Teklif tutarı"
                maxLength={14}
                autoFocus
              />
              <Text style={styles.currency}>₺</Text>
            </View>
            <View style={styles.chips}>
              {suggestions.map((value) => (
                <TouchableOpacity key={value} style={styles.chip} onPress={() => setText(value.toLocaleString('tr-TR'))}>
                  <Text style={styles.chipText}>{formatPrice(value)}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {error ? (
              <Text style={styles.error} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <TouchableOpacity
              style={[styles.submit, (!price || busy) && styles.disabled]}
              onPress={() => void submit()}
              disabled={!price || busy}
            >
              {busy ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.submitText}>Teklifi gönder</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancel} onPress={onClose}>
              <Text style={styles.cancelText}>Vazgeç</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.45)' },
  card: { width: '100%', maxWidth: 420, padding: 20, borderRadius: 16, backgroundColor: colors.surface },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  hint: { marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.text },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 60,
    marginTop: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.field,
  },
  // Odak çerçevesini dıştaki kutu çizer; 'outlineStyle' yalnızca tarayıcıda geçerli.
  input: { flex: 1, minWidth: 0, height: 56, fontSize: 26, fontWeight: '700', color: colors.ink, ...({ outlineStyle: 'none' } as object) },
  currency: { marginLeft: 8, fontSize: 24, fontWeight: '700', color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { minHeight: 38, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 19, borderWidth: 1, borderColor: colors.line },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  error: { marginTop: 12, fontSize: 14, color: colors.danger },
  submit: { height: 50, marginTop: 16, borderRadius: 12, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  submitText: { fontSize: 16, fontWeight: '600', color: colors.surface },
  disabled: { opacity: 0.5 },
  cancel: { height: 44, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: 15, fontWeight: '600', color: colors.text },
});
