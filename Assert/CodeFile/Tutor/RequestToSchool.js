import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  getBaseClasses,
  getSubjectsByBaseClass,
  getTutorRequestSchools,
  getTutorSchoolRequestsByTutor,
  submitTutorCourseRequest,
} from '../../services/api';

// Returns the first value that is not null or undefined (keeps 0 and '').
function firstDefined(values, fallback) {
  for (let i = 0; i < values.length; i++) {
    if (values[i] !== null && values[i] !== undefined) {
      return values[i];
    }
  }
  return fallback;
}

// Reusable dropdown picker modal
function OptionPicker({ label, placeholder, value, options, onSelect, disabled }) {
  // State variables
  const [visible, setVisible] = useState(false);

  // Handlers
  function openPicker() {
    setVisible(true);
  }

  function closePicker() {
    setVisible(false);
  }

  function renderOptionItem({ item }) {
    function handleOptionPress() {
      onSelect(item);
      setVisible(false);
    }

    return (
      <TouchableOpacity style={styles.optionRow} onPress={handleOptionPress}>
        <Text style={styles.optionText}>{item.label}</Text>
        {value === item.label ? (
          <Text style={styles.selectedMark}>✓</Text>
        ) : null}
      </TouchableOpacity>
    );
  }

  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        accessibilityRole="button"
        disabled={disabled}
        onPress={openPicker}
        style={[styles.picker, disabled && styles.disabledPicker]}
      >
        <Text style={value ? styles.pickerValue : styles.pickerPlaceholder}>
          {value || placeholder}
        </Text>
        <Text style={styles.chevron}>⌄</Text>
      </TouchableOpacity>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={closePicker}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.modalOverlay}
          onPress={closePicker}
        >
          <View style={styles.optionSheet}>
            <Text style={styles.optionTitle}>{label}</Text>
            {options.length ? (
              <FlatList
                data={options}
                keyExtractor={(item) => String(item.id)}
                keyboardShouldPersistTaps="handled"
                renderItem={renderOptionItem}
              />
            ) : (
              <Text style={styles.noOptions}>No options available.</Text>
            )}
            <TouchableOpacity style={styles.modalClose} onPress={closePicker}>
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

