import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { launchImageLibrary } from 'react-native-image-picker';
import {
    addStudent,
    deleteStudent,
    getAllClasses,
    getAllParents,
    getAllStudents,
    updateStudent,
    uploadStudentPicture,
} from '../../services/api';
import StudentAvatar from '../StudentAvatar';
import {
    PRINCIPAL_COLORS,
    PickerModal,
    extractApiError,
    formatClassLabel,
    normalizeClass,
    sortClasses,
    toList,
} from './principalHelpers';

// ─── Helpers ──────────────────────────────────────────────────────────────────
// Returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
    for (let i = 0; i < values.length; i += 1) {
        if (values[i] !== null && values[i] !== undefined) {
            return values[i];
        }
    }
    return fallback;
}

function normalizeStudent(s) {
    return {
        sid: Number(firstDefined([s?.sid, s?.Sid, s?.id], 0)),
        sname: String(firstDefined([s?.sname, s?.Sname, s?.name], '')).trim(),
        pid: String(firstDefined([s?.pid, s?.Pid], '')).trim(),
        cid: Number(firstDefined([s?.cid, s?.Cid], 0)),
        picture: firstDefined([s?.picture, s?.Picture], null),
    };
}

function normalizeParentOption(p) {
    return {
        pid: String(firstDefined([p?.pid, p?.Pid], '')).trim(),
        pname: String(firstDefined([p?.pname, p?.Pname], '')).trim(),
        phoneno: String(firstDefined([p?.phoneno, p?.Phoneno], '')).trim(),
    };
}

