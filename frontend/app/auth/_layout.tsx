import { Image, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useIsDesktop } from '../../src/lib/responsive';

export default function AuthLayout() {
  const isDesktop = useIsDesktop();
  return (
    <View style={styles.page}>
      {isDesktop ? (
        <View style={styles.brand}>
          <Image source={require('../../assets/images/elden-logo.png')} style={styles.logo} />
          <Text style={styles.heading}>İkinci el alım satım, komşudan güvenle</Text>
          <Text style={styles.text}>
            Kullanmadıklarını sat, aradığını yakınında bul. Satıcıyla doğrudan mesajlaş.
          </Text>
        </View>
      ) : null}
      <View style={styles.form}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
          <Stack.Screen name="forgot-password" />
          <Stack.Screen name="reset" />
        </Stack>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, flexDirection: 'row' },
  brand: {
    width: '42%',
    maxWidth: 640,
    padding: 64,
    justifyContent: 'center',
    backgroundColor: '#d92d23',
  },
  logo: { width: 96, height: 96, borderRadius: 48, marginBottom: 32 },
  heading: { fontSize: 40, lineHeight: 48, fontWeight: '800', color: '#fff', letterSpacing: -0.8 },
  text: { marginTop: 20, maxWidth: 420, fontSize: 18, lineHeight: 28, color: '#fff' },
  form: { flex: 1 },
});
