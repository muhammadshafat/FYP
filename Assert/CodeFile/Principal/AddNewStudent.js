import React, { useCallback, useEffect, useMemo, useState } from 'react';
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

const normalizeStudent = (s) => ({
    sid: Number(s?.sid ?? s?.Sid ?? s?.id ?? 0),
    sname: String(s?.sname ?? s?.Sname ?? s?.name ?? '').trim(),
    pid: String(s?.pid ?? s?.Pid ?? '').trim(),
    cid: Number(s?.cid ?? s?.Cid ?? 0),
    picture: s?.picture ?? s?.Picture ?? null,
});

const normalizeParentOption = (p) => ({
    pid: String(p?.pid ?? p?.Pid ?? '').trim(),
    pname: String(p?.pname ?? p?.Pname ?? '').trim(),
    phoneno: String(p?.phoneno ?? p?.Phoneno ?? '').trim(),
});

export default function AddNewStudentScreen({ navigation }) {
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

    const loadAll = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true);
            else setLoadingData(true);

            const [stuRes, clsRes, parRes] = await Promise.all([
                getAllStudents(),
                getAllClasses(),
                getAllParents().catch(() => ({ data: [] })),
            ]);

            setStudents(toList(stuRes).map(normalizeStudent).filter((s) => s.sid > 0));
            setClasses(sortClasses(toList(clsRes).map(normalizeClass).filter((c) => c.cid > 0)));
            setParents(toList(parRes).map(normalizeParentOption).filter((p) => p.pid !== ''));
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

    const classLabelMap = useMemo(() => {
        const map = {};
        classes.forEach((c) => {
            map[c.cid] = formatClassLabel(c);
        });
        return map;
    }, [classes]);

    const parentNameMap = useMemo(() => {
        const map = {};
        parents.forEach((p) => {
            map[p.pid] = p.pname;
        });
        return map;
    }, [parents]);

    const filteredStudents = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return students;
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
    }, [students, searchQuery, classLabelMap, parentNameMap]);

    const resetForm = () => {
        setEditingStudent(null);
        setStudentName('');
        setStudentPassword('');
        setCnic('');
        setSelectedClass(null);
        setPickedPhoto(null);
        setExistingPicture(null);
        setPictureRemoved(false);
    };

    const startEdit = (student) => {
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
    };

    const handlePickStudentPhoto = async () => {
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
    };

    const handleRemovePhoto = () => {
        setPickedPhoto(null);
        setExistingPicture(null);
        setPictureRemoved(true);
    };

    const validateForm = () => {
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
    };

    const handleSave = async () => {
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
                ...(pictureValue !== undefined ? { picture: pictureValue } : {}),
            };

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
    };

    const handleDelete = (student) => {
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
    };

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation?.goBack?.()} style={styles.backBtn}>
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Manage Students</Text>
                <View style={styles.headerSpacer} />
            </View>

            <View style={styles.tabRow}>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'form' && styles.tabBtnActive]}
                    onPress={() => setMode('form')}
                >
                    <Text style={[styles.tabText, mode === 'form' && styles.tabTextActive]}>
                        {isEditing ? 'Edit Student' : '+ Add Student'}
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'list' && styles.tabBtnActive]}
                    onPress={() => setMode('list')}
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
                            <Text style={styles.photoHint}>
                                {pickedPhoto?.fileName
                                    ? `Selected: ${pickedPhoto.fileName}`
                                    : existingPicture
                                        ? 'Saved picture attached'
                                        : 'Select a photo from device gallery / files'}
                            </Text>
                            <View style={styles.photoBtnRow}>
                                <TouchableOpacity
                                    style={styles.photoPickBtn}
                                    onPress={handlePickStudentPhoto}
                                    disabled={saving}
                                >
                                    <Text style={styles.photoPickBtnText}>
                                        {pickedPhoto || existingPicture ? 'Change Picture' : 'Select Picture'}
                                    </Text>
                                </TouchableOpacity>
                                {(pickedPhoto || existingPicture) ? (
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
                            <TouchableOpacity onPress={() => setShowParentPicker(true)}>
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
                        onPress={() => setShowClassPicker(true)}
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
                                <RefreshControl refreshing={refreshing} onRefresh={() => loadAll(true)} />
                            }
                            ListEmptyComponent={
                                <Text style={styles.emptyText}>No students found.</Text>
                            }
                            contentContainerStyle={styles.listContent}
                            renderItem={({ item }) => (
                                <View style={styles.card}>
                                    <StudentAvatar
                                        picture={item.picture}
                                        name={item.sname}
                                        size={48}
                                        style={styles.listAvatar}
                                    />
                                    <View style={styles.cardInfo}>
                                        <Text style={styles.cardTitle}>{item.sname}</Text>
                                        <Text style={styles.cardBadge}>
                                            {classLabelMap[item.cid] || `Class ID ${item.cid}`}
                                        </Text>
                                        <Text style={styles.cardSub}>
                                            Parent: {parentNameMap[item.pid] ? `${parentNameMap[item.pid]} (${item.pid})` : item.pid}
                                        </Text>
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
                            )}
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
                onSelect={(item) => {
                    setSelectedClass(item);
                    setShowClassPicker(false);
                }}
                onClose={() => setShowClassPicker(false)}
            />

            <PickerModal
                visible={showParentPicker}
                title="Select Parent"
                items={parents}
                keyExtractor={(item) => item.pid}
                getLabel={(item) => item.pname}
                getSubtitle={(item) => `CNIC: ${item.pid}${item.phoneno ? ` • ${item.phoneno}` : ''}`}
                emptyText="No parents found."
                onSelect={(item) => {
                    setCnic(item.pid);
                    setShowParentPicker(false);
                }}
                onClose={() => setShowParentPicker(false)}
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