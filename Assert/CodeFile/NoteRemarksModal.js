import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { addNoteRemark, getNoteRemarks } from '../services/api';

// Helper functions
// Returns the first value that is not null or undefined (keeps 0, false, and '' valid)
const firstDefined = (values, fallback) => {
  for (let i = 0; i < values.length; i++) {
    if (values[i] !== null && values[i] !== undefined) {
      return values[i];
    }
  }
  return fallback;
};

const getRoleInfo = (role) => {
  if (role === 'tutor') {
    return {
      label: 'TUTOR',
      defaultName: 'Tutor',
      badgeStyle: styles.roleTutor,
      textStyle: styles.roleTextTutor,
    };
  }
  if (role === 'parent') {
    return {
      label: 'PARENT',
      defaultName: 'Parent',
      badgeStyle: styles.roleParent,
      textStyle: styles.roleTextParent,
    };
  }
  return {
    label: 'TEACHER',
    defaultName: 'Teacher',
    badgeStyle: styles.roleTeacher,
    textStyle: styles.roleTextTeacher,
  };
};

const formatTime = (raw) => {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function NoteRemarksModal({
  visible,
  note,
  onClose,
  canAdd = false,
  authorRole = 'teacher', // 'teacher' | 'tutor'
  authorId = 0,
  authorName = '',
  onRemarkAdded,
}) {
  // Note details
  const did = Number(firstDefined([note?.did, note?.Did], 0));
  const title = firstDefined([note?.sname, note?.SubjectName], 'Note');
  const desc = firstDefined([note?.description, note?.Description], '');
  const noteType = String(firstDefined([note?.noteType, note?.NoteType], 'general')).toLowerCase();
  const isSubject = noteType === 'subject';

  // State variables
  const [remarks, setRemarks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Load remarks from backend
  // Kept in useCallback because it is used in the useEffect dependency array below
  // so React does not re-run the effect on every render.
  const loadRemarks = useCallback(async () => {
    if (!did) {
      setRemarks([]);
      return;
    }
    try {
      setLoading(true);
      const res = await getNoteRemarks(did);
      setRemarks(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      console.log('Load remarks error:', err?.response?.data || err?.message);
      setRemarks([]);
    } finally {
      setLoading(false);
    }
  }, [did]);

  useEffect(() => {
    if (visible && did) {
      setDraft('');
      loadRemarks();
    }
  }, [visible, did, loadRemarks]);

  // Button handlers
  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      Alert.alert('Empty Remark', 'Please write a remark before sending.');
      return;
    }
    if (!did || !authorId) {
      Alert.alert('Error', 'Missing note or author details.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await addNoteRemark(did, {
        did,
        authorRole,
        authorId: String(authorId),
        authorName: authorName || undefined,
        remark: trimmed,
      });
      const created = res?.data?.remark;
      if (created) {
        setRemarks((prev) => [...prev, created]);
      } else {
        await loadRemarks();
      }
      setDraft('');
      if (onRemarkAdded) {
        onRemarkAdded(did);
      }
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        (typeof err?.response?.data === 'string' ? err.response.data : null) ||
        'Could not add remark. Please try again.';
      Alert.alert('Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Render helpers
  const renderRemarksContent = () => {
    if (loading) {
      return <ActivityIndicator size="small" color="#2563EB" style={styles.loader} />;
    }

    if (remarks.length === 0) {
      return <Text style={styles.empty}>No remarks yet.</Text>;
    }

    return remarks.map((r, idx) => {
      const role = String(firstDefined([r.authorRole, r.AuthorRole], '')).toLowerCase();
      const roleInfo = getRoleInfo(role);
      const name = firstDefined([r.authorName, r.AuthorName], roleInfo.defaultName);
      const text = firstDefined([r.remark, r.Remark], '');
      const when = formatTime(firstDefined([r.createdAt, r.CreatedAt], undefined));
      const remarkKey = String(firstDefined([r.id, r.Id], idx));

      return (
        <View key={remarkKey} style={styles.remarkCard}>
          <View style={styles.remarkTop}>
            <View style={styles.authorRow}>
              <Text style={styles.authorName}>{name}</Text>
              <View style={[styles.roleBadge, roleInfo.badgeStyle]}>
                <Text style={[styles.roleText, roleInfo.textStyle]}>{roleInfo.label}</Text>
              </View>
            </View>
            {when ? <Text style={styles.time}>{when}</Text> : null}
          </View>
          <Text style={styles.remarkText}>{text}</Text>
        </View>
      );
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={styles.title} numberOfLines={1}>
                Remarks • {title}
              </Text>
              <View style={[styles.typePill, isSubject ? styles.typeSubject : styles.typeGeneral]}>
                <Text style={[styles.typeText, isSubject ? styles.typeTextSubject : styles.typeTextGeneral]}>
                  {isSubject ? 'Subject Related Note' : 'General Note'}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {desc ? (
            <View style={styles.notePreview}>
              <Text style={styles.notePreviewText}>{desc}</Text>
            </View>
          ) : null}

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            {renderRemarksContent()}
          </ScrollView>

          {canAdd ? (
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                placeholder="Write a remark..."
                placeholderTextColor="#9CA3AF"
                value={draft}
                onChangeText={setDraft}
                multiline
                editable={!submitting}
              />
              <TouchableOpacity
                style={[styles.sendBtn, submitting && styles.sendDisabled]}
                onPress={handleSend}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.sendText}>Send</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.readOnlyBar}>
              <Text style={styles.readOnlyText}>
                Remarks from teacher and tutor are shown here.
              </Text>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '82%',
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerLeft: { flex: 1, paddingRight: 10 },
  title: { fontSize: 16, fontWeight: '700', color: '#111827' },
  typePill: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  typeSubject: { backgroundColor: '#DBEAFE' },
  typeGeneral: { backgroundColor: '#F3F4F6' },
  typeText: { fontSize: 10, fontWeight: '700' },
  typeTextSubject: { color: '#1D4ED8' },
  typeTextGeneral: { color: '#4B5563' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 16, fontWeight: '700', color: '#374151' },
  notePreview: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderLeftWidth: 3,
    borderLeftColor: '#2563EB',
  },
  notePreviewText: { fontSize: 13, color: '#334155', lineHeight: 19 },
  scroll: { maxHeight: 320 },
  scrollContent: { padding: 16, gap: 10 },
  loader: { marginVertical: 20 },
  empty: { textAlign: 'center', color: '#9CA3AF', fontSize: 13, marginVertical: 20 },
  remarkCard: {
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  remarkTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  authorName: { fontSize: 13, fontWeight: '700', color: '#111827' },
  roleBadge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 },
  roleTeacher: { backgroundColor: '#DCFCE7' },
  roleTutor: { backgroundColor: '#EDE9FE' },
  roleParent: { backgroundColor: '#FEF3C7' },
  roleText: { fontSize: 9, fontWeight: '800' },
  roleTextTeacher: { color: '#15803D' },
  roleTextTutor: { color: '#6D28D9' },
  roleTextParent: { color: '#B45309' },
  time: { fontSize: 10, color: '#9CA3AF' },
  remarkText: { fontSize: 13, color: '#374151', lineHeight: 19 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 96,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#F9FAFB',
  },
  sendBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.6 },
  sendText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  readOnlyBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  readOnlyText: { fontSize: 12, color: '#6B7280', textAlign: 'center' },
});
