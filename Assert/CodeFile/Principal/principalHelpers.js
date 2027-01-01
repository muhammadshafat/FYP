import React, { useState } from 'react';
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

// Returns the first value in the list that is not undefined or null
function firstDefined(values, fallback) {
  for (let i = 0; i < values.length; i++) {
    if (values[i] !== undefined && values[i] !== null) {
      return values[i];
    }
  }
  return fallback;
}

// Safely extracts an array list from an axios API response
export function toList(res) {
  let data = res;
  if (res && res.data !== undefined && res.data !== null) {
    data = res.data;
  }
  if (Array.isArray(data)) {
    return data;
  }
  if (data && Array.isArray(data.data)) {
    return data.data;
  }
  return [];
}

// Turns an API error object into a readable message for Alert boxes
export function extractApiError(error, fallback) {
  const defaultMessage = fallback || 'Something went wrong. Please try again.';
  if (!error || !error.response) {
    return 'Could not reach the server. Check your connection and try again.';
  }

  const data = error.response.data;
  if (typeof data === 'string' && data.trim()) {
    return data.trim();
  }
  if (data && data.message) {
    return data.message;
  }
  if (data && data.Message) {
    return data.Message;
  }
  if (data && data.title) {
    return data.title;
  }
  if (data && data.errors && typeof data.errors === 'object') {
    const messages = [];
    const keys = Object.keys(data.errors);
    for (let i = 0; i < keys.length; i++) {
      const value = data.errors[keys[i]];
      if (Array.isArray(value)) {
        for (let j = 0; j < value.length; j++) {
          if (value[j]) {
            messages.push(value[j]);
          }
        }
      } else if (value) {
        messages.push(value);
      }
    }
    if (messages.length > 0) {
      return messages.join('\n');
    }
  }

  return defaultMessage;
}

// Cleans up class data so property names match whether backend sends lowercase or PascalCase
export function normalizeClass(c) {
  const item = c || {};
  return {
    cid: Number(firstDefined([item.cid, item.Cid, item.csid, item.Csid, item.id], 0)),
    classId: Number(firstDefined([item.classId, item.ClassId, item.cid, item.Cid], 0)),
    cname: String(firstDefined([item.cname, item.Cname, item.name], '')).trim(),
    section: String(firstDefined([item.section, item.Section], '')).trim(),
    schoolId: firstDefined([item.schoolId, item.SchoolId, item.school_id], null),
    tid: firstDefined([item.tid, item.Tid], null),
    teacherName: firstDefined([item.teacherName, item.TeacherName], null),
  };
}

// Sorts classes by grade number, then name, then section
export function sortClasses(list) {
  const copy = list.slice();
  copy.sort(function (a, b) {
    const matchA = String(a.cname || '').match(/\d+/);
    const matchB = String(b.cname || '').match(/\d+/);
    const gradeA = parseInt(matchA ? matchA[0] : '0', 10);
    const gradeB = parseInt(matchB ? matchB[0] : '0', 10);

    if (gradeA !== gradeB) {
      return gradeA - gradeB;
    }

    const nameCompare = String(a.cname || '').localeCompare(String(b.cname || ''));
    if (nameCompare !== 0) {
      return nameCompare;
    }

    return String(a.section || '').localeCompare(String(b.section || ''));
  });
  return copy;
}

// Formats a class name with its section, e.g. "Class 5 (A)"
export function formatClassLabel(cls) {
  if (!cls) {
    return '';
  }
  if (cls.section) {
    return cls.cname + ' (' + cls.section + ')';
  }
  return cls.cname;
}

// Cleans up teacher data from the backend
export function normalizeTeacher(t) {
  const item = t || {};
  return {
    tid: Number(firstDefined([item.tid, item.Tid, item.id], 0)),
    tname: String(firstDefined([item.tname, item.Tname, item.name], '')).trim(),
    email: String(firstDefined([item.email, item.Email], '')).trim(),
    phoneno: String(firstDefined([item.phoneno, item.Phoneno, item.phoneNumber], '')).trim(),
    password: String(firstDefined([item.password, item.Password], '')),
    cid: firstDefined([item.cid, item.Cid], null),
  };
}

// Cleans up subject data from the backend
export function normalizeSubject(s) {
  const item = s || {};
  return {
    sid: Number(firstDefined([item.sid, item.Sid, item.id], 0)),
    sname: String(firstDefined([item.sname, item.Sname, item.name], '')).trim(),
    cid: firstDefined([item.cid, item.Cid], null),
  };
}

// Cleans up tutor data from the backend
export function normalizeTutor(t) {
  const item = t || {};
  return {
    id: Number(firstDefined([item.id, item.Id, item.tuid, item.Tuid], 0)),
    name: String(firstDefined([item.name, item.Name], '')).trim(),
    phoneNumber: String(firstDefined([item.phoneNumber, item.PhoneNumber, item.phoneNo], '')).trim(),
    email: String(firstDefined([item.email, item.Email], '')).trim(),
  };
}

/** Searchable selection modal shared across Principal management screens. */
export function PickerModal(props) {
  const visible = props.visible;
  const title = props.title;
  const items = props.items;
  const keyExtractor = props.keyExtractor;
  const getLabel = props.getLabel;
  const getSubtitle = props.getSubtitle;
  const getBadge = props.getBadge;
  const emptyText = props.emptyText || 'No items found.';
  const onSelect = props.onSelect;
  const onClose = props.onClose;

  const [query, setQuery] = useState('');

  // Filter the list based on the search box text
  const searchText = query.trim().toLowerCase();
  let filtered = items;
  if (searchText) {
    filtered = items.filter(function (item) {
      const label = String(getLabel(item) || '').toLowerCase();
      let subtitle = '';
      if (getSubtitle) {
        subtitle = String(getSubtitle(item) || '').toLowerCase();
      }
      return label.includes(searchText) || subtitle.includes(searchText);
    });
  }

  function handleClose() {
    setQuery('');
    onClose();
  }

  function renderOption(info) {
    const item = info.item;
    const subtitle = getSubtitle ? getSubtitle(item) : '';
    const badge = getBadge ? getBadge(item) : null;

    function handlePick() {
      setQuery('');
      onSelect(item);
    }

    return (
      <TouchableOpacity style={pickerStyles.row} onPress={handlePick}>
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
  }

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
            renderItem={renderOption}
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
