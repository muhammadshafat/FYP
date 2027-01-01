import React, { useCallback, useEffect, useState } from 'react';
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

// ─── Colors ───────────────────────────────────────────────────────────────────
const BLUE = '#2979FF';
const BLUE_LIGHT = '#E8F0FE';
const TEXT_DARK = '#1A2233';
const TEXT_MID = '#5A6478';
const BORDER = '#E0E4EA';
const WHITE = '#FFFFFF';
const AMBER = '#F59E0B';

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

// Handles both axios responses ({ data: [...] }) and plain arrays
function toList(res) {
    const data = firstDefined([res?.data], res);
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

function idOf(value) {
    if (value === undefined || value === null || value === '') {
        return null;
    }
    return String(value);
}

export default function ManageClassesScreen({ navigation }) {
    // ─── State variables ──────────────────────────────────────────────────────
    const [teachers, setTeachers] = useState([]);   // [{ id, rawId, name }]
    const [classes, setClasses] = useState([]);     // [{ id, rawId, name, teacherId }]
    const [pending, setPending] = useState({});     // { [classId]: newTeacherId }
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    // ─── Load data from backend ───────────────────────────────────────────────
    // Kept in useCallback because it is used in the useEffect dependency array below.
    const load = useCallback(async (isRefresh = false) => {
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setError('');

        try {
            const teacherRes = await getAllTeachers();
            const rawTeachers = toList(teacherRes);
            const teacherList = [];
            for (let i = 0; i < rawTeachers.length; i += 1) {
                const t = rawTeachers[i];
                const rawId = firstDefined([t.tid, t.Tid], undefined);
                const id = idOf(rawId);
                if (id !== null) {
                    teacherList.push({
                        id: id,
                        rawId: rawId,
                        name: firstDefined([t.tname, t.Tname, t.name], 'Unnamed teacher'),
                    });
                }
            }
            setTeachers(teacherList);

            const classRes = await getAllClasses();
            const rawClasses = toList(classRes);
            const classList = [];
            for (let i = 0; i < rawClasses.length; i += 1) {
                const c = rawClasses[i];
                const rawId = firstDefined([c.cid, c.Cid], undefined);
                const id = idOf(rawId);
                if (id !== null) {
                    const baseName = firstDefined([c.cname, c.Cname, c.name], 'Unnamed class');
                    const section = String(firstDefined([c.section, c.Section], '')).trim();
                    let displayName = baseName;
                    if (section) {
                        displayName = `${baseName} (${section})`;
                    }
                    classList.push({
                        id: id,
                        rawId: rawId,
                        classId: firstDefined([c.classId, c.ClassId, c.cid, c.Cid], undefined),
                        name: displayName,
                        section: section,
                        teacherId: idOf(
                            firstDefined([c.tid, c.Tid, c.classTeacherId, c.teacherId], undefined)
                        ),
                    });
                }
            }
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

    // ─── Lookup & dropdown options ────────────────────────────────────────────
    function getTeacherName(id) {
        const match = teachers.find((t) => t.id === id);
        if (match) {
            return match.name;
        }
        return null;
    }

    const dropdownData = [];
    for (let i = 0; i < teachers.length; i += 1) {
        dropdownData.push({ label: teachers[i].name, value: teachers[i].id });
    }

    // ─── Button & save handlers ───────────────────────────────────────────────
    function handleGoBack() {
        navigation.goBack();
    }

    function handleRefresh() {
        load(true);
    }

    function changeTeacher(classId, teacherId) {
        const cls = classes.find((c) => c.id === classId);
        const original = cls ? firstDefined([cls.teacherId], null) : null;
        setPending((current) => {
            const next = { ...current };
            if (teacherId === original) {
                delete next[classId]; // back to original = no change
            } else {
                next[classId] = teacherId;
            }
            return next;
        });
    }

    function resetClass(classId) {
        setPending((current) => {
            const next = { ...current };
            delete next[classId];
            return next;
        });
    }

    const changedEntries = Object.entries(pending);
    const changedCount = changedEntries.length;

    // Submit only the classes that changed
    function submit() {
        if (changedCount === 0) return;

        const lines = [];
        for (let i = 0; i < changedEntries.length; i += 1) {
            const classId = changedEntries[i][0];
            const teacherId = changedEntries[i][1];
            const cls = classes.find((c) => c.id === classId);
            lines.push(`• ${cls?.name}: ${getTeacherName(teacherId)}`);
        }

        Alert.alert('Save class teachers?', lines.join('\n'), [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Save', onPress: doSave },
        ]);
    }

    async function doSave() {
        setSaving(true);
        try {
            const payload = [];
            for (let i = 0; i < changedEntries.length; i += 1) {
                const classId = changedEntries[i][0];
                const teacherId = changedEntries[i][1];
                const cls = classes.find((c) => c.id === classId);
                const teacher = teachers.find((t) => t.id === teacherId);
                payload.push({
                    cid: cls?.rawId,
                    tid: teacher?.rawId,
                });
            }

            await updateClassTeachers(payload);

            Alert.alert('Saved', 'Class teachers were updated.');
            await load(true); // reload so the screen shows the saved state
        } catch (err) {
            const detail = err?.response?.data?.message || err?.response?.data?.title;
            Alert.alert('Could not save', detail || 'The server could not update the class teachers.');
        } finally {
            setSaving(false);
        }
    }

    // ─── Render helpers ───────────────────────────────────────────────────────
    function getHeaderSubtitle() {
        if (changedCount > 0) {
            const suffix = changedCount > 1 ? 's' : '';
            return `${changedCount} unsaved change${suffix}`;
        }
        return 'Change the class teacher of any class';
    }

    function getSaveButtonText() {
        if (changedCount > 0) {
            return `Save changes (${changedCount})`;
        }
        return 'No changes to save';
    }

    function renderItem({ item }) {
        const newTeacherId = pending[item.id];
        const changed = newTeacherId !== undefined;
        const shownTeacherId = changed ? newTeacherId : item.teacherId;
        const currentName = getTeacherName(item.teacherId);

        return (
            <View style={[styles.card, changed && styles.cardChanged]}>
                <View style={styles.cardTop}>
                    <View style={styles.classIcon}>
                        <Text style={styles.classIconText}>🗂️</Text>
                    </View>
                    <View style={styles.cardCopy}>
                        <Text style={styles.className}>{item.name}</Text>
                        <Text style={styles.currentTeacher}>
                            Current teacher: {firstDefined([currentName], 'Not assigned')}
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
                        Will change to {getTeacherName(newTeacherId)}
                    </Text>
                ) : null}
            </View>
        );
    }

    const disableSave = saving || changedCount === 0;

    return (
        <SafeAreaView style={styles.safe}>
            <StatusBar barStyle="dark-content" backgroundColor={WHITE} />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityLabel="Go back"
                    onPress={handleGoBack}
                    style={styles.backButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Text style={styles.backText}>‹</Text>
                </TouchableOpacity>
                <View style={styles.headerCopy}>
                    <Text style={styles.headerTitle}>Manage classes</Text>
                    <Text style={styles.headerSubtitle}>{getHeaderSubtitle()}</Text>
                </View>
            </View>

            {/* Class list */}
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
                            onRefresh={handleRefresh}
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

            {/* Submit bar */}
            {!loading && classes.length > 0 ? (
                <View style={styles.footer}>
                    <TouchableOpacity
                        onPress={submit}
                        disabled={disableSave}
                        activeOpacity={0.85}
                        style={[
                            styles.submitButton,
                            disableSave && styles.submitButtonDisabled,
                        ]}
                    >
                        {saving ? (
                            <ActivityIndicator color={WHITE} />
                        ) : (
                            <Text style={styles.submitText}>{getSaveButtonText()}</Text>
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