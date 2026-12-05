import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    Modal,
    FlatList,
    Alert,
    ActivityIndicator,
} from 'react-native';

import {
    getAllClasses,
    getAllTeachers,
    getSubjectsByClass,
    assignTeacher,
} from '../../services/api';

// ─── Validation / error helpers ─────────────────────────────────────────

const isValidId = (value) => Number.isInteger(value) && value > 0;

const getClassError = (item) => {
    if (!item) return 'Please select a class.';
    if (!isValidId(item.id)) return 'The selected class is not valid. Please choose it again.';
    return '';
};

const getTeacherError = (item) => {
    if (!item) return 'Please select a teacher.';
    if (!isValidId(item.id)) return 'The selected teacher is not valid. Please choose again.';
    return '';
};

const getSubjectError = (item, classSelected) => {
    if (!classSelected) return 'Please select a class first.';
    if (!item) return 'Please select a subject.';
    if (!isValidId(item.id)) return 'The selected subject is not valid. Please choose it again.';
    return '';
};

/* Plain-language message for a failed "load" request (classes, teachers, subjects). */
const getLoadErrorMessage = (error, what) => {
    if (!error?.response) {
        return `Could not load ${what}. Please check your internet connection and try again.`;
    }
    return `Could not load ${what}. Please try again in a moment.`;
};

/*
 * Turns a failed assignment into a message an end user can understand.
 * Handles "already assigned" (unique key), missing records (foreign key),
 * bad input, offline and server errors, and never shows raw database or
 * stack-trace text.
 */
const getSaveErrorMessage = (error) => {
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

    const looksDuplicate =
        status === 409 ||
        raw.includes('duplicate') ||
        raw.includes('already assigned') ||
        raw.includes('already exist') ||
        raw.includes('unique') ||
        raw.includes('1062');

    if (looksDuplicate) {
        return 'This subject already has a teacher assigned in this class. Please check the existing assignment, or choose a different subject.';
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
        // A short plain-text reply from the API is usually a readable validation message
        if (typeof data === 'string' && data.length > 0 && data.length < 150) {
            return data;
        }
        return 'Some of the selections are not valid. Please check them and try again.';
    }

    if (status === 401 || status === 403) {
        return 'You do not have permission to assign teachers.';
    }

    return 'Something went wrong while saving. Please try again in a moment.';
};

// ─── Screen ─────────────────────────────────────────────────────────────

