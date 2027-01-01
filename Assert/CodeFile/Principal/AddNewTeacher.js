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
import { useNavigation } from '@react-navigation/native';
import {
    addTeacher,
    deleteTeacher,
    getAllClasses,
    getAllTeachers,
    updateTeacher,
} from '../../services/api';
import {
    PRINCIPAL_COLORS,
    PickerModal,
    extractApiError,
    formatClassLabel,
    normalizeClass,
    normalizeTeacher,
    sortClasses,
    toList,
} from './principalHelpers';

// ─── Constants & Validation helpers ───────────────────────────────────────────
const MAX_EMAIL_LENGTH = 100;
const MAX_PHONE_DIGITS = 14;

function normalizeName(value) {
    if (value === null || value === undefined) return '';
    return String(value).trim().replace(/\s+/g, ' ');
}

function normalizePhone(value) {
    if (value === null || value === undefined) return '';
    let text = String(value).trim();
    if (text === '') return '';
    text = text.replace(/[\s\-().]/g, '');
    if (text.startsWith('00')) {
        text = '+' + text.slice(2);
    }
    return text;
}

function getNameError(value) {
    const name = normalizeName(value);
    if (name === '') return "Please enter the teacher's full name.";
    if (name.length < 2) return 'Name is too short.';
    if (name.length > 100) return 'Name must be 100 characters or fewer.';
    if (/\d/.test(name)) return 'Name cannot contain numbers.';
    return '';
}

function getEmailError(value) {
    const text = value === null || value === undefined ? '' : String(value).trim();
    if (text === '') return 'Please enter an email address.';
    if (text.length > MAX_EMAIL_LENGTH) {
        return `Email must be ${MAX_EMAIL_LENGTH} characters or fewer.`;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) {
        return 'Please enter a valid email address.';
    }
    return '';
}

function getPhoneError(value) {
    const phone = normalizePhone(value);
    if (phone === '') return '';
    if (!/^\+?[1-9]\d{7,14}$/.test(phone)) {
        return `Enter a valid phone number (8-${MAX_PHONE_DIGITS} digits, optional +).`;
    }
    return '';
}

function getPasswordError(value, isEditing) {
    const pwd = value === null || value === undefined ? '' : String(value);
    if (isEditing && pwd === '') return '';
    if (pwd.length < 6) return 'Password must be at least 6 characters.';
    return '';
}

