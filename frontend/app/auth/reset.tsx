import React, { useMemo, useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useIsDesktop } from '../../src/lib/responsive';
import { Ionicons } from '@expo/vector-icons';
import { authAPI } from '../../src/services/api';
import { errorMessage } from '../../src/lib/errors';
import { colors } from '../../src/theme';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = useMemo(() => {
    const t = params.token;
    return Array.isArray(t) ? t[0] : t;
  }, [params.token]);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async () => {
    setErrorText(null);
    setDone(false);
    if (!token) {
      setErrorText('Bağlantı eksik. E-postadaki bağlantıyı yeniden açın.');
      return;
    }
    if (!password || password.length < 6) {
      setErrorText('Şifre en az 6 karakter olmalı.');
      return;
    }
    if (password !== confirm) {
      setErrorText('Şifreler eşleşmiyor.');
      return;
    }
    setLoading(true);
    try {
      await authAPI.resetPassword(token, password);
      setDone(true);
      setTimeout(() => router.replace('/auth/login'), 700);
    } catch (e) {
      setErrorText(errorMessage(e, 'Şifre sıfırlanamadı. Tekrar deneyin.'));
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
          <Text style={styles.title}>Şifre sıfırla</Text>
        </View>

        <View style={styles.inputContainer}>
          <Ionicons name="lock-closed-outline" size={20} color={colors.text} style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder="Yeni şifre"
            placeholderTextColor={colors.muted}
            value={password}
            onChangeText={(t) => {
              setPassword(t);
              setErrorText(null);
            }}
            secureTextEntry
            autoComplete="password-new"
            maxLength={200}
          />
        </View>

        <View style={styles.inputContainer}>
          <Ionicons name="lock-closed-outline" size={20} color={colors.text} style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder="Şifre tekrar"
            placeholderTextColor={colors.muted}
            value={confirm}
            onChangeText={(t) => {
              setConfirm(t);
              setErrorText(null);
            }}
            secureTextEntry
            autoComplete="password-new"
            maxLength={200}
          />
        </View>

        {done ? <Text style={styles.successText}>Şifre güncellendi. Yönlendiriliyor...</Text> : null}
        {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}

        <TouchableOpacity style={[styles.button, loading && styles.buttonDisabled]} onPress={submit} disabled={loading}>
          {loading ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.buttonText}>Şifreyi güncelle</Text>}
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

