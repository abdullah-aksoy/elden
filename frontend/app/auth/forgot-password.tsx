import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { isAxiosError } from 'axios';
import { useIsDesktop } from '../../src/lib/responsive';
import { Ionicons } from '@expo/vector-icons';
import { authAPI } from '../../src/services/api';
import { colors } from '../../src/theme';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const onChangeEmail = useCallback((t: string) => {
    setEmail(t);
    setErrorText(null);
  }, []);

  const submit = async () => {
    setErrorText(null);
    setDone(false);
    const e = email.trim().toLowerCase();
    if (!e) {
      setErrorText('E-posta zorunlu.');
      return;
    }
    setLoading(true);
    try {
      await authAPI.forgotPassword(e);
      setDone(true);
    } catch (err) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : null;
      setErrorText(typeof detail === 'string' ? detail : 'İstek başarısız. Tekrar deneyin.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={[styles.scrollContent, isDesktop && styles.scrollContentDesktop]} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()} hitSlop={12}>
            <Ionicons name="arrow-back" size={24} color={colors.ink} />
          </TouchableOpacity>
          <Text style={styles.title}>Şifremi unuttum</Text>
        </View>

        <Text style={styles.subtitle}>
          E-posta adresinizi girin. Hesap varsa şifre sıfırlama linki göndereceğiz.
        </Text>

        <View style={styles.inputContainer}>
          <Ionicons name="mail-outline" size={20} color={colors.text} style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder="E-posta"
            placeholderTextColor={colors.muted}
            value={email}
            onChangeText={onChangeEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            maxLength={254}
          />
        </View>

        {done ? <Text style={styles.successText}>Eğer hesap varsa, link gönderildi.</Text> : null}
        {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}

        <TouchableOpacity style={[styles.button, loading && styles.buttonDisabled]} onPress={submit} disabled={loading}>
          {loading ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.buttonText}>Link gönder</Text>}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  scrollContentDesktop: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    justifyContent: 'center',
    paddingTop: 24,
  },
  scrollContent: { flexGrow: 1, padding: 24, paddingTop: 60 },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.field,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  title: { fontSize: 22, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: 14, color: colors.text, marginBottom: 18, lineHeight: 20 },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.field,
    borderRadius: 12,
    marginBottom: 12,
    paddingHorizontal: 16,
    height: 56,
  },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 16, color: colors.ink },
  button: {
    backgroundColor: colors.brand,
    borderRadius: 12,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: colors.surface, fontSize: 16, fontWeight: '600' },
  errorText: { color: colors.danger, fontSize: 14, marginTop: 6, textAlign: 'center' },
  successText: { color: colors.success, fontSize: 14, marginTop: 6, textAlign: 'center' },
});

