import { useCallback } from 'react';
import { usePathname, useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';

/** Girişten sonra dönülecek sayfa. */
let returnTo: string | null = null;

export function setReturnTo(path: string | null) {
  returnTo = path;
}

export function takeReturnTo(): string | null {
  const path = returnTo;
  returnTo = null;
  return path;
}

/** Üye gerektiren bir düğmede çağrılır: giriş yoksa giriş sayfasını açar ve false döner. */
export function useRequireLogin() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(() => {
    if (user) return true;
    setReturnTo(pathname);
    router.push('/auth/login');
    return false;
  }, [user, router, pathname]);
}
