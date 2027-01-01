import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    RefreshControl,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

import {
    getAllClasses,
    getAllTeachers,
    updateClassTeachers,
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

export default function ClassTeacherView() {
    // ─── State variables ──────────────────────────────────────────────────────
    const [classes, setClasses] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [pending, setPending] = useState({}); // { [cid]: teacherObj }
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [pickerClass, setPickerClass] = useState(null);

    // ─── Load data from backend ───────────────────────────────────────────────
    // Kept in useCallback because it is used in the useEffect dependency array below.
    const loadData = useCallback(async (isRefresh = false) => {
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setError('');

        try {
            const results = await Promise.all([
                getAllClasses(),
                getAllTeachers(),
            ]);
            const classRes = results[0];
            const teacherRes = results[1];

            const rawTeachers = toList(teacherRes);
            const teacherList = [];
            for (let i = 0; i < rawTeachers.length; i += 1) {
                const teacher = normalizeTeacher(rawTeachers[i]);
                if (teacher.tid > 0) {
                    teacherList.push(teacher);
                }
            }
            teacherList.sort((a, b) => a.tname.localeCompare(b.tname));

            // Map each class ID to its first assigned teacher using a plain object
            const teacherByClassId = {};
            for (let i = 0; i < teacherList.length; i += 1) {
                const t = teacherList[i];
                const classId = Number(t.cid);
                if (classId > 0 && !teacherByClassId[classId]) {
                    teacherByClassId[classId] = t;
                }
            }

            const rawClasses = toList(classRes);
            const normalizedClasses = [];
            for (let i = 0; i < rawClasses.length; i += 1) {
                const c = normalizeClass(rawClasses[i]);
                if (c.cid > 0) {
                    const fallbackTeacher = teacherByClassId[c.cid];
                    const rawTid = firstDefined([c.tid, fallbackTeacher?.tid], 0);
                    const tid = Number(rawTid) || null;
                    const teacherName = c.teacherName || fallbackTeacher?.tname || null;
                    normalizedClasses.push({ ...c, tid, teacherName });
                }
            }
            const classList = sortClasses(normalizedClasses);

            setTeachers(teacherList);
            setClasses(classList);
            setPending({});
        } catch (err) {
            console.log('ClassTeacher load error:', err?.response?.data || err?.message);
            setError('Could not load classes and class teachers. Pull down to try again.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // ─── Lookup object & search filter ────────────────────────────────────────
    const classLabelById = {};
    for (let i = 0; i < classes.length; i += 1) {
        const c = classes[i];
        classLabelById[c.cid] = formatClassLabel(c);
    }

    function getFilteredClasses() {
        const q = searchQuery.trim().toLowerCase();
        if (!q) {
            return classes;
        }
        return classes.filter((c) => {
            const label = formatClassLabel(c).toLowerCase();
            const currentName = String(c.teacherName || '').toLowerCase();
            const pendingName = String(pending[c.cid]?.tname || '').toLowerCase();
            return (
                label.includes(q) ||
                currentName.includes(q) ||
                pendingName.includes(q)
            );
        });
    }

    const filteredClasses = getFilteredClasses();

    // ─── Selection & save handlers ────────────────────────────────────────────
    function handleRefresh() {
        loadData(true);
    }

    function handleClosePicker() {
        setPickerClass(null);
    }

    function handleSelectTeacher(teacher) {
        if (!pickerClass) return;

        const targetClass = pickerClass;
        const targetLabel = formatClassLabel(targetClass);
        setPickerClass(null);

        if (Number(targetClass.tid) === teacher.tid) {
            Alert.alert(
                'Already Class Teacher',
                `${teacher.tname} is already the class teacher of ${targetLabel}.`
            );
            setPending((prev) => {
                if (!prev[targetClass.cid]) return prev;
                const next = { ...prev };
                delete next[targetClass.cid];
                return next;
            });
            return;
        }

        setPending((prev) => {
            const next = { ...prev };
            // One teacher can only be class teacher of a single class at a time
            const existingKeys = Object.keys(next);
            for (let i = 0; i < existingKeys.length; i += 1) {
                const cidKey = existingKeys[i];
                if (Number(cidKey) !== targetClass.cid && next[cidKey]?.tid === teacher.tid) {
                    delete next[cidKey];
                }
            }
            next[targetClass.cid] = teacher;
            return next;
        });
    }

    function resetPendingForClass(cid) {
        setPending((prev) => {
            const next = { ...prev };
            delete next[cid];
            return next;
        });
    }

    const changedEntries = Object.entries(pending);
    const changedCount = changedEntries.length;

    async function doSave() {
        setSaving(true);
        try {
            const payload = [];
            for (let i = 0; i < changedEntries.length; i += 1) {
                const cidStr = changedEntries[i][0];
                const teacher = changedEntries[i][1];
                payload.push({
                    cid: Number(cidStr),
                    tid: teacher.tid,
                });
            }

            await updateClassTeachers(payload);

            Alert.alert(
                'Updated',
                'Class teacher updated successfully. Previous class teacher(s) were replaced.'
            );
            await loadData(true);
        } catch (err) {
            console.log('Update class teacher error:', err?.response?.data || err?.message);
            Alert.alert(
                'Could Not Update',
                extractApiError(err, 'Failed to update class teacher.')
            );
        } finally {
            setSaving(false);
        }
    }

    function handleUpdatePress() {
        if (saving) return;

        if (changedCount === 0) {
            Alert.alert(
                'Select Class Teacher',
                'Please select a new teacher for any class first, then tap Update Class Teacher.'
            );
            return;
        }

        const summaryLines = [];
        for (let i = 0; i < changedEntries.length; i += 1) {
            const cidStr = changedEntries[i][0];
            const newTeacher = changedEntries[i][1];
            const cls = classes.find((c) => c.cid === Number(cidStr));
            const label = formatClassLabel(cls);
            if (cls?.teacherName) {
                summaryLines.push(`• ${label}: Remove ${cls.teacherName} → Add ${newTeacher.tname}`);
            } else {
                summaryLines.push(`• ${label}: Add ${newTeacher.tname}`);
            }
        }

        Alert.alert(
            'Update Class Teacher',
            summaryLines.join('\n'),
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Update', onPress: doSave },
            ]
        );
    }

    // ─── Render helpers ───────────────────────────────────────────────────────
    function getTeacherBadge(teacher) {
        const currentCid = Number(teacher.cid);
        if (currentCid > 0) {
            const label = classLabelById[currentCid];
            if (label) {
                return `Current: ${label}`;
            }
            return 'Assigned';
        }
        return null;
    }

    function getTeacherSubtitle(teacher) {
        return teacher.email || teacher.phoneno || '';
    }

    function getPickerTitle() {
        if (pickerClass) {
            return `Select Class Teacher (${formatClassLabel(pickerClass)})`;
        }
        return 'Select Class Teacher';
    }

    function getEmptyMessage() {
        if (error) {
            return error;
        }
        if (searchQuery.trim()) {
            return 'No matching classes found.';
        }
        return 'No classes found.';
    }

    function renderClassCard({ item }) {
        const selectedNew = pending[item.cid];
        const hasChange = Boolean(selectedNew);
        const classLabel = formatClassLabel(item);

        let selectorText = 'Select Class Teacher';
        if (selectedNew) {
            selectorText = `New Class Teacher: ${selectedNew.tname}`;
        } else if (item.teacherName) {
            selectorText = 'Change Class Teacher';
        }

        let changeNoteText = '';
        if (hasChange) {
            if (item.teacherName) {
                changeNoteText = `Will add ${selectedNew.tname} and remove previous (${item.teacherName}).`;
            } else {
                changeNoteText = `Will add ${selectedNew.tname} as class teacher.`;
            }
        }

        return (
            <View style={[styles.card, hasChange && styles.cardChanged]}>
                <View style={styles.cardHeader}>
                    <View style={styles.classBadge}>
                        <Text style={styles.classBadgeText}>🏫</Text>
                    </View>
                    <View style={styles.cardHeaderText}>
                        <Text style={styles.className}>{classLabel}</Text>
                        <Text style={styles.currentTeacherText}>
                            Class Teacher:{' '}
                            <Text
                                style={
                                    item.teacherName
                                        ? styles.teacherNameAssigned
                                        : styles.teacherNameEmpty
                                }
                            >
                                {item.teacherName || 'Not Assigned'}
                            </Text>
                        </Text>
                    </View>
                    {hasChange ? (
                        <TouchableOpacity
                            onPress={() => resetPendingForClass(item.cid)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            <Text style={styles.resetText}>Reset</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>

                <TouchableOpacity
                    style={[styles.selectorBtn, hasChange && styles.selectorBtnChanged]}
                    onPress={() => setPickerClass(item)}
                    activeOpacity={0.8}
                >
                    <Text
                        style={
                            selectedNew
                                ? styles.selectorValue
                                : styles.selectorPlaceholder
                        }
                    >
                        {selectorText}
                    </Text>
                    <Text style={styles.selectorArrow}>▼</Text>
                </TouchableOpacity>

                {hasChange ? (
                    <Text style={styles.changeNote}>{changeNoteText}</Text>
                ) : null}
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Search bar */}
            <View style={styles.searchWrap}>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search class or class teacher..."
                    placeholderTextColor={PRINCIPAL_COLORS.textLight}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    autoCorrect={false}
                />
            </View>

            {/* Class list */}
            {loading ? (
                <View style={styles.centerBox}>
                    <ActivityIndicator size="large" color={PRINCIPAL_COLORS.blue} />
                    <Text style={styles.loadingText}>
                        Loading classes and class teachers...
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={filteredClasses}
                    keyExtractor={(item) => String(item.cid)}
                    renderItem={renderClassCard}
                    extraData={pending}
                    contentContainerStyle={styles.listContent}
                    keyboardShouldPersistTaps="handled"
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={handleRefresh}
                            colors={[PRINCIPAL_COLORS.blue]}
                        />
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyBox}>
                            <Text style={styles.emptyText}>{getEmptyMessage()}</Text>
                        </View>
                    }
                />
            )}

            {/* Update button footer */}
            <View style={styles.footer}>
                <TouchableOpacity
                    style={[styles.updateBtn, saving && styles.btnDisabled]}
                    onPress={handleUpdatePress}
                    disabled={saving}
                    activeOpacity={0.85}
                >
                    {saving ? (
                        <ActivityIndicator size="small" color={PRINCIPAL_COLORS.white} />
                    ) : (
                        <Text style={styles.updateBtnText}>
                            Update Class Teacher
                            {changedCount > 0 ? ` (${changedCount})` : ''}
                        </Text>
                    )}
                </TouchableOpacity>
            </View>

            <PickerModal
                visible={pickerClass !== null}
                title={getPickerTitle()}
                items={teachers}
                keyExtractor={(t) => String(t.tid)}
                getLabel={(t) => t.tname || 'Unnamed Teacher'}
                getSubtitle={getTeacherSubtitle}
                getBadge={getTeacherBadge}
                emptyText="No teachers found."
                onSelect={handleSelectTeacher}
                onClose={handleClosePicker}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F4F6F9',
    },
    searchWrap: {
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 6,
    },
    searchInput: {
        height: 42,
        backgroundColor: PRINCIPAL_COLORS.white,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        fontSize: 14,
        color: PRINCIPAL_COLORS.textDark,
    },
    centerBox: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    loadingText: {
        marginTop: 10,
        fontSize: 13,
        color: PRINCIPAL_COLORS.textMid,
    },
    listContent: {
        padding: 16,
        paddingBottom: 24,
        flexGrow: 1,
    },
    card: {
        backgroundColor: PRINCIPAL_COLORS.white,
        borderRadius: 14,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
    },
    cardChanged: {
        borderColor: PRINCIPAL_COLORS.amber,
        backgroundColor: '#FFFBEB',
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    classBadge: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: PRINCIPAL_COLORS.blueLight,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    classBadgeText: {
        fontSize: 18,
    },
    cardHeaderText: {
        flex: 1,
    },
    className: {
        fontSize: 16,
        fontWeight: '800',
        color: PRINCIPAL_COLORS.textDark,
    },
    currentTeacherText: {
        fontSize: 13,
        color: PRINCIPAL_COLORS.textMid,
        marginTop: 2,
    },
    teacherNameAssigned: {
        fontWeight: '700',
        color: PRINCIPAL_COLORS.textDark,
    },
    teacherNameEmpty: {
        fontStyle: 'italic',
        color: PRINCIPAL_COLORS.textLight,
    },
    resetText: {
        fontSize: 13,
        fontWeight: '700',
        color: PRINCIPAL_COLORS.blue,
    },
    selectorBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 11,
    },
    selectorBtnChanged: {
        backgroundColor: PRINCIPAL_COLORS.white,
        borderColor: PRINCIPAL_COLORS.amber,
    },
    selectorValue: {
        fontSize: 14,
        fontWeight: '700',
        color: PRINCIPAL_COLORS.textDark,
        flex: 1,
        paddingRight: 8,
    },
    selectorPlaceholder: {
        fontSize: 14,
        color: PRINCIPAL_COLORS.textMid,
        flex: 1,
        paddingRight: 8,
    },
    selectorArrow: {
        fontSize: 12,
        color: PRINCIPAL_COLORS.textMid,
    },
    changeNote: {
        marginTop: 8,
        fontSize: 12,
        fontWeight: '600',
        color: '#B45309',
    },
    footer: {
        backgroundColor: PRINCIPAL_COLORS.white,
        padding: 16,
        borderTopWidth: 1,
        borderTopColor: '#E5E7EB',
    },
    updateBtn: {
        backgroundColor: '#2563EB',
        borderRadius: 12,
        paddingVertical: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnDisabled: {
        opacity: 0.6,
    },
    updateBtnText: {
        color: PRINCIPAL_COLORS.white,
        fontSize: 16,
        fontWeight: 'bold',
    },
    emptyBox: {
        paddingTop: 60,
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 14,
        color: PRINCIPAL_COLORS.textMid,
        textAlign: 'center',
    },
});