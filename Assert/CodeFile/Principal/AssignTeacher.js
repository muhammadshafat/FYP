import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    Modal,
    FlatList,
    Alert,
} from 'react-native';

import {
    getAllClasses,
    getAllTeachers,
    getSubjectsByClass,
    assignTeacher,
} from '../../services/api';

export default function AssignTeacherScreen({ navigation }) {

    const [classes, setClasses] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [subjects, setSubjects] = useState([]);

    const [selectedClass, setSelectedClass] = useState(null);
    const [selectedTeacher, setSelectedTeacher] = useState(null);
    const [selectedSubject, setSelectedSubject] = useState(null);

    const [openList, setOpenList] = useState(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        loadClasses();
        loadTeachers();
    }, []);

    // LOAD CLASSES
    const loadClasses = async () => {
        try {
            const response = await getAllClasses();

            const list = response.data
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
            Alert.alert(
                'Error',
                'Could not load classes. ' + error.message
            );
        }
    };

    // LOAD TEACHERS
    const loadTeachers = async () => {
        try {
            const response = await getAllTeachers();

            setTeachers(
                response.data.map((t) => ({
                    id: Number(t.tid ?? t.id ?? t.teacherId),
                    name: t.tname ?? t.name ?? t.teacherName,
                }))
            );

        } catch (error) {
            Alert.alert(
                'Error',
                'Could not load teachers. ' + error.message
            );
        }
    };

    // SELECT CLASS AND LOAD SUBJECTS
    const chooseClass = async (item) => {
        setSelectedClass(item);
        setSelectedSubject(null);
        setSubjects([]);
        setOpenList(null);

        try {
            const response = await getSubjectsByClass(item.id);

            console.log(
                'SUBJECT API DATA (first row):',
                JSON.stringify(response.data?.[0], null, 2)
            );

            setSubjects(
                response.data.map((s) => ({
                    // sid is the subject ID in the Subject table
                    id: Number(s.sid ?? s.Sid ?? s.id ?? s.subjectId),
                    name: s.sname ?? s.Sname ?? s.name ?? s.subjectName,
                }))
            );

        } catch (error) {
            Alert.alert(
                'Error',
                'Could not load subjects. ' + error.message
            );
        }
    };

    // SAVE ASSIGNMENT
    const handleSave = async () => {

        if (!selectedClass) {
            return Alert.alert('Error', 'Please select a class.');
        }

        if (!selectedTeacher) {
            return Alert.alert('Error', 'Please select a teacher.');
        }

        if (!selectedSubject) {
            return Alert.alert('Error', 'Please select a subject.');
        }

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

            setSelectedClass(null);
            setSelectedTeacher(null);
            setSelectedSubject(null);
            setSubjects([]);

        } catch (error) {
            const serverData = error.response?.data;

            const message =
                typeof serverData === 'string'
                    ? serverData
                    : serverData?.message;

            Alert.alert(
                'Error',
                message || error.message || 'Could not save.'
            );

        } finally {
            setLoading(false);
        }
    };

    // POPUP DATA
    let popupTitle = '';
    let popupData = [];

    if (openList === 'class') {
        popupTitle = 'Select Class';
        popupData = classes;
    } else if (openList === 'teacher') {
        popupTitle = 'Select Teacher';
        popupData = teachers;
    } else if (openList === 'subject') {
        popupTitle = 'Select Subject';
        popupData = subjects;
    }

    // HANDLE SELECTION
    const handlePick = (item) => {

        if (openList === 'class') {
            chooseClass(item);
            return;
        }

        if (openList === 'teacher') {
            setSelectedTeacher(item);
        }

        if (openList === 'subject') {
            setSelectedSubject(item);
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
                    style={styles.dropdown}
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

                {/* TEACHER DROPDOWN */}
                <Text style={styles.label}>Select Teacher</Text>

                <TouchableOpacity
                    style={styles.dropdown}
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

                {/* SUBJECT DROPDOWN */}
                <Text style={styles.label}>Select Subject</Text>

                <TouchableOpacity
                    style={[
                        styles.dropdown,
                        !selectedClass && { opacity: 0.5 },
                    ]}
                    onPress={() => setOpenList('subject')}
                    disabled={!selectedClass}
                >
                    <Text
                        style={
                            selectedSubject
                                ? styles.dropdownText
                                : styles.placeholder
                        }
                    >
                        {selectedSubject
                            ? selectedSubject.name
                            : selectedClass
                                ? 'Choose a subject'
                                : 'Select a class first'}
                    </Text>

                    <Text style={styles.arrow}>▼</Text>
                </TouchableOpacity>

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
                            keyExtractor={(item) => String(item.id)}
                            ListEmptyComponent={
                                <Text style={styles.emptyText}>
                                    Nothing found.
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
