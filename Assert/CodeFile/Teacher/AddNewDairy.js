
import React, { useState, useEffect, useRef } from 'react';

import {
    View,
    Text,
    Alert,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    TextInput,
    ScrollView,
    KeyboardAvoidingView,
    ActivityIndicator,
    Platform,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import {
    getTeacherClasses,
    getTeacherSubjects,
    getClassStudents,
    addDiary,
    addNoteDiary,
} from '../../services/api';

const BLUE = '#2979FF';
const BLUE_LIGHT = '#E8F0FE';
const GRAY_BORDER = '#E0E4EA';
const TEXT_DARK = '#1A2233';
const TEXT_MID = '#5A6478';
const TEXT_LIGHT = '#9AA3B2';
const WHITE = '#FFFFFF';

const STUDENT_LIST_MAX_HEIGHT = 320;

// ERROR MESSAGE
const getErrorMessage = (error) => {

    const status = error?.response?.status;
    const data = error?.response?.data;

    if (!error?.response) {
        return `No response from server (${error?.message || 'network error'}). Check API address.`;
    }

    let detail = '';

    if (typeof data === 'string') {
        detail = data;
    } else if (data?.errors && typeof data.errors === 'object') {
        detail = Object.entries(data.errors)
            .map(([field, msgs]) =>
                `${field}: ${[].concat(msgs).join(', ')}`
            )
            .join('\n');
    } else if (data?.message || data?.title || data?.error) {
        detail = data.message || data.title || data.error;
    }

    return `Error ${status}${detail ? `\n${detail}` : ''}`;
};


// REUSABLE SELECT LIST
const SelectList = ({
    label,
    options = [],
    value,
    onSelect,
    labelKey,
    valueKey,
    multiSelect = false,
    emptyText = 'No data found',
    loading = false,
    maxHeight,
    headerRight,
    footerText,
}) => {

    const isActive = (option) => {

        if (multiSelect) {
            return (value || []).some(
                item => item[valueKey] === option[valueKey]
            );
        }

        return value?.[valueKey] === option?.[valueKey];
    };

    const getOptionLabel = (option) => {

        // DISPLAY CLASS NAME WITH SECTION
        if (labelKey === 'cname') {
            return `${option.cname || 'Class'} (${option.section || 'No Section'})`;
        }

        return option[labelKey] || '';
    };

    const items = options.map((option, index) => {

        const active = isActive(option);

        return (

            <TouchableOpacity
                key={String(option[valueKey])}
                style={[
                    styles.listItem,
                    active && styles.activeItem,
                    index === options.length - 1 && styles.lastItem,
                ]}
                onPress={() => onSelect(option)}
                activeOpacity={0.7}
            >

                <Text
                    style={[
                        styles.itemText,
                        active && styles.activeItemText,
                    ]}
                >
                    {getOptionLabel(option)}
                </Text>

                <View
                    style={[
                        styles.selectionCircle,
                        active && styles.selectionActive,
                        multiSelect && styles.checkbox,
                    ]}
                >
                    {active && (
                        <Text style={styles.checkMark}>✓</Text>
                    )}
                </View>

            </TouchableOpacity>
        );
    });

    return (

        <View style={styles.section}>

            <View style={styles.sectionHeader}>

                <Text style={styles.sectionTitle}>
                    {label}
                </Text>

                {headerRight}

            </View>

            <View style={styles.listContainer}>

                {loading ? (

                    <ActivityIndicator
                        color={BLUE}
                        style={styles.loader}
                    />

                ) : options.length === 0 ? (

                    <Text style={styles.emptyText}>
                        {emptyText}
                    </Text>

                ) : maxHeight ? (

                    <ScrollView
                        style={{ maxHeight }}
                        nestedScrollEnabled
                        keyboardShouldPersistTaps="handled"
                    >
                        {items}
                    </ScrollView>

                ) : (

                    items

                )}

            </View>

            {footerText ? (
                <Text style={styles.footerText}>
                    {footerText}
                </Text>
            ) : null}

        </View>
    );
};


const AddNewDiaryScreen = ({ navigation, route }) => {

    const teacher = route?.params?.teacher;
    const tid = Number(teacher?.tid);

    const [classes, setClasses] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [students, setStudents] = useState([]);

    const [selectedClass, setSelectedClass] = useState(null);
    const [selectedSubject, setSelectedSubject] = useState(null);
    const [selectedStudents, setSelectedStudents] = useState([]);

    const [category, setCategory] = useState('HomeWork');
    const [description, setDescription] = useState('');

    const [loadingClasses, setLoadingClasses] = useState(false);
    const [loadingClassData, setLoadingClassData] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const latestClassRef = useRef(null);
    const submittingRef = useRef(false);
    const mountedRef = useRef(true);

    useEffect(() => {

        mountedRef.current = true;

        return () => {
            mountedRef.current = false;
        };

    }, []);


    // LOAD TEACHER CLASSES
    useEffect(() => {

        if (!tid) return;

        let cancelled = false;

        const loadClasses = async () => {

            try {

                setLoadingClasses(true);

                const res = await getTeacherClasses(tid);

                if (cancelled) return;

                // STORE CLASS NAME, SECTION AND CID
                setClasses(
                    (res?.data || []).map(c => ({
                        cid: Number(c.cid),
                        cname: c.cname,
                        section: c.section,
                        schoolId: c.schoolId,
                    }))
                );

            } catch (error) {

                console.log(
                    'Classes error:',
                    error?.response?.data || error.message
                );

                if (!cancelled) {
                    Alert.alert(
                        'Could not load classes',
                        'Check your connection and try again.'
                    );
                }

            } finally {

                if (!cancelled) {
                    setLoadingClasses(false);
                }

            }
        };

        loadClasses();

        return () => {
            cancelled = true;
        };

    }, [tid]);


    // CLASS SELECTION
    const handleClassSelect = async (cls) => {

        latestClassRef.current = cls.cid;

        setSelectedClass(cls);
        setSelectedSubject(null);
        setSelectedStudents([]);

        setSubjects([]);
        setStudents([]);

        try {

            setLoadingClassData(true);

            const [subResult, stuResult] = await Promise.allSettled([
                getTeacherSubjects(tid, cls.cid),
                getClassStudents(cls.cid),
            ]);

            if (
                !mountedRef.current ||
                latestClassRef.current !== cls.cid
            ) {
                return;
            }

            const failedParts = [];

            const isNotFound = (result) =>
                result.status === 'rejected' &&
                result.reason?.response?.status === 404;


            // SUBJECTS
            if (isNotFound(subResult)) {

                setSubjects([]);

            } else if (subResult.status === 'fulfilled') {

                setSubjects(
                    (subResult.value?.data || []).map(s => ({
                        sid: Number(s.sid),
                        sname: s.sname,
                    }))
                );

            } else {

                failedParts.push('subjects');

                console.log(
                    'Subjects error:',
                    subResult.reason?.response?.data ||
                    subResult.reason?.message
                );

            }


            // STUDENTS
            if (isNotFound(stuResult)) {

                setStudents([]);

            } else if (stuResult.status === 'fulfilled') {

                setStudents(
                    (stuResult.value?.data || []).map(s => ({
                        sid: Number(s.sid),
                        sname: s.sname,
                    }))
                );

            } else {

                failedParts.push('students');

                console.log(
                    'Students error:',
                    stuResult.reason?.response?.data ||
                    stuResult.reason?.message
                );

            }

            if (failedParts.length > 0) {

                Alert.alert(
                    'Could not load class data',
                    `Failed to load ${failedParts.join(' and ')}. Tap the class again to retry.`
                );

            }

        } finally {

            if (
                mountedRef.current &&
                latestClassRef.current === cls.cid
            ) {
                setLoadingClassData(false);
            }

        }
    };


    // MULTIPLE STUDENT SELECTION
    const handleStudentSelect = (student) => {

        setSelectedStudents(previous => {

            const alreadySelected = previous.some(
                item => item.sid === student.sid
            );

            if (alreadySelected) {
                return previous.filter(
                    item => item.sid !== student.sid
                );
            }

            return [...previous, student];

        });
    };


    const allSelected =
        students.length > 0 &&
        selectedStudents.length === students.length;


    const handleToggleAllStudents = () => {

        setSelectedStudents(
            allSelected ? [] : [...students]
        );

    };


    // VALIDATION
    const isValid = Boolean(
        selectedClass &&
        selectedSubject &&
        description.trim().length > 0 &&
        (category === 'HomeWork' || selectedStudents.length > 0)
    );


    // SUBMIT
    const handleSubmit = async () => {

        if (submittingRef.current) return;

        if (!isValid) {

            Alert.alert(
                'Missing information',
                'Select a class, a subject, and add a description. For notes, select at least one student.'
            );

            return;
        }

        submittingRef.current = true;
        setSubmitting(true);

        try {

            const trimmedDescription = description.trim();

            // HOMEWORK
            if (category === 'HomeWork') {

                await addDiary({
                    tid,
                    cid: Number(selectedClass.cid),
                    sid: Number(selectedSubject.sid),
                    sid_Student: 0,
                    description: trimmedDescription,
                    category: 'HomeWork',
                });

                Alert.alert(
                    'Saved',
                    'Homework added successfully.'
                );

                navigation.goBack();

                return;
            }


            // NOTES FOR SELECTED STUDENTS
            const results = await Promise.allSettled(

                selectedStudents.map(student =>

                    addNoteDiary({
                        tid,
                        cid: Number(selectedClass.cid),
                        sid: Number(selectedSubject.sid),
                        sid_Student: Number(student.sid),
                        description: trimmedDescription,
                        category: 'Note',
                    })

                )

            );


            const failed = selectedStudents.filter(
                (_, index) => results[index].status === 'rejected'
            );


            if (failed.length === 0) {

                Alert.alert(
                    'Saved',
                    `Note added for ${selectedStudents.length} student(s).`
                );

                navigation.goBack();

                return;
            }


            const firstError = results.find(
                r => r.status === 'rejected'
            )?.reason;


            results.forEach(result => {

                if (result.status === 'rejected') {

                    console.log(
                        'Note error:',
                        result.reason?.response?.status,
                        result.reason?.response?.data ||
                        result.reason?.message
                    );

                }

            });


            if (mountedRef.current) {
                setSelectedStudents(failed);
            }

            const savedCount = selectedStudents.length - failed.length;

            Alert.alert(
                savedCount > 0 ? 'Partially saved' : 'Could not save',

                savedCount > 0
                    ? `${savedCount} saved, ${failed.length} failed. Failed students remain selected.`
                    : `No notes were saved.\n${getErrorMessage(firstError)}`
            );

        } catch (error) {

            console.log(
                'Submit error:',
                error?.response?.data || error.message
            );

            Alert.alert(
                'Could not save',
                getErrorMessage(error)
            );

        } finally {

            submittingRef.current = false;

            if (mountedRef.current) {
                setSubmitting(false);
            }

        }

    };


    return (

        <SafeAreaView style={styles.safe}>

            <StatusBar barStyle="dark-content" />

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >

                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >

                    <Text style={styles.heading}>
                        Add New Diary
                    </Text>


                    {/* HOMEWORK AND NOTE BUTTONS */}

                    <View style={styles.categoryContainer}>

                        <TouchableOpacity
                            style={[
                                styles.categoryButton,
                                category === 'HomeWork' &&
                                styles.categoryActive,
                            ]}
                            onPress={() => setCategory('HomeWork')}
                            disabled={submitting}
                        >

                            <Text
                                style={[
                                    styles.categoryText,
                                    category === 'HomeWork' &&
                                    styles.categoryTextActive,
                                ]}
                            >
                                Homework
                            </Text>

                        </TouchableOpacity>


                        <TouchableOpacity
                            style={[
                                styles.categoryButton,
                                category === 'Note' &&
                                styles.categoryActive,
                            ]}
                            onPress={() => setCategory('Note')}
                            disabled={submitting}
                        >

                            <Text
                                style={[
                                    styles.categoryText,
                                    category === 'Note' &&
                                    styles.categoryTextActive,
                                ]}
                            >
                                Note
                            </Text>

                        </TouchableOpacity>

                    </View>


                    {/* CLASS LIST */}

                    <SelectList
                        label="Select Class (One only)"
                        options={classes}
                        value={selectedClass}
                        onSelect={handleClassSelect}
                        labelKey="cname"
                        valueKey="cid"
                        loading={loadingClasses}
                        emptyText="No classes found"
                    />


                    {/* SELECTED CLASS DISPLAY */}

                    {selectedClass && (

                        <View style={styles.selectedClassBox}>

                            <Text style={styles.selectedClassLabel}>
                                Selected Class
                            </Text>

                            <Text style={styles.selectedClassName}>
                                {selectedClass.cname} ({selectedClass.section || 'No Section'})
                            </Text>

                        </View>

                    )}


                    {/* SUBJECT LIST */}

                    {selectedClass && (

                        <SelectList
                            label="Select Subject (One only)"
                            options={subjects}
                            value={selectedSubject}
                            onSelect={setSelectedSubject}
                            labelKey="sname"
                            valueKey="sid"
                            loading={loadingClassData}
                            emptyText="No subjects found"
                        />

                    )}


                    {/* STUDENT LIST FOR NOTE */}

                    {category === 'Note' && selectedClass && (

                        <SelectList
                            label="Select Students (Multiple allowed)"
                            options={students}
                            value={selectedStudents}
                            onSelect={handleStudentSelect}
                            labelKey="sname"
                            valueKey="sid"
                            multiSelect
                            loading={loadingClassData}
                            emptyText="No students found"
                            maxHeight={STUDENT_LIST_MAX_HEIGHT}
                            footerText={`Selected students: ${selectedStudents.length}`}
                            headerRight={

                                students.length > 0 ? (

                                    <TouchableOpacity
                                        onPress={handleToggleAllStudents}
                                    >

                                        <Text style={styles.selectAllText}>
                                            {allSelected ? 'Clear all' : 'Select all'}
                                        </Text>

                                    </TouchableOpacity>

                                ) : null

                            }
                        />

                    )}


                    {/* DESCRIPTION */}

                    <View style={styles.section}>

                        <Text style={styles.sectionTitle}>
                            Description
                        </Text>

                        <TextInput
                            style={styles.input}
                            placeholder={
                                category === 'HomeWork'
                                    ? 'Write homework description...'
                                    : 'Write note for selected students...'
                            }
                            placeholderTextColor={TEXT_LIGHT}
                            multiline
                            value={description}
                            onChangeText={setDescription}
                            textAlignVertical="top"
                            editable={!submitting}
                        />

                    </View>

                </ScrollView>


                {/* SUBMIT BUTTON */}

                <TouchableOpacity
                    style={[
                        styles.submitButton,
                        (!isValid || submitting) && styles.submitDisabled,
                    ]}
                    onPress={handleSubmit}
                    disabled={!isValid || submitting}
                >

                    {submitting ? (

                        <ActivityIndicator color={WHITE} />

                    ) : (

                        <Text style={styles.submitText}>
                            Submit {category === 'HomeWork' ? 'Homework' : 'Note'}
                        </Text>

                    )}

                </TouchableOpacity>

            </KeyboardAvoidingView>

        </SafeAreaView>

    );

};

export default AddNewDiaryScreen;


// STYLES
const styles = StyleSheet.create({

    safe: {
        flex: 1,
        backgroundColor: '#F5F7FA',
    },

    scrollContent: {
        padding: 20,
        paddingBottom: 30,
    },

    heading: {
        fontSize: 22,
        fontWeight: 'bold',
        color: TEXT_DARK,
        marginBottom: 18,
    },

    categoryContainer: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 25,
    },

    categoryButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 10,
        alignItems: 'center',
        backgroundColor: WHITE,
        borderWidth: 1.5,
        borderColor: GRAY_BORDER,
    },

    categoryActive: {
        backgroundColor: BLUE,
        borderColor: BLUE,
    },

    categoryText: {
        fontSize: 15,
        fontWeight: '700',
        color: TEXT_MID,
    },

    categoryTextActive: {
        color: WHITE,
    },

    section: {
        marginBottom: 22,
    },

    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },

    sectionTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: TEXT_DARK,
    },

    selectAllText: {
        fontSize: 13,
        fontWeight: '700',
        color: BLUE,
    },

    listContainer: {
        borderWidth: 1,
        borderColor: GRAY_BORDER,
        borderRadius: 12,
        backgroundColor: WHITE,
        overflow: 'hidden',
    },

    loader: {
        padding: 18,
    },

    listItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 15,
        paddingHorizontal: 15,
        borderBottomWidth: 1,
        borderBottomColor: GRAY_BORDER,
    },

    lastItem: {
        borderBottomWidth: 0,
    },

    activeItem: {
        backgroundColor: BLUE_LIGHT,
    },

    itemText: {
        fontSize: 14,
        color: TEXT_DARK,
        flexShrink: 1,
        paddingRight: 10,
    },

    activeItemText: {
        color: BLUE,
        fontWeight: '700',
    },

    selectionCircle: {
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 2,
        borderColor: GRAY_BORDER,
        alignItems: 'center',
        justifyContent: 'center',
    },

    selectionActive: {
        backgroundColor: BLUE,
        borderColor: BLUE,
    },

    checkbox: {
        borderRadius: 5,
    },

    checkMark: {
        color: WHITE,
        fontSize: 13,
        fontWeight: 'bold',
    },

    emptyText: {
        padding: 15,
        color: TEXT_LIGHT,
        fontSize: 13,
    },

    footerText: {
        color: BLUE,
        fontSize: 13,
        fontWeight: '700',
        marginTop: 8,
    },

    selectedClassBox: {
        backgroundColor: BLUE_LIGHT,
        borderWidth: 1,
        borderColor: '#BBD2FF',
        padding: 12,
        borderRadius: 10,
        marginBottom: 20,
    },

    selectedClassLabel: {
        fontSize: 12,
        color: TEXT_MID,
        marginBottom: 4,
    },

    selectedClassName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: BLUE,
    },

    input: {
        backgroundColor: WHITE,
        borderWidth: 1,
        borderColor: GRAY_BORDER,
        borderRadius: 10,
        padding: 14,
        minHeight: 120,
        fontSize: 14,
        color: TEXT_DARK,
    },

    submitButton: {
        backgroundColor: BLUE,
        padding: 16,
        marginHorizontal: 20,
        marginVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
    },

    submitDisabled: {
        backgroundColor: '#A8C4FF',
    },

    submitText: {
        color: WHITE,
        fontWeight: '700',
        fontSize: 15,
    },

});
    