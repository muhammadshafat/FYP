import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  getAllTutors,
  getTutorRequestClasses,
  getTutorRequestSubjects,
  submitTutorCourse,
} from '../../services/api';

// Dashboard sends: navigation.navigate(item.route, { principal })
const getPrincipalFromParams = (params) => {
  const p = params ?? {};
  const nested = p.principal ?? p.principalData ?? p.user ?? p.loggedInUser ?? null;
  if (nested && typeof nested === 'object') return nested;
  if (p.pid ?? p.Pid ?? p.principalId ?? p.id) return p;
  return {};
};

const toRows = (res) => {
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

// Safely turn any API error into a readable string
const getErrorMessage = (error, fallback) => {
  const data = error?.response?.data;
  if (typeof data === 'string' && data.trim()) return data;
  if (typeof data?.message === 'string' && data.message.trim()) return data.message;
  if (typeof data?.detail === 'string' && data.detail.trim()) return data.detail;
  if (typeof data?.title === 'string' && data.title.trim()) return data.title;
  return fallback;
};

// Allow digits and a single decimal point, max 2 decimals
const cleanFee = (value) => {
  let v = String(value).replace(/[^\d.]/g, '');
  const firstDot = v.indexOf('.');
  if (firstDot !== -1) {
    v = v.slice(0, firstDot + 1) + v.slice(firstDot + 1).replace(/\./g, '');
    const [whole, decimals = ''] = v.split('.');
    v = `${whole}.${decimals.slice(0, 2)}`;
  }
  return v;
};

export default function RequestToSchool({ navigation, route }) {
  // schoolId = principal id
  const principal = getPrincipalFromParams(route?.params);
  const schoolId = Number(
    principal.pid ?? principal.Pid ?? principal.principalId ?? principal.id ?? 0
  );

  // Optional: a tutor passed from another screen is pre-selected
  const routeTutor = route?.params?.tutor;
  const initialTutor = routeTutor
    ? {
        id: Number(routeTutor.tuid ?? routeTutor.Tuid ?? routeTutor.tutorId ?? routeTutor.id ?? 0),
        label:
          routeTutor.tname ?? routeTutor.Tname ?? routeTutor.name ?? routeTutor.Name ?? 'Selected tutor',
      }
    : null;

  const [tutors, setTutors] = useState([]);
  const [selectedTutor, setSelectedTutor] = useState(initialTutor?.id ? initialTutor : null);
  const [loadingTutors, setLoadingTutors] = useState(true);

  const [classes, setClasses] = useState([]);
  const [loadingClasses, setLoadingClasses] = useState(false);

  // [{ classId, label, loading, subjects: [{ subjectId, subjectName, selected, feePerMonth }] }]
  const [selectedClasses, setSelectedClasses] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Guards against double taps and updates after unmount
  const pendingClassIds = useRef(new Set());
  const selectedRef = useRef([]);
  selectedRef.current = selectedClasses;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Load all tutors
  useEffect(() => {
    let active = true;
    getAllTutors()
      .then((res) => {
        if (!active) return;
        const seen = new Set();
        const list = toRows(res)
          .map((t) => {
            const id = Number(t?.tuid ?? t?.Tuid ?? t?.tutorId ?? t?.TutorId ?? t?.id ?? t?.Id ?? 0);
            const name = t?.tname ?? t?.Tname ?? t?.name ?? t?.Name ?? t?.tutorName ?? t?.TutorName;
            return { id, label: (typeof name === 'string' && name.trim()) || `Tutor ${id}` };
          })
          .filter((t) => Number.isFinite(t.id) && t.id > 0 && !seen.has(t.id) && seen.add(t.id));
        setTutors(list);
      })
      .catch((error) => {
        if (active) {
          Alert.alert(
            'Could not load tutors',
            getErrorMessage(error, 'Please check your connection and try again.')
          );
        }
      })
      .finally(() => {
        if (active) setLoadingTutors(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load the principal's classes
  useEffect(() => {
    if (!schoolId) {
      Alert.alert('Principal missing', 'Please sign in again.');
      setLoadingClasses(false);
      return undefined;
    }
    let active = true;
    setLoadingClasses(true);
    getTutorRequestClasses(schoolId)
      .then((res) => {
        if (!active) return;
        const seen = new Set();
        setClasses(
          toRows(res)
            .map((item) => {
              const id = Number(item.cid ?? item.Cid);
              const name = item.cname ?? item.Cname ?? `Class ${id}`;
              const section = item.section ?? item.Section;
              return {
                classId: id,
                label: section ? `${name} - ${section}` : name,
              };
            })
            .filter((c) => Number.isFinite(c.classId) && c.classId > 0 && !seen.has(c.classId) && seen.add(c.classId))
        );
      })
      .catch((error) => {
        if (active) {
          Alert.alert(
            'Could not load classes',
            getErrorMessage(error, 'Please check your connection and try again.')
          );
        }
      })
      .finally(() => {
        if (active) setLoadingClasses(false);
      });
    return () => {
      active = false;
    };
  }, [schoolId]);

  const isClassSelected = (classId) => selectedClasses.some((c) => c.classId === classId);

  // Select / unselect a class. On select, load its subjects (all start unchecked).
  const toggleClass = useCallback(
    async (cls) => {
      // Ignore taps while this class is still loading (prevents duplicates / races)
      if (pendingClassIds.current.has(cls.classId)) return;

      if (selectedRef.current.some((c) => c.classId === cls.classId)) {
        setSelectedClasses((current) => current.filter((c) => c.classId !== cls.classId));
        return;
      }

      pendingClassIds.current.add(cls.classId);
      setSelectedClasses((current) =>
        current.some((c) => c.classId === cls.classId)
          ? current
          : [...current, { classId: cls.classId, label: cls.label, loading: true, subjects: [] }]
      );

      try {
        const res = await getTutorRequestSubjects(cls.classId);
        if (!mounted.current) return;
        const seen = new Set();
        const subjects = toRows(res)
          .map((item) => {
            const id = Number(item.sid ?? item.Sid);
            return {
              subjectId: id,
              subjectName: item.sname ?? item.Sname ?? `Subject ${id}`,
              selected: false,
              feePerMonth: '',
            };
          })
          .filter((s) => Number.isFinite(s.subjectId) && s.subjectId > 0 && !seen.has(s.subjectId) && seen.add(s.subjectId));

        setSelectedClasses((current) =>
          current.map((c) => (c.classId === cls.classId ? { ...c, loading: false, subjects } : c))
        );
      } catch (error) {
        if (!mounted.current) return;
        setSelectedClasses((current) => current.filter((c) => c.classId !== cls.classId));
        Alert.alert(
          'Could not load subjects',
          getErrorMessage(error, 'Please try selecting the class again.')
        );
      } finally {
        pendingClassIds.current.delete(cls.classId);
      }
    },
    []
  );

  const updateSubject = (classId, subjectId, patch) => {
    setSelectedClasses((current) =>
      current.map((c) =>
        c.classId === classId
          ? {
              ...c,
              subjects: c.subjects.map((s) =>
                s.subjectId === subjectId ? { ...s, ...patch } : s
              ),
            }
          : c
      )
    );
  };

  const anyLoading = useMemo(() => selectedClasses.some((c) => c.loading), [selectedClasses]);

  const submitRequest = async () => {
    if (submitting) return;

    if (!selectedTutor?.id) {
      Alert.alert('Select a tutor', 'Choose the tutor you want to assign classes to.');
      return;
    }
    if (!schoolId) {
      Alert.alert('Principal missing', 'Please sign in again.');
      return;
    }
    if (!selectedClasses.length) {
      Alert.alert('Select classes', 'Choose at least one class.');
      return;
    }
    if (anyLoading) {
      Alert.alert('Please wait', 'Subjects are still loading.');
      return;
    }

    const courses = [];
    for (const cls of selectedClasses) {
      const chosen = cls.subjects.filter((s) => s.selected);
      if (!chosen.length) {
        Alert.alert('Select subjects', `Choose at least one subject for ${cls.label}.`);
        return;
      }
      for (const subject of chosen) {
        const fee = Number(subject.feePerMonth);
        if (!subject.feePerMonth || !Number.isFinite(fee) || fee <= 0) {
          Alert.alert(
            'Monthly fee required',
            `Enter a monthly fee greater than zero for ${subject.subjectName} (${cls.label}).`
          );
          return;
        }
        courses.push({
          classId: cls.classId,
          subjectId: subject.subjectId,
          feePerMonth: fee,
        });
      }
    }

    // Server sets status itself, so it is not sent from the client.
    // The server should also verify schoolId from the auth token.
    const payload = {
      tutorId: selectedTutor.id,
      schoolId,
      courses,
    };

    setSubmitting(true);
    try {
      await submitTutorCourse(payload);
      if (!mounted.current) return;
      Alert.alert('Assigned', 'Classes were assigned to the tutor successfully.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      if (mounted.current) {
        Alert.alert(
          'Could not submit',
          getErrorMessage(error, 'Please check your connection and try again.')
        );
      }
    } finally {
      if (mounted.current) setSubmitting(false);
    }
  };

  const canSubmit = !!selectedTutor && selectedClasses.length > 0 && !anyLoading && !submitting;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Assign Classes</Text>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <Text style={styles.intro}>
            Select a tutor, then choose the classes and tick the subjects to assign.
          </Text>

          {/* Tutors */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Select Tutor</Text>
            {loadingTutors ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color="#2563EB" />
                <Text style={styles.mutedText}>Loading tutors…</Text>
              </View>
            ) : tutors.length ? (
              tutors.map((tutor) => {
                const selected = selectedTutor?.id === tutor.id;
                return (
                  <TouchableOpacity
                    key={tutor.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={[styles.tutorCard, selected && styles.tutorCardSelected]}
                    onPress={() => setSelectedTutor(tutor)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.radio, selected && styles.radioSelected]}>
                      {selected ? <View style={styles.radioDot} /> : null}
                    </View>
                    <Text style={styles.subjectName}>{tutor.label}</Text>
                  </TouchableOpacity>
                );
              })
            ) : (
              <Text style={styles.helperText}>No tutors available.</Text>
            )}
          </View>

          {/* Classes (multi-select) */}
          {selectedTutor ? (
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Classes</Text>
              {loadingClasses ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color="#2563EB" />
                  <Text style={styles.mutedText}>Loading classes…</Text>
                </View>
              ) : classes.length ? (
                classes.map((cls) => {
                  const selected = isClassSelected(cls.classId);
                  const entry = selectedClasses.find((c) => c.classId === cls.classId);
                  return (
                    <View key={cls.classId} style={styles.classCard}>
                      <TouchableOpacity
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: selected }}
                        style={styles.subjectSelectRow}
                        onPress={() => toggleClass(cls)}
                      >
                        <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
                          {selected ? <Text style={styles.checkboxTick}>✓</Text> : null}
                        </View>
                        <Text style={styles.subjectName}>{cls.label}</Text>
                      </TouchableOpacity>

                      {selected && entry ? (
                        <View style={styles.subjectsBox}>
                          {entry.loading ? (
                            <View style={styles.loadingRow}>
                              <ActivityIndicator color="#2563EB" />
                              <Text style={styles.mutedText}>Loading subjects…</Text>
                            </View>
                          ) : entry.subjects.length ? (
                            entry.subjects.map((subject) => (
                              <View key={subject.subjectId} style={styles.subjectCard}>
                                <TouchableOpacity
                                  accessibilityRole="checkbox"
                                  accessibilityState={{ checked: subject.selected }}
                                  style={styles.subjectSelectRow}
                                  onPress={() =>
                                    updateSubject(cls.classId, subject.subjectId, {
                                      selected: !subject.selected,
                                    })
                                  }
                                >
                                  <View
                                    style={[
                                      styles.checkbox,
                                      subject.selected && styles.checkboxSelected,
                                    ]}
                                  >
                                    {subject.selected ? (
                                      <Text style={styles.checkboxTick}>✓</Text>
                                    ) : null}
                                  </View>
                                  <Text style={styles.subjectName}>{subject.subjectName}</Text>
                                </TouchableOpacity>
                                {subject.selected ? (
                                  <View style={styles.feeRow}>
                                    <Text style={styles.feeLabel}>Monthly fee</Text>
                                    <TextInput
                                      style={styles.feeInput}
                                      value={subject.feePerMonth}
                                      onChangeText={(value) =>
                                        updateSubject(cls.classId, subject.subjectId, {
                                          feePerMonth: cleanFee(value),
                                        })
                                      }
                                      placeholder="0.00"
                                      placeholderTextColor="#94A3B8"
                                      keyboardType="decimal-pad"
                                      maxLength={10}
                                    />
                                  </View>
                                ) : null}
                              </View>
                            ))
                          ) : (
                            <Text style={styles.helperText}>
                              No subjects are assigned to this class yet.
                            </Text>
                          )}
                        </View>
                      ) : null}
                    </View>
                  );
                })
              ) : (
                <Text style={styles.helperText}>No classes are linked to this school yet.</Text>
              )}
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSubmit }}
            disabled={!canSubmit}
            style={[styles.submitButton, !canSubmit && styles.submitDisabled]}
            onPress={submitRequest}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitButtonText}>Assign to tutor</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
  flex: { flex: 1 },
  header: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: { width: 40, height: 40, alignItems: 'flex-start', justifyContent: 'center' },
  backButtonText: { color: '#2563EB', fontSize: 34, lineHeight: 38 },
  title: { flex: 1, color: '#0F172A', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  headerSpacer: { width: 40 },
  content: { padding: 18, paddingBottom: 28 },
  intro: { color: '#64748B', fontSize: 14, lineHeight: 20, marginBottom: 20 },
  fieldGroup: { marginBottom: 20 },
  label: { color: '#0F172A', fontSize: 14, fontWeight: '700', marginBottom: 8 },
  helperText: { color: '#64748B', fontSize: 12, marginTop: 8 },
  loadingRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10 },
  mutedText: { color: '#64748B', fontSize: 13 },
  tutorCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 14, marginBottom: 9 },
  tutorCardSelected: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#94A3B8', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  radioSelected: { borderColor: '#2563EB' },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#2563EB' },
  classCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 12, marginBottom: 10 },
  subjectsBox: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  subjectCard: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 10, marginBottom: 8 },
  subjectSelectRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: '#94A3B8', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  checkboxSelected: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  checkboxTick: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  subjectName: { flex: 1, color: '#0F172A', fontSize: 14, fontWeight: '600' },
  feeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  feeLabel: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  feeInput: { width: 118, height: 40, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 9, paddingHorizontal: 10, color: '#0F172A', textAlign: 'right' },
  footer: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  submitButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2563EB', borderRadius: 12 },
  submitDisabled: { opacity: 0.5 },
  submitButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});