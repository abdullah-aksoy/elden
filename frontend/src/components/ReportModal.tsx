import React, { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, Text, TextInput, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { reportAPI } from '../services/api';
import { errorMessage } from '../lib/errors';
import { colors } from '../theme';

const REASONS = ['Yanıltıcı bilgi', 'Uygunsuz içerik', 'Dolandırıcılık', 'Yasaklı ürün', 'Diğer'];

/** Android uyarı penceresi en çok üç düğme gösterdiği için nedenler ayrı pencerede. */
export function ReportModal({
  listingId,
  visible,
  onClose,
}: {
  listingId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await reportAPI.create({ listingId, reason, description: description.trim() || undefined });
      onClose();
      setReason('');
      setDescription('');
      Alert.alert('Teşekkürler', 'Şikâyetiniz alındı, incelenecek.');
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'Şikâyet gönderilemedi.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <Text style={styles.title}>İlanı şikâyet et</Text>
          {REASONS.map((r) => (
            <TouchableOpacity
              key={r}
              style={styles.reason}
              onPress={() => setReason(r)}
              accessibilityRole="radio"
              accessibilityState={{ checked: reason === r }}
            >
              <Ionicons
                name={reason === r ? 'radio-button-on' : 'radio-button-off'}
                size={20}
                color={reason === r ? colors.brand : colors.muted}
              />
              <Text style={styles.reasonText}>{r}</Text>
            </TouchableOpacity>
          ))}
          <TextInput
            style={styles.input}
            placeholder="Açıklama (isteğe bağlı)"
            placeholderTextColor={colors.muted}
            value={description}
            onChangeText={setDescription}
            maxLength={2000}
            multiline
          />
          <TouchableOpacity
            style={[styles.submit, (!reason || busy) && styles.disabled]}
            onPress={() => void submit()}
            disabled={!reason || busy}
          >
            {busy ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.submitText}>Gönder</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancel} onPress={onClose}>
            <Text style={styles.cancelText}>İptal</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.45)' },
  card: { width: '100%', maxWidth: 420, padding: 20, borderRadius: 16, backgroundColor: colors.surface },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink, marginBottom: 8 },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  reasonText: { fontSize: 15, color: colors.ink },
  input: {
    minHeight: 72,
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.field,
    fontSize: 15,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  submit: { height: 48, marginTop: 14, borderRadius: 12, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  submitText: { fontSize: 16, fontWeight: '600', color: colors.surface },
  disabled: { opacity: 0.5 },
  cancel: { height: 44, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: 15, fontWeight: '600', color: colors.text },
});