export default function AddNewStudentScreen({ navigation }) {
    // ─── State variables ──────────────────────────────────────────────────────
    const [mode, setMode] = useState('form'); // 'form' | 'list'
    const [students, setStudents] = useState([]);
    const [classes, setClasses] = useState([]);
    const [parents, setParents] = useState([]);
    const [loadingData, setLoadingData] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    // Form state
    const [editingStudent, setEditingStudent] = useState(null);
    const [studentName, setStudentName] = useState('');
    const [studentPassword, setStudentPassword] = useState('');
    const [cnic, setCnic] = useState('');
    const [selectedClass, setSelectedClass] = useState(null);
    const [showClassPicker, setShowClassPicker] = useState(false);
    const [showParentPicker, setShowParentPicker] = useState(false);
    const [pickedPhoto, setPickedPhoto] = useState(null); // newly picked asset from device
    const [existingPicture, setExistingPicture] = useState(null); // saved server path when editing
    const [pictureRemoved, setPictureRemoved] = useState(false);
    const [saving, setSaving] = useState(false);

    const isEditing = editingStudent !== null;

    // ─── Load data from backend ───────────────────────────────────────────────
    // Kept in useCallback because it is used in the useEffect dependency array below.
    const loadAll = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) {
                setRefreshing(true);
            } else {
                setLoadingData(true);
            }

            const results = await Promise.all([
                getAllStudents(),
                getAllClasses(),
                getAllParents().catch(() => ({ data: [] })),
            ]);
            const stuRes = results[0];
            const clsRes = results[1];
            const parRes = results[2];

            const rawStudents = toList(stuRes);
            const studentList = [];
            for (let i = 0; i < rawStudents.length; i += 1) {
                const student = normalizeStudent(rawStudents[i]);
                if (student.sid > 0) {
                    studentList.push(student);
                }
            }

            const rawClasses = toList(clsRes);
            const normalizedClasses = [];
            for (let i = 0; i < rawClasses.length; i += 1) {
                const cls = normalizeClass(rawClasses[i]);
                if (cls.cid > 0) {
                    normalizedClasses.push(cls);
                }
            }

            const rawParents = toList(parRes);
            const parentList = [];
            for (let i = 0; i < rawParents.length; i += 1) {
                const parent = normalizeParentOption(rawParents[i]);
                if (parent.pid !== '') {
                    parentList.push(parent);
                }
            }

            setStudents(studentList);
            setClasses(sortClasses(normalizedClasses));
            setParents(parentList);
        } catch (error) {
            Alert.alert('Error', extractApiError(error, 'Could not load students.'));
        } finally {
            setLoadingData(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    // ─── Lookup objects & search filter ───────────────────────────────────────
    const classLabelMap = {};
    for (let i = 0; i < classes.length; i += 1) {
        const c = classes[i];
        classLabelMap[c.cid] = formatClassLabel(c);
    }

    const parentNameMap = {};
    for (let i = 0; i < parents.length; i += 1) {
        const p = parents[i];
        parentNameMap[p.pid] = p.pname;
    }

    function getFilteredStudents() {
        const q = searchQuery.trim().toLowerCase();
        if (!q) {
            return students;
        }
        return students.filter((s) => {
            const cls = (classLabelMap[s.cid] || '').toLowerCase();
            const par = (parentNameMap[s.pid] || '').toLowerCase();
            return (
                s.sname.toLowerCase().includes(q) ||
                s.pid.toLowerCase().includes(q) ||
                cls.includes(q) ||
                par.includes(q)
            );
        });
    }

    const filteredStudents = getFilteredStudents();

    // ─── Form & button handlers ───────────────────────────────────────────────
    function handleGoBack() {
        navigation?.goBack?.();
    }

    function handleSelectFormTab() {
        setMode('form');
    }

    function handleSelectListTab() {
        setMode('list');
    }

    function handleRefresh() {
        loadAll(true);
    }

    function handleOpenClassPicker() {
        setShowClassPicker(true);
    }

    function handleCloseClassPicker() {
        setShowClassPicker(false);
    }

    function handleSelectClass(item) {
        setSelectedClass(item);
        setShowClassPicker(false);
    }

    function handleOpenParentPicker() {
        setShowParentPicker(true);
    }

    function handleCloseParentPicker() {
        setShowParentPicker(false);
    }

    function handleSelectParent(item) {
        setCnic(item.pid);
        setShowParentPicker(false);
    }

    function resetForm() {
        setEditingStudent(null);
        setStudentName('');
        setStudentPassword('');
        setCnic('');
        setSelectedClass(null);
        setPickedPhoto(null);
        setExistingPicture(null);
        setPictureRemoved(false);
    }

    function startEdit(student) {
        setEditingStudent(student);
        setStudentName(student.sname);
        setStudentPassword('');
        setCnic(student.pid);
        const cls = classes.find((c) => c.cid === student.cid) || null;
        setSelectedClass(cls);
        setPickedPhoto(null);
        setExistingPicture(student.picture || null);
        setPictureRemoved(false);
        setMode('form');
    }

    async function handlePickStudentPhoto() {
        try {
            const result = await launchImageLibrary({
                mediaType: 'photo',
                selectionLimit: 1,
                quality: 0.8,
            });
            if (result?.didCancel) return;
            if (result?.errorCode) {
                Alert.alert('Photo Selection Error', result.errorMessage || 'Could not open system photo library.');
                return;
            }
            const asset = result?.assets?.[0];
            if (asset?.uri) {
                setPickedPhoto(asset);
                setPictureRemoved(false);
            }
        } catch (err) {
            Alert.alert('Error', err?.message || 'Could not open system files.');
        }
    }

    function handleRemovePhoto() {
        setPickedPhoto(null);
        setExistingPicture(null);
        setPictureRemoved(true);
    }

    function validateForm() {
        if (!studentName.trim()) {
            Alert.alert('Validation Error', "Please enter the student's name.");
            return false;
        }
        if (!isEditing && studentPassword.length < 6) {
            Alert.alert('Validation Error', 'Student password must be at least 6 characters.');
            return false;
        }
        if (isEditing && studentPassword.length > 0 && studentPassword.length < 6) {
            Alert.alert('Validation Error', 'New password must be at least 6 characters.');
            return false;
        }
        if (!/^\d{13}$/.test(cnic.trim())) {
            Alert.alert('Validation Error', 'Parent CNIC must be 13 digits.');
            return false;
        }
        if (!selectedClass) {
            Alert.alert('Validation Error', 'Please select a class section.');
            return false;
        }
        return true;
    }

    async function handleSave() {
        if (!validateForm()) return;

        setSaving(true);
        try {
            let pictureValue;
            if (pickedPhoto?.uri) {
                const uploadRes = await uploadStudentPicture(pickedPhoto);
                pictureValue = uploadRes?.data?.picture || uploadRes?.data?.pictureUrl || null;
            } else if (pictureRemoved) {
                pictureValue = '';
            }

            const payload = {
                sname: studentName.trim(),
                password: studentPassword,
                pid: cnic.trim(),
                cid: selectedClass.cid,
            };
            if (pictureValue !== undefined) {
                payload.picture = pictureValue;
            }

            if (isEditing) {
                await updateStudent({ ...payload, sid: editingStudent.sid });
                Alert.alert('Updated', 'Student updated successfully.');
            } else {
                await addStudent(payload);
                Alert.alert('Success', 'Student saved successfully.');
            }

            resetForm();
            await loadAll();
            setMode('list');
        } catch (error) {
            Alert.alert(
                isEditing ? 'Update Failed' : 'Save Failed',
                extractApiError(error, 'Could not save student.')
            );
        } finally {
            setSaving(false);
        }
    }

    function handleDelete(student) {
        Alert.alert(
            'Delete Student',
            `Are you sure you want to delete "${student.sname}"?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteStudent(student.sid);
                            if (editingStudent?.sid === student.sid) resetForm();
                            await loadAll();
                            Alert.alert('Deleted', 'Student deleted successfully.');
                        } catch (error) {
                            Alert.alert(
                                'Cannot Delete',
                                extractApiError(
                                    error,
                                    'This student may have tutor requests, diaries, or complaints linked to them.'
                                )
                            );
                        }
                    },
                },
            ]
        );
    }

    // ─── Render helpers ───────────────────────────────────────────────────────
    function getPhotoHintText() {
        if (pickedPhoto?.fileName) {
            return `Selected: ${pickedPhoto.fileName}`;
        }
        if (existingPicture) {
            return 'Saved picture attached';
        }
        return 'Select a photo from device gallery / files';
    }

    function getParentSubtitle(item) {
        if (item.phoneno) {
            return `CNIC: ${item.pid} • ${item.phoneno}`;
        }
        return `CNIC: ${item.pid}`;
    }

    function renderStudentItem({ item }) {
        const classLabel = classLabelMap[item.cid] || `Class ID ${item.cid}`;
        let parentLabel = item.pid;
        if (parentNameMap[item.pid]) {
            parentLabel = `${parentNameMap[item.pid]} (${item.pid})`;
        }

        return (
            <View style={styles.card}>
                <StudentAvatar
                    picture={item.picture}
                    name={item.sname}
                    size={48}
                    style={styles.listAvatar}
                />
                <View style={styles.cardInfo}>
                    <Text style={styles.cardTitle}>{item.sname}</Text>
                    <Text style={styles.cardBadge}>{classLabel}</Text>
                    <Text style={styles.cardSub}>Parent: {parentLabel}</Text>
                </View>
                <View style={styles.cardActions}>
                    <TouchableOpacity
                        style={styles.editBtn}
                        onPress={() => startEdit(item)}
                    >
                        <Text style={styles.editBtnText}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={() => handleDelete(item)}
                    >
                        <Text style={styles.deleteBtnText}>Delete</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    const hasPhoto = Boolean(pickedPhoto || existingPicture);

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={handleGoBack} style={styles.backBtn}>
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Manage Students</Text>
                <View style={styles.headerSpacer} />
            </View>

            {/* Tabs */}
            <View style={styles.tabRow}>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'form' && styles.tabBtnActive]}
                    onPress={handleSelectFormTab}
                >
                    <Text style={[styles.tabText, mode === 'form' && styles.tabTextActive]}>
                        {isEditing ? 'Edit Student' : '+ Add Student'}
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'list' && styles.tabBtnActive]}
                    onPress={handleSelectListTab}
                >
                    <Text style={[styles.tabText, mode === 'list' && styles.tabTextActive]}>
                        All Students ({students.length})
                    </Text>
                </TouchableOpacity>
            </View>

            {mode === 'form' ? (
                <ScrollView
                    contentContainerStyle={styles.form}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.formHeaderRow}>
                        <Text style={styles.sectionTitle}>
                            {isEditing ? `Editing: ${editingStudent.sname}` : 'Student Information'}
                        </Text>
                        {isEditing ? (
                            <TouchableOpacity onPress={resetForm}>
                                <Text style={styles.cancelEditText}>Cancel Edit</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    {/* Student Picture Picker */}
                    <View style={styles.photoPickerCard}>
                        <StudentAvatar
                            picture={pickedPhoto?.uri || existingPicture}
                            name={studentName || 'S'}
                            size={76}
                        />
                        <View style={styles.photoPickerMeta}>
                            <Text style={styles.photoTitle}>Student Picture</Text>
                            <Text style={styles.photoHint}>{getPhotoHintText()}</Text>
                            <View style={styles.photoBtnRow}>
                                <TouchableOpacity
                                    style={styles.photoPickBtn}
                                    onPress={handlePickStudentPhoto}
                                    disabled={saving}
                                >
                                    <Text style={styles.photoPickBtnText}>
                                        {hasPhoto ? 'Change Picture' : 'Select Picture'}
                                    </Text>
                                </TouchableOpacity>
                                {hasPhoto ? (
                                    <TouchableOpacity
                                        style={styles.photoRemoveBtn}
                                        onPress={handleRemovePhoto}
                                        disabled={saving}
                                    >
                                        <Text style={styles.photoRemoveBtnText}>Remove</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        </View>
                    </View>

                    <Text style={styles.label}>Student Name</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter student's name"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={studentName}
                        onChangeText={setStudentName}
                    />

                    <Text style={styles.label}>
                        {isEditing ? 'New Password (leave blank to keep current)' : 'Student Password'}
                    </Text>
                    <TextInput
                        style={styles.input}
                        placeholder={isEditing ? 'Leave blank to keep unchanged' : 'Min 6 characters'}
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={studentPassword}
                        onChangeText={setStudentPassword}
                        secureTextEntry
                        autoCapitalize="none"
                    />

                    <View style={styles.labelRow}>
                        <Text style={styles.label}>Parent CNIC</Text>
                        {parents.length > 0 ? (
                            <TouchableOpacity onPress={handleOpenParentPicker}>
                                <Text style={styles.pickLink}>Pick from list</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                    <TextInput
                        style={styles.input}
                        placeholder="13 digits, without dashes"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={cnic}
                        onChangeText={setCnic}
                        keyboardType="number-pad"
                        maxLength={13}
                    />

                    <Text style={styles.label}>Class & Section</Text>
                    <TouchableOpacity
                        style={styles.dropdown}
                        onPress={handleOpenClassPicker}
                    >
                        <Text style={selectedClass ? styles.dropdownText : styles.dropdownPlaceholder}>
                            {selectedClass ? formatClassLabel(selectedClass) : 'Select a class section'}
                        </Text>
                        <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.saveBtn, saving && styles.disabledBtn]}
                        onPress={handleSave}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <Text style={styles.saveBtnText}>
                                {isEditing ? 'Update Student' : 'Save Student'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            ) : (
                <View style={styles.listWrap}>
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search by name, CNIC, class, or parent..."
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />

                    {loadingData ? (
                        <ActivityIndicator size="large" color={PRINCIPAL_COLORS.blue} style={styles.loader} />
                    ) : (
                        <FlatList
                            data={filteredStudents}
                            keyExtractor={(item) => String(item.sid)}
                            refreshControl={
                                <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
                            }
                            ListEmptyComponent={
                                <Text style={styles.emptyText}>No students found.</Text>
                            }
                            contentContainerStyle={styles.listContent}
                            renderItem={renderStudentItem}
                        />
                    )}
                </View>
            )}

            <PickerModal
                visible={showClassPicker}
                title="Select Class Section"
                items={classes}
                keyExtractor={(item) => String(item.cid)}
                getLabel={(item) => formatClassLabel(item)}
                emptyText="No classes found."
                onSelect={handleSelectClass}
                onClose={handleCloseClassPicker}
            />

            <PickerModal
                visible={showParentPicker}
                title="Select Parent"
                items={parents}
                keyExtractor={(item) => item.pid}
                getLabel={(item) => item.pname}
                getSubtitle={getParentSubtitle}
                emptyText="No parents found."
                onSelect={handleSelectParent}
                onClose={handleCloseParentPicker}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: PRINCIPAL_COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: PRINCIPAL_COLORS.white,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: PRINCIPAL_COLORS.border,
    },
    backBtn: { padding: 4 },
    backArrow: { fontSize: 22, color: PRINCIPAL_COLORS.textDark, fontWeight: '600' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: PRINCIPAL_COLORS.textDark },
    headerSpacer: { width: 30 },
    tabRow: {
        flexDirection: 'row',
        backgroundColor: PRINCIPAL_COLORS.white,
        margin: 14,
        marginBottom: 8,
        padding: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
    },
    tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
    tabBtnActive: { backgroundColor: PRINCIPAL_COLORS.blue },
    tabText: { fontSize: 13.5, fontWeight: '600', color: PRINCIPAL_COLORS.textMid },
    tabTextActive: { color: PRINCIPAL_COLORS.white },
    form: { padding: 16, paddingBottom: 32 },
    formHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    sectionTitle: { fontSize: 14, fontWeight: '700', color: PRINCIPAL_COLORS.blue },
    cancelEditText: { fontSize: 13, fontWeight: '600', color: PRINCIPAL_COLORS.red },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
    },
    pickLink: { fontSize: 12.5, fontWeight: '600', color: PRINCIPAL_COLORS.blue, marginBottom: 5 },
    label: {
        fontSize: 13,
        fontWeight: '600',
        color: PRINCIPAL_COLORS.textDark,
        marginTop: 10,
        marginBottom: 5,
    },
    input: {
        backgroundColor: PRINCIPAL_COLORS.white,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 11,
        fontSize: 15,
        color: PRINCIPAL_COLORS.textDark,
    },
    dropdown: {
        backgroundColor: PRINCIPAL_COLORS.white,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    dropdownText: { fontSize: 15, color: PRINCIPAL_COLORS.textDark },
    dropdownPlaceholder: { fontSize: 15, color: PRINCIPAL_COLORS.textLight },
    dropdownArrow: { fontSize: 12, color: PRINCIPAL_COLORS.textMid },
    saveBtn: {
        backgroundColor: PRINCIPAL_COLORS.blue,
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 22,
    },
    disabledBtn: { opacity: 0.6 },
    saveBtnText: { color: PRINCIPAL_COLORS.white, fontSize: 15.5, fontWeight: '700' },
    listWrap: { flex: 1, paddingHorizontal: 14 },
    searchInput: {
        backgroundColor: PRINCIPAL_COLORS.white,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: PRINCIPAL_COLORS.textDark,
        marginBottom: 10,
    },
    loader: { marginTop: 40 },
    listContent: { paddingBottom: 24 },
    emptyText: { textAlign: 'center', color: PRINCIPAL_COLORS.textMid, marginTop: 40 },
    card: {
        backgroundColor: PRINCIPAL_COLORS.white,
        borderRadius: 12,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    cardInfo: { flex: 1, paddingRight: 10 },
    cardTitle: { fontSize: 15.5, fontWeight: '700', color: PRINCIPAL_COLORS.textDark },
    cardSub: { fontSize: 12.5, color: PRINCIPAL_COLORS.textMid, marginTop: 3 },
    cardBadge: {
        alignSelf: 'flex-start',
        marginTop: 4,
        fontSize: 11.5,
        fontWeight: '700',
        color: PRINCIPAL_COLORS.blue,
        backgroundColor: PRINCIPAL_COLORS.blueLight,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
    },
    cardActions: { flexDirection: 'row', gap: 8 },
    editBtn: {
        backgroundColor: PRINCIPAL_COLORS.blueLight,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
    },
    editBtnText: { color: PRINCIPAL_COLORS.blue, fontSize: 12.5, fontWeight: '700' },
    deleteBtn: {
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
    },
    deleteBtnText: { color: PRINCIPAL_COLORS.red, fontSize: 12.5, fontWeight: '700' },
    photoPickerCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: PRINCIPAL_COLORS.white,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        borderRadius: 12,
        padding: 12,
        marginBottom: 8,
        gap: 14,
    },
    photoPickerMeta: { flex: 1 },
    photoTitle: { fontSize: 14, fontWeight: '700', color: PRINCIPAL_COLORS.textDark },
    photoHint: { fontSize: 12, color: PRINCIPAL_COLORS.textMid, marginTop: 2 },
    photoBtnRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
    photoPickBtn: {
        backgroundColor: PRINCIPAL_COLORS.blueLight,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
    },
    photoPickBtnText: { color: PRINCIPAL_COLORS.blue, fontSize: 12.5, fontWeight: '700' },
    photoRemoveBtn: {
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 8,
    },
    photoRemoveBtnText: { color: PRINCIPAL_COLORS.red, fontSize: 12.5, fontWeight: '700' },
    listAvatar: { marginRight: 12 },
});