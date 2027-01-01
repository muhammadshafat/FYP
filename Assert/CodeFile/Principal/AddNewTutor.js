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
import {
    addTeacherAsTutor,
    addtutor,
    deleteTutor,
    getAllTeachers,
    getAllTutors,
    updateTutor,
} from '../../services/api';
import {
    PRINCIPAL_COLORS,
    PickerModal,
    extractApiError,
    normalizeTeacher,
    normalizeTutor,
    toList,
} from './principalHelpers';

export default function TutorRegisterScreen({ navigation }) {
    // ─── State variables ──────────────────────────────────────────────────────
    const [mode, setMode] = useState('existing'); // 'existing' | 'new' | 'list'

    const [teachers, setTeachers] = useState([]);
    const [tutors, setTutors] = useState([]);
    const [loadingData, setLoadingData] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    // Existing teacher -> tutor state
    const [selectedTeacher, setSelectedTeacher] = useState(null);
    const [showTeacherPicker, setShowTeacherPicker] = useState(false);

    // Create / Edit tutor form state
    const [editingTutor, setEditingTutor] = useState(null);
    const [name, setName] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [saving, setSaving] = useState(false);

    const isEditing = editingTutor !== null;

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
                getAllTutors(),
            ]);
            const teacherRes = results[0];
            const tutorRes = results[1];

            const rawTeachers = toList(teacherRes);
            const teacherList = [];
            for (let i = 0; i < rawTeachers.length; i += 1) {
                const teacher = normalizeTeacher(rawTeachers[i]);
                if (teacher.tid > 0) {
                    teacherList.push(teacher);
                }
            }

            const rawTutors = toList(tutorRes);
            const tutorList = [];
            for (let i = 0; i < rawTutors.length; i += 1) {
                const tutor = normalizeTutor(rawTutors[i]);
                if (tutor.id > 0) {
                    tutorList.push(tutor);
                }
            }

            setTeachers(teacherList);
            setTutors(tutorList);
        } catch (error) {
            Alert.alert('Error', extractApiError(error, 'Could not load teachers or tutors.'));
        } finally {
            setLoadingData(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    // ─── Lookup list & search filter ──────────────────────────────────────────
    const existingTutorEmails = [];
    for (let i = 0; i < tutors.length; i += 1) {
        const tutorEmail = tutors[i].email.toLowerCase();
        if (tutorEmail && !existingTutorEmails.includes(tutorEmail)) {
            existingTutorEmails.push(tutorEmail);
        }
    }

    let isSelectedAlreadyTutor = false;
    if (selectedTeacher && selectedTeacher.email) {
        isSelectedAlreadyTutor = existingTutorEmails.includes(selectedTeacher.email.toLowerCase());
    }

    function getFilteredTutors() {
        const q = searchQuery.trim().toLowerCase();
        if (!q) {
            return tutors;
        }
        return tutors.filter(
            (t) =>
                t.name.toLowerCase().includes(q) ||
                t.email.toLowerCase().includes(q) ||
                t.phoneNumber.toLowerCase().includes(q)
        );
    }

    const filteredTutors = getFilteredTutors();

    // ─── Form & button handlers ───────────────────────────────────────────────
    function handleGoBack() {
        navigation?.goBack?.();
    }

    function handleSelectExistingTab() {
        setMode('existing');
    }

    function handleSelectNewTab() {
        setMode('new');
    }

    function handleSelectListTab() {
        setMode('list');
    }

    function handleRefresh() {
        loadAll(true);
    }

    function handleOpenTeacherPicker() {
        setShowTeacherPicker(true);
    }

    function handleCloseTeacherPicker() {
        setShowTeacherPicker(false);
    }

    function handleSelectTeacher(item) {
        setSelectedTeacher(item);
        setShowTeacherPicker(false);
    }

    function handleTogglePassword() {
        setShowPassword((prev) => !prev);
    }

    function resetForm() {
        setEditingTutor(null);
        setName('');
        setPhoneNumber('');
        setEmail('');
        setPassword('');
    }

    function startEdit(tutor) {
        setEditingTutor(tutor);
        setName(tutor.name);
        setPhoneNumber(tutor.phoneNumber);
        setEmail(tutor.email);
        setPassword('');
        setMode('new');
    }

    async function handleAddExistingTeacher() {
        if (!selectedTeacher) {
            Alert.alert('Select Teacher', 'Please select an existing school teacher first.');
            return;
        }
        if (isSelectedAlreadyTutor) {
            Alert.alert('Already Added', `${selectedTeacher.tname} is already a tutor.`);
            return;
        }

        try {
            setSaving(true);
            await addTeacherAsTutor(selectedTeacher.tid);
            setSelectedTeacher(null);
            await loadAll();
            Alert.alert('Success', `${selectedTeacher.tname} has been added as a tutor.`);
            setMode('list');
        } catch (error) {
            Alert.alert('Could Not Add Tutor', extractApiError(error, 'Please try again.'));
        } finally {
            setSaving(false);
        }
    }

    async function handleSaveTutor() {
        if (!name.trim() || !phoneNumber.trim() || !email.trim()) {
            Alert.alert('Validation Error', 'Name, phone number, and email are required.');
            return;
        }
        if (!/^\+?[0-9]{10,15}$/.test(phoneNumber.trim())) {
            Alert.alert('Invalid Phone', 'Please enter 10 to 15 digits (optional +).');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            Alert.alert('Invalid Email', 'Please enter a valid email address.');
            return;
        }
        if (!isEditing && password.length < 6) {
            Alert.alert('Weak Password', 'Password must contain at least 6 characters.');
            return;
        }
        if (isEditing && password.length > 0 && password.length < 6) {
            Alert.alert('Weak Password', 'New password must contain at least 6 characters.');
            return;
        }

        const payload = {
            name: name.trim(),
            phoneNumber: phoneNumber.trim(),
            email: email.trim().toLowerCase(),
            password,
        };

        try {
            setSaving(true);
            if (isEditing) {
                await updateTutor(editingTutor.id, payload);
                Alert.alert('Updated', 'Tutor updated successfully.');
            } else {
                await addtutor(payload);
                Alert.alert('Success', 'Tutor account created successfully.');
            }
            resetForm();
            await loadAll();
            setMode('list');
        } catch (error) {
            Alert.alert(
                isEditing ? 'Update Failed' : 'Registration Failed',
                extractApiError(error, 'Please try again.')
            );
        } finally {
            setSaving(false);
        }
    }

    function handleDelete(tutor) {
        Alert.alert(
            'Delete Tutor',
            `Are you sure you want to delete "${tutor.name}"?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteTutor(tutor.id);
                            if (editingTutor?.id === tutor.id) resetForm();
                            await loadAll();
                            Alert.alert('Deleted', 'Tutor deleted successfully.');
                        } catch (error) {
                            Alert.alert(
                                'Cannot Delete',
                                extractApiError(
                                    error,
                                    'This tutor may have school or parent requests linked to them.'
                                )
                            );
                        }
                    },
                },
            ]
        );
    }

    // ─── Render helpers ───────────────────────────────────────────────────────
    function getTeacherDropdownText() {
        if (loadingData) {
            return 'Loading teachers...';
        }
        if (selectedTeacher) {
            return selectedTeacher.tname;
        }
        return 'Choose an existing teacher';
    }

    function getTeacherSubtitle(item) {
        const parts = [];
        if (item.email) parts.push(item.email);
        if (item.phoneno) parts.push(item.phoneno);
        return parts.join(' • ');
    }

    function getTeacherBadge(item) {
        if (item.email && existingTutorEmails.includes(item.email.toLowerCase())) {
            return 'Already Tutor';
        }
        return null;
    }

    function renderTutorItem({ item }) {
        return (
            <View style={styles.card}>
                <View style={styles.cardInfo}>
                    <Text style={styles.cardTitle}>{item.name}</Text>
                    <Text style={styles.cardSub}>{item.email || 'No email'}</Text>
                    {item.phoneNumber ? (
                        <Text style={styles.cardSub}>{item.phoneNumber}</Text>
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

    function renderTabContent() {
        if (mode === 'existing') {
            const disableAddTeacher = saving || !selectedTeacher || isSelectedAlreadyTutor;

            return (
                <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
                    <Text style={styles.sectionTitle}>Add Existing School Teacher as Tutor</Text>

                    <Text style={styles.label}>Select School Teacher</Text>
                    <TouchableOpacity
                        style={styles.dropdown}
                        onPress={handleOpenTeacherPicker}
                        disabled={loadingData}
                    >
                        <Text style={selectedTeacher ? styles.dropdownText : styles.dropdownPlaceholder}>
                            {getTeacherDropdownText()}
                        </Text>
                        <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>

                    {selectedTeacher ? (
                        <View style={styles.previewCard}>
                            <Text style={styles.cardTitle}>{selectedTeacher.tname}</Text>
                            <Text style={styles.cardSub}>Email: {selectedTeacher.email || 'N/A'}</Text>
                            <Text style={styles.cardSub}>Phone: {selectedTeacher.phoneno || 'N/A'}</Text>
                            {isSelectedAlreadyTutor ? (
                                <Text style={styles.alreadyText}>Already registered as a tutor</Text>
                            ) : null}
                        </View>
                    ) : null}

                    <TouchableOpacity
                        style={[styles.saveBtn, disableAddTeacher && styles.disabledBtn]}
                        onPress={handleAddExistingTeacher}
                        disabled={disableAddTeacher}
                    >
                        {saving ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <Text style={styles.saveBtnText}>Add Teacher as Tutor</Text>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            );
        }

        if (mode === 'new') {
            return (
                <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
                    <View style={styles.formHeaderRow}>
                        <Text style={styles.sectionTitle}>
                            {isEditing ? `Editing: ${editingTutor.name}` : 'New Tutor Details'}
                        </Text>
                        {isEditing ? (
                            <TouchableOpacity onPress={resetForm}>
                                <Text style={styles.cancelEditText}>Cancel Edit</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    <Text style={styles.label}>Tutor Name</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter full name"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={name}
                        onChangeText={setName}
                        autoCapitalize="words"
                    />

                    <Text style={styles.label}>Phone Number</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="e.g. 03001234567"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={phoneNumber}
                        onChangeText={setPhoneNumber}
                        keyboardType="phone-pad"
                    />

                    <Text style={styles.label}>Email Address</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter email"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={email}
                        onChangeText={setEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                    />

                    <Text style={styles.label}>
                        {isEditing ? 'New Password (leave blank to keep current)' : 'Password'}
                    </Text>
                    <View style={styles.passwordRow}>
                        <TextInput
                            style={styles.passwordInput}
                            placeholder={isEditing ? 'Leave blank to keep unchanged' : 'Min 6 characters'}
                            placeholderTextColor={PRINCIPAL_COLORS.textLight}
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry={!showPassword}
                            autoCapitalize="none"
                        />
                        <TouchableOpacity onPress={handleTogglePassword}>
                            <Text style={styles.showText}>{showPassword ? 'Hide' : 'Show'}</Text>
                        </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                        style={[styles.saveBtn, saving && styles.disabledBtn]}
                        onPress={handleSaveTutor}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <Text style={styles.saveBtnText}>
                                {isEditing ? 'Update Tutor' : 'Save Tutor'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            );
        }

        return (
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
                        data={filteredTutors}
                        keyExtractor={(item) => String(item.id)}
                        refreshControl={
                            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
                        }
                        ListEmptyComponent={
                            <Text style={styles.emptyText}>No tutors found.</Text>
                        }
                        contentContainerStyle={styles.listContent}
                        renderItem={renderTutorItem}
                    />
                )}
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
                <Text style={styles.headerTitle}>Manage Tutors</Text>
                <View style={styles.headerSpacer} />
            </View>

            {/* Tabs */}
            <View style={styles.tabRow}>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'existing' && styles.tabBtnActive]}
                    onPress={handleSelectExistingTab}
                >
                    <Text style={[styles.tabText, mode === 'existing' && styles.tabTextActive]}>
                        From Teacher
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'new' && styles.tabBtnActive]}
                    onPress={handleSelectNewTab}
                >
                    <Text style={[styles.tabText, mode === 'new' && styles.tabTextActive]}>
                        {isEditing ? 'Edit Tutor' : '+ New Tutor'}
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'list' && styles.tabBtnActive]}
                    onPress={handleSelectListTab}
                >
                    <Text style={[styles.tabText, mode === 'list' && styles.tabTextActive]}>
                        All ({tutors.length})
                    </Text>
                </TouchableOpacity>
            </View>

            {renderTabContent()}

            <PickerModal
                visible={showTeacherPicker}
                title="Select School Teacher"
                items={teachers}
                keyExtractor={(item) => String(item.tid)}
                getLabel={(item) => item.tname}
                getSubtitle={getTeacherSubtitle}
                getBadge={getTeacherBadge}
                emptyText="No school teachers found."
                onSelect={handleSelectTeacher}
                onClose={handleCloseTeacherPicker}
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
    tabText: { fontSize: 12.5, fontWeight: '600', color: PRINCIPAL_COLORS.textMid },
    tabTextActive: { color: PRINCIPAL_COLORS.white },
    form: { padding: 16, paddingBottom: 32 },
    formHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    sectionTitle: { fontSize: 14, fontWeight: '700', color: PRINCIPAL_COLORS.blue, marginBottom: 4 },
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
    passwordRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: PRINCIPAL_COLORS.white,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        borderRadius: 10,
        paddingHorizontal: 12,
    },
    passwordInput: {
        flex: 1,
        paddingVertical: 11,
        fontSize: 15,
        color: PRINCIPAL_COLORS.textDark,
    },
    showText: { color: PRINCIPAL_COLORS.blue, fontWeight: '700', fontSize: 13, paddingLeft: 8 },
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
    previewCard: {
        backgroundColor: PRINCIPAL_COLORS.white,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        padding: 14,
        marginTop: 12,
    },
    alreadyText: { color: PRINCIPAL_COLORS.amber, fontWeight: '700', fontSize: 12.5, marginTop: 6 },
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