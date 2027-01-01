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
    addParent,
    deleteParent,
    getAllParents,
    updateParent,
} from '../../services/api';
import { PRINCIPAL_COLORS, extractApiError, toList } from './principalHelpers';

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

function normalizeParent(p) {
    return {
        pid: String(firstDefined([p?.pid, p?.Pid], '')).trim(),
        pname: String(firstDefined([p?.pname, p?.Pname, p?.name], '')).trim(),
        email: String(firstDefined([p?.email, p?.Email], '')).trim(),
        phoneno: String(firstDefined([p?.phoneno, p?.Phoneno], '')).trim(),
    };
}

export default function ParentRegisterScreen({ navigation }) {
    // ─── State variables ──────────────────────────────────────────────────────
    const [mode, setMode] = useState('form'); // 'form' | 'list'
    const [parents, setParents] = useState([]);
    const [loadingData, setLoadingData] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    // Form state
    const [editingParent, setEditingParent] = useState(null);
    const [pid, setPid] = useState('');
    const [pname, setPname] = useState('');
    const [email, setEmail] = useState('');
    const [phoneno, setPhoneno] = useState('');
    const [password, setPassword] = useState('');
    const [saving, setSaving] = useState(false);

    const isEditing = editingParent !== null;

    // ─── Load data from backend ───────────────────────────────────────────────
    // Kept in useCallback because it is used in the useEffect dependency array below.
    const loadParents = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) {
                setRefreshing(true);
            } else {
                setLoadingData(true);
            }

            const res = await getAllParents();
            const rawList = toList(res);
            const cleanedParents = [];
            for (let i = 0; i < rawList.length; i += 1) {
                const parent = normalizeParent(rawList[i]);
                if (parent.pid !== '') {
                    cleanedParents.push(parent);
                }
            }
            setParents(cleanedParents);
        } catch (error) {
            Alert.alert('Error', extractApiError(error, 'Could not load parents.'));
        } finally {
            setLoadingData(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadParents();
    }, [loadParents]);

    // ─── Search filter ────────────────────────────────────────────────────────
    function getFilteredParents() {
        const q = searchQuery.trim().toLowerCase();
        if (!q) {
            return parents;
        }
        return parents.filter(
            (p) =>
                p.pname.toLowerCase().includes(q) ||
                p.pid.toLowerCase().includes(q) ||
                p.email.toLowerCase().includes(q) ||
                p.phoneno.toLowerCase().includes(q)
        );
    }

    const filteredParents = getFilteredParents();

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
        loadParents(true);
    }

    function resetForm() {
        setEditingParent(null);
        setPid('');
        setPname('');
        setEmail('');
        setPhoneno('');
        setPassword('');
    }

    function startEdit(parent) {
        setEditingParent(parent);
        setPid(parent.pid);
        setPname(parent.pname);
        setEmail(parent.email);
        setPhoneno(parent.phoneno);
        setPassword('');
        setMode('form');
    }

    function validateForm() {
        if (!pid.trim() || !/^\d+$/.test(pid.trim())) {
            Alert.alert('Validation Error', 'Parent ID (CNIC) must contain numbers only.');
            return false;
        }
        if (!pname.trim()) {
            Alert.alert('Validation Error', 'Please enter parent name.');
            return false;
        }
        if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            Alert.alert('Validation Error', 'Please enter a valid email address.');
            return false;
        }
        if (!phoneno.trim()) {
            Alert.alert('Validation Error', 'Please enter phone number.');
            return false;
        }
        if (!isEditing && password.length < 6) {
            Alert.alert('Validation Error', 'Password must be at least 6 characters.');
            return false;
        }
        if (isEditing && password.length > 0 && password.length < 6) {
            Alert.alert('Validation Error', 'New password must be at least 6 characters.');
            return false;
        }
        return true;
    }

    async function handleSave() {
        if (!validateForm()) return;

        setSaving(true);
        try {
            const payload = {
                pid: pid.trim(),
                pname: pname.trim(),
                email: email.trim().toLowerCase(),
                phoneno: phoneno.trim(),
                password,
            };

            if (isEditing) {
                await updateParent(payload);
                Alert.alert('Updated', 'Parent updated successfully.');
            } else {
                await addParent(payload);
                Alert.alert('Success', 'Parent added successfully.');
            }

            resetForm();
            await loadParents();
            setMode('list');
        } catch (error) {
            Alert.alert(
                isEditing ? 'Update Failed' : 'Save Failed',
                extractApiError(error, 'Could not save parent.')
            );
        } finally {
            setSaving(false);
        }
    }

    function handleDelete(parent) {
        Alert.alert(
            'Delete Parent',
            `Are you sure you want to delete "${parent.pname}" (${parent.pid})?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteParent(parent.pid);
                            if (editingParent?.pid === parent.pid) resetForm();
                            await loadParents();
                            Alert.alert('Deleted', 'Parent deleted successfully.');
                        } catch (error) {
                            Alert.alert(
                                'Cannot Delete',
                                extractApiError(
                                    error,
                                    'This parent may have students or complaints linked to them.'
                                )
                            );
                        }
                    },
                },
            ]
        );
    }

    // ─── Render helpers ───────────────────────────────────────────────────────
    function renderParentItem({ item }) {
        return (
            <View style={styles.card}>
                <View style={styles.cardInfo}>
                    <Text style={styles.cardTitle}>{item.pname}</Text>
                    <Text style={styles.cardBadge}>CNIC: {item.pid}</Text>
                    <Text style={styles.cardSub}>{item.email || 'No email'}</Text>
                    {item.phoneno ? (
                        <Text style={styles.cardSub}>{item.phoneno}</Text>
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
                <Text style={styles.headerTitle}>Manage Parents</Text>
                <View style={styles.headerSpacer} />
            </View>

            {/* Tabs */}
            <View style={styles.tabRow}>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'form' && styles.tabBtnActive]}
                    onPress={handleSelectFormTab}
                >
                    <Text style={[styles.tabText, mode === 'form' && styles.tabTextActive]}>
                        {isEditing ? 'Edit Parent' : '+ Add Parent'}
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabBtn, mode === 'list' && styles.tabBtnActive]}
                    onPress={handleSelectListTab}
                >
                    <Text style={[styles.tabText, mode === 'list' && styles.tabTextActive]}>
                        All Parents ({parents.length})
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
                            {isEditing ? `Editing: ${editingParent.pname}` : 'Parent Information'}
                        </Text>
                        {isEditing ? (
                            <TouchableOpacity onPress={resetForm}>
                                <Text style={styles.cancelEditText}>Cancel Edit</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    <Text style={styles.label}>Parent ID (CNIC)</Text>
                    <TextInput
                        style={[styles.input, isEditing && styles.inputReadOnly]}
                        placeholder="Enter Parent ID (numbers only)"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={pid}
                        onChangeText={setPid}
                        keyboardType="number-pad"
                        editable={!isEditing}
                        autoCapitalize="none"
                    />

                    <Text style={styles.label}>Name</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter parent name"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={pname}
                        onChangeText={setPname}
                        autoCapitalize="words"
                    />

                    <Text style={styles.label}>Email</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter email address"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={email}
                        onChangeText={setEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                    />

                    <Text style={styles.label}>Phone Number</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter phone number"
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={phoneno}
                        onChangeText={setPhoneno}
                        keyboardType="phone-pad"
                    />

                    <Text style={styles.label}>
                        {isEditing ? 'New Password (leave blank to keep current)' : 'Password'}
                    </Text>
                    <TextInput
                        style={styles.input}
                        placeholder={isEditing ? 'Leave blank to keep unchanged' : 'Min 6 characters'}
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                    />

                    <TouchableOpacity
                        style={[styles.saveBtn, saving && styles.disabledBtn]}
                        onPress={handleSave}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <Text style={styles.saveBtnText}>
                                {isEditing ? 'Update Parent' : 'Save Parent'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            ) : (
                <View style={styles.listWrap}>
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search by name, CNIC, email, or phone..."
                        placeholderTextColor={PRINCIPAL_COLORS.textLight}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />

                    {loadingData ? (
                        <ActivityIndicator size="large" color={PRINCIPAL_COLORS.blue} style={styles.loader} />
                    ) : (
                        <FlatList
                            data={filteredParents}
                            keyExtractor={(item) => item.pid}
                            refreshControl={
                                <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
                            }
                            ListEmptyComponent={
                                <Text style={styles.emptyText}>No parents found.</Text>
                            }
                            contentContainerStyle={styles.listContent}
                            renderItem={renderParentItem}
                        />
                    )}
                </View>
            )}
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
    inputReadOnly: {
        backgroundColor: '#E9ECF2',
        color: PRINCIPAL_COLORS.textMid,
    },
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
        marginTop: 4,
        marginBottom: 2,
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
});