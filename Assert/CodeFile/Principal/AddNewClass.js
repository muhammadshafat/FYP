import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    addBaseClass,
    addClassSection,
    addclass,
    deleteBaseClass,
    deleteClassSection,
    getBaseClasses,
    getClassSections,
    updateBaseClass,
    updateClassSection,
} from '../../services/api';
import {
    PRINCIPAL_COLORS,
    PickerModal,
    extractApiError,
    sortClasses,
    toList,
} from './principalHelpers';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const SECTION_PATTERN = /^[a-zA-Z0-9]{1,10}$/;

// Returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
    for (let i = 0; i < values.length; i += 1) {
        if (values[i] !== null && values[i] !== undefined) {
            return values[i];
        }
    }
    return fallback;
}

function keepModalOpen() {
    return true;
}

export default function AddClassScreen({ navigation, route }) {
    const params = route && route.params ? route.params : {};
    const principalParam = params.principal ? params.principal : {};
    const schoolId = Number(
        firstDefined(
            [
                params.schoolId,
                params.school_id,
                principalParam.schoolId,
                params.pid,
            ],
            1
        )
    );

    // ─── State variables ──────────────────────────────────────────────────────
    const [mode, setMode] = useState('class'); // 'class' | 'section'
    const [classes, setClasses] = useState([]);
    const [sections, setSections] = useState([]);
    const [loadingList, setLoadingList] = useState(true);

    // Add Class form (`class` table)
    const [className, setClassName] = useState('');
    const [initialSection, setInitialSection] = useState('');
    const [saving, setSaving] = useState(false);

    // Add Section form (`class_section` table)
    const [selectedClass, setSelectedClass] = useState(null);
    const [sectionName, setSectionName] = useState('');
    const [pickerVisible, setPickerVisible] = useState(false);

    // Edit Class / Section Modal
    const [editModal, setEditModal] = useState(null); // { type: 'class'|'section', item, value }
    const [updating, setUpdating] = useState(false);

    // ─── Load data from backend ───────────────────────────────────────────────
    // Kept in useCallback because it is used in the useEffect dependency array below.
    const loadData = useCallback(async () => {
        setLoadingList(true);
        try {
            const results = await Promise.all([
                getBaseClasses(),
                getClassSections(),
            ]);
            const clsRes = results[0];
            const secRes = results[1];

            const rawClasses = toList(clsRes);
            const normalizedClasses = [];
            for (let i = 0; i < rawClasses.length; i += 1) {
                const c = rawClasses[i];
                const cid = Number(firstDefined([c?.cid, c?.Cid], 0));
                if (cid > 0) {
                    normalizedClasses.push({
                        cid: cid,
                        cname: String(firstDefined([c?.cname, c?.Cname], '')).trim(),
                        schoolId: firstDefined([c?.schoolId, c?.SchoolId], null),
                    });
                }
            }
            const classList = sortClasses(normalizedClasses);

            const rawSections = toList(secRes);
            const secList = [];
            for (let i = 0; i < rawSections.length; i += 1) {
                const s = rawSections[i];
                const csid = Number(firstDefined([s?.csid, s?.Csid], 0));
                if (csid > 0) {
                    secList.push({
                        csid: csid,
                        cid: Number(firstDefined([s?.cid, s?.Cid], 0)),
                        cname: String(firstDefined([s?.cname, s?.Cname], '')).trim(),
                        section: String(firstDefined([s?.section, s?.Section], '')).trim(),
                    });
                }
            }

            setClasses(classList);
            setSections(secList);
        } catch (err) {
            Alert.alert('Error', extractApiError(err, 'Could not load classes and sections.'));
        } finally {
            setLoadingList(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // ─── Button & form handlers ───────────────────────────────────────────────
    function handleGoBack() {
        navigation?.goBack?.();
    }

    function handleSwitchToClassTab() {
        setMode('class');
    }

    function handleSwitchToSectionTab() {
        setMode('section');
    }

    function handleOpenClassPicker() {
        setPickerVisible(true);
    }

    function handleCloseClassPicker() {
        setPickerVisible(false);
    }

    function handleSelectClass(item) {
        setSelectedClass(item);
        setPickerVisible(false);
    }

    function handleCloseEditModal() {
        setEditModal(null);
    }

    function handleEditValueChange(text) {
        setEditModal((prev) => {
            if (!prev) {
                return null;
            }
            return { ...prev, value: text };
        });
    }

    function handleOpenEditClass(cls) {
        setEditModal({ type: 'class', item: cls, value: cls.cname });
    }

    async function handleAddClass() {
        const trimmedName = className.trim();
        const trimmedSection = initialSection.trim().toUpperCase();

        if (!trimmedName) {
            Alert.alert('Validation Error', 'Please enter a class name.');
            return;
        }
        if (trimmedSection && !SECTION_PATTERN.test(trimmedSection)) {
            Alert.alert('Invalid Section', 'Section must be letters or digits (e.g. A, B, 1).');
            return;
        }

        try {
            setSaving(true);
            if (trimmedSection) {
                await addclass({ cname: trimmedName, section: trimmedSection, schoolId });
            } else {
                await addBaseClass({ cname: trimmedName, schoolId });
            }
            setClassName('');
            setInitialSection('');
            await loadData();

            let successMessage = `Class "${trimmedName}" added successfully.`;
            if (trimmedSection) {
                successMessage = `${trimmedName} (${trimmedSection}) added successfully.`;
            }
            Alert.alert('Success', successMessage);
        } catch (error) {
            Alert.alert('Failed to Add Class', extractApiError(error, 'Please try again.'));
        } finally {
            setSaving(false);
        }
    }

    async function handleAddSection() {
        if (!selectedClass) {
            Alert.alert('Select Class', 'Please choose a class first.');
            return;
        }
        const trimmedSection = sectionName.trim().toUpperCase();
        if (!trimmedSection) {
            Alert.alert('Validation Error', 'Please enter a section name.');
            return;
        }
        if (!SECTION_PATTERN.test(trimmedSection)) {
            Alert.alert('Invalid Section', 'Section must be letters or digits (e.g. A, B, C).');
            return;
        }

        try {
            setSaving(true);
            await addClassSection(selectedClass.cid, trimmedSection);
            setSectionName('');
            await loadData();
            Alert.alert('Success', `Section ${trimmedSection} added to ${selectedClass.cname}.`);
        } catch (error) {
            Alert.alert('Failed to Add Section', extractApiError(error, 'Please try again.'));
        } finally {
            setSaving(false);
        }
    }

    async function handleSaveEdit() {
        if (!editModal) return;
        const val = editModal.value.trim();

        if (editModal.type === 'class') {
            if (!val) {
                Alert.alert('Validation Error', 'Class name cannot be empty.');
                return;
            }
            try {
                setUpdating(true);
                await updateBaseClass(editModal.item.cid, {
                    cname: val,
                    schoolId: firstDefined([editModal.item.schoolId], schoolId),
                });
                setEditModal(null);
                await loadData();
                Alert.alert('Updated', 'Class name updated successfully.');
            } catch (err) {
                Alert.alert('Update Failed', extractApiError(err, 'Could not update class.'));
            } finally {
                setUpdating(false);
            }
        } else {
            const upper = val.toUpperCase();
            if (!SECTION_PATTERN.test(upper)) {
                Alert.alert('Invalid Section', 'Section must be letters or digits (e.g. A, B).');
                return;
            }
            try {
                setUpdating(true);
                await updateClassSection(editModal.item.csid, upper);
                setEditModal(null);
                await loadData();
                Alert.alert('Updated', 'Section updated successfully.');
            } catch (err) {
                Alert.alert('Update Failed', extractApiError(err, 'Could not update section.'));
            } finally {
                setUpdating(false);
            }
        }
    }

    function confirmDeleteClass(cls) {
        Alert.alert(
            'Delete Class',
            `Delete "${cls.cname}"? Classes with linked students or records cannot be deleted.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteBaseClass(cls.cid);
                            if (selectedClass?.cid === cls.cid) setSelectedClass(null);
                            await loadData();
                            Alert.alert('Deleted', 'Class deleted successfully.');
                        } catch (err) {
                            Alert.alert(
                                'Cannot Delete',
                                extractApiError(
                                    err,
                                    'This class may have sections, students, or records linked to it.'
                                )
                            );
                        }
                    },
                },
            ]
        );
    }

    function confirmDeleteSection(sec) {
        Alert.alert(
            'Delete Section',
            `Remove Section ${sec.section} from ${sec.cname}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteClassSection(sec.csid);
                            await loadData();
                            Alert.alert('Deleted', 'Section deleted successfully.');
                        } catch (err) {
                            Alert.alert(
                                'Cannot Delete',
                                extractApiError(
                                    err,
                                    'This section may have students, subjects, teachers, or diaries linked to it.'
                                )
                            );
                        }
                    },
                },
            ]
        );
    }

    function handleSectionPress(sec) {
        Alert.alert(
            `${sec.cname} — Section ${sec.section}`,
            'Choose an action for this section:',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Edit Section',
                    onPress: () => setEditModal({ type: 'section', item: sec, value: sec.section }),
                },
                {
                    text: 'Delete Section',
                    style: 'destructive',
                    onPress: () => confirmDeleteSection(sec),
                },
            ]
        );
    }

    // ─── Render helpers ───────────────────────────────────────────────────────
    function renderClassList() {
        if (loadingList) {
            return <ActivityIndicator color={PRINCIPAL_COLORS.blue} style={styles.loader} />;
        }

        if (classes.length === 0) {
            return <Text style={styles.emptyText}>No classes found yet.</Text>;
        }

        return classes.map((cls) => {
            const clsSections = [];
            for (let i = 0; i < sections.length; i += 1) {
                if (sections[i].cid === cls.cid) {
                    clsSections.push(sections[i]);
                }
            }

            const sectionWord = clsSections.length === 1 ? 'section' : 'sections';

            return (
                <View key={String(cls.cid)} style={styles.classCard}>
                    <View style={styles.classCardHeader}>
                        <View style={styles.classInfo}>
                            <Text style={styles.classCardName}>{cls.cname}</Text>
                            <Text style={styles.classCardCount}>
                                {clsSections.length} {sectionWord}
                            </Text>
                        </View>
                        <View style={styles.cardActions}>
                            <TouchableOpacity
                                style={styles.editBtn}
                                onPress={() => handleOpenEditClass(cls)}
                            >
                                <Text style={styles.editBtnText}>Edit</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.deleteBtn}
                                onPress={() => confirmDeleteClass(cls)}
                            >
                                <Text style={styles.deleteBtnText}>Delete</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {clsSections.length === 0 ? (
                        <Text style={styles.noSecText}>No sections added yet.</Text>
                    ) : (
                        <View style={styles.secChipRow}>
                            {clsSections.map((sec) => (
                                <TouchableOpacity
                                    key={String(sec.csid)}
                                    style={styles.secChip}
                                    onPress={() => handleSectionPress(sec)}
                                    activeOpacity={0.75}
                                >
                                    <Text style={styles.secChipText}>Section {sec.section}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}
                </View>
            );
        });
    }

    const isEditingClass = editModal?.type === 'class';
    const editModalTitle = isEditingClass ? 'Edit Class Name' : 'Edit Section';
    const editModalPlaceholder = isEditingClass ? 'Class name' : 'e.g. A, B';
    const editModalAutoCapitalize = isEditingClass ? 'words' : 'characters';
    const editModalMaxLength = isEditingClass ? 60 : 10;

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
            <StatusBar barStyle="dark-content" backgroundColor={PRINCIPAL_COLORS.white} />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={handleGoBack} style={styles.backBtn}>
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Classes & Sections</Text>
                <View style={styles.headerSpacer} />
            </View>

            <ScrollView
                contentContainerStyle={styles.container}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                {/* Mode Tabs */}
                <View style={styles.tabRow}>
                    <TouchableOpacity
                        style={[styles.tabBtn, mode === 'class' && styles.tabBtnActive]}
                        onPress={handleSwitchToClassTab}
                    >
                        <Text style={[styles.tabText, mode === 'class' && styles.tabTextActive]}>
                            + Add Class
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tabBtn, mode === 'section' && styles.tabBtnActive]}
                        onPress={handleSwitchToSectionTab}
                    >
                        <Text style={[styles.tabText, mode === 'section' && styles.tabTextActive]}>
                            + Add Section
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* Form Area */}
                {mode === 'class' ? (
                    <View style={styles.formCard}>
                        <Text style={styles.label}>Class Name</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. Grade 11"
                            placeholderTextColor={PRINCIPAL_COLORS.textLight}
                            value={className}
                            onChangeText={setClassName}
                            autoCapitalize="words"
                        />

                        <Text style={styles.label}>Initial Section (optional)</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. A"
                            placeholderTextColor={PRINCIPAL_COLORS.textLight}
                            value={initialSection}
                            onChangeText={setInitialSection}
                            autoCapitalize="characters"
                            maxLength={10}
                        />

                        <TouchableOpacity
                            style={[styles.saveBtn, saving && styles.disabledBtn]}
                            onPress={handleAddClass}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <Text style={styles.saveBtnText}>Save Class</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={styles.formCard}>
                        <Text style={styles.label}>Select Class</Text>
                        <TouchableOpacity
                            style={styles.dropdown}
                            onPress={handleOpenClassPicker}
                        >
                            <Text style={selectedClass ? styles.dropdownText : styles.dropdownPlaceholder}>
                                {selectedClass ? selectedClass.cname : 'Choose an existing class'}
                            </Text>
                            <Text style={styles.dropdownArrow}>▼</Text>
                        </TouchableOpacity>

                        <Text style={styles.label}>Section Name</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. C"
                            placeholderTextColor={PRINCIPAL_COLORS.textLight}
                            value={sectionName}
                            onChangeText={setSectionName}
                            autoCapitalize="characters"
                            maxLength={10}
                        />

                        <TouchableOpacity
                            style={[styles.saveBtn, saving && styles.disabledBtn]}
                            onPress={handleAddSection}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <Text style={styles.saveBtnText}>Save Section</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                )}

                {/* Existing Classes & Sections List */}
                <Text style={styles.listHeading}>
                    Existing Classes & Sections ({classes.length})
                </Text>
                <Text style={styles.listHint}>Tap any section chip to edit or delete it.</Text>

                {renderClassList()}
            </ScrollView>

            <PickerModal
                visible={pickerVisible}
                title="Select Class"
                items={classes}
                keyExtractor={(item) => String(item.cid)}
                getLabel={(item) => item.cname}
                emptyText="No classes found."
                onSelect={handleSelectClass}
                onClose={handleCloseClassPicker}
            />

            {/* Edit Class / Section Modal */}
            <Modal
                visible={editModal !== null}
                transparent
                animationType="fade"
                onRequestClose={handleCloseEditModal}
            >
                <TouchableOpacity
                    style={styles.modalBackdrop}
                    activeOpacity={1}
                    onPress={handleCloseEditModal}
                >
                    <View style={styles.modalBox} onStartShouldSetResponder={keepModalOpen}>
                        <Text style={styles.modalTitle}>{editModalTitle}</Text>
                        <TextInput
                            style={styles.input}
                            value={firstDefined([editModal?.value], '')}
                            onChangeText={handleEditValueChange}
                            placeholder={editModalPlaceholder}
                            placeholderTextColor={PRINCIPAL_COLORS.textLight}
                            autoCapitalize={editModalAutoCapitalize}
                            maxLength={editModalMaxLength}
                        />
                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={handleCloseEditModal}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalSaveBtn, updating && styles.disabledBtn]}
                                onPress={handleSaveEdit}
                                disabled={updating}
                            >
                                {updating ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.modalSaveText}>Update</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </TouchableOpacity>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: PRINCIPAL_COLORS.bg },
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
    container: { padding: 14, paddingBottom: 36 },
    tabRow: {
        flexDirection: 'row',
        backgroundColor: PRINCIPAL_COLORS.white,
        padding: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        marginBottom: 12,
    },
    tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
    tabBtnActive: { backgroundColor: PRINCIPAL_COLORS.blue },
    tabText: { fontSize: 13.5, fontWeight: '600', color: PRINCIPAL_COLORS.textMid },
    tabTextActive: { color: PRINCIPAL_COLORS.white },
    formCard: {
        backgroundColor: PRINCIPAL_COLORS.white,
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        marginBottom: 18,
    },
    label: {
        fontSize: 13,
        fontWeight: '600',
        color: PRINCIPAL_COLORS.textDark,
        marginTop: 8,
        marginBottom: 5,
    },
    input: {
        backgroundColor: PRINCIPAL_COLORS.bg,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 11,
        fontSize: 15,
        color: PRINCIPAL_COLORS.textDark,
    },
    dropdown: {
        backgroundColor: PRINCIPAL_COLORS.bg,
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
        borderRadius: 10,
        paddingVertical: 13,
        alignItems: 'center',
        marginTop: 16,
    },
    disabledBtn: { opacity: 0.6 },
    saveBtnText: { color: PRINCIPAL_COLORS.white, fontSize: 15, fontWeight: '700' },
    listHeading: { fontSize: 15.5, fontWeight: '700', color: PRINCIPAL_COLORS.textDark },
    listHint: { fontSize: 12, color: PRINCIPAL_COLORS.textMid, marginBottom: 10, marginTop: 2 },
    loader: { marginTop: 24 },
    emptyText: { textAlign: 'center', color: PRINCIPAL_COLORS.textMid, marginTop: 20 },
    classCard: {
        backgroundColor: PRINCIPAL_COLORS.white,
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: PRINCIPAL_COLORS.border,
        marginBottom: 10,
    },
    classCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    classInfo: { flex: 1, paddingRight: 10 },
    classCardName: { fontSize: 16, fontWeight: '700', color: PRINCIPAL_COLORS.textDark },
    classCardCount: { fontSize: 12, color: PRINCIPAL_COLORS.textMid, marginTop: 2 },
    cardActions: { flexDirection: 'row', gap: 8 },
    editBtn: {
        backgroundColor: PRINCIPAL_COLORS.blueLight,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    editBtnText: { color: PRINCIPAL_COLORS.blue, fontSize: 12.5, fontWeight: '700' },
    deleteBtn: {
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    deleteBtnText: { color: PRINCIPAL_COLORS.red, fontSize: 12.5, fontWeight: '700' },
    noSecText: { fontSize: 12.5, color: PRINCIPAL_COLORS.textLight, marginTop: 10 },
    secChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    secChip: {
        backgroundColor: PRINCIPAL_COLORS.blueLight,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },
    secChipText: { color: PRINCIPAL_COLORS.blue, fontSize: 12.5, fontWeight: '700' },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    modalBox: {
        backgroundColor: PRINCIPAL_COLORS.white,
        borderRadius: 14,
        padding: 18,
    },
    modalTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: PRINCIPAL_COLORS.textDark,
        marginBottom: 12,
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 16,
    },
    modalCancelBtn: {
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: '#E9ECF2',
    },
    modalCancelText: { color: PRINCIPAL_COLORS.textDark, fontWeight: '600' },
    modalSaveBtn: {
        paddingHorizontal: 18,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: PRINCIPAL_COLORS.blue,
        minWidth: 80,
        alignItems: 'center',
    },
    modalSaveText: { color: PRINCIPAL_COLORS.white, fontWeight: '700' },
});