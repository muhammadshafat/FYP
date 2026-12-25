import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    RefreshControl,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Dropdown } from 'react-native-element-dropdown';
import { getAllTeachers, getAllClasses, updateClassTeachers } from '../../services/api'; // adjust path

const BLUE = '#2979FF';
const BLUE_LIGHT = '#E8F0FE';
const TEXT_DARK = '#1A2233';
const TEXT_MID = '#5A6478';
const BORDER = '#E0E4EA';
const WHITE = '#FFFFFF';
const AMBER = '#F59E0B';

// Handles both axios responses ({ data: [...] }) and plain arrays
const toList = (res) => {
    const data = res?.data ?? res;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    return [];
};

const idOf = (value) => (value === undefined || value === null || value === '' ? null : String(value));

export default function ManageClassesScreen({ navigation }) {
    const [teachers, setTeachers] = useState([]);   // [{ id, rawId, name }]
    const [classes, setClasses] = useState([]);     // [{ id, rawId, name, teacherId }]
    const [pending, setPending] = useState({});     // { [classId]: newTeacherId }
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    // STEP 1: fetch all teachers, STEP 2: fetch all classes
    const load = useCallback(async (isRefresh = false) => {
        isRefresh ? setRefreshing(true) : setLoading(true);
        setError('');

        try {
            const teacherRes = await getAllTeachers();
            const teacherList = toList(teacherRes)
                .map((t) => ({
                    id: idOf(t.tid ?? t.Tid),
                    rawId: t.tid ?? t.Tid,
                    name: t.tname ?? t.Tname ?? t.name ?? 'Unnamed teacher',
                }))
                .filter((t) => t.id !== null);
            setTeachers(teacherList);

            const classRes = await getAllClasses();
            const classList = toList(classRes)
                .map((c) => {
                    const baseName = c.cname ?? c.Cname ?? c.name ?? 'Unnamed class';
                    const section = String(c.section ?? c.Section ?? '').trim();
                    return {
                        id: idOf(c.cid ?? c.Cid),
                        rawId: c.cid ?? c.Cid,
                        classId: c.classId ?? c.ClassId ?? c.cid ?? c.Cid,
                        name: section ? `${baseName} (${section})` : baseName,
                        section,
                        teacherId: idOf(c.tid ?? c.Tid ?? c.classTeacherId ?? c.teacherId),
                    };
                })
                .filter((c) => c.id !== null);
            setClasses(classList);
            setPending({});
        } catch (err) {
            console.log('Manage classes load error:', err?.response?.data || err?.message);
            setError('Unable to load teachers and classes. Pull down to try again.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const teacherName = useCallback(
        (id) => teachers.find((t) => t.id === id)?.name ?? null,
        [teachers]
    );

    const dropdownData = useMemo(
        () => teachers.map((t) => ({ label: t.name, value: t.id })),
        [teachers]
    );

    const changeTeacher = (classId, teacherId) => {
        const original = classes.find((c) => c.id === classId)?.teacherId ?? null;
        setPending((current) => {
            const next = { ...current };
            if (teacherId === original) delete next[classId]; // back to original = no change
            else next[classId] = teacherId;
            return next;
        });
    };

    const resetClass = (classId) => {
        setPending((current) => {
            const next = { ...current };
            delete next[classId];
            return next;
        });
    };

    const changedCount = Object.keys(pending).length;

    // STEP 3: submit only the classes that changed
    const submit = () => {
        if (changedCount === 0) return;

        const lines = Object.entries(pending).map(([classId, teacherId]) => {
            const cls = classes.find((c) => c.id === classId);
            return `• ${cls?.name}: ${teacherName(teacherId)}`;
        });

        Alert.alert('Save class teachers?', lines.join('\n'), [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Save', onPress: doSave },
        ]);
    };

    const doSave = async () => {
        setSaving(true);
        try {
            const payload = Object.entries(pending).map(([classId, teacherId]) => ({
                cid: classes.find((c) => c.id === classId)?.rawId,
                tid: teachers.find((t) => t.id === teacherId)?.rawId,
            }));

            await updateClassTeachers(payload);

            Alert.alert('Saved', 'Class teachers were updated.');
            await load(true); // reload so the screen shows the saved state
        } catch (err) {
            const detail = err?.response?.data?.message || err?.response?.data?.title;
            Alert.alert('Could not save', detail || 'The server could not update the class teachers.');
        } finally {
            setSaving(false);
        }
    };

    const renderItem = ({ item }) => {
        const newTeacherId = pending[item.id];
        const changed = newTeacherId !== undefined;
        const shownTeacherId = changed ? newTeacherId : item.teacherId;
        const currentName = teacherName(item.teacherId);

        return (
            <View style={[styles.card, changed && styles.cardChanged]}>
                <View style={styles.cardTop}>
                    <View style={styles.classIcon}>
                        <Text style={styles.classIconText}>🗂️</Text>
                    </View>
                    <View style={styles.cardCopy}>
                        <Text style={styles.className}>{item.name}</Text>
                        <Text style={styles.currentTeacher}>
                            Current teacher: {currentName ?? 'Not assigned'}
                        </Text>
                    </View>
                    {changed ? (
                        <TouchableOpacity onPress={() => resetClass(item.id)} hitSlop={8}>
                            <Text style={styles.resetText}>Reset</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>

                <Text style={styles.fieldLabel}>Class teacher</Text>
                <Dropdown
                    style={styles.dropdown}
                    data={dropdownData}
                    labelField="label"
                    valueField="value"
                    placeholder="Select teacher"
                    search
                    searchPlaceholder="Search teacher"
                    value={shownTeacherId}
                    onChange={(t) => changeTeacher(item.id, t.value)}
                />

                {changed ? (
                    <Text style={styles.changedNote}>
                        Will change to {teacherName(newTeacherId)}
                    </Text>
                ) : null}
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.safe}>
            <StatusBar barStyle="dark-content" backgroundColor={WHITE} />

            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityLabel="Go back"
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Text style={styles.backText}>‹</Text>
                </TouchableOpacity>
                <View style={styles.headerCopy}>
                    <Text style={styles.headerTitle}>Manage classes</Text>
                    <Text style={styles.headerSubtitle}>
                        {changedCount > 0
                            ? `${changedCount} unsaved change${changedCount > 1 ? 's' : ''}`
                            : 'Change the class teacher of any class'}
                    </Text>
                </View>
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={BLUE} />
                    <Text style={styles.loadingText}>Loading teachers and classes…</Text>
                </View>
            ) : (
                <FlatList
                    data={classes}
                    keyExtractor={(item) => item.id}
                    renderItem={renderItem}
                    extraData={pending}
                    contentContainerStyle={styles.list}
                    keyboardShouldPersistTaps="handled"
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => load(true)}
                            colors={[BLUE]}
                        />
                    }
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <Text style={styles.emptyIcon}>{error ? '⚠️' : '🗂️'}</Text>
                            <Text style={styles.emptyTitle}>
                                {error ? 'Something went wrong' : 'No classes found'}
                            </Text>
                            <Text style={styles.emptyText}>
                                {error || 'Classes you create will appear here.'}
                            </Text>
                        </View>
                    }
                />
            )}

            {/* SUBMIT BAR */}
            {!loading && classes.length > 0 ? (
                <View style={styles.footer}>
                    <TouchableOpacity
                        onPress={submit}
                        disabled={saving || changedCount === 0}
                        activeOpacity={0.85}
                        style={[
                            styles.submitButton,
                            (saving || changedCount === 0) && styles.submitButtonDisabled,
                        ]}
                    >
                        {saving ? (
                            <ActivityIndicator color={WHITE} />
                        ) : (
                            <Text style={styles.submitText}>
                                {changedCount > 0 ? `Save changes (${changedCount})` : 'No changes to save'}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>
            ) : null}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#F5F7FA' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 18,
        paddingVertical: 14,
        backgroundColor: WHITE,
        borderBottomWidth: 1,
        borderBottomColor: BORDER,
    },
    backButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: BLUE_LIGHT,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    backText: { color: BLUE, fontSize: 32, lineHeight: 35, marginTop: -3 },
    headerCopy: { flex: 1 },
    headerTitle: { color: TEXT_DARK, fontSize: 18, fontWeight: '800' },
    headerSubtitle: { color: TEXT_MID, fontSize: 12, marginTop: 3 },

    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    loadingText: { color: TEXT_MID, fontSize: 13, marginTop: 12 },
    list: { padding: 18, paddingBottom: 24, flexGrow: 1 },

    card: {
        backgroundColor: WHITE,
        borderRadius: 14,
        padding: 14,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: BORDER,
    },
    cardChanged: { borderColor: AMBER, backgroundColor: '#FFFBEB' },
    cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
    classIcon: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: BLUE_LIGHT,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    classIconText: { fontSize: 20 },
    cardCopy: { flex: 1 },
    className: { color: TEXT_DARK, fontSize: 16, fontWeight: '800' },
    currentTeacher: { color: TEXT_MID, fontSize: 12, marginTop: 3 },
    resetText: { color: BLUE, fontSize: 13, fontWeight: '700' },

    fieldLabel: { color: TEXT_DARK, fontSize: 12, fontWeight: '700', marginBottom: 6 },
    dropdown: {
        height: 46,
        borderWidth: 1,
        borderColor: BORDER,
        borderRadius: 10,
        paddingHorizontal: 12,
        backgroundColor: WHITE,
    },
    changedNote: { color: '#B45309', fontSize: 12, fontWeight: '600', marginTop: 8 },

    footer: {
        padding: 16,
        backgroundColor: WHITE,
        borderTopWidth: 1,
        borderTopColor: BORDER,
    },
    submitButton: {
        minHeight: 52,
        borderRadius: 14,
        backgroundColor: BLUE,
        alignItems: 'center',
        justifyContent: 'center',
    },
    submitButtonDisabled: { opacity: 0.5 },
    submitText: { color: WHITE, fontSize: 15, fontWeight: '800' },

    empty: { alignItems: 'center', paddingTop: 80, paddingHorizontal: 30 },
    emptyIcon: { fontSize: 40, marginBottom: 12 },
    emptyTitle: { color: TEXT_DARK, fontSize: 16, fontWeight: '800' },
    emptyText: { color: TEXT_MID, fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
});