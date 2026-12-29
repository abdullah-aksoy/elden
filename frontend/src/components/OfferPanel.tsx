import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { offerAPI } from '../services/api';
import { confirmAction } from '../lib/confirm';
import { errorMessage } from '../lib/errors';
import { formatPrice } from '../lib/price';
import type { Offer } from '../types';
import { colors } from '../theme';
import { OfferModal } from './OfferModal';

type Props = {
  listingId: string;
  listingPrice: number;
  side: 'buyer' | 'seller';
  offer?: Offer;
  /** Karşı tarafın adı. */
  otherName: string;
  onChanged: () => void;
  /** Teklif penceresi açılmadan önce; false dönerse açılmaz (giriş gerekli). */
  beforeOffer?: () => boolean;
  /** Anlaşma sonrası alıcıya "Satın al" düğmesi. */
  onBuy?: () => void;
  /** Alıcının satın alma isteği zaten gönderildi. */
  requested?: boolean;
  /** Satıcının listesinde alıcıyla sohbeti açar. */
  onOpenChat?: () => void;
};

/** Yuvarlak öneriler: 1.000 ₺ altı 10'a, üstü 50'ye yuvarlanır. */
function round(price: number) {
  const step = price < 100 ? 1 : price < 1000 ? 10 : 50;
  return Math.round(price / step) * step;
}

/** Pazarlığın son durumu ve yapılabilecek işlemler; ilan sayfası ve sohbet aynı paneli gösterir. */
export function OfferPanel({ listingId, listingPrice, side, offer, otherName, onChanged, beforeOffer, onBuy, requested, onOpenChat }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const pending = offer?.status === 'pending' ? offer : null;
  const mine = pending?.offeredBy === side;
  const incoming = pending && !mine ? pending : null;
  const accepted = offer?.status === 'accepted';
  // Kapanmış bir pazarlıkta satıcının yapacağı bir şey yok; alıcı yeniden teklif verebilir.
  if (side === 'seller' && !pending && !accepted) return null;

  const answer = async (action: 'accept' | 'decline' | 'withdraw') => {
    if (!offer) return;
    setBusy(true);
    try {
      await offerAPI.answer(offer.id, action);
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'İşlem yapılamadı.'));
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  const accept = () =>
    incoming &&
    confirmAction(
      `${formatPrice(incoming.price)} teklifini kabul et`,
      side === 'seller'
        ? 'İlan yayında kalır. Alıcı satın alma isteği gönderince satışı siz onaylarsınız.'
        : 'Bu fiyatta anlaşmış olursunuz. Sonra satın alma isteği gönderebilirsiniz.',
      { text: 'Kabul et', onPress: () => void answer('accept') },
    );

  const limit = side === 'buyer' ? (incoming?.price ?? listingPrice) : listingPrice;
  const floor = side === 'seller' ? (incoming?.price ?? 0) : 0;
  const suggestions = (
    side === 'buyer' ? [0.95, 0.9, 0.85].map((r) => round(limit * r)) : [0.5, 0.75, 1].map((r) => (r === 1 ? limit : round(floor + (limit - floor) * r)))
  ).filter((v, i, all) => v > floor && (side === 'buyer' ? v < limit : v <= limit) && all.indexOf(v) === i);

  const text = accepted
    ? `${formatPrice(offer.price)} fiyatta anlaştınız`
    : incoming
      ? `${otherName}: ${formatPrice(incoming.price)}`
      : pending
        ? `Teklifiniz: ${formatPrice(pending.price)}`
        : offer?.status === 'declined'
          ? `${formatPrice(offer.price)} teklifi reddedildi`
          : null;
  const note = accepted
    ? side === 'buyer'
      ? requested
        ? 'Satın alma isteğiniz gönderildi, satıcının onayı bekleniyor.'
        : 'Satın alma isteği gönderin, satıcı onaylayınca satış tamamlanır.'
      : 'Alıcı satın alma isteği gönderince Profil sayfanızda onaylayın.'
    : incoming
      ? `${incoming.offeredBy === 'seller' ? 'Karşı teklif' : 'Teklif'}, ilan fiyatı ${formatPrice(listingPrice)}`
      : pending
        ? `${otherName} yanıt verince haber vereceğiz.`
        : null;

  const button = (label: string, onPress: () => void, primary = false) => (
    <TouchableOpacity
      key={label}
      style={[styles.button, primary && styles.primary, busy && styles.disabled]}
      onPress={onPress}
      disabled={busy}
    >
      <Text style={[styles.buttonText, primary && styles.primaryText]}>{label}</Text>
    </TouchableOpacity>
  );
  const start = () => (beforeOffer ? beforeOffer() : true) && setOpen(true);

  return (
    <View style={text ? [styles.panel, accepted && styles.accepted] : null}>
      {text ? (
        <View style={styles.top}>
          <Ionicons
            name={accepted ? 'checkmark-circle' : 'pricetags-outline'}
            size={20}
            color={accepted ? colors.success : colors.brand}
          />
          <View style={styles.texts}>
            <Text style={styles.text}>{text}</Text>
            {note ? <Text style={styles.note}>{note}</Text> : null}
          </View>
          {busy ? <ActivityIndicator color={colors.brand} /> : null}
          {onOpenChat ? (
            <TouchableOpacity onPress={onOpenChat} hitSlop={12} accessibilityLabel={`${otherName} ile sohbeti aç`}>
              <Ionicons name="chatbubble-outline" size={22} color={colors.ink} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
      {accepted && !(side === 'buyer' && onBuy && !requested) ? null : (
        <View style={styles.buttons}>
          {accepted
            ? button('Satın al', () => onBuy?.(), true)
            : incoming
              ? [
                  button('Kabul et', accept, true),
                  button('Karşı teklif', start),
                  button('Reddet', () => void answer('decline')),
                ]
              : pending
                ? button('Teklifi geri çek', () => void answer('withdraw'))
                : button(offer ? 'Yeni teklif ver' : 'Fiyat teklif et', start)}
        </View>
      )}
      <OfferModal
        visible={open}
        title={incoming ? 'Karşı teklif ver' : 'Fiyat teklif et'}
        hint={
          incoming
            ? `${otherName} ${formatPrice(incoming.price)} teklif etti. İlan fiyatı ${formatPrice(listingPrice)}.`
            : `İlan fiyatı ${formatPrice(listingPrice)}. Satıcı kabul edebilir, reddedebilir ya da karşı fiyat verebilir.`
        }
        suggestions={suggestions}
        onSubmit={(price) => offerAPI.make(listingId, price, side === 'seller' ? offer?.buyerId : undefined).finally(onChanged)}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 12, gap: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.brandLine, backgroundColor: colors.brandSoft },
  accepted: { borderColor: '#c8e6c9', backgroundColor: '#eef7ef' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  texts: { flex: 1, minWidth: 0 },
  text: { fontSize: 16, fontWeight: '700', color: colors.ink },
  note: { marginTop: 2, fontSize: 13, lineHeight: 18, color: colors.text },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: {
    flexGrow: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.brand,
    backgroundColor: colors.surface,
  },
  primary: { backgroundColor: colors.brand },
  buttonText: { fontSize: 14, fontWeight: '700', color: colors.brand },
  primaryText: { color: colors.surface },
  disabled: { opacity: 0.5 },
});