export default function RequestToSchool({ navigation, route }) {
  // Tutor info from navigation params
  const tutor = route?.params?.tutor || {};
  const tutorId = Number(firstDefined([tutor.id, tutor.tuid], 0));

  // State variables
  const [schools, setSchools] = useState([]);
  const [selectedSchool, setSelectedSchool] = useState(null);
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [selectedCourses, setSelectedCourses] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [loadingSchools, setLoadingSchools] = useState(true);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Plain object used as a lookup table: { "classId|subjectName": true }
  const [existingSubjectKeys, setExistingSubjectKeys] = useState({});

  // Helper functions
  function makeSubjectKey(baseClassId, subjectName) {
    return `${Number(baseClassId)}|${String(subjectName || '').trim().toLowerCase()}`;
  }

  function hasKey(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  // Load data from backend
  const loadExistingForTutor = async (schoolId) => {
    if (!tutorId) {
      setExistingSubjectKeys({});
      return {};
    }
    try {
      const res = await getTutorSchoolRequestsByTutor(tutorId);
      const rows = Array.isArray(res?.data) ? res.data : [];
      const keyLookup = {};
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowSchoolId = Number(firstDefined([row.schoolId, row.SchoolId], 0));
        if (schoolId > 0 && rowSchoolId > 0 && rowSchoolId !== schoolId) {
          continue;
        }
        const baseClassId = Number(
          firstDefined([row.baseClassId, row.BaseClassId, row.classId, row.ClassId], 0)
        );
        const subjectName = firstDefined([row.subjectName, row.SubjectName], '');
        if (baseClassId > 0 && subjectName) {
          keyLookup[makeSubjectKey(baseClassId, subjectName)] = true;
        }
      }
      setExistingSubjectKeys(keyLookup);
      return keyLookup;
    } catch {
      setExistingSubjectKeys({});
      return {};
    }
  };

  useEffect(() => {
    let active = true;
    getTutorRequestSchools()
      .then((res) => {
        let rows = [];
        if (Array.isArray(res.data)) {
          rows = res.data;
        } else if (Array.isArray(res.data?.data)) {
          rows = res.data.data;
        }

        const seenSchools = {};
        const uniqueSchools = [];
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const id = Number(
            firstDefined([row?.schoolId, row?.SchoolId, row?.pid, row?.Pid], undefined)
          );
          const name = firstDefined(
            [row?.name, row?.Name, row?.school, row?.School],
            undefined
          );
          const cleanedName = typeof name === 'string' ? name.trim() : '';
          if (id > 0 && cleanedName) {
            const key = cleanedName.toLocaleLowerCase();
            if (!hasKey(seenSchools, key)) {
              seenSchools[key] = true;
              uniqueSchools.push({ id, label: cleanedName, schoolId: id });
            }
          }
        }

        if (active) {
          setSchools(uniqueSchools);
        }
      })
      .catch((error) => {
        if (active) {
          Alert.alert(
            'Could not load schools',
            error?.response?.data?.message || 'Please check your connection and try again.'
          );
        }
      })
      .finally(() => {
        if (active) setLoadingSchools(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Button and picker handlers
  const handleSchoolSelect = async (school) => {
    setSelectedSchool(school);
    setClasses([]);
    setSelectedClass(null);
    setSubjects([]);
    setSelectedCourses([]);
    setOfferings([]);
    setLoadingClasses(true);
    try {
      const [res] = await Promise.all([
        getBaseClasses(school.schoolId),
        loadExistingForTutor(school.schoolId),
      ]);
      const rows = Array.isArray(res.data) ? res.data : [];
      const classList = [];
      for (let i = 0; i < rows.length; i++) {
        const item = rows[i];
        const id = firstDefined([item.cid, item.Cid], undefined);
        const name = String(firstDefined([item.cname, item.Cname], `Class ${id}`)).trim();
        classList.push({
          id,
          classId: Number(id),
          label: name,
        });
      }
      setClasses(classList);
    } catch (error) {
      Alert.alert(
        'Could not load classes',
        error?.response?.data?.message || 'Please try selecting the school again.'
      );
    } finally {
      setLoadingClasses(false);
    }
  };

  const handleClassSelect = async (classOption) => {
    setSelectedClass(classOption);
    setSubjects([]);
    setSelectedCourses([]);
    setLoadingSubjects(true);
    try {
      const [res, latestKeys] = await Promise.all([
        getSubjectsByBaseClass(classOption.classId),
        selectedSchool ? loadExistingForTutor(selectedSchool.schoolId) : Promise.resolve(existingSubjectKeys),
      ]);
      const rows = Array.isArray(res.data) ? res.data : [];
      const blocked = latestKeys || existingSubjectKeys;
      const availableSubjects = [];
      for (let i = 0; i < rows.length; i++) {
        const item = rows[i];
        const id = firstDefined([item.sid, item.Sid], undefined);
        const label = String(firstDefined([item.sname, item.Sname], `Subject ${id}`)).trim();
        const key = makeSubjectKey(classOption.classId, label);
        if (!hasKey(blocked, key)) {
          availableSubjects.push({ id: Number(id), label });
        }
      }
      setSubjects(availableSubjects);
    } catch {
      setSubjects([]);
    } finally {
      setLoadingSubjects(false);
    }
  };

  const toggleSubject = (subject) => {
    setSelectedCourses((current) => {
      const exists = current.some((course) => course.subjectId === subject.id);
      if (exists) {
        return current.filter((course) => course.subjectId !== subject.id);
      }
      return [...current, { subjectId: subject.id, subjectName: subject.label, feePerMonth: '' }];
    });
  };

  const updateMonthlyFee = (subjectId, feePerMonth) => {
    setSelectedCourses((current) =>
      current.map((course) =>
        course.subjectId === subjectId ? { ...course, feePerMonth } : course
      )
    );
  };

  const addClassOffering = () => {
    if (!selectedClass) {
      Alert.alert('Select a class', 'Choose a class before adding courses.');
      return;
    }
    if (!selectedCourses.length) {
      Alert.alert('Select a course', 'Choose at least one subject for this class.');
      return;
    }
    const hasInvalidFee = selectedCourses.some((course) => {
      const fee = Number(course.feePerMonth);
      return !course.feePerMonth || !Number.isFinite(fee) || fee <= 0;
    });
    if (hasInvalidFee) {
      Alert.alert('Monthly fee required', 'Enter a monthly fee greater than zero for every selected subject.');
      return;
    }
    if (offerings.some((offering) => offering.classId === selectedClass.classId)) {
      Alert.alert('Class already added', 'Remove the existing class entry before adding it again.');
      return;
    }

    const normalizedCourses = [];
    for (let i = 0; i < selectedCourses.length; i++) {
      const course = selectedCourses[i];
      normalizedCourses.push({
        ...course,
        feePerMonth: Number(course.feePerMonth),
      });
    }

    setOfferings((current) => [
      ...current,
      {
        classId: selectedClass.classId,
        className: selectedClass.label,
        courses: normalizedCourses,
      },
    ]);
    setSelectedClass(null);
    setSubjects([]);
    setSelectedCourses([]);
  };

  const removeOffering = (classId) => {
    setOfferings((current) => current.filter((item) => item.classId !== classId));
  };

  const submitRequest = async () => {
    if (!tutorId) {
      Alert.alert('Tutor profile missing', 'Please sign in again before submitting a school request.');
      return;
    }
    if (!selectedSchool || !offerings.length) {
      Alert.alert('Request is incomplete', 'Select a school and add at least one class with courses.');
      return;
    }

    // Flatten offerings into a single list of course requests for the API
    const courses = [];
    for (let i = 0; i < offerings.length; i++) {
      const offering = offerings[i];
      for (let j = 0; j < offering.courses.length; j++) {
        const course = offering.courses[j];
        courses.push({
          classId: offering.classId,
          subjectId: course.subjectId,
          subjectName: course.subjectName,
          allSections: true,
          feePerMonth: course.feePerMonth,
        });
      }
    }

    const payload = {
      tutorId,
      schoolId: selectedSchool.schoolId,
      school: selectedSchool.label,
      courses,
    };

    setSubmitting(true);
    try {
      await submitTutorCourseRequest(payload);
      Alert.alert('Request submitted', 'Your school course request was sent successfully.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      const responseMessage = error?.response?.data?.message || error?.response?.data;
      Alert.alert(
        'Could not submit request',
        typeof responseMessage === 'string'
          ? responseMessage
          : 'Please check your connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Derived data for display
  const classOptions = classes.map((item) => ({
    id: item.id,
    label: item.label,
    classId: item.classId,
  }));

  const selectedCourseIds = [];
  for (let i = 0; i < selectedCourses.length; i++) {
    selectedCourseIds.push(selectedCourses[i].subjectId);
  }

  // Render helpers
  function renderSubjectCard(subject) {
    const selected = selectedCourseIds.includes(subject.id);
    const course = selectedCourses.find((item) => item.subjectId === subject.id);

    function handleToggle() {
      toggleSubject(subject);
    }

    function handleFeeChange(value) {
      updateMonthlyFee(subject.id, value.replace(/[^\d.]/g, ''));
    }

    return (
      <View key={subject.id} style={styles.subjectCard}>
        <TouchableOpacity
          accessibilityRole="checkbox"
          accessibilityState={{ checked: selected }}
          style={styles.subjectSelectRow}
          onPress={handleToggle}
        >
          <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
            {selected ? <Text style={styles.checkboxTick}>✓</Text> : null}
          </View>
          <Text style={styles.subjectName}>{subject.label}</Text>
        </TouchableOpacity>
        {selected ? (
          <View style={styles.feeRow}>
            <Text style={styles.feeLabel}>Monthly fee</Text>
            <TextInput
              style={styles.feeInput}
              value={course?.feePerMonth || ''}
              onChangeText={handleFeeChange}
              placeholder="0.00"
              keyboardType="decimal-pad"
              maxLength={10}
            />
          </View>
        ) : null}
      </View>
    );
  }

  function renderOfferingCard(offering) {
    function handleRemove() {
      removeOffering(offering.classId);
    }

    return (
      <View key={offering.classId} style={styles.offeringCard}>
        <View style={styles.offeringHeader}>
          <Text style={styles.offeringTitle}>{offering.className}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Remove ${offering.className}`}
            onPress={handleRemove}
          >
            <Text style={styles.removeText}>Remove</Text>
          </TouchableOpacity>
        </View>
        {offering.courses.map((course) => (
          <View key={course.subjectId} style={styles.offeringCourseRow}>
            <Text style={styles.offeringCourseName}>{course.subjectName}</Text>
            <Text style={styles.offeringFee}>PKR {course.feePerMonth.toFixed(2)} / month</Text>
          </View>
        ))}
      </View>
    );
  }

  function handleGoBack() {
    navigation.goBack();
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={handleGoBack}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Request to School</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>Choose the school and courses you want to offer.</Text>

        <View style={styles.fieldGroup}>
          {loadingSchools ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color="#2563EB" />
              <Text style={styles.mutedText}>Loading schools…</Text>
            </View>
          ) : (
            <OptionPicker
              label="School"
              placeholder="Select a school"
              value={selectedSchool?.label}
              options={schools}
              onSelect={handleSchoolSelect}
            />
          )}
        </View>

        {selectedSchool ? (
          <View style={styles.fieldGroup}>
            {loadingClasses ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color="#2563EB" />
                <Text style={styles.mutedText}>Loading classes…</Text>
              </View>
            ) : (
              <OptionPicker
                label="Class"
                placeholder="Select a class"
                value={selectedClass?.label}
                options={classOptions}
                onSelect={handleClassSelect}
                disabled={!classes.length}
              />
            )}
            {!loadingClasses && !classes.length ? (
              <Text style={styles.helperText}>No classes are linked to this school yet.</Text>
            ) : null}
          </View>
        ) : null}

        {selectedClass ? (
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Subjects for {selectedClass.label}</Text>
            {loadingSubjects ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color="#2563EB" />
                <Text style={styles.mutedText}>Loading subjects…</Text>
              </View>
            ) : subjects.length ? (
              subjects.map(renderSubjectCard)
            ) : (
              <Text style={styles.helperText}>No subjects are assigned to this class yet.</Text>
            )}
            {subjects.length > 0 ? (
              <TouchableOpacity style={styles.addClassButton} onPress={addClassOffering}>
                <Text style={styles.addClassButtonText}>Add this class to request</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {offerings.length ? (
          <View style={styles.offeringsSection}>
            <Text style={styles.sectionTitle}>Classes in this request</Text>
            {offerings.map(renderOfferingCard)}
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          accessibilityRole="button"
          disabled={submitting || !offerings.length}
          style={[styles.submitButton, (!offerings.length || submitting) && styles.submitDisabled]}
          onPress={submitRequest}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.submitButtonText}>Send request to school</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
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
  picker: {
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  disabledPicker: { opacity: 0.55 },
  pickerValue: { color: '#0F172A', fontSize: 14, fontWeight: '600' },
  pickerPlaceholder: { color: '#94A3B8', fontSize: 14 },
  chevron: { color: '#64748B', fontSize: 21 },
  helperText: { color: '#64748B', fontSize: 12, marginTop: 8 },
  loadingRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10 },
  mutedText: { color: '#64748B', fontSize: 13 },
  modalOverlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(15,23,42,0.45)' },
  optionSheet: { maxHeight: '75%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16 },
  optionTitle: { color: '#0F172A', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  optionRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  optionText: { color: '#1E293B', fontSize: 14 },
  selectedMark: { color: '#2563EB', fontSize: 18, fontWeight: '700' },
  noOptions: { color: '#64748B', paddingVertical: 18 },
  modalClose: { alignItems: 'center', paddingVertical: 12, marginTop: 6 },
  modalCloseText: { color: '#2563EB', fontWeight: '700' },
  subjectCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 12, marginBottom: 9 },
  subjectSelectRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: '#94A3B8', alignItems: 'center', justifyContent: 'center' },
  checkboxSelected: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  checkboxTick: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  subjectName: { flex: 1, color: '#0F172A', fontSize: 14, fontWeight: '600' },
  feeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  feeLabel: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  feeInput: { width: 118, height: 40, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 9, paddingHorizontal: 10, color: '#0F172A', textAlign: 'right' },
  addClassButton: { alignItems: 'center', padding: 13, borderRadius: 11, borderWidth: 1, borderColor: '#2563EB', marginTop: 4 },
  addClassButtonText: { color: '#2563EB', fontSize: 14, fontWeight: '700' },
  offeringsSection: { marginTop: 4 },
  sectionTitle: { color: '#0F172A', fontSize: 16, fontWeight: '700', marginBottom: 10 },
  offeringCard: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 13, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 9 },
  offeringHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8, marginBottom: 4, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  offeringTitle: { color: '#0F172A', fontSize: 14, fontWeight: '700', flex: 1 },
  removeText: { color: '#DC2626', fontSize: 12, fontWeight: '600', paddingLeft: 10 },
  offeringCourseRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 6, gap: 8 },
  offeringCourseName: { color: '#475569', fontSize: 12, flex: 1 },
  offeringFee: { color: '#15803D', fontSize: 12, fontWeight: '600' },
  footer: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  submitButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2563EB', borderRadius: 12 },
  submitDisabled: { opacity: 0.5 },
  submitButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
