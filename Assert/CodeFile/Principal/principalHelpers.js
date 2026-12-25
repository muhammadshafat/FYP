import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export const PRINCIPAL_COLORS = {
  blue: '#2979FF',
  blueLight: '#E8F0FE',
  bg: '#F4F6FA',
  border: '#E0E4EA',
  textDark: '#1A2233',
  textMid: '#5A6478',
  textLight: '#9AA3B2',
  white: '#FFFFFF',
  green: '#16A34A',
  greenLight: '#DCFCE7',
  amber: '#D97706',
  amberLight: '#FEF3C7',
  red: '#DC2626',
};

export const toList = (res) => {
  const data = res?.data ?? res;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

export const extractApiError = (error, fallback = 'Something went wrong. Please try again.') => {
  if (!error?.response) {
    return 'Could not reach the server. Check your connection and try again.';
  }
  const data = error.response.data;
  if (typeof data === 'string' && data.trim()) return data.trim();
  if (data?.message) return data.message;
  if (data?.Message) return data.Message;
  if (data?.title) return data.title;
  if (data?.errors && typeof data.errors === 'object') {
    const joined = Object.values(data.errors).flat().filter(Boolean).join('\n');
    if (joined) return joined;
  }
  return fallback;
};

export const normalizeClass = (c) => ({
  cid: Number(c?.cid ?? c?.Cid ?? c?.csid ?? c?.Csid ?? c?.id ?? 0),
  classId: Number(c?.classId ?? c?.ClassId ?? c?.cid ?? c?.Cid ?? 0),
  cname: String(c?.cname ?? c?.Cname ?? c?.name ?? '').trim(),
  section: String(c?.section ?? c?.Section ?? '').trim(),
  schoolId: c?.schoolId ?? c?.SchoolId ?? c?.school_id ?? null,
  tid: c?.tid ?? c?.Tid ?? null,
  teacherName: c?.teacherName ?? c?.TeacherName ?? null,
});

export const sortClasses = (list) =>
  [...list].sort((a, b) => {
    const gradeA = parseInt(String(a.cname || '').match(/\d+/)?.[0] || '0', 10);
    const gradeB = parseInt(String(b.cname || '').match(/\d+/)?.[0] || '0', 10);
    if (gradeA !== gradeB) return gradeA - gradeB;
    const nameCmp = String(a.cname || '').localeCompare(String(b.cname || ''));
    if (nameCmp !== 0) return nameCmp;
    return String(a.section || '').localeCompare(String(b.section || ''));
  });

export const formatClassLabel = (cls) => {
  if (!cls) return '';
  return cls.section ? `${cls.cname} (${cls.section})` : cls.cname;
};

export const normalizeTeacher = (t) => ({
  tid: Number(t?.tid ?? t?.Tid ?? t?.id ?? 0),
  tname: String(t?.tname ?? t?.Tname ?? t?.name ?? '').trim(),
  email: String(t?.email ?? t?.Email ?? '').trim(),
  phoneno: String(t?.phoneno ?? t?.Phoneno ?? t?.phoneNumber ?? '').trim(),
  password: String(t?.password ?? t?.Password ?? ''),
  cid: t?.cid ?? t?.Cid ?? null,
});

export const normalizeSubject = (s) => ({
  sid: Number(s?.sid ?? s?.Sid ?? s?.id ?? 0),
  sname: String(s?.sname ?? s?.Sname ?? s?.name ?? '').trim(),
  cid: s?.cid ?? s?.Cid ?? null,
});

export const normalizeTutor = (t) => ({
  id: Number(t?.id ?? t?.Id ?? t?.tuid ?? t?.Tuid ?? 0),
  name: String(t?.name ?? t?.Name ?? '').trim(),
  phoneNumber: String(t?.phoneNumber ?? t?.PhoneNumber ?? t?.phoneNo ?? '').trim(),
  email: String(t?.email ?? t?.Email ?? '').trim(),
});

/** Searchable selection modal shared across Principal management screens. */
export function PickerModal({
  visible,
  title,
  items,
  keyExtractor,
  getLabel,
  getSubtitle,
  getBadge,
  emptyText = 'No items found.',
  onSelect,
  onClose,
}) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const label = String(getLabel(item) || '').toLowerCase();
      const sub = String(getSubtitle ? getSubtitle(item) || '' : '').toLowerCase();
      return label.includes(q) || sub.includes(q);
    });
  }, [items, query, getLabel, getSubtitle]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <TouchableOpacity style={pickerStyles.overlay} activeOpacity={1} onPress={handleClose}>
        <View style={pickerStyles.card} onStartShouldSetResponder={() => true}>
          <View style={pickerStyles.headerRow}>
            <Text style={pickerStyles.title}>{title}</Text>
            <TouchableOpacity onPress={handleClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={pickerStyles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={pickerStyles.searchInput}
            placeholder="Search..."
            placeholderTextColor={PRINCIPAL_COLORS.textLight}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
          />

          <FlatList
            data={filtered}
            keyExtractor={keyExtractor}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={pickerStyles.emptyText}>{emptyText}</Text>}
            renderItem={({ item }) => {
              const subtitle = getSubtitle ? getSubtitle(item) : '';
              const badge = getBadge ? getBadge(item) : null;
              return (
                <TouchableOpacity
                  style={pickerStyles.row}
                  onPress={() => {
                    setQuery('');
                    onSelect(item);
                  }}
                >
                  <View style={pickerStyles.rowTextWrap}>
                    <Text style={pickerStyles.rowLabel}>{getLabel(item)}</Text>
                    {subtitle ? <Text style={pickerStyles.rowSub}>{subtitle}</Text> : null}
                  </View>
                  {badge ? (
                    <View style={pickerStyles.badge}>
                      <Text style={pickerStyles.badgeText}>{badge}</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const pickerStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: PRINCIPAL_COLORS.white,
    borderRadius: 16,
    padding: 16,
    maxHeight: '78%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: PRINCIPAL_COLORS.textDark,
  },
  closeText: {
    fontSize: 18,
    color: PRINCIPAL_COLORS.textMid,
    fontWeight: '700',
  },
  searchInput: {
    height: 42,
    borderWidth: 1,
    borderColor: PRINCIPAL_COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: PRINCIPAL_COLORS.textDark,
    backgroundColor: PRINCIPAL_COLORS.bg,
    marginBottom: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: PRINCIPAL_COLORS.border,
  },
  rowTextWrap: {
    flex: 1,
    paddingRight: 8,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: PRINCIPAL_COLORS.textDark,
  },
  rowSub: {
    fontSize: 12,
    color: PRINCIPAL_COLORS.textMid,
    marginTop: 2,
  },
  badge: {
    backgroundColor: PRINCIPAL_COLORS.amberLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: PRINCIPAL_COLORS.amber,
  },
  emptyText: {
    textAlign: 'center',
    color: PRINCIPAL_COLORS.textMid,
    paddingVertical: 20,
    fontSize: 13,
  },
});
