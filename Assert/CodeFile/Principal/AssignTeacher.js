import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    Modal,
    FlatList,
    Alert,
    ActivityIndicator,
    ScrollView,
    StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
    getAllClasses,
    getAllTeachers,
    getSubjectsByClass,
    assignTeacher,
    getTeachesDetails,
    deleteTeaches,
} from '../../services/api';
import {
    extractApiError,
    formatClassLabel,
    sortClasses,
    toList,
} from './principalHelpers';
import ClassTeacherView from './ClassTeacher';

// ─── Small helper functions ─────────────────────────────────────────────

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

// ─── Validation / error helpers ─────────────────────────────────────────

function isValidId(value) {
    return Number.isInteger(value) && value > 0;
}

function getClassError(item) {
    if (!item) return 'Please select a class.';
    if (!isValidId(item.id)) return 'The selected class is not valid. Please choose it again.';
    return '';
}

function getTeacherError(item) {
    if (!item) return 'Please select a teacher.';
    if (!isValidId(item.id)) return 'The selected teacher is not valid. Please choose again.';
    return '';
}

function getSubjectError(item, classSelected) {
    if (!classSelected) return 'Please select a class first.';
    if (!item) return 'Please select a subject.';
    if (!isValidId(item.id)) return 'The selected subject is not valid. Please choose it again.';
    return '';
}

function getLoadErrorMessage(error, what) {
    if (!error?.response) {
        return `Could not load ${what}. Please check your internet connection and try again.`;
    }
    return `Could not load ${what}. Please try again in a moment.`;
}