export default function AssignTeacherScreen({ navigation }) {

    const [classes, setClasses] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [subjects, setSubjects] = useState([]);

    const [selectedClass, setSelectedClass] = useState(null);
    const [selectedTeacher, setSelectedTeacher] = useState(null);
    const [selectedSubject, setSelectedSubject] = useState(null);

    const [openList, setOpenList] = useState(null);
    const [loading, setLoading] = useState(false);
    const [loadingSubjects, setLoadingSubjects] = useState(false);

    // Inline errors, shown under each dropdown
    const [errors, setErrors] = useState({ cls: '', teacher: '', subject: '' });

    // Ignores a slow subjects response if the user has already picked another class
    const subjectRequestId = useRef(0);

    useEffect(() => {
        loadClasses();
        loadTeachers();
    }, []);

    const setFieldError = (field, message) =>
        setErrors((prev) => ({ ...prev, [field]: message }));

    // LOAD CLASSES
    const loadClasses = async () => {
        try {
            const response = await getAllClasses();

            const data = Array.isArray(response.data) ? response.data : [];

            const list = data
                .map((c) => ({
                    id: Number(c.cid),
                    name: c.cname,
                    section: c.section,
                }))
                .sort((a, b) => {
                    const gradeA = parseInt(a.name?.match(/\d+/)?.[0] || 0);
                    const gradeB = parseInt(b.name?.match(/\d+/)?.[0] || 0);

                    if (gradeA !== gradeB) {
                        return gradeA - gradeB;
                    }

                    return String(a.section || '').localeCompare(
                        String(b.section || '')
                    );
                });

            setClasses(list);

        } catch (error) {
            console.log('Load classes error:', error?.response?.data || error.message);
            Alert.alert('Error', getLoadErrorMessage(error, 'classes'));
        }
    };

    // LOAD TEACHERS
    const loadTeachers = async () => {
        try {
            const response = await getAllTeachers();

            const data = Array.isArray(response.data) ? response.data : [];

            setTeachers(
                data.map((t) => ({
                    id: Number(t.tid ?? t.id ?? t.teacherId),
                    name: t.tname ?? t.name ?? t.teacherName,
                }))
            );

        } catch (error) {
            console.log('Load teachers error:', error?.response?.data || error.message);
            Alert.alert('Error', getLoadErrorMessage(error, 'teachers'));
        }
    };

    // SELECT CLASS AND LOAD SUBJECTS
    const chooseClass = async (item) => {
        const requestId = ++subjectRequestId.current;

        setSelectedClass(item);
        setSelectedSubject(null);
        setSubjects([]);
        setOpenList(null);
        setErrors((prev) => ({ ...prev, cls: '', subject: '' }));
        setLoadingSubjects(true);

        try {
            const response = await getSubjectsByClass(item.id);

            if (requestId !== subjectRequestId.current) return; // a newer class was picked

            const data = Array.isArray(response.data) ? response.data : [];

            setSubjects(
                data.map((s) => ({
                    // sid is the subject ID in the Subject table
                    id: Number(s.sid ?? s.Sid ?? s.id ?? s.subjectId),
                    name: s.sname ?? s.Sname ?? s.name ?? s.subjectName,
                }))
            );

        } catch (error) {
            if (requestId !== subjectRequestId.current) return;
            console.log('Load subjects error:', error?.response?.data || error.message);
            Alert.alert('Error', getLoadErrorMessage(error, 'subjects for this class'));
        } finally {
            if (requestId === subjectRequestId.current) setLoadingSubjects(false);
        }
    };

    // Validate every field, show all errors, return true when the form is valid
    const validateForm = () => {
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
    };

    // SAVE ASSIGNMENT
    const handleSave = async () => {
        if (loading || !validateForm()) return;

        setLoading(true);

        try {
            const payload = {
                cid: selectedClass.id,
                tid: selectedTeacher.id,
                sid: selectedSubject.id,          // subject ID expected by the backend
                subjectId: selectedSubject.id,    // fallback, remove once confirmed
            };

            console.log('ASSIGN PAYLOAD:', payload);

            await assignTeacher(payload);

            Alert.alert(
                'Success',
                `${selectedTeacher.name} assigned to ${selectedSubject.name} in ${selectedClass.name} (${selectedClass.section})`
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
            const isDuplicate = message.startsWith('This subject already has');

            // Point at the subject field when the subject is already taken
            if (isDuplicate) setFieldError('subject', message);

            Alert.alert(
                isDuplicate ? 'Already assigned' : 'Could not save',
                message
            );

        } finally {
            setLoading(false);
        }
    };

    // POPUP DATA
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

    // HANDLE SELECTION
    const handlePick = (item) => {

        if (openList === 'class') {
            chooseClass(item);
            return;
        }

        if (openList === 'teacher') {
            setSelectedTeacher(item);
            setFieldError('teacher', '');
        }

        if (openList === 'subject') {
            setSelectedSubject(item);
            setFieldError('subject', '');
        }

        setOpenList(null);
    };

    return (
        <View style={styles.container}>

            {/* HEADER */}
            <View style={styles.header}>
                <TouchableOpacity
                    onPress={() => navigation?.goBack()}
                >
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>

                <Text style={styles.headerTitle}>
                    Assign Teacher
                </Text>

                <View style={{ width: 24 }} />
            </View>

            {/* FORM */}
            <View style={styles.form}>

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
                        {selectedClass
                            ? `${selectedClass.name} (${selectedClass.section})`
                            : 'Choose a class'}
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
                        !selectedClass && { opacity: 0.5 },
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
                        {loadingSubjects
                            ? 'Loading subjects...'
                            : selectedSubject
                                ? selectedSubject.name
                                : selectedClass
                                    ? 'Choose a subject'
                                    : 'Select a class first'}
                    </Text>

                    {loadingSubjects ? (
                        <ActivityIndicator size="small" color="#777777" />
                    ) : (
                        <Text style={styles.arrow}>▼</Text>
                    )}
                </TouchableOpacity>
                {errors.subject ? <Text style={styles.errorText}>{errors.subject}</Text> : null}

            </View>

            {/* UPDATE BUTTON */}
            <View style={styles.footer}>
                <TouchableOpacity
                    style={[
                        styles.saveBtn,
                        loading && { opacity: 0.6 },
                    ]}
                    onPress={handleSave}
                    disabled={loading}
                >
                    <Text style={styles.saveBtnText}>
                        {loading ? 'Saving...' : 'Update'}
                    </Text>
                </TouchableOpacity>
            </View>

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
                            keyExtractor={(item, index) =>
                                Number.isNaN(item.id) ? `idx-${index}` : String(item.id)
                            }
                            ListEmptyComponent={
                                <Text style={styles.emptyText}>
                                    {popupEmpty}
                                </Text>
                            }
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={styles.item}
                                    onPress={() => handlePick(item)}
                                >
                                    <Text style={styles.itemText}>
                                        {openList === 'class'
                                            ? `${item.name} (${item.section || 'Section Missing'})`
                                            : item.name}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                </TouchableOpacity>
            </Modal>

        </View>
    );
}

const styles = StyleSheet.create({

    container: {
        flex: 1,
        backgroundColor: '#F4F6F9',
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FFFFFF',
        padding: 16,
        paddingTop: 40,
    },

    backArrow: {
        fontSize: 24,
    },

    headerTitle: {
        fontSize: 19,
        fontWeight: 'bold',
    },

    form: {
        flex: 1,
        padding: 18,
    },

    label: {
        fontSize: 14,
        fontWeight: 'bold',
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

    footer: {
        backgroundColor: '#FFFFFF',
        padding: 16,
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
        maxHeight: 400,
    },

    modalTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 10,
    },

    item: {
        padding: 12,
        borderRadius: 8,
    },

    itemText: {
        fontSize: 14,
        color: '#000000',
    },

    emptyText: {
        textAlign: 'center',
        color: '#999999',
        padding: 12,
    },

});