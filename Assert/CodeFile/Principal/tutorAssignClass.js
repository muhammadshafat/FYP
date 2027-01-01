import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
import {
  getAllTutors,
  getBaseClasses,
  getSubjectsByBaseClass,
  getTutorSchoolRequestsByTutor,
  submitTutorCourse,
} from '../../services/api';

// Helper functions
// Returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i];
    if (value !== null && value !== undefined) {
      return value;
    }
  }
  return fallback;
}

// Safely checks if an object has its own key
function hasKey(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

// Dashboard sends: navigation.navigate(item.route, { principal })
function getPrincipalFromParams(params) {
  const p = firstDefined([params], {});
  const nested = firstDefined(
    [p.principal, p.principalData, p.user, p.loggedInUser],
    null
  );
  if (nested && typeof nested === 'object') return nested;
  if (firstDefined([p.pid, p.Pid, p.principalId, p.id])) return p;
  return {};
}

function toRows(res) {
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
}

function getErrorMessage(error, fallback) {
  const data = error?.response?.data;
  if (typeof data === 'string' && data.trim()) return data;
  if (typeof data?.message === 'string' && data.message.trim()) return data.message;
  if (typeof data?.detail === 'string' && data.detail.trim()) return data.detail;
  if (typeof data?.title === 'string' && data.title.trim()) return data.title;
  return fallback;
}

// Allow digits and a single decimal point, max 2 decimals
function cleanFee(value) {
  let v = String(value).replace(/[^\d.]/g, '');
  const firstDot = v.indexOf('.');
  if (firstDot !== -1) {
    v = v.slice(0, firstDot + 1) + v.slice(firstDot + 1).replace(/\./g, '');
    const parts = v.split('.');
    const whole = parts[0];
    const decimals = parts[1] || '';
    v = `${whole}.${decimals.slice(0, 2)}`;
  }
  return v;
}

function makeSubjectKey(baseClassId, subjectName) {
  return `${Number(baseClassId)}|${String(subjectName || '').trim().toLowerCase()}`;
}

export default function RequestToSchool({ navigation, route }) {
  // schoolId = principal id
  const principal = getPrincipalFromParams(route?.params);
  const schoolId = Number(
    firstDefined(
      [principal.pid, principal.Pid, principal.principalId, principal.id],
      0
    )
  );

  // Optional: a tutor passed from another screen is pre-selected
  const routeTutor = route?.params?.tutor;
  let initialTutor = null;
  if (routeTutor) {
    initialTutor = {
      id: Number(
        firstDefined(
          [routeTutor.tuid, routeTutor.Tuid, routeTutor.tutorId, routeTutor.id],
          0
        )
      ),
      label: firstDefined(
        [routeTutor.tname, routeTutor.Tname, routeTutor.name, routeTutor.Name],
        'Selected tutor'
      ),
    };
  }

  // State variables
  const [tutors, setTutors] = useState([]);
  const [selectedTutor, setSelectedTutor] = useState(
    initialTutor && initialTutor.id ? initialTutor : null
  );
  const [loadingTutors, setLoadingTutors] = useState(true);

  const [classes, setClasses] = useState([]);
  const [loadingClasses, setLoadingClasses] = useState(false);

  // Lookup object of existing (baseClassId|subjectNameLower) entries in Tutor_request_school for selectedTutor
  const [existingSubjectKeys, setExistingSubjectKeys] = useState({});
  const [loadingExisting, setLoadingExisting] = useState(false);

  // [{ classId (base class.cid), label (class name only), loading, bulkFee, totalSubjectCount, subjects: [{ subjectId, subjectName, selected, feePerMonth }] }]
  const [selectedClasses, setSelectedClasses] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Tracks classes currently loading subjects so fast double-taps are ignored
  const pendingClassIds = useRef([]);
  // Always holds the latest selectedClasses list inside async functions
  const selectedRef = useRef([]);
  selectedRef.current = selectedClasses;
  // Always holds the latest existing subject keys inside async functions
  const existingKeysRef = useRef(existingSubjectKeys);
  existingKeysRef.current = existingSubjectKeys;
  // Tracks whether this screen is still open before updating state after an API call
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Load data from backend
  // Kept in useCallback because it is used in useFocusEffect's dependency array
  const loadExistingForTutor = useCallback(
    async (tutorId) => {
      if (!tutorId) {
        setExistingSubjectKeys({});
        return {};
      }
      setLoadingExisting(true);
      try {
        const res = await getTutorSchoolRequestsByTutor(tutorId);
        const rows = toRows(res);
        const existingMap = {};

        for (let i = 0; i < rows.length; i += 1) {
          const row = rows[i];
          const rowSchoolId = Number(firstDefined([row.schoolId, row.SchoolId], 0));
          if (schoolId > 0 && rowSchoolId > 0 && rowSchoolId !== schoolId) continue;

          const baseClassId = Number(
            firstDefined([row.baseClassId, row.BaseClassId, row.classId, row.ClassId], 0)
          );
          const subjectName = firstDefined([row.subjectName, row.SubjectName], '');
          if (baseClassId > 0 && subjectName) {
            existingMap[makeSubjectKey(baseClassId, subjectName)] = true;
          }
        }

        if (mounted.current) {
          setExistingSubjectKeys(existingMap);
          // Also prune any already-expanded class subjects that now exist in DB
          setSelectedClasses((current) =>
            current.map((c) => ({
              ...c,
              subjects: c.subjects.filter(
                (s) => !hasKey(existingMap, makeSubjectKey(c.classId, s.subjectName))
              ),
            }))
          );
        }
        return existingMap;
      } catch {
        if (mounted.current) setExistingSubjectKeys({});
        return {};
      } finally {
        if (mounted.current) setLoadingExisting(false);
      }
    },
    [schoolId]
  );

  // Refresh existing entries whenever screen regains focus (e.g. after row deleted from table)
  // useFocusEffect requires useCallback so it only re-subscribes when dependencies change
  useFocusEffect(
    useCallback(() => {
      if (selectedTutor?.id) {
        loadExistingForTutor(selectedTutor.id);
      }
    }, [selectedTutor?.id, loadExistingForTutor])
  );

  // Load all tutors
  useEffect(() => {
    let active = true;
    getAllTutors()
      .then((res) => {
        if (!active) return;
        const rows = toRows(res);
        const seenIds = {};
        const list = [];

        for (let i = 0; i < rows.length; i += 1) {
          const t = rows[i];
          const id = Number(
            firstDefined([t?.tuid, t?.Tuid, t?.tutorId, t?.TutorId, t?.id, t?.Id], 0)
          );
          const rawName = firstDefined([
            t?.tname,
            t?.Tname,
            t?.name,
            t?.Name,
            t?.tutorName,
            t?.TutorName,
          ]);
          const label =
            typeof rawName === 'string' && rawName.trim() ? rawName.trim() : `Tutor ${id}`;

          if (Number.isFinite(id) && id > 0 && !hasKey(seenIds, id)) {
            seenIds[id] = true;
            list.push({ id, label });
          }
        }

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

  // Load base classes only (NO sections — assignment applies to all sections of that class)
  useEffect(() => {
    if (!schoolId) {
      Alert.alert('Principal missing', 'Please sign in again.');
      setLoadingClasses(false);
      return undefined;
    }
    let active = true;
    setLoadingClasses(true);
    getBaseClasses(schoolId)
      .then((res) => {
        if (!active) return;
        const rows = toRows(res);
        const seenIds = {};
        const list = [];

        for (let i = 0; i < rows.length; i += 1) {
          const item = rows[i];
          const id = Number(firstDefined([item.cid, item.Cid]));
          const name = String(firstDefined([item.cname, item.Cname], `Class ${id}`)).trim();

          if (Number.isFinite(id) && id > 0 && !hasKey(seenIds, id)) {
            seenIds[id] = true;
            list.push({ classId: id, label: name });
          }
        }

        setClasses(list);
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

  // Button and form handlers
  function handleSelectTutor(tutor) {
    if (selectedTutor?.id === tutor.id) return;
    setSelectedTutor(tutor);
    setSelectedClasses([]);
    loadExistingForTutor(tutor.id);
  }

  function isClassSelected(classId) {
    return selectedClasses.some((c) => c.classId === classId);
  }

  async function toggleClass(cls) {
    if (pendingClassIds.current.includes(cls.classId)) return;

    if (selectedRef.current.some((c) => c.classId === cls.classId)) {
      setSelectedClasses((current) => current.filter((c) => c.classId !== cls.classId));
      return;
    }

    pendingClassIds.current.push(cls.classId);
    setSelectedClasses((current) => {
      if (current.some((c) => c.classId === cls.classId)) {
        return current;
      }
      return [
        ...current,
        {
          classId: cls.classId,
          label: cls.label,
          loading: true,
          bulkFee: '',
          totalSubjectCount: 0,
          subjects: [],
        },
      ];
    });

    try {
      const res = await getSubjectsByBaseClass(cls.classId);
      if (!mounted.current) return;

      const rows = toRows(res);
      const seenNames = {};
      const allSubjects = [];

      for (let i = 0; i < rows.length; i += 1) {
        const item = rows[i];
        const id = Number(firstDefined([item.sid, item.Sid]));
        const subjectName = String(
          firstDefined([item.sname, item.Sname], `Subject ${id}`)
        ).trim();
        const nameKey = subjectName.toLowerCase();

        if (Number.isFinite(id) && id > 0 && !hasKey(seenNames, nameKey)) {
          seenNames[nameKey] = true;
          allSubjects.push({
            subjectId: id,
            subjectName,
            selected: false,
            feePerMonth: '',
          });
        }
      }

      // Hide any subject already present in Tutor_request_school for this tutor & class
      const blocked = existingKeysRef.current;
      const availableSubjects = [];
      for (let i = 0; i < allSubjects.length; i += 1) {
        const subject = allSubjects[i];
        if (!hasKey(blocked, makeSubjectKey(cls.classId, subject.subjectName))) {
          availableSubjects.push(subject);
        }
      }

      setSelectedClasses((current) =>
        current.map((c) => {
          if (c.classId !== cls.classId) return c;
          return {
            ...c,
            loading: false,
            totalSubjectCount: allSubjects.length,
            subjects: availableSubjects,
          };
        })
      );
    } catch {
      if (!mounted.current) return;
      setSelectedClasses((current) =>
        current.map((c) => {
          if (c.classId !== cls.classId) return c;
          return { ...c, loading: false, totalSubjectCount: 0, subjects: [] };
        })
      );
    } finally {
      pendingClassIds.current = pendingClassIds.current.filter((id) => id !== cls.classId);
    }
  }

  function updateSubject(classId, subjectId, patch) {
    setSelectedClasses((current) =>
      current.map((c) => {
        if (c.classId !== classId) return c;
        return {
          ...c,
          subjects: c.subjects.map((s) =>
            s.subjectId === subjectId ? { ...s, ...patch } : s
          ),
        };
      })
    );
  }

  function toggleAllSubjects(classId) {
    setSelectedClasses((current) =>
      current.map((c) => {
        if (c.classId !== classId || !c.subjects.length) return c;
        const allSelected = c.subjects.every((s) => s.selected);
        const nextSelected = !allSelected;
        return {
          ...c,
          subjects: c.subjects.map((s) => ({
            ...s,
            selected: nextSelected,
            feePerMonth: nextSelected && !s.feePerMonth && c.bulkFee ? c.bulkFee : s.feePerMonth,
          })),
        };
      })
    );
  }

  function setClassBulkFee(classId, value) {
    const cleaned = cleanFee(value);
    setSelectedClasses((current) =>
      current.map((c) => (c.classId === classId ? { ...c, bulkFee: cleaned } : c))
    );
  }

  function applyBulkFeeToClass(classId) {
    let entry = null;
    for (let i = 0; i < selectedClasses.length; i += 1) {
      if (selectedClasses[i].classId === classId) {
        entry = selectedClasses[i];
        break;
      }
    }
    if (!entry) return;

    const feeVal = Number(entry.bulkFee);
    if (!entry.bulkFee || !Number.isFinite(feeVal) || feeVal <= 0) {
      Alert.alert('Enter fee', 'Enter a monthly fee greater than zero to apply to all subjects.');
      return;
    }

    setSelectedClasses((current) =>
      current.map((c) => {
        if (c.classId !== classId) return c;
        return {
          ...c,
          subjects: c.subjects.map((s) => ({
            ...s,
            selected: true,
            feePerMonth: c.bulkFee,
          })),
        };
      })
    );
  }

  // Derived values
  let anyLoading = loadingExisting;
  for (let i = 0; i < selectedClasses.length; i += 1) {
    if (selectedClasses[i].loading) {
      anyLoading = true;
      break;
    }
  }

  const canSubmit = !!selectedTutor && selectedClasses.length > 0 && !anyLoading && !submitting;

  async function submitRequest() {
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

    for (let i = 0; i < selectedClasses.length; i += 1) {
      const cls = selectedClasses[i];
      const chosen = cls.subjects.filter((s) => s.selected);
      if (!chosen.length) {
        if (cls.subjects.length === 0) {
          continue;
        }
        Alert.alert(
          'Select subjects',
          `Choose at least one subject or tap "All Subjects" for ${cls.label}.`
        );
        return;
      }

      for (let j = 0; j < chosen.length; j += 1) {
        const subject = chosen[j];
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
          subjectName: subject.subjectName,
          allSubjects: false,
          allSections: true,
          feePerMonth: fee,
        });
      }
    }

    if (!courses.length) {
      Alert.alert('No new subjects', 'Please select at least one available subject to assign.');
      return;
    }

    const payload = {
      tutorId: selectedTutor.id,
      schoolId,
      courses,
    };

    setSubmitting(true);
    try {
      const res = await submitTutorCourse(payload);
      if (!mounted.current) return;
      await loadExistingForTutor(selectedTutor.id);
      const serverMsg =
        res?.data?.message || 'Classes were assigned to the tutor successfully.';
      Alert.alert(
        'Saved',
        `${serverMsg}\nApplies to all sections of the selected class(es).`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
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
  }

  // Render helpers
  function renderTutorCard(tutor) {
    const selected = selectedTutor?.id === tutor.id;
    return (
      <TouchableOpacity
        key={tutor.id}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        style={[styles.tutorCard, selected && styles.tutorCardSelected]}
        onPress={() => handleSelectTutor(tutor)}
        activeOpacity={0.8}
      >
        <View style={[styles.radio, selected && styles.radioSelected]}>
          {selected ? <View style={styles.radioDot} /> : null}
        </View>
        <Text style={styles.subjectName}>{tutor.label}</Text>
      </TouchableOpacity>
    );
  }

  function renderTutorsSection() {
    if (loadingTutors) {
      return (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#2563EB" />
          <Text style={styles.mutedText}>Loading tutors…</Text>
        </View>
      );
    }
    if (tutors.length === 0) {
      return <Text style={styles.helperText}>No tutors available.</Text>;
    }
    return tutors.map(renderTutorCard);
  }

  function renderSubjectCard(cls, subject) {
    function handleToggleSubject() {
      updateSubject(cls.classId, subject.subjectId, {
        selected: !subject.selected,
      });
    }

    function handleChangeFee(value) {
      updateSubject(cls.classId, subject.subjectId, {
        feePerMonth: cleanFee(value),
      });
    }

    return (
      <View key={subject.subjectId} style={styles.subjectCard}>
        <TouchableOpacity
          accessibilityRole="checkbox"
          accessibilityState={{ checked: subject.selected }}
          style={styles.subjectSelectRow}
          onPress={handleToggleSubject}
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
              onChangeText={handleChangeFee}
              placeholder="0.00"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              maxLength={10}
            />
          </View>
        ) : null}
      </View>
    );
  }

  function renderClassSubjects(cls, entry, allSubjectsSelected) {
    if (entry.loading) {
      return (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#2563EB" />
          <Text style={styles.mutedText}>Loading subjects…</Text>
        </View>
      );
    }
    if (entry.subjects.length === 0) {
      const emptyMsg =
        entry.totalSubjectCount > 0
          ? `All subjects of ${cls.label} are already added for this tutor.`
          : 'No subjects are assigned to this class yet.';
      return <Text style={styles.helperText}>{emptyMsg}</Text>;
    }
    return (
      <>
        {/* Select All Remaining Subjects + Bulk Fee Row */}
        <View style={styles.allSubjectsCard}>
          <TouchableOpacity
            accessibilityRole="checkbox"
            accessibilityState={{ checked: allSubjectsSelected }}
            style={styles.subjectSelectRow}
            onPress={() => toggleAllSubjects(cls.classId)}
          >
            <View
              style={[
                styles.checkbox,
                allSubjectsSelected && styles.checkboxSelected,
              ]}
            >
              {allSubjectsSelected ? (
                <Text style={styles.checkboxTick}>✓</Text>
              ) : null}
            </View>
            <Text style={styles.allSubjectsText}>
              All Available Subjects ({entry.subjects.length})
            </Text>
          </TouchableOpacity>

          <View style={styles.bulkFeeRow}>
            <TextInput
              style={styles.bulkFeeInput}
              value={entry.bulkFee}
              onChangeText={(value) => setClassBulkFee(cls.classId, value)}
              placeholder="Fee for all subjects"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              maxLength={10}
            />
            <TouchableOpacity
              style={styles.applyFeeBtn}
              onPress={() => applyBulkFeeToClass(cls.classId)}
            >
              <Text style={styles.applyFeeBtnText}>Apply All</Text>
            </TouchableOpacity>
          </View>
        </View>

        {entry.subjects.map((subject) => renderSubjectCard(cls, subject))}
      </>
    );
  }

  function renderClassCard(cls) {
    const selected = isClassSelected(cls.classId);
    const entry = selectedClasses.find((c) => c.classId === cls.classId);
    const allSubjectsSelected =
      !!entry &&
      entry.subjects.length > 0 &&
      entry.subjects.every((s) => s.selected);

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
          <View style={styles.flex}>
            <Text style={styles.subjectName}>{cls.label}</Text>
            <Text style={styles.allSectionsHint}>
              Valid for all sections of {cls.label}
            </Text>
          </View>
        </TouchableOpacity>

        {selected && entry ? (
          <View style={styles.subjectsBox}>
            {renderClassSubjects(cls, entry, allSubjectsSelected)}
          </View>
        ) : null}
      </View>
    );
  }

  function renderClassesSection() {
    if (loadingClasses || loadingExisting) {
      return (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#2563EB" />
          <Text style={styles.mutedText}>Loading classes…</Text>
        </View>
      );
    }
    if (classes.length === 0) {
      return <Text style={styles.helperText}>No classes are linked to this school yet.</Text>;
    }
    return classes.map(renderClassCard);
  }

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
            Select a tutor, then choose classes and available subjects. Subjects already assigned/requested for this tutor are hidden until removed from the table.
          </Text>

          {/* Tutors */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Select Tutor</Text>
            {renderTutorsSection()}
          </View>

          {/* Classes (base classes only — valid for all sections) */}
          {selectedTutor ? (
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Classes & Subjects</Text>
              {renderClassesSection()}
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
              <Text style={styles.submitButtonText}>Assign to Tutor</Text>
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
  intro: { color: '#64748B', fontSize: 14, lineHeight: 20, marginBottom: 18 },
  fieldGroup: { marginBottom: 20 },
  label: { color: '#0F172A', fontSize: 14, fontWeight: '700', marginBottom: 8 },
  helperText: { color: '#64748B', fontSize: 12, marginTop: 8 },
  loadingRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10 },
  mutedText: { color: '#64748B', fontSize: 13 },
  tutorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 9,
  },
  tutorCardSelected: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  radioSelected: { borderColor: '#2563EB' },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#2563EB' },
  classCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  allSectionsHint: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  subjectsBox: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  allSubjectsCard: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  allSubjectsText: { flex: 1, color: '#1E40AF', fontSize: 14, fontWeight: '700' },
  bulkFeeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  bulkFeeInput: {
    flex: 1,
    height: 38,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    color: '#0F172A',
    fontSize: 13,
  },
  applyFeeBtn: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyFeeBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  subjectCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  subjectSelectRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxSelected: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  checkboxTick: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  subjectName: { flex: 1, color: '#0F172A', fontSize: 14, fontWeight: '600' },
  feeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  feeLabel: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  feeInput: {
    width: 118,
    height: 40,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 10,
    color: '#0F172A',
    textAlign: 'right',
  },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  submitButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563EB',
    borderRadius: 12,
  },
  submitDisabled: { opacity: 0.5 },
  submitButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});