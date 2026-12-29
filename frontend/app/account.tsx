import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../src/contexts/AuthContext';
import { userAPI } from '../src/services/api';
import { confirmAction } from '../src/lib/confirm';
import { errorMessage } from '../src/lib/errors';
import { FORM_MAX_WIDTH, useIsDesktop } from '../src/lib/responsive';
import { User } from '../src/types';
import { PolicyLinks } from '../src/components/PolicyPage';
import { colors } from '../src/theme';

export default function AccountScreen() {
  const { user, changePassword, deleteAccount } = useAuth();
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState<User[]>([]);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      userAPI.getBlocked().then(
        ({ data }) => setBlocked(data),
        () => undefined,
      );
    }, []),
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'));

  const savePassword = async () => {
    if (next.length < 6) return Alert.alert('Hata', 'Yeni şifre en az 6 karakter olmalı.');
    if (next !== repeat) return Alert.alert('Hata', 'Yeni şifreler eşleşmiyor.');
    setSaving(true);
    try {
      await changePassword(current, next);
      setCurrent('');
      setNext('');
      setRepeat('');
      Alert.alert('Şifreniz değişti', 'Diğer cihazlardaki oturumlarınız kapatıldı.');
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'Şifre değiştirilemedi.'));
    } finally {
      setSaving(false);
    }
  };

  const unblock = async (id: string) => {
    try {
      await userAPI.unblock(id);
      setBlocked((prev) => prev.filter((u) => u.id !== id));
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'Engel kaldırılamadı.'));
    }
  };

  const removeAccount = () =>
    confirmAction('Hesabı kalıcı olarak sil', 'İlanlarınız, mesajlarınız ve fotoğraflarınız silinir. Geri alınamaz.', {
      text: 'Hesabımı sil',
      destructive: true,
      onPress: () => {
        setDeleting(true);
        deleteAccount(deletePassword)
          .catch((e) => Alert.alert('Hata', errorMessage(e, 'Hesap silinemedi.')))
          .finally(() => setDeleting(false));
      },
    });

  const passwordInput = (
    placeholder: string,
    value: string,
    onChange: (v: string) => void,
    autoComplete: 'password' | 'password-new',
  ) => (
    <TextInput
      style={styles.input}
      placeholder={placeholder}
      accessibilityLabel={placeholder}
      placeholderTextColor={colors.muted}
      value={value}
      onChangeText={onChange}
      secureTextEntry
      autoComplete={autoComplete}
      maxLength={200}
    />
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.header, isDesktop && styles.desktop]}>
          <TouchableOpacity onPress={goBack} hitSlop={12} accessibilityLabel="Geri">
            <Ionicons name="arrow-back" size={24} color={colors.ink} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Hesap ayarları</Text>
          <View style={{ width: 24 }} />
        </View>
        <ScrollView
          contentContainerStyle={[styles.body, isDesktop && styles.desktop, { paddingBottom: insets.bottom + 40 }]}
          keyboardShouldPersistTaps="handled"
        >
          {user?.isAdmin ? (
            <TouchableOpacity style={styles.adminLink} onPress={() => router.push('/admin')}>
              <Ionicons name="shield-checkmark-outline" size={20} color={colors.ink} />
              <Text style={styles.adminText}>Şikâyet edilen ilanlar</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </TouchableOpacity>
          ) : null}

          <Text style={styles.title}>Şifre değiştir</Text>
          {passwordInput('Mevcut şifre', current, setCurrent, 'password')}
          {passwordInput('Yeni şifre (en az 6 karakter)', next, setNext, 'password-new')}
          {passwordInput('Yeni şifre tekrar', repeat, setRepeat, 'password-new')}
          <TouchableOpacity
            style={[styles.primary, (!current || !next || saving) && styles.disabled]}
            onPress={() => void savePassword()}
            disabled={!current || !next || saving}
          >
            {saving ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.primaryText}>Şifreyi değiştir</Text>}
          </TouchableOpacity>

          <Text style={styles.title}>Engellenen kullanıcılar</Text>
          {blocked.length === 0 ? <Text style={styles.text}>Engellediğiniz kimse yok.</Text> : null}
          {blocked.map((u) => (
            <View key={u.id} style={styles.row}>
              <Text style={styles.rowText} numberOfLines={1}>
                {u.name}
              </Text>
              <TouchableOpacity style={styles.small} onPress={() => void unblock(u.id)}>
                <Text style={styles.smallText}>Engeli kaldır</Text>
              </TouchableOpacity>
            </View>
          ))}

          <Text style={styles.title}>Hesabı sil</Text>
          <Text style={styles.text}>
            İlanlarınız, mesajlarınız, değerlendirmeleriniz ve yüklediğiniz fotoğraflar kalıcı olarak silinir. Devam etmek
            için şifrenizi yazın.
          </Text>
          {passwordInput('Şifreniz', deletePassword, setDeletePassword, 'password')}
          <TouchableOpacity
            style={[styles.danger, (!deletePassword || deleting) && styles.disabled]}
            onPress={removeAccount}
            disabled={!deletePassword || deleting}
          >
            {deleting ? <ActivityIndicator color={colors.danger} /> : <Text style={styles.dangerText}>Hesabımı sil</Text>}
          </TouchableOpacity>
          <PolicyLinks />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  desktop: { width: '100%', maxWidth: FORM_MAX_WIDTH, alignSelf: 'center', borderBottomWidth: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  headerTitle: { fontSize: 18, fontWeight: '600', color: colors.ink },
  body: { padding: 16 },
  title: { marginTop: 28, marginBottom: 10, fontSize: 17, fontWeight: '700', color: colors.ink },
  text: { fontSize: 15, lineHeight: 22, color: colors.text, marginBottom: 10 },
  input: {
    height: 50,
    marginBottom: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.field,
    fontSize: 16,
    color: colors.ink,
  },
  primary: { height: 50, borderRadius: 12, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 16, fontWeight: '600', color: colors.surface },
  danger: {
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { fontSize: 16, fontWeight: '600', color: colors.danger },
  disabled: { opacity: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  rowText: { flex: 1, fontSize: 16, color: colors.ink },
  small: { minHeight: 40, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center', backgroundColor: colors.field },
  smallText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  adminLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.field,
  },
  adminText: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink },
});
