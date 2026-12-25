import React, { useCallback, useEffect, useMemo, useState } from 'react';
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

export default function ClassTeacherView() {
    const [classes, setClasses] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [pending, setPending] = useState({}); // { [cid]: teacherObj }
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [pickerClass, setPickerClass] = useState(null);

    const loadData = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError('');

        try {
            const [classRes, teacherRes] = await Promise.all([
                getAllClasses(),
                getAllTeachers(),
            ]);

            const teacherList = toList(teacherRes)
                .map(normalizeTeacher)
                .filter((t) => t.tid > 0)
                .sort((a, b) => a.tname.localeCompare(b.tname));

            const teacherByClassId = new Map();
            teacherList.forEach((t) => {
                const classId = Number(t.cid);
                if (classId > 0 && !teacherByClassId.has(classId)) {
                    teacherByClassId.set(classId, t);
                }
            });

            const classList = sortClasses(
                toList(classRes)
                    .map(normalizeClass)
                    .filter((c) => c.cid > 0)
                    .map((c) => {
                        const fallbackTeacher = teacherByClassId.get(c.cid);
                        const tid = Number(c.tid ?? fallbackTeacher?.tid ?? 0) || null;
                        const teacherName =
                            c.teacherName || fallbackTeacher?.tname || null;
                        return { ...c, tid, teacherName };
                    })
            );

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

    const classLabelById = useMemo(() => {
        const map = new Map();
        classes.forEach((c) => map.set(c.cid, formatClassLabel(c)));
        return map;
    }, [classes]);

    const filteredClasses = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return classes;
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
    }, [classes, pending, searchQuery]);

    const handleSelectTeacher = (teacher) => {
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
            Object.keys(next).forEach((cidKey) => {
                if (Number(cidKey) !== targetClass.cid && next[cidKey]?.tid === teacher.tid) {
                    delete next[cidKey];
                }
            });
            next[targetClass.cid] = teacher;
            return next;
        });
    };

    const resetPendingForClass = (cid) => {
        setPending((prev) => {
            const next = { ...prev };
            delete next[cid];
            return next;
        });
    };

    const changedEntries = Object.entries(pending);
    const changedCount = changedEntries.length;

    const doSave = async () => {
        setSaving(true);
        try {
            const payload = changedEntries.map(([cidStr, teacher]) => ({
                cid: Number(cidStr),
                tid: teacher.tid,
            }));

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
    };

    const handleUpdatePress = () => {
        if (saving) return;

        if (changedCount === 0) {
            Alert.alert(
                'Select Class Teacher',
                'Please select a new teacher for any class first, then tap Update Class Teacher.'
            );
            return;
        }

        const summaryLines = changedEntries.map(([cidStr, newTeacher]) => {
            const cls = classes.find((c) => c.cid === Number(cidStr));
            const label = formatClassLabel(cls);
            if (cls?.teacherName) {
                return `• ${label}: Remove ${cls.teacherName} → Add ${newTeacher.tname}`;
            }
            return `• ${label}: Add ${newTeacher.tname}`;
        });

        Alert.alert(
            'Update Class Teacher',
            summaryLines.join('\n'),
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Update', onPress: doSave },
            ]
        );
    };

    const getTeacherBadge = useCallback(
        (teacher) => {
            const currentCid = Number(teacher.cid);
            if (currentCid > 0) {
                const label = classLabelById.get(currentCid);
                return label ? `Current: ${label}` : 'Assigned';
            }
            return null;
        },
        [classLabelById]
    );

    const renderClassCard = ({ item }) => {
        const selectedNew = pending[item.cid];
        const hasChange = Boolean(selectedNew);
        const classLabel = formatClassLabel(item);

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
                        {selectedNew
                            ? `New Class Teacher: ${selectedNew.tname}`
                            : item.teacherName
                                ? 'Change Class Teacher'
                                : 'Select Class Teacher'}
                    </Text>
                    <Text style={styles.selectorArrow}>▼</Text>
                </TouchableOpacity>

                {hasChange ? (
                    <Text style={styles.changeNote}>
                        {item.teacherName
                            ? `Will add ${selectedNew.tname} and remove previous (${item.teacherName}).`
                            : `Will add ${selectedNew.tname} as class teacher.`}
                    </Text>
                ) : null}
            </View>
        );
    };

    return (
        <View style={styles.container}>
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
                            onRefresh={() => loadData(true)}
                            colors={[PRINCIPAL_COLORS.blue]}
                        />
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyBox}>
                            <Text style={styles.emptyText}>
                                {error || (searchQuery.trim()
                                    ? 'No matching classes found.'
                                    : 'No classes found.')}
                            </Text>
                        </View>
                    }
                />
            )}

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
                title={
                    pickerClass
                        ? `Select Class Teacher (${formatClassLabel(pickerClass)})`
                        : 'Select Class Teacher'
                }
                items={teachers}
                keyExtractor={(t) => String(t.tid)}
                getLabel={(t) => t.tname || 'Unnamed Teacher'}
                getSubtitle={(t) => t.email || t.phoneno || ''}
                getBadge={getTeacherBadge}
                emptyText="No teachers found."
                onSelect={handleSelectTeacher}
                onClose={() => setPickerClass(null)}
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
