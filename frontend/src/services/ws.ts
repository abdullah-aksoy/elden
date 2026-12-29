import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, AppStateStatus } from 'react-native';
import { getBackendBaseUrl } from '../lib/backendUrl';

type WsEvent =
  | { type: 'hello' }
  | { type: 'message_new'; message: any }
  | { type: 'message_read'; listingId: string; readerId: string; otherUserId: string }
  | { type: 'refresh_conversations' }
  | { type: 'refresh_unread' }
  | { type: 'refresh_buyer_sales' }
  | { type: 'seller_offer_new'; listingId: string; requestId: string }
  | { type: 'offer_update'; listingId: string; buyerId: string }
  | { type: 'notification_new'; listingId: string; title: string; body: string }
  | { type: 'question_new'; listingId: string; questionId: string }
  | { type: 'question_update'; listingId: string; questionId: string }
  | { type: string; [k: string]: any };

type Listener = (evt: WsEvent) => void;

/** İlk bayt bu sürede gelmezse aradaki bir vekil akışı tamponluyordur. */
const FIRST_BYTE_MS = 4000;
/** Sunucu 15 saniyede bir ping yollar; bu kadar sessizlik kopuk bağlantı demektir. */
const IDLE_MS = 40_000;

/**
 * Canlı olay istemcisi.
 *
 * Hostinger gelen WebSocket kabul etmediği için olaylar uzun süre açık bir HTTP
 * akışından (SSE) okunur. Akış süre dolunca son olay numarasıyla yenilenir, arada
 * gelen olay kaybolmaz. Akışı tamponlayan bir vekil varsa long-poll'a geçilir.
 * XHR kullanılır, çünkü React Native'de fetch yanıtı parça parça okunamaz.
 */
class WsClient {
  private listeners = new Set<Listener>();
  private running = false;
  /** disconnect() ya da yeniden bağlanma sonrası eski döngüyü geçersiz kılar. */
  private generation = 0;
  private conn: string | null = null;
  private lastId = 0;
  private poll = false;
  private xhr: XMLHttpRequest | null = null;
  private wake: (() => void) | null = null;
  private appStateSub: { remove: () => void } | null = null;

  on(cb: Listener): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit(evt: WsEvent) {
    for (const cb of this.listeners) cb(evt);
  }

  async connect() {
    if (this.running) return;
    this.running = true;
    const generation = ++this.generation;
    this.appStateSub ??= AppState.addEventListener('change', (st: AppStateStatus) => {
      if (st !== 'active') return;
      // Uygulama öne gelince beklemeden yeniden dene.
      this.wake?.();
      void this.connect();
    });

    let failures = 0;
    while (generation === this.generation) {
      const token = await AsyncStorage.getItem('token');
      if (generation !== this.generation) return;
      if (!token) break;
      const ok = this.conn ? await this.read() : await this.open(token, generation);
      failures = ok ? 0 : failures + 1;
      if (failures) await this.pause(Math.min(30_000, 500 * 2 ** Math.min(failures - 1, 6)));
    }
    if (generation === this.generation) this.running = false;
  }

  disconnect() {
    this.generation++;
    this.running = false;
    if (this.conn) {
      void fetch(`${getBackendBaseUrl()}/api/events/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conn: this.conn }),
      }).catch(() => undefined);
    }
    this.conn = null;
    this.xhr?.abort();
    this.wake?.();
  }

  private pause(ms: number) {
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.wake = null;
        resolve();
      };
      const timer = setTimeout(done, ms);
      this.wake = done;
    });
  }

  private async open(token: string, generation: number): Promise<boolean> {
    try {
      const res = await fetch(`${getBackendBaseUrl()}/api/events/connect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return false;
      const { conn } = await res.json();
      if (generation !== this.generation) return true;
      this.conn = conn;
      this.lastId = 0;
      return true;
    } catch {
      return false;
    }
  }

  /** Bir akış isteğini sonuna kadar okur; sorunsuz bittiyse true. */
  private read(): Promise<boolean> {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      this.xhr = xhr;
      const poll = this.poll;
      let offset = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const arm = (ms: number) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (!offset) this.poll = true;
          xhr.abort();
        }, ms);
      };
      const consume = () => {
        if (xhr.status !== 200) return;
        const text = xhr.responseText;
        for (;;) {
          const end = text.indexOf('\n\n', offset);
          if (end < 0) break;
          this.dispatch(text.slice(offset, end));
          offset = end + 2;
          arm(IDLE_MS);
        }
      };
      const finish = (ok: boolean) => {
        clearTimeout(timer);
        resolve(ok);
      };
      xhr.onprogress = consume;
      xhr.onload = () => {
        consume();
        // Sunucu bağlantıyı unutmuş (yeniden başlatma ya da uzun kopukluk): yenisi açılır.
        if (xhr.status === 410) this.conn = null;
        finish(xhr.status === 200 || xhr.status === 410);
      };
      xhr.onerror = () => finish(false);
      xhr.onabort = () => finish(false);
      const mode = poll ? '&mode=poll' : '';
      xhr.open('GET', `${getBackendBaseUrl()}/api/events/stream?conn=${this.conn}&after=${this.lastId}${mode}`);
      arm(poll ? IDLE_MS : FIRST_BYTE_MS);
      xhr.send();
    });
  }

  private dispatch(event: string) {
    const id = Number(/^id: (\d+)$/m.exec(event)?.[1]);
    const data = /^data: (.*)$/m.exec(event)?.[1];
    if (!id || data === undefined || id <= this.lastId) return;
    this.lastId = id;
    try {
      const msg = JSON.parse(data);
      if (typeof msg?.type === 'string') this.emit(msg);
    } catch (e) {
      console.error(e);
    }
  }
}

export const wsClient = new WsClient();