function getSaveErrorMessage(error) {
    if (!error?.response) {
        return 'Could not reach the server. Please check your internet connection and try again.';
    }

    const status = error.response.status;
    const data = error.response.data;

    const raw = [
        typeof data === 'string' ? data : '',
        data?.message,
        data?.Message,
        data?.error,
        data?.detail,
        data?.title,
        data?.innerException,
        data?.exception,
        data?.errors ? JSON.stringify(data.errors) : '',
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

    if (data?.code === 'ALREADY_APPOINTED' || raw.includes('already appointed')) {
        return data?.message || 'This teacher is already appointed for this subject and class.';
    }

    const looksDuplicate =
        status === 409 ||
        raw.includes('duplicate') ||
        raw.includes('already assigned') ||
        raw.includes('already exist') ||
        raw.includes('unique') ||
        raw.includes('1062');

    if (looksDuplicate) {
        return 'A teacher is already appointed for this subject in this class. Duplicate entry is not allowed.';
    }

    const looksMissingRecord =
        raw.includes('foreign key') ||
        raw.includes('1452') ||
        raw.includes('not found') ||
        raw.includes('does not exist') ||
        status === 404;

    if (looksMissingRecord) {
        return 'The selected class, teacher or subject no longer exists. Please go back, reopen this screen and try again.';
    }

    if (status === 400 || status === 422) {
        if (typeof data === 'string' && data.length > 0 && data.length < 150) {
            return data;
        }
        if (data?.message) return data.message;
        return 'Some of the selections are not valid. Please check them and try again.';
    }

    if (status === 401 || status === 403) {
        return 'You do not have permission to assign teachers.';
    }

    return 'Something went wrong while saving. Please try again in a moment.';
}

function normalizeAssignment(row) {
    return {
        id: Number(firstDefined([row?.id, row?.Id], 0)),
        cid: Number(firstDefined([row?.cid, row?.Cid], 0)),
        cname: String(firstDefined([row?.cname, row?.Cname], '')).trim(),
        section: String(firstDefined([row?.section, row?.Section], '')).trim(),
        sid: Number(firstDefined([row?.sid, row?.Sid], 0)),
        sname: String(firstDefined([row?.sname, row?.Sname], '')).trim(),
        tid: Number(firstDefined([row?.tid, row?.Tid], 0)),
        tname: String(firstDefined([row?.tname, row?.Tname], '')).trim(),
    };
}

function sortAssignments(list) {
    return [...list].sort((a, b) => {
        const gradeA = parseInt(a.cname.match(/\d+/)?.[0] || '0', 10);
        const gradeB = parseInt(b.cname.match(/\d+/)?.[0] || '0', 10);
        if (gradeA !== gradeB) return gradeA - gradeB;

        const nameCmp = a.cname.localeCompare(b.cname);
        if (nameCmp !== 0) return nameCmp;

        const secCmp = a.section.localeCompare(b.section);
        if (secCmp !== 0) return secCmp;

        const subjCmp = a.sname.localeCompare(b.sname);
        if (subjCmp !== 0) return subjCmp;

        return a.tname.localeCompare(b.tname);
    });
}

function findDuplicateAssignment(list, classId, subjectId, teacherId) {
    const matches = [];
    for (let i = 0; i < list.length; i += 1) {
        const item = list[i];
        if (item.cid === classId && item.sid === subjectId) {
            matches.push(item);
        }
    }

    if (matches.length === 0) return null;

    for (let i = 0; i < matches.length; i += 1) {
        if (matches[i].tid === teacherId) {
            return { type: 'same_teacher', existing: matches[i] };
        }
    }

    return { type: 'other_teacher', existing: matches[0] };
}

// ─── Screen ─────────────────────────────────────────────────────────────

export default function AssignTeacherScreen({ navigation }) {
    // State variables
    const [activeTab, setActiveTab] = useState('subject'); // 'subject' | 'classTeacher'

    const [classes, setClasses] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [assignments, setAssignments] = useState([]);

    const [selectedClass, setSelectedClass] = useState(null);
    const [selectedTeacher, setSelectedTeacher] = useState(null);
    const [selectedSubject, setSelectedSubject] = useState(null);

    const [openList, setOpenList] = useState(null);
    const [loading, setLoading] = useState(false);
    const [loadingSubjects, setLoadingSubjects] = useState(false);

    // Existing subject-teacher removal modal state
    const [showExistingModal, setShowExistingModal] = useState(false);
    const [loadingAssignments, setLoadingAssignments] = useState(false);
    const [deletingId, setDeletingId] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');

    // Inline errors, shown under each dropdown
    const [errors, setErrors] = useState({ cls: '', teacher: '', subject: '' });

    // Ignores a slow subjects response if the user has already picked another class
    const subjectRequestId = useRef(0);

    function setFieldError(field, message) {
        setErrors((prev) => ({ ...prev, [field]: message }));
    }

    // Load data from backend
    // Kept in useCallback because it is used in useEffect's dependency array
    const fetchAssignments = useCallback(async ({ silent = false } = {}) => {
        if (!silent) setLoadingAssignments(true);
        try {
            const response = await getTeachesDetails();
            const rawList = toList(response);
            const normalized = [];

            for (let i = 0; i < rawList.length; i += 1) {
                const item = normalizeAssignment(rawList[i]);
                if (item.id > 0 && item.cid > 0 && item.sid > 0 && item.tid > 0) {
                    normalized.push(item);
                }
            }

            const list = sortAssignments(normalized);
            setAssignments(list);
            return list;
        } catch (error) {
            console.log('Load teaches details error:', error?.response?.data || error.message);
            if (!silent) {
                Alert.alert('Error', getLoadErrorMessage(error, 'existing subject teachers'));
            }
            return null;
        } finally {
            if (!silent) setLoadingAssignments(false);
        }
    }, []);

    // Kept in useCallback because it is used in useEffect's dependency array
    const loadClasses = useCallback(async () => {
        try {
            const response = await getAllClasses();
            const data = toList(response);
            const formatted = [];

            for (let i = 0; i < data.length; i += 1) {
                const c = data[i];
                const className = firstDefined([c.cname, c.Cname, c.name], '');
                formatted.push({
                    id: Number(firstDefined([c.cid, c.Cid, c.id])),
                    cname: className,
                    name: className,
                    section: firstDefined([c.section, c.Section], ''),
                });
            }

            setClasses(sortClasses(formatted));
        } catch (error) {
            console.log('Load classes error:', error?.response?.data || error.message);
            Alert.alert('Error', getLoadErrorMessage(error, 'classes'));
        }
    }, []);

    // Kept in useCallback because it is used in useEffect's dependency array
    const loadTeachers = useCallback(async () => {
        try {
            const response = await getAllTeachers();
            const data = toList(response);
            const formatted = [];

            for (let i = 0; i < data.length; i += 1) {
                const t = data[i];
                formatted.push({
                    id: Number(firstDefined([t.tid, t.id, t.teacherId])),
                    name: firstDefined([t.tname, t.name, t.teacherName], ''),
                });
            }

            setTeachers(formatted);
        } catch (error) {
            console.log('Load teachers error:', error?.response?.data || error.message);
            Alert.alert('Error', getLoadErrorMessage(error, 'teachers'));
        }
    }, []);

    useEffect(() => {
        loadClasses();
        loadTeachers();
        fetchAssignments({ silent: true });
    }, [loadClasses, loadTeachers, fetchAssignments]);

    // Derived values
    // Lookup object of subjectId -> existing assignment for the currently selected class
    const existingBySubjectForClass = {};
    if (selectedClass) {
        for (let i = 0; i < assignments.length; i += 1) {
            const a = assignments[i];
            if (a.cid === selectedClass.id && !hasKey(existingBySubjectForClass, a.sid)) {
                existingBySubjectForClass[a.sid] = a;
            }
        }
    }

    let currentConflict = null;
    if (selectedClass && selectedSubject) {
        let selectedTeacherId = -1;
        if (selectedTeacher && selectedTeacher.id !== null && selectedTeacher.id !== undefined) {
            selectedTeacherId = selectedTeacher.id;
        }
        currentConflict = findDuplicateAssignment(
            assignments,
            selectedClass.id,
            selectedSubject.id,
            selectedTeacherId
        );
    }

    const filteredAssignments = getFilteredAssignments();
    function getFilteredAssignments() {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return assignments;

        const matches = [];
        for (let i = 0; i < assignments.length; i += 1) {
            const item = assignments[i];
            const classLabel = formatClassLabel(item).toLowerCase();
            if (
                item.tname.toLowerCase().includes(q) ||
                item.sname.toLowerCase().includes(q) ||
                classLabel.includes(q)
            ) {
                matches.push(item);
            }
        }
        return matches;
    }

    // Button and form handlers
    async function chooseClass(item) {
        const requestId = ++subjectRequestId.current;

        setSelectedClass(item);
        setSelectedSubject(null);
        setSubjects([]);
        setOpenList(null);
        setErrors((prev) => ({ ...prev, cls: '', subject: '' }));
        setLoadingSubjects(true);

        try {
            const response = await getSubjectsByClass(item.id);
            if (requestId !== subjectRequestId.current) return;

            const data = toList(response);
            const formatted = [];

            for (let i = 0; i < data.length; i += 1) {
                const s = data[i];
                formatted.push({
                    id: Number(firstDefined([s.sid, s.Sid, s.id, s.subjectId])),
                    name: firstDefined([s.sname, s.Sname, s.name, s.subjectName], ''),
                });
            }

            setSubjects(formatted);
        } catch (error) {
            if (requestId !== subjectRequestId.current) return;
            console.log('Load subjects error:', error?.response?.data || error.message);
            Alert.alert('Error', getLoadErrorMessage(error, 'subjects for this class'));
        } finally {
            if (requestId === subjectRequestId.current) setLoadingSubjects(false);
        }
    }

    function openRemoveModal() {
        setSearchQuery('');
        setShowExistingModal(true);
        fetchAssignments();
    }

    function validateForm() {
        const next = {
            cls: getClassError(selectedClass),
            teacher: getTeacherError(selectedTeacher),
            subject: getSubjectError(selectedSubject, !!selectedClass),
        };
        setErrors(next);

        const firstError = Object.values(next).find(Boolean);
        if (firstError) {
            Alert.alert('Please check the form', firstError);
            return false;
        }
        return true;
    }

    async function handleSave() {
        if (loading || !validateForm()) return;

        setLoading(true);

        try {
            // Check against latest assignments from the server before saving
            const latest = await fetchAssignments({ silent: true });
            let activeList = assignments;
            if (latest !== null && latest !== undefined) {
                activeList = latest;
            }

            const duplicate = findDuplicateAssignment(
                activeList,
                selectedClass.id,
                selectedSubject.id,
                selectedTeacher.id
            );

            const classLabel = formatClassLabel(selectedClass);

            if (duplicate) {
                if (duplicate.type === 'same_teacher') {
                    const msg = `${selectedTeacher.name} is already appointed for ${selectedSubject.name} in ${classLabel}.`;
                    setFieldError('subject', msg);
                    Alert.alert('Already Appointed', msg);
                    return;
                }

                const existingName = duplicate.existing?.tname || 'Another teacher';
                const msg = `${existingName} is already appointed for ${selectedSubject.name} in ${classLabel}. Duplicate entry is not allowed.`;
                setFieldError('subject', msg);
                Alert.alert('Duplicate Entry Not Allowed', msg, [
                    { text: 'Remove Existing', onPress: openRemoveModal },
                    { text: 'OK', style: 'cancel' },
                ]);
                return;
            }

            const payload = {
                cid: selectedClass.id,
                tid: selectedTeacher.id,
                sid: selectedSubject.id,
                subjectId: selectedSubject.id,
            };

            await assignTeacher(payload);
            await fetchAssignments({ silent: true });

            Alert.alert(
                'Success',
                `${selectedTeacher.name} assigned to ${selectedSubject.name} in ${classLabel}.`
            );

            subjectRequestId.current += 1;
            setSelectedClass(null);
            setSelectedTeacher(null);
            setSelectedSubject(null);
            setSubjects([]);
            setErrors({ cls: '', teacher: '', subject: '' });
        } catch (error) {
            console.log('Assign teacher error:', error?.response?.data || error.message);

            const message = getSaveErrorMessage(error);
            const isAlreadyAppointed =
                message.toLowerCase().includes('already appointed') ||
                error?.response?.data?.code === 'ALREADY_APPOINTED';
            const isDuplicate =
                isAlreadyAppointed ||
                error?.response?.status === 409 ||
                message.toLowerCase().includes('duplicate');

            if (isDuplicate) setFieldError('subject', message);

            let alertTitle = 'Could not save';
            if (isAlreadyAppointed) {
                alertTitle = 'Already Appointed';
            } else if (isDuplicate) {
                alertTitle = 'Duplicate Entry Not Allowed';
            }

            Alert.alert(alertTitle, message);
        } finally {
            setLoading(false);
        }
    }

    function confirmDeleteAssignment(item) {
        const classLabel = formatClassLabel(item) || 'Unknown Class';
        Alert.alert(
            'Remove Subject Teacher',
            `Are you sure you want to remove ${item.tname || 'this teacher'} from ${item.sname || 'this subject'} (${classLabel})?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => handleDeleteAssignment(item),
                },
            ]
        );
    }

    async function handleDeleteAssignment(item) {
        if (deletingId !== null) return;
        setDeletingId(item.id);
        try {
            await deleteTeaches(item.id);
            setAssignments((prev) => prev.filter((a) => a.id !== item.id));
            setFieldError('subject', '');
            Alert.alert('Removed', 'Subject teacher assignment removed successfully.');
        } catch (error) {
            console.log('Delete teaches error:', error?.response?.data || error.message);
            Alert.alert(
                'Could Not Remove',
                extractApiError(error, 'Failed to remove existing subject teacher.')
            );
        } finally {
            setDeletingId(null);
        }
    }

    // Popup data
    let popupTitle = '';
    let popupData = [];
    let popupEmpty = 'Nothing found.';

    if (openList === 'class') {
        popupTitle = 'Select Class';
        popupData = classes;
        popupEmpty = 'No classes found.';
    } else if (openList === 'teacher') {
        popupTitle = 'Select Teacher';
        popupData = teachers;
        popupEmpty = 'No teachers found.';
    } else if (openList === 'subject') {
        popupTitle = 'Select Subject';
        popupData = subjects;
        popupEmpty = 'No subjects found for this class.';
    }

    function handlePick(item) {
        if (openList === 'class') {
            chooseClass(item);
            return;
        }

        if (openList === 'teacher') {
            setSelectedTeacher(item);
            setFieldError('teacher', '');
            setFieldError('subject', '');
        }

        if (openList === 'subject') {
            setSelectedSubject(item);
            setFieldError('subject', '');
        }

        setOpenList(null);
    }

    // Display labels
    const selectedClassLabel = formatClassLabel(selectedClass);

    let subjectDropdownText = 'Select a class first';
    if (loadingSubjects) {
        subjectDropdownText = 'Loading subjects...';
    } else if (selectedSubject) {
        subjectDropdownText = selectedSubject.name;
    } else if (selectedClass) {
        subjectDropdownText = 'Choose a subject';
    }

    let conflictTitle = '';
    let conflictText = '';
    if (currentConflict) {
        if (currentConflict.type === 'same_teacher') {
            conflictTitle = 'Already Appointed';
            conflictText = `${selectedTeacher.name} is already appointed for ${selectedSubject.name} in ${selectedClassLabel}.`;
        } else {
            conflictTitle = 'Subject Already Has a Teacher';
            conflictText = `${currentConflict.existing?.tname || 'A teacher'} is already appointed for ${selectedSubject.name} in ${selectedClassLabel}. Duplicate entry is not allowed.`;
        }
    }

    // Modal list render helpers
    function getPopupKey(item, index) {
        if (Number.isNaN(item.id)) return `idx-${index}`;
        return String(item.id);
    }

    function renderPopupItem({ item }) {
        let appointed = null;
        if (openList === 'subject' && hasKey(existingBySubjectForClass, item.id)) {
            appointed = existingBySubjectForClass[item.id];
        }

        let itemLabel = item.name;
        if (openList === 'class') {
            itemLabel = item.section ? `${item.name} (${item.section})` : item.name;
        }

        return (
            <TouchableOpacity
                style={styles.item}
                onPress={() => handlePick(item)}
            >
                <View style={styles.itemRow}>
                    <Text style={styles.itemText}>{itemLabel}</Text>
                    {appointed ? (
                        <View style={styles.appointedBadge}>
                            <Text style={styles.appointedBadgeText}>
                                Appointed: {appointed.tname || 'Assigned'}
                            </Text>
                        </View>
                    ) : null}
                </View>
            </TouchableOpacity>
        );
    }

    function renderAssignmentItem({ item }) {
        const classLabel = formatClassLabel(item) || 'N/A';
        const isDeleting = deletingId === item.id;

        return (
            <View style={styles.assignmentCard}>
                <View style={styles.assignmentInfo}>
                    <Text style={styles.detailLine}>
                        <Text style={styles.detailLabel}>Teacher: </Text>
                        {item.tname || 'Unknown Teacher'}
                    </Text>
                    <Text style={styles.detailLine}>
                        <Text style={styles.detailLabel}>Subject: </Text>
                        {item.sname || 'Unknown Subject'}
                    </Text>
                    <Text style={styles.detailLine}>
                        <Text style={styles.detailLabel}>Class: </Text>
                        {classLabel}
                    </Text>
                </View>

                <TouchableOpacity
                    style={[
                        styles.deleteBtn,
                        deletingId !== null && styles.btnDisabled,
                    ]}
                    onPress={() => confirmDeleteAssignment(item)}
                    disabled={deletingId !== null}
                    activeOpacity={0.8}
                >
                    {isDeleting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                        <Text style={styles.deleteBtnText}>Delete</Text>
                    )}
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            {/* HEADER */}
            <View style={styles.headerContainer}>
                <View style={styles.header}>
                    <TouchableOpacity
                        onPress={() => navigation?.goBack()}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        <Text style={styles.backArrow}>←</Text>
                    </TouchableOpacity>

                    <Text style={styles.headerTitle}>Assign Teacher</Text>

                    <View style={styles.headerSpacer} />
                </View>

                <View style={styles.headerTabs}>
                    <TouchableOpacity
                        style={[
                            styles.headerTabBtn,
                            activeTab === 'subject' && styles.headerTabBtnActive,
                        ]}
                        onPress={() => setActiveTab('subject')}
                        activeOpacity={0.85}
                    >
                        <Text
                            style={[
                                styles.headerTabText,
                                activeTab === 'subject' && styles.headerTabTextActive,
                            ]}
                        >
                            Assign Subject Teacher
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[
                            styles.headerTabBtn,
                            activeTab === 'classTeacher' && styles.headerTabBtnActive,
                        ]}
                        onPress={() => setActiveTab('classTeacher')}
                        activeOpacity={0.85}
                    >
                        <Text
                            style={[
                                styles.headerTabText,
                                activeTab === 'classTeacher' && styles.headerTabTextActive,
                            ]}
                        >
                            Class Teacher
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {activeTab === 'classTeacher' ? (
                <ClassTeacherView />
            ) : (
                <>
                    {/* FORM */}
                    <ScrollView
                        style={styles.scroll}
                        contentContainerStyle={styles.form}
                        keyboardShouldPersistTaps="handled"
                    >
                        {/* CLASS DROPDOWN */}
                        <Text style={styles.label}>Select Class</Text>

                        <TouchableOpacity
                            style={[styles.dropdown, errors.cls && styles.dropdownError]}
                            onPress={() => setOpenList('class')}
                        >
                            <Text
                                style={
                                    selectedClass
                                        ? styles.dropdownText
                                        : styles.placeholder
                                }
                            >
                                {selectedClass ? selectedClassLabel : 'Choose a class'}
                            </Text>

                            <Text style={styles.arrow}>▼</Text>
                        </TouchableOpacity>
                        {errors.cls ? <Text style={styles.errorText}>{errors.cls}</Text> : null}

                        {/* TEACHER DROPDOWN */}
                        <Text style={styles.label}>Select Teacher</Text>

                        <TouchableOpacity
                            style={[styles.dropdown, errors.teacher && styles.dropdownError]}
                            onPress={() => setOpenList('teacher')}
                        >
                            <Text
                                style={
                                    selectedTeacher
                                        ? styles.dropdownText
                                        : styles.placeholder
                                }
                            >
                                {selectedTeacher
                                    ? selectedTeacher.name
                                    : 'Choose a teacher'}
                            </Text>

                            <Text style={styles.arrow}>▼</Text>
                        </TouchableOpacity>
                        {errors.teacher ? <Text style={styles.errorText}>{errors.teacher}</Text> : null}

                        {/* SUBJECT DROPDOWN */}
                        <Text style={styles.label}>Select Subject</Text>

                        <TouchableOpacity
                            style={[
                                styles.dropdown,
                                errors.subject && styles.dropdownError,
                                !selectedClass && styles.dropdownDisabled,
                            ]}
                            onPress={() => setOpenList('subject')}
                            disabled={!selectedClass || loadingSubjects}
                        >
                            <Text
                                style={
                                    selectedSubject
                                        ? styles.dropdownText
                                        : styles.placeholder
                                }
                            >
                                {subjectDropdownText}
                            </Text>

                            {loadingSubjects ? (
                                <ActivityIndicator size="small" color="#777777" />
                            ) : (
                                <Text style={styles.arrow}>▼</Text>
                            )}
                        </TouchableOpacity>
                        {errors.subject ? <Text style={styles.errorText}>{errors.subject}</Text> : null}

                        {/* EXISTING APPOINTMENT WARNING */}
                        {currentConflict ? (
                            <View style={styles.conflictCard}>
                                <Text style={styles.conflictTitle}>{conflictTitle}</Text>
                                <Text style={styles.conflictText}>{conflictText}</Text>
                            </View>
                        ) : null}
                    </ScrollView>

                    {/* FOOTER ACTIONS */}
                    <View style={styles.footer}>
                        <TouchableOpacity
                            style={[
                                styles.saveBtn,
                                loading && styles.btnDisabled,
                            ]}
                            onPress={handleSave}
                            disabled={loading}
                        >
                            <Text style={styles.saveBtnText}>
                                {loading ? 'Saving...' : 'Update'}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.removeTriggerBtn}
                            onPress={openRemoveModal}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.removeTriggerText}>
                                Remove Existing Subject Teacher
                                {assignments.length > 0 ? ` (${assignments.length})` : ''}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </>
            )}

            {/* DROPDOWN MODAL */}
            <Modal
                visible={openList !== null}
                transparent
                animationType="fade"
                onRequestClose={() => setOpenList(null)}
            >
                <TouchableOpacity
                    style={styles.modalBackground}
                    activeOpacity={1}
                    onPress={() => setOpenList(null)}
                >
                    <View
                        style={styles.modalBox}
                        onStartShouldSetResponder={() => true}
                    >
                        <Text style={styles.modalTitle}>
                            {popupTitle}
                        </Text>

                        <FlatList
                            data={popupData}
                            keyExtractor={getPopupKey}
                            ListEmptyComponent={
                                <Text style={styles.emptyText}>
                                    {popupEmpty}
                                </Text>
                            }
                            renderItem={renderPopupItem}
                        />
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* REMOVE EXISTING SUBJECT TEACHER MODAL */}
            <Modal
                visible={showExistingModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowExistingModal(false)}
            >
                <View style={styles.existingModalOverlay}>
                    <View style={styles.existingModalCard}>
                        <View style={styles.existingModalHeader}>
                            <View style={styles.flexOne}>
                                <Text style={styles.existingModalTitle}>
                                    Existing Subject Teachers
                                </Text>
                                <Text style={styles.existingModalSubtitle}>
                                    Tap Delete to remove an appointed subject teacher
                                </Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setShowExistingModal(false)}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            >
                                <Text style={styles.closeBtnText}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <TextInput
                            style={styles.searchInput}
                            placeholder="Search by teacher, subject, or class..."
                            placeholderTextColor="#94A3B8"
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            autoCorrect={false}
                        />

                        {loadingAssignments ? (
                            <View style={styles.modalLoadingBox}>
                                <ActivityIndicator size="large" color="#2563EB" />
                                <Text style={styles.modalLoadingText}>
                                    Loading appointed teachers...
                                </Text>
                            </View>
                        ) : (
                            <FlatList
                                data={filteredAssignments}
                                keyExtractor={(item) => String(item.id)}
                                contentContainerStyle={styles.existingListContent}
                                keyboardShouldPersistTaps="handled"
                                ListEmptyComponent={
                                    <Text style={styles.emptyText}>
                                        {searchQuery.trim()
                                            ? 'No matching subject teachers found.'
                                            : 'No subject teachers are currently appointed.'}
                                    </Text>
                                }
                                renderItem={renderAssignmentItem}
                            />
                        )}
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F4F6F9',
    },
    flexOne: {
        flex: 1,
    },
    headerSpacer: {
        width: 24,
    },
    dropdownDisabled: {
        opacity: 0.5,
    },
    btnDisabled: {
        opacity: 0.6,
    },
    existingListContent: {
        paddingBottom: 12,
    },

    headerContainer: {
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#E5E7EB',
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 10,
    },

    headerTabs: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingBottom: 12,
        gap: 10,
    },

    headerTabBtn: {
        flex: 1,
        backgroundColor: '#F1F5F9',
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },

    headerTabBtnActive: {
        backgroundColor: '#2563EB',
        borderColor: '#2563EB',
    },

    headerTabText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#334155',
        textAlign: 'center',
    },

    headerTabTextActive: {
        color: '#FFFFFF',
    },

    backArrow: {
        fontSize: 24,
        color: '#111827',
    },

    headerTitle: {
        fontSize: 19,
        fontWeight: 'bold',
        color: '#111827',
    },

    scroll: {
        flex: 1,
    },

    form: {
        padding: 18,
    },

    label: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#1F2937',
        marginBottom: 6,
    },

    dropdown: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DDDDDD',
        borderRadius: 10,
        padding: 12,
        marginBottom: 20,
    },

    dropdownError: {
        borderColor: '#DC2626',
        marginBottom: 4,
    },

    errorText: {
        color: '#DC2626',
        fontSize: 12,
        marginBottom: 16,
    },

    dropdownText: {
        fontSize: 14,
        color: '#000000',
    },

    placeholder: {
        fontSize: 14,
        color: '#999999',
    },

    arrow: {
        fontSize: 12,
        color: '#777777',
    },

    conflictCard: {
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#F59E0B',
        borderRadius: 10,
        padding: 12,
        marginTop: 4,
    },

    conflictTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#92400E',
        marginBottom: 4,
    },

    conflictText: {
        fontSize: 13,
        color: '#78350F',
        lineHeight: 18,
    },

    footer: {
        backgroundColor: '#FFFFFF',
        padding: 16,
        borderTopWidth: 1,
        borderTopColor: '#E5E7EB',
        gap: 10,
    },

    saveBtn: {
        backgroundColor: '#2563EB',
        borderRadius: 12,
        padding: 15,
        alignItems: 'center',
    },

    saveBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: 'bold',
    },

    removeTriggerBtn: {
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FCA5A5',
        borderRadius: 12,
        padding: 13,
        alignItems: 'center',
    },

    removeTriggerText: {
        color: '#DC2626',
        fontSize: 15,
        fontWeight: '700',
    },

    modalBackground: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'center',
        padding: 24,
    },

    modalBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 16,
        maxHeight: 420,
    },

    modalTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 10,
        color: '#111827',
    },

    item: {
        padding: 12,
        borderRadius: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },

    itemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },

    itemText: {
        fontSize: 14,
        color: '#000000',
        flexShrink: 1,
    },

    appointedBadge: {
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },

    appointedBadgeText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#B45309',
    },

    emptyText: {
        textAlign: 'center',
        color: '#999999',
        padding: 16,
    },

    existingModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        justifyContent: 'flex-end',
    },

    existingModalCard: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 18,
        maxHeight: '82%',
        minHeight: '50%',
    },

    existingModalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },

    existingModalTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: '#111827',
    },

    existingModalSubtitle: {
        fontSize: 12,
        color: '#6B7280',
        marginTop: 2,
    },

    closeBtnText: {
        fontSize: 18,
        fontWeight: '700',
        color: '#4B5563',
    },

    searchInput: {
        height: 42,
        borderWidth: 1,
        borderColor: '#D1D5DB',
        borderRadius: 10,
        paddingHorizontal: 12,
        fontSize: 14,
        color: '#111827',
        backgroundColor: '#F9FAFB',
        marginBottom: 12,
    },

    modalLoadingBox: {
        paddingVertical: 36,
        alignItems: 'center',
    },

    modalLoadingText: {
        marginTop: 10,
        color: '#6B7280',
        fontSize: 13,
    },

    assignmentCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F9FAFB',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 12,
        padding: 12,
        marginBottom: 10,
        gap: 10,
    },

    assignmentInfo: {
        flex: 1,
        gap: 3,
    },

    detailLine: {
        fontSize: 13,
        color: '#1F2937',
    },

    detailLabel: {
        fontWeight: '700',
        color: '#111827',
    },

    deleteBtn: {
        backgroundColor: '#DC2626',
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 14,
        minWidth: 70,
        alignItems: 'center',
        justifyContent: 'center',
    },

    deleteBtnText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '700',
    },
});