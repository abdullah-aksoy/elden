import { useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { alertAPI } from '../services/api';
import { wsClient } from '../services/ws';

const NOTIFICATIONS_READ = 'notifications_read';
export const emitNotificationsRead = () => DeviceEventEmitter.emit(NOTIFICATIONS_READ);

/** Zil simgesindeki okunmamış bildirim sayısı; üye değilse 0. */
export function useUnreadNotifications(): number {
  const userId = useAuth().user?.id;
  const [count, setCount] = useState(0);

  useEffect(() => {
    setCount(0);
    if (!userId) return;
    const refresh = () =>
      void alertAPI.getUnreadCount().then(
        ({ data }) => setCount(data.total),
        () => undefined,
      );
    refresh();
    const sub = DeviceEventEmitter.addListener(NOTIFICATIONS_READ, () => setCount(0));
    const off = wsClient.on((evt) => {
      if (evt.type === 'notification_new' || evt.type === 'hello') refresh();
    });
    return () => {
      sub.remove();
      off();
    };
  }, [userId]);

  return count;
}
