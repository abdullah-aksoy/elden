import React, { createContext, useCallback, useState, useContext, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAxiosError } from 'axios';
import { authAPI, pushAPI, setSessionExpiredHandler } from '../services/api';
import { wsClient } from '../services/ws';
import { User } from '../types';
import { getExpoPushTokenSafe, getPlatformLabel } from '../lib/push';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, phone?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const registerPush = async () => {
    try {
      const t = await getExpoPushTokenSafe();
      if (t) await pushAPI.register(t, getPlatformLabel());
    } catch {
      /* bildirim kaydı olmadan da uygulama çalışır */
    }
  };

  const clearSession = useCallback(async () => {
    setToken(null);
    setUser(null);
    wsClient.disconnect();
    await AsyncStorage.multiRemove(['token', 'user']).catch(() => undefined);
  }, []);

  const saveUser = useCallback((next: User) => {
    setUser(next);
    void AsyncStorage.setItem('user', JSON.stringify(next)).catch(() => undefined);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler((expired) => {
      void AsyncStorage.getItem('token').then((current) => {
        if (current === expired) void clearSession();
      });
    });
    return () => setSessionExpiredHandler(null);
  }, [clearSession]);

  useEffect(() => {
    void (async () => {
      try {
        const savedToken = await AsyncStorage.getItem('token');
        if (!savedToken) return;
        setToken(savedToken);
        try {
          saveUser((await authAPI.getMe()).data);
        } catch (error) {
          if (isAxiosError(error) && error.response?.status === 401) return clearSession();
          // İnternet yokken oturum kapanmasın: son bilinen profille devam edilir.
          const cached = await AsyncStorage.getItem('user');
          if (!cached) return;
          setUser(JSON.parse(cached));
        }
        void wsClient.connect();
        void registerPush();
      } catch (error) {
        console.error('Load user error:', error);
      } finally {
        setLoading(false);
      }
    })();
  }, [clearSession, saveUser]);

  const login = async (email: string, password: string) => {
    const { token: newToken, user: newUser } = (await authAPI.login({ email, password })).data;
    // Jeton önce saklanır: kullanıcı değişince açılan ekranlar onunla istek atar.
    await AsyncStorage.setItem('token', newToken);
    setToken(newToken);
    saveUser(newUser);
    void wsClient.connect();
    void registerPush();
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    const { data } = await authAPI.changePassword(currentPassword, newPassword);
    await AsyncStorage.setItem('token', data.token);
    setToken(data.token);
  };

  const deleteAccount = async (password: string) => {
    await authAPI.deleteAccount(password);
    await clearSession();
  };

  /** Kayıt sonrası oturum açılmaz; kullanıcı giriş ekranından giriş yapar. */
  const register = async (email: string, password: string, name: string, phone?: string) => {
    await authAPI.register({ email, password, name, phone });
  };

  const logout = async () => {
    const oldToken = token;
    await clearSession();
    try {
      const t = await getExpoPushTokenSafe();
      if (t && oldToken) await pushAPI.unregister(t, oldToken);
    } catch {
      /* web / bağlantı hatasında bile oturum kapanmış olsun */
    }
  };

  const refreshUser = async () => {
    try {
      saveUser((await authAPI.getMe()).data);
    } catch (error) {
      console.error('Refresh user error:', error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, refreshUser, changePassword, deleteAccount }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
