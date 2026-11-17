import React, { useState, useEffect } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
} from 'react-native';

import {
    submitComplaint,
    getTeachersByClass,
    GetsubjectByteacher
} from '../../services/api';

const TO_OPTIONS = ['Principal', 'Teacher'];

const TEACHER_CATEGORIES = [
    'Homework Issue',
    'Teaching Issue',
    'Behavior Issue',
    'Class Management'
];

const PRINCIPAL_CATEGORIES = [
    'Fee Issue',
    'Discipline Issue',
    'School Facility',
    'General Complaint'
];

export default function EnterComplaintScreen({ navigation, route }) {

    const child = route?.params?.child;

    const sid = child?.sid;
    const pid = child?.pid;
    const cid = child?.cid;

    const [toValue, setToValue] = useState('Teacher');

    // ================= TEACHER =================
    const [teacherValue, setTeacherValue] = useState('');
    const [teacherId, setTeacherId] = useState(null);
    const [teachers, setTeachers] = useState([]);
    const [loadingTeachers, setLoadingTeachers] = useState(false);

    // ================= SUBJECT =================
    const [subjectValue, setSubjectValue] = useState('');
    const [subjectId, setSubjectId] = useState(null);
    const [subjects, setSubjects] = useState([]);
    const [loadingSubjects, setLoadingSubjects] = useState(false);

    // ================= OTHER =================
    const [category, setCategory] = useState('');
    const [description, setDescription] = useState('');

    const [showToDropdown, setShowToDropdown] = useState(false);
    const [showTeacherDropdown, setShowTeacherDropdown] = useState(false);
    const [showSubjectDropdown, setShowSubjectDropdown] = useState(false);
    const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);

    // ================= LOAD TEACHERS =================
    const loadTeachers = async (classId) => {
        try {
            if (!classId) return;

            setLoadingTeachers(true);

            const res = await getTeachersByClass(classId);

            const formatted = res.data.map(t => ({
                label: t.tname,
                value: t.tid,
            }));

            setTeachers(formatted);

        } catch (error) {
            console.log("Teacher Error:", error.message);
        } finally {
            setLoadingTeachers(false);
        }
    };

    // ================= LOAD SUBJECTS (cid + tid) =================
    const loadSubjects = async (classId, teacherId) => {
        try {
            if (!classId || !teacherId) return;

            setLoadingSubjects(true);

            const res = await GetsubjectByteacher(classId, teacherId);

            console.log("SUBJECT RESPONSE:", res.data);

            const formatted = res.data.map(s => ({
                label: s.sname,
                value: s.sid,
            }));

            setSubjects(formatted);

        } catch (error) {
            console.log("Subject Error:", error.message);
        } finally {
            setLoadingSubjects(false);
        }
    };

    // ================= SUBMIT =================
    const handleSubmit = async () => {
        try {

            if (!category || !description) {
                alert("Please fill all fields");
                return;
            }

            if (toValue === "Teacher") {
                if (!teacherId) {
                    alert("Please select teacher");
                    return;
                }
                if (!subjectId) {
                    alert("Please select subject");
                    return;
                }
            }

            const payload = {
                sid,
                pid,
                cid,
                complaintTo: toValue,
                tid: toValue === "Teacher" ? teacherId : null,
                subjectId: toValue === "Teacher" ? subjectId : null,
                category,
                description,
                status: "Pending",
            };

            console.log("FINAL PAYLOAD:", payload);

            await submitComplaint(payload);

            alert("Complaint submitted successfully");
            navigation.goBack();

        } catch (error) {
            console.log("Submit Error:", error.message);
            alert("Failed to submit complaint");
        }
    };

    // ================= INIT =================
    useEffect(() => {
        if (cid && toValue === "Teacher") {
            loadTeachers(cid);
        }
    }, []);

    return (
        <SafeAreaView style={styles.safe}>

            {/* HEADER */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={{ fontSize: 20 }}>←</Text>
                </TouchableOpacity>

                <Text style={styles.headerTitle}>Enter Complaint</Text>

                <View style={{ width: 20 }} />
            </View>

            <ScrollView style={{ padding: 16 }}>

                {/* TO */}
                <View style={styles.dropdownGroup}>
                    <Text style={styles.label}>To</Text>

                    <TouchableOpacity
                        style={styles.dropdown}
                        onPress={() => setShowToDropdown(!showToDropdown)}
                    >
                        <Text>{toValue}</Text>
                        <Text>⌄</Text>
                    </TouchableOpacity>

                    {showToDropdown && (
                        <View style={styles.menu}>
                            {TO_OPTIONS.map(item => (
                                <TouchableOpacity
                                    key={item}
                                    style={styles.item}
                                    onPress={() => {
                                        setToValue(item);
                                        setShowToDropdown(false);

                                        setTeacherValue('');
                                        setTeacherId(null);
                                        setSubjectValue('');
                                        setSubjectId(null);

                                        if (item === "Teacher") {
                                            loadTeachers(cid);
                                        }
                                    }}
                                >
                                    <Text>{item}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}
                </View>

                {/* TEACHER */}
                {toValue === "Teacher" && (
                    <View style={styles.dropdownGroup}>
                        <Text style={styles.label}>Select Teacher</Text>

                        <TouchableOpacity
                            style={styles.dropdown}
                            onPress={() => setShowTeacherDropdown(!showTeacherDropdown)}
                        >
                            <Text>{teacherValue || "Select Teacher"}</Text>
                            <Text>⌄</Text>
                        </TouchableOpacity>

                        {showTeacherDropdown && (
                            <View style={styles.menu}>
                                {loadingTeachers ? (
                                    <ActivityIndicator />
                                ) : (
                                    teachers.map(t => (
                                        <TouchableOpacity
                                            key={t.value}
                                            style={styles.item}
                                            onPress={() => {
                                                setTeacherValue(t.label);
                                                setTeacherId(t.value);
                                                setShowTeacherDropdown(false);

                                                // 🔥 LOAD SUBJECTS AFTER TEACHER SELECT
                                                loadSubjects(cid, t.value);
                                            }}
                                        >
                                            <Text>{t.label}</Text>
                                        </TouchableOpacity>
                                    ))
                                )}
                            </View>
                        )}
                    </View>
                )}

                {/* SUBJECT */}
                {toValue === "Teacher" && (
                    <View style={styles.dropdownGroup}>
                        <Text style={styles.label}>Select Subject</Text>

                        <TouchableOpacity
                            style={styles.dropdown}
                            onPress={() => setShowSubjectDropdown(!showSubjectDropdown)}
                        >
                            <Text>{subjectValue || "Select Subject"}</Text>
                            <Text>⌄</Text>
                        </TouchableOpacity>

                        {showSubjectDropdown && (
                            <View style={styles.menu}>
                                {loadingSubjects ? (
                                    <ActivityIndicator />
                                ) : (
                                    subjects.map(s => (
                                        <TouchableOpacity
                                            key={s.value}
                                            style={styles.item}
                                            onPress={() => {
                                                setSubjectValue(s.label);
                                                setSubjectId(s.value);
                                                setShowSubjectDropdown(false);
                                            }}
                                        >
                                            <Text>{s.label}</Text>
                                        </TouchableOpacity>
                                    ))
                                )}
                            </View>
                        )}
                    </View>
                )}

                {/* CATEGORY */}
                <View style={styles.dropdownGroup}>
                    <Text style={styles.label}>Category</Text>

                    <TouchableOpacity
                        style={styles.dropdown}
                        onPress={() => setShowCategoryDropdown(!showCategoryDropdown)}
                    >
                        <Text>{category || "Select Category"}</Text>
                        <Text>⌄</Text>
                    </TouchableOpacity>

                    {showCategoryDropdown && (
                        <View style={styles.menu}>
                            {(toValue === "Teacher"
                                ? TEACHER_CATEGORIES
                                : PRINCIPAL_CATEGORIES
                            ).map(item => (
                                <TouchableOpacity
                                    key={item}
                                    style={styles.item}
                                    onPress={() => {
                                        setCategory(item);
                                        setShowCategoryDropdown(false);
                                    }}
                                >
                                    <Text>{item}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}
                </View>

                {/* DESCRIPTION */}
                <View style={styles.dropdownGroup}>
                    <Text style={styles.label}>Description</Text>

                    <TextInput
                        style={styles.paragraphInput}
                        placeholder="Write complaint..."
                        value={description}
                        onChangeText={setDescription}
                        multiline
                    />
                </View>

            </ScrollView>

            {/* SUBMIT */}
            <View style={styles.footer}>
                <TouchableOpacity style={styles.btn} onPress={handleSubmit}>
                    <Text style={{ color: '#fff' }}>Submit Complaint</Text>
                </TouchableOpacity>
            </View>

        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: '#F2F4F8'
    },

    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        padding: 16,
        backgroundColor: '#fff'
    },

    headerTitle: {
        fontSize: 18,
        fontWeight: 'bold'
    },

    dropdownGroup: {
        marginBottom: 15
    },

    label: {
        marginBottom: 5,
        fontWeight: '600'
    },

    dropdown: {
        backgroundColor: '#fff',
        padding: 12,
        borderRadius: 10,
        flexDirection: 'row',
        justifyContent: 'space-between'
    },

    menu: {
        backgroundColor: '#fff',
        borderRadius: 10,
        marginTop: 5,
        borderWidth: 1,
        borderColor: '#ddd'
    },

    item: {
        padding: 12,
        borderBottomWidth: 1,
        borderColor: '#eee'
    },

    paragraphBox: {
        backgroundColor: '#fff',
        borderRadius: 10,
        padding: 10
    },

    paragraphInput: {
        minHeight: 120,
        color: 'black'
    },

    footer: {
        padding: 16,
        backgroundColor: '#fff'
    },

    btn: {
        backgroundColor: '#2979FF',
        padding: 15,
        borderRadius: 30,
        alignItems: 'center'
    }
});