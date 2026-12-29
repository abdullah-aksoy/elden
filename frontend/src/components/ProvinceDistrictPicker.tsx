import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  FlatList,
  TextInput,
  Pressable,
  Keyboard,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PROVINCES, districtsOf } from '../services/turkiyeApi';
import { useIsDesktop } from '../lib/responsive';
import { colors } from '../theme';

const SCREEN_H = Dimensions.get('window').height;
const MODAL_LIST_MIN_H = Math.round(SCREEN_H * 0.45);

function norm(s: string) {
  return s.toLocaleLowerCase('tr-TR').trim();
}

type Props = {
  city: string;
  district: string;
  onCityChange: (v: string) => void;
  onDistrictChange: (v: string) => void;
  /** Arama ekranı için daha sıkı yerleşim */
  compact?: boolean;
};

export function ProvinceDistrictPicker({
  city,
  district,
  onCityChange,
  onDistrictChange,
  compact,
}: Props) {
  const [provModal, setProvModal] = useState(false);
  const [distModal, setDistModal] = useState(false);
  const [provQuery, setProvQuery] = useState('');
  const [distQuery, setDistQuery] = useState('');

  const districts = districtsOf(city);

  const selectProvince = (name: string) => {
    onCityChange(name);
    onDistrictChange('');
    setProvModal(false);
    setProvQuery('');
    Keyboard.dismiss();
  };

  const selectDistrict = (name: string) => {
    onDistrictChange(name);
    setDistModal(false);
    setDistQuery('');
    Keyboard.dismiss();
  };

  // Aramada seçim geri alınabilsin diye listenin başında boş seçenek bulunur.
  const search = (list: string[], query: string) => {
    const q = norm(query);
    if (q) return list.filter((name) => norm(name).includes(q));
    return compact ? ['', ...list] : list;
  };
  const filteredProvinces = search(PROVINCES, provQuery);
  const filteredDistricts = search(districts, distQuery);

  const isDesktop = useIsDesktop();
  const labelStyle = compact ? styles.labelCompact : styles.label;
  const rowStyle = compact ? styles.rowCompact : styles.row;

  return (
    <View style={styles.wrapper}>
      <View style={rowStyle}>
        <View style={styles.field}>
          <Text style={labelStyle}>İl</Text>
          <TouchableOpacity
            style={[styles.selector, compact && styles.selectorCompact]}
            onPress={() => {
              Keyboard.dismiss();
              setProvModal(true);
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.selectorText, !city && styles.placeholder]} numberOfLines={1}>
                  {city || (compact ? 'Tüm Türkiye' : 'İl seçin')}
                </Text>
                <Ionicons name="chevron-down" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>
        <View style={styles.field}>
          <Text style={labelStyle}>İlçe</Text>
          <TouchableOpacity
            style={[
              styles.selector,
              compact && styles.selectorCompact,
              !districts.length && styles.selectorDisabled,
            ]}
            onPress={() => {
              if (!districts.length) return;
              Keyboard.dismiss();
              setDistModal(true);
            }}
            disabled={!districts.length}
            activeOpacity={0.7}
          >
            <Text style={[styles.selectorText, !district && styles.placeholder]} numberOfLines={1}>
                  {district || (compact ? 'Tüm ilçeler' : 'İlçe seçin')}
                </Text>
                <Ionicons name="chevron-down" size={20} color={districts.length ? colors.text : colors.faint} />
          </TouchableOpacity>
        </View>
      </View>

      <Modal visible={provModal} animationType="slide" transparent onRequestClose={() => setProvModal(false)}>
        <Pressable style={[styles.modalOverlay, isDesktop && styles.modalOverlayDesktop]} onPress={() => setProvModal(false)}>
          <Pressable style={[styles.modalCard, isDesktop && styles.modalCardDesktop]} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>İl seçin</Text>
              <TouchableOpacity onPress={() => setProvModal(false)} hitSlop={12}>
                <Ionicons name="close" size={28} color={colors.ink} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.searchInput}
              placeholder="İl ara..."
              placeholderTextColor={colors.muted}
              value={provQuery}
              onChangeText={setProvQuery}
            />
            <View style={styles.modalListWrap}>
              <FlatList
                data={filteredProvinces}
                keyExtractor={(item) => item}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                style={styles.modalList}
                contentContainerStyle={styles.modalListContent}
                renderItem={({ item }) => (
                  <TouchableOpacity style={styles.listItem} onPress={() => selectProvince(item)}>
                    <Text style={styles.listItemText}>{item || 'Tüm Türkiye'}</Text>
                  </TouchableOpacity>
                )}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={distModal} animationType="slide" transparent onRequestClose={() => setDistModal(false)}>
        <Pressable style={[styles.modalOverlay, isDesktop && styles.modalOverlayDesktop]} onPress={() => setDistModal(false)}>
          <Pressable style={[styles.modalCard, isDesktop && styles.modalCardDesktop]} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>İlçe seçin</Text>
              <TouchableOpacity onPress={() => setDistModal(false)} hitSlop={12}>
                <Ionicons name="close" size={28} color={colors.ink} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.searchInput}
              placeholder="İlçe ara..."
              placeholderTextColor={colors.muted}
              value={distQuery}
              onChangeText={setDistQuery}
            />
            <View style={styles.modalListWrap}>
              <FlatList
                data={filteredDistricts}
                keyExtractor={(item) => item}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                style={styles.modalList}
                contentContainerStyle={styles.modalListContent}
                renderItem={({ item }) => (
                  <TouchableOpacity style={styles.listItem} onPress={() => selectDistrict(item)}>
                    <Text style={styles.listItemText}>{item || 'Tüm ilçeler'}</Text>
                  </TouchableOpacity>
                )}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 4,
  },
  rowCompact: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  field: {
    flex: 1,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 8,
  },
  labelCompact: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 6,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.field,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.line,
  },
  selectorCompact: {
    paddingVertical: 12,
    minHeight: 48,
  },
  selectorDisabled: {
    opacity: 0.55,
  },
  selectorText: {
    flex: 1,
    fontSize: 16,
    color: colors.ink,
    marginRight: 8,
  },
  placeholder: {
    color: colors.muted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '88%',
    paddingBottom: 24,
    overflow: 'hidden',
  },
  modalOverlayDesktop: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCardDesktop: {
    width: 440,
    borderRadius: 16,
  },
  modalListWrap: {
    minHeight: MODAL_LIST_MIN_H,
    maxHeight: Math.round(SCREEN_H * 0.55),
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  searchInput: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    backgroundColor: colors.field,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.ink,
  },
  modalList: {
    flex: 1,
  },
  modalListContent: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  listItem: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  listItemText: {
    fontSize: 16,
    color: colors.ink,
  },
});