export default function AddNewTeacherScreen(props) {
    const hookNav = useNavigation();
    let navigation = props.navigation;
    if (navigation === null || navigation === undefined) {
        navigation = hookNav;
    }

    // ─── State variables ──────────────────────────────────────────────────────
    const [mode, setMode] = useState('form'); // 'form' | 'list'
    const [teachers, setTeachers] = useState([]);
    const [classes, setClasses] = useState([]);
    const [loadingData, setLoadingData] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    // Form state (used for both Add & Edit)
    const [editingTeacher, setEditingTeacher] = useState(null);
    const [tname, setTname] = useState('');
    const [email, setEmail] = useState('');
    const [phoneno, setPhoneno] = useState('');
    const [password, setPassword] = useState('');
    const [selectedClass, setSelectedClass] = useState(null);
    const [showClassPicker, setShowClassPicker] = useState(false);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({ tname: '', email: '', phoneno: '', password: '' });

    const isEditing = editingTeacher !== null;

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
                getAllTeachers(),
                getAllClasses(),
            ]);
            const teacherRes = results[0];
            const classRes = results[1];

            const rawClasses = toList(classRes);
            const normalizedClasses = [];
            for (let i = 0; i < rawClasses.length; i += 1) {
                const cls = normalizeClass(rawClasses[i]);
                if (cls.cid > 0) {
                    normalizedClasses.push(cls);
                }
            }
            const classList = sortClasses(normalizedClasses);

            const rawTeachers = toList(teacherRes);
            const teacherList = [];
            for (let i = 0; i < rawTeachers.length; i += 1) {
                const teacher = normalizeTeacher(rawTeachers[i]);
                if (teacher.tid > 0) {
                    teacherList.push(teacher);
                }
            }

            setClasses(classList);
            setTeachers(teacherList);
        } catch (error) {
            Alert.alert('Error', extractApiError(error, 'Could not load teachers.'));
        } finally {
            setLoadingData(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    // ─── Lookup object & search filter ────────────────────────────────────────
    const classLabelMap = {};
    for (let i = 0; i < classes.length; i += 1) {
        const c = classes[i];
        classLabelMap[c.cid] = formatClassLabel(c);
    }

    function getFilteredTeachers() {
        const q = searchQuery.trim().toLowerCase();
        if (!q) {
            return teachers;
        }
        return teachers.filter(
            (t) =>
                t.tname.toLowerCase().includes(q) ||
                t.email.toLowerCase().includes(q) ||
                t.phoneno.toLowerCase().includes(q)
        );
    }

    const filteredTeachers = getFilteredTeachers();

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

    function handleClearClass() {
        setSelectedClass(null);
    }

    function resetForm() {
        setEditingTeacher(null);
        setTname('');
        setEmail('');
        setPhoneno('');
        setPassword('');
        setSelectedClass(null);
        setErrors({ tname: '', email: '', phoneno: '', password: '' });
    }

    function startEdit(teacher) {
        setEditingTeacher(teacher);
        setTname(teacher.tname);
        setEmail(teacher.email);
        setPhoneno(teacher.phoneno || '');
        setPassword('');
        const cls = classes.find((c) => Number(c.cid) === Number(teacher.cid)) || null;
        setSelectedClass(cls);
        setErrors({ tname: '', email: '', phoneno: '', password: '' });
        setMode('form');
    }

    function clearFieldError(field) {
        if (errors[field]) {
            setErrors((prev) => ({ ...prev, [field]: '' }));
        }
    }

    function handleNameChange(text) {
        setTname(text);
        clearFieldError('tname');
    }

    function handleEmailChange(text) {
        setEmail(text);
        clearFieldError('email');
    }

    function handlePhoneChange(text) {
        setPhoneno(text);
        clearFieldError('phoneno');
    }

    function handlePasswordChange(text) {
        setPassword(text);
        clearFieldError('password');
    }

    function validateForm() {
        const next = {
            tname: getNameError(tname),
            email: getEmailError(email),
            phoneno: getPhoneError(phoneno),
            password: getPasswordError(password, isEditing),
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
        if (!validateForm()) return;

        setSaving(true);
        try {
            const phone = normalizePhone(phoneno);
            const payload = {
                tname: normalizeName(tname),
                email: email.trim().toLowerCase(),
                phoneno: phone === '' ? null : phone,
                password: password,
                cid: selectedClass ? selectedClass.cid : null,
            };

            if (isEditing) {
                await updateTeacher({ ...payload, tid: editingTeacher.tid });
                Alert.alert('Updated', 'Teacher updated successfully.');
            } else {
                await addTeacher(payload);
                Alert.alert('Success', 'Teacher added successfully.');
            }

            resetForm();
            await loadAll();
            setMode('list');
        } catch (error) {
            Alert.alert(
                isEditing ? 'Update Failed' : 'Save Failed',
                extractApiError(error, 'Could not save teacher.')
            );
        } finally {
            setSaving(false);
        }
    }

    function handleDelete(teacher) {
        Alert.alert(
            'Delete Teacher',
            `Are you sure you want to delete "${teacher.tname}"?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteTeacher(teacher.tid);
                            if (editingTeacher?.tid === teacher.tid) resetForm();
                            await loadAll();
                            Alert.alert('Deleted', 'Teacher deleted successfully.');
                        } catch (error) {
                            Alert.alert(
                                'Cannot Delete',
                                extractApiError(
                                    error,
                                    'This teacher may be linked to classes, subjects, or diaries.'
                                )
                            );
                        }
                    },
                },
            ]
        );
    }

    // ─── Render helpers ───────────────────────────────────────────────────────
    function renderTeacherItem({ item }) {
        return (
            <View style={styles.card}>
                <View style={styles.cardInfo}>
                    <Text style={styles.cardTitle}>{item.tname}</Text>
                    <Text style={styles.cardSub}>{item.email || 'No email'}</Text>
                    {item.phoneno ? (
                        <Text style={styles.cardSub}>{item.phoneno}</Text>
                    ) : null}
                    {item.cid && classLabelMap[item.cid] ? (
                        <Text style={styles.cardBadge}>
                            Class Teacher: {classLabelMap[item.cid]}
                        </Text>
                    ) : null}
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

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={handleGoBack} style={styles.backBtn}>
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Manage Teachers</Text>
                <View style={styles.headerSpacer} />
            </View>

            {/* Tabs */}
            <View style={styles.tabRow}>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'form' && styles.tabBtnActive]}
                    onPress={handleSelectFormTab}
                >
                    <Text style={[styles.tabText, mode === 'form' && styles.tabTextActive]}>
                        {isEditing ? 'Edit Teacher' : '+ Add Teacher'}
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'list' && styles.tabBtnActive]}
                    onPress={handleSelectListTab}
                >
                    <Text style={[styles.tabText, mode === 'list' && styles.tabTextActive]}>
                        All Teachers ({teachers.length})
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
                            {isEditing ? `Editing: ${editingTeacher.tname}` : 'Teacher Information'}
                        </Text>
                        {isEditing ? (
                            <TouchableOpacity onPress={resetForm}>
                                <Text style={styles.cancelEditText}>Cancel Edit</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    <Text style={styles.label}>Full Name</Text>
                    <TextInput
                        style={[styles.input, errors.tname && styles.inputError]}
                        placeholder="e.g. Ali Ahmed"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={tname}
                        onChangeText={handleNameChange}
                        autoCapitalize="words"
                        maxLength={100}
                    />
                    {errors.tname ? <Text style={styles.errorText}>{errors.tname}</Text> : null}

                    <Text style={styles.label}>Email</Text>
                    <TextInput
                        style={[styles.input, errors.email && styles.inputError]}
                        placeholder="e.g. teacher@school.com"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={email}
                        onChangeText={handleEmailChange}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={MAX_EMAIL_LENGTH}
                    />
                    {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

                    <Text style={styles.label}>Phone Number (optional)</Text>
                    <TextInput
                        style={[styles.input, errors.phoneno && styles.inputError]}
                        placeholder="+923001234567"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={phoneno}
                        onChangeText={handlePhoneChange}
                        keyboardType="phone-pad"
                        maxLength={22}
                    />
                    {errors.phoneno ? <Text style={styles.errorText}>{errors.phoneno}</Text> : null}

                    <Text style={styles.label}>
                        {isEditing ? 'New Password (leave blank to keep current)' : 'Password'}
                    </Text>
                    <TextInput
                        style={[styles.input, errors.password && styles.inputError]}
                        placeholder={isEditing ? 'Leave blank to keep unchanged' : 'Min 6 characters'}
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={password}
                        onChangeText={handlePasswordChange}
                        secureTextEntry
                        autoCapitalize="none"
                    />
                    {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}

                    <Text style={styles.label}>Class Teacher Of (optional)</Text>
                    <TouchableOpacity
                        style={styles.dropdown}
                        onPress={handleOpenClassPicker}
                    >
                        <Text style={selectedClass ? styles.dropdownText : styles.dropdownPlaceholder}>
                            {selectedClass ? formatClassLabel(selectedClass) : 'None selected'}
                        </Text>
                        <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>
                    {selectedClass ? (
                        <TouchableOpacity onPress={handleClearClass}>
                            <Text style={styles.clearLink}>Clear assigned class</Text>
                        </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                        style={[styles.saveBtn, saving && styles.disabledBtn]}
                        onPress={handleSave}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <Text style={styles.saveBtnText}>
                                {isEditing ? 'Update Teacher' : 'Save Teacher'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            ) : (
                <View style={styles.listWrap}>
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search by name, email, or phone..."
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />

                    {loadingData ? (
                        <ActivityIndicator size="large" color={PRINCIPAL_COLORS.blue} style={styles.loader} />
                    ) : (
                        <FlatList
                            data={filteredTeachers}
                            keyExtractor={(item) => String(item.tid)}
                            refreshControl={
                                <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
                            }
                            ListEmptyComponent={
                                <Text style={styles.emptyText}>No teachers found.</Text>
                            }
                            contentContainerStyle={styles.listContent}
                            renderItem={renderTeacherItem}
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
    inputError: { borderColor: PRINCIPAL_COLORS.red },
    errorText: { fontSize: 12, color: PRINCIPAL_COLORS.red, marginTop: 4 },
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
    clearLink: { fontSize: 12.5, color: PRINCIPAL_COLORS.blue, marginTop: 6, fontWeight: '600' },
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
    cardSub: { fontSize: 12.5, color: PRINCIPAL_COLORS.textMid, marginTop: 2 },
    cardBadge: {
        alignSelf: 'flex-start',
        marginTop: 6,
        fontSize: 11.5,
        fontWeight: '700',
        color: PRINCIPAL_COLORS.blue,
        backgroundColor: PRINCIPAL_COLORS.blueLight,
        paddingHorizontal: 8,
        paddingVertical: 3,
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
});