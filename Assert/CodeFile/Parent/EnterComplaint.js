import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
    Alert,
    StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    getComplaintClassContext,
    submitComplaint,
} from '../../services/api';
import StudentAvatar from '../StudentAvatar';

const PRINCIPAL_CATEGORIES = [
    'Teacher Complaint',
    'Fee Issue',
    'Discipline Issue',
    'Transport Issue',
    'School Facility',
    'Bullying / Safety',
    'Academics / Exam Issue',
    'Other',
];

const TEACHER_ISSUE_TYPES = [
    { key: 'class', label: 'Class Issue', hint: 'Goes to Class Teacher' },
    { key: 'subject', label: 'Subject Issue', hint: 'Goes to Subject Teacher' },
    { key: 'behavior', label: 'Behavior Issue', hint: 'Choose Teacher' },
];

const TEACHER_CATEGORIES = {
    class: [
        'Class Discipline / Issue',
        'Class Environment',
        'Seating / Management',
        'Class Attendance',
    ],
    subject: [
        'Homework Issue',
        'Teaching Issue',
        'Syllabus / Grading Issue',
        'Subject Doubt',
    ],
    behavior: [
        'Teacher Behavior',
        'Communication Issue',
        'Unfair Treatment',
    ],
};

// Helper: returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
    for (let i = 0; i < values.length; i++) {
        if (values[i] !== null && values[i] !== undefined) {
            return values[i];
        }
    }
    return fallback;
}

// Helper: builds a unique list of all teachers for this class
function buildAllClassTeachers(classTeacher, subjectTeachers) {
    const teachers = [];
    const addedIds = [];

    if (classTeacher?.tid || classTeacher?.Tid) {
        const tid = Number(firstDefined([classTeacher.tid, classTeacher.Tid], 0));
        const tname = String(firstDefined([classTeacher.tname, classTeacher.Tname], 'Class Teacher'));
        teachers.push({ tid, tname, role: 'Class Teacher' });
        addedIds.push(tid);
    }

    for (let i = 0; i < subjectTeachers.length; i++) {
        const row = subjectTeachers[i];
        const tid = Number(firstDefined([row.tid, row.Tid], 0));
        const tname = String(firstDefined([row.tname, row.Tname], ''));
        if (!tid) continue;
        if (!addedIds.includes(tid)) {
            teachers.push({ tid, tname, role: 'Subject Teacher' });
            addedIds.push(tid);
        }
    }

    return teachers;
}

// Helper: normalizes subject teacher rows into simple dropdown options
function buildSubjectOptions(subjectTeachers) {
    const options = [];
    for (let i = 0; i < subjectTeachers.length; i++) {
        const row = subjectTeachers[i];
        options.push({
            sid: Number(firstDefined([row.sid, row.Sid], 0)),
            sname: String(firstDefined([row.sname, row.Sname], '')),
            tid: Number(firstDefined([row.tid, row.Tid], 0)),
            tname: String(firstDefined([row.tname, row.Tname], '')),
        });
    }
    return options;
}

export default function EnterComplaintScreen({ navigation, route }) {
    // Route parameters
    const child = route?.params?.child || {};
    const parent = route?.params?.parent || {};

    const sid = Number(firstDefined([child?.sid, child?.Sid], 0)) || null;
    const pid = String(firstDefined([parent?.pid, child?.pid], '')).trim();
    const cid = Number(firstDefined([child?.cid, child?.Cid], 0)) || null;
    const schoolId = Number(firstDefined([child?.school_id, child?.schoolId], 0)) || null;
    let classLabel = [child?.cname, child?.section].filter(Boolean).join(' - ');
    if (!classLabel && cid) {
        classLabel = `Class ${cid}`;
    }

    // State variables
    const [complaintTo, setComplaintTo] = useState('Principal'); // 'Principal' | 'Teacher'
    const [issueType, setIssueType] = useState('class'); // 'class' | 'subject' | 'behavior'

    const [loadingCtx, setLoadingCtx] = useState(false);
    const [classTeacher, setClassTeacher] = useState(null);
    const [subjectTeachers, setSubjectTeachers] = useState([]);

    const [selectedAboutTid, setSelectedAboutTid] = useState(null);
    const [selectedTeacherTid, setSelectedTeacherTid] = useState(null);
    const [selectedSubjectId, setSelectedSubjectId] = useState(null);

    const [category, setCategory] = useState('');
    const [description, setDescription] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Load data from backend
    useEffect(() => {
        let mounted = true;
        const loadContext = async () => {
            if (!cid) return;
            try {
                setLoadingCtx(true);
                const res = await getComplaintClassContext(cid);
                if (!mounted) return;
                const data = res?.data || {};
                setClassTeacher(firstDefined([data.classTeacher, data.ClassTeacher], null));
                const st = firstDefined([data.subjectTeachers, data.SubjectTeachers], []);
                setSubjectTeachers(Array.isArray(st) ? st : []);
            } catch (err) {
                console.log('Complaint context error:', err?.response?.data || err?.message);
            } finally {
                if (mounted) setLoadingCtx(false);
            }
        };
        loadContext();
        return () => {
            mounted = false;
        };
    }, [cid]);

    // Derived lists for pickers
    const allClassTeachers = buildAllClassTeachers(classTeacher, subjectTeachers);
    const subjectOptions = buildSubjectOptions(subjectTeachers);

    let activeCategories = TEACHER_CATEGORIES[issueType] || TEACHER_CATEGORIES.class;
    if (complaintTo === 'Principal') {
        activeCategories = PRINCIPAL_CATEGORIES;
    }

    // Button handlers
    const handleGoBack = () => {
        navigation.goBack();
    };

    const switchRecipient = (nextTo) => {
        setComplaintTo(nextTo);
        setCategory('');
        setSelectedAboutTid(null);
        setSelectedTeacherTid(null);
        setSelectedSubjectId(null);
    };

    const switchIssueType = (nextType) => {
        setIssueType(nextType);
        setCategory('');
        setSelectedTeacherTid(null);
        setSelectedSubjectId(null);
    };

    const handleSelectSubject = (opt) => {
        setSelectedSubjectId(opt.sid);
        setSelectedTeacherTid(opt.tid);
    };

    const handleSelectCategory = (cat) => {
        setCategory(cat);
        if (cat !== 'Teacher Complaint') {
            setSelectedAboutTid(null);
        }
    };

    // Submit complaint to backend
    const handleSubmit = async () => {
        if (!category) {
            Alert.alert('Select Category', 'Please choose a complaint category.');
            return;
        }
        if (!description.trim()) {
            Alert.alert('Missing Description', 'Please describe your complaint.');
            return;
        }

        if (complaintTo === 'Principal' && category === 'Teacher Complaint' && !selectedAboutTid) {
            Alert.alert('Select Teacher', 'Please select which teacher this complaint is about.');
            return;
        }

        let resolvedTid = null;
        if (complaintTo === 'Teacher') {
            if (issueType === 'class') {
                const ctId = Number(firstDefined([classTeacher?.tid, classTeacher?.Tid], 0));
                if (!ctId) {
                    Alert.alert(
                        'No Class Teacher',
                        'No class teacher is assigned to this class yet. Please send this complaint to the Principal instead.'
                    );
                    return;
                }
                resolvedTid = ctId;
            } else if (issueType === 'subject') {
                if (!selectedSubjectId) {
                    Alert.alert('Select Subject', 'Please select a subject for this complaint.');
                    return;
                }
                resolvedTid = selectedTeacherTid;
            } else if (issueType === 'behavior') {
                if (!selectedTeacherTid) {
                    Alert.alert('Select Teacher', 'Please select the teacher for this behavior issue.');
                    return;
                }
                resolvedTid = selectedTeacherTid;
            }
        }

        const payload = {
            sid,
            pid,
            cid,
            schoolId,
            complaintTo,
            issueType: complaintTo === 'Teacher' ? issueType : null,
            tid: complaintTo === 'Teacher' ? resolvedTid : null,
            aboutTid:
                complaintTo === 'Principal' && category === 'Teacher Complaint'
                    ? selectedAboutTid
                    : null,
            subjectId:
                complaintTo === 'Teacher' && issueType === 'subject'
                    ? selectedSubjectId
                    : null,
            category,
            description: description.trim(),
        };

        try {
            setSubmitting(true);
            const res = await submitComplaint(payload);
            Alert.alert(
                'Submitted',
                res?.data?.message || 'Complaint submitted successfully.',
                [
                    {
                        text: 'OK',
                        onPress: handleGoBack,
                    },
                ]
            );
        } catch (err) {
            let msg = 'Failed to submit complaint. Please try again.';
            if (err?.response?.data?.message) {
                msg = err.response.data.message;
            } else if (typeof err?.response?.data === 'string' && err.response.data) {
                msg = err.response.data;
            }
            Alert.alert('Error', msg);
        } finally {
            setSubmitting(false);
        }
    };

    const classTeacherName = firstDefined([classTeacher?.tname, classTeacher?.Tname], '');
    const childPicture = firstDefined([child?.picture, child?.Picture], undefined);

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            <View style={styles.header}>
                <TouchableOpacity onPress={handleGoBack} style={styles.backBtn}>
                    <Text style={styles.backText}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>New Complaint</Text>
                <View style={styles.spacer} />
            </View>

            <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                {/* Child Banner */}
                <View style={styles.childBanner}>
                    <StudentAvatar
                        picture={childPicture}
                        name={child?.sname || 'S'}
                        size={44}
                    />
                    <View style={styles.childBannerInfo}>
                        <Text style={styles.childBannerLabel}>STUDENT</Text>
                        <Text style={styles.childBannerValue}>
                            {child?.sname || 'Selected Child'}
                            {classLabel ? ` • ${classLabel}` : ''}
                        </Text>
                    </View>
                </View>

                {/* Complaint To */}
                <Text style={styles.sectionLabel}>Complaint To</Text>
                <View style={styles.toggleRow}>
                    {['Principal', 'Teacher'].map((option) => {
                        const active = complaintTo === option;
                        return (
                            <TouchableOpacity
                                key={option}
                                style={[styles.toggleBtn, active && styles.toggleBtnActive]}
                                onPress={() => switchRecipient(option)}
                                activeOpacity={0.85}
                            >
                                <Text style={[styles.toggleText, active && styles.toggleTextActive]}>
                                    {option === 'Principal' ? '🏫 Principal' : '👨‍🏫 Teacher'}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {loadingCtx ? (
                    <View style={styles.loadingRow}>
                        <ActivityIndicator size="small" color="#2979FF" />
                        <Text style={styles.loadingText}>Loading class teachers & subjects...</Text>
                    </View>
                ) : null}

                {/* TEACHER ISSUE TYPE SWITCHER */}
                {complaintTo === 'Teacher' ? (
                    <>
                        <Text style={styles.sectionLabel}>Issue Type</Text>
                        <View style={styles.issueTypeRow}>
                            {TEACHER_ISSUE_TYPES.map((item) => {
                                const active = issueType === item.key;
                                return (
                                    <TouchableOpacity
                                        key={item.key}
                                        style={[styles.issueCard, active && styles.issueCardActive]}
                                        onPress={() => switchIssueType(item.key)}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={[styles.issueTitle, active && styles.issueTitleActive]}>
                                            {item.label}
                                        </Text>
                                        <Text style={[styles.issueHint, active && styles.issueHintActive]}>
                                            {item.hint}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Auto-routed Class Teacher Info */}
                        {issueType === 'class' ? (
                            <View style={classTeacherName ? styles.infoBoxBlue : styles.infoBoxWarn}>
                                <Text style={styles.infoLabel}>RECIPIENT (CLASS TEACHER)</Text>
                                <Text style={styles.infoValue}>
                                    {classTeacherName
                                        ? `${classTeacherName} (Class Teacher of ${classLabel})`
                                        : 'No class teacher is assigned to this class yet.'}
                                </Text>
                            </View>
                        ) : null}

                        {/* Subject Picker -> auto-maps to Subject Teacher */}
                        {issueType === 'subject' ? (
                            <>
                                <Text style={styles.sectionLabel}>Select Subject (Auto-routes to Subject Teacher)</Text>
                                {subjectOptions.length === 0 ? (
                                    <View style={styles.infoBoxWarn}>
                                        <Text style={styles.infoValue}>
                                            No subject teachers are assigned to this class yet.
                                        </Text>
                                    </View>
                                ) : (
                                    <View style={styles.optionList}>
                                        {subjectOptions.map((opt) => {
                                            const active =
                                                selectedSubjectId === opt.sid &&
                                                selectedTeacherTid === opt.tid;
                                            return (
                                                <TouchableOpacity
                                                    key={`${opt.sid}-${opt.tid}`}
                                                    style={[styles.optionRow, active && styles.optionRowActive]}
                                                    onPress={() => handleSelectSubject(opt)}
                                                >
                                                    <View>
                                                        <Text style={[styles.optionTitle, active && styles.optionTitleActive]}>
                                                            {opt.sname}
                                                        </Text>
                                                        <Text style={styles.optionSub}>
                                                            Subject Teacher: {opt.tname}
                                                        </Text>
                                                    </View>
                                                    <Text style={styles.radio}>{active ? '●' : '○'}</Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                )}
                            </>
                        ) : null}

                        {/* Behavior Issue -> choose any teacher of the class */}
                        {issueType === 'behavior' ? (
                            <>
                                <Text style={styles.sectionLabel}>Select Teacher</Text>
                                {allClassTeachers.length === 0 ? (
                                    <View style={styles.infoBoxWarn}>
                                        <Text style={styles.infoValue}>
                                            No teachers are assigned to this class yet.
                                        </Text>
                                    </View>
                                ) : (
                                    <View style={styles.optionList}>
                                        {allClassTeachers.map((t) => {
                                            const active = selectedTeacherTid === t.tid;
                                            return (
                                                <TouchableOpacity
                                                    key={t.tid}
                                                    style={[styles.optionRow, active && styles.optionRowActive]}
                                                    onPress={() => setSelectedTeacherTid(t.tid)}
                                                >
                                                    <View>
                                                        <Text style={[styles.optionTitle, active && styles.optionTitleActive]}>
                                                            {t.tname}
                                                        </Text>
                                                        <Text style={styles.optionSub}>{t.role}</Text>
                                                    </View>
                                                    <Text style={styles.radio}>{active ? '●' : '○'}</Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                )}
                            </>
                        ) : null}
                    </>
                ) : null}

                {/* Category Chips */}
                <Text style={styles.sectionLabel}>Category</Text>
                <View style={styles.chipWrap}>
                    {activeCategories.map((cat) => {
                        const active = category === cat;
                        return (
                            <TouchableOpacity
                                key={cat}
                                style={[styles.chip, active && styles.chipActive]}
                                onPress={() => handleSelectCategory(cat)}
                                activeOpacity={0.85}
                            >
                                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                    {cat}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {/* Principal -> Teacher Complaint -> Select which teacher it's about */}
                {complaintTo === 'Principal' && category === 'Teacher Complaint' ? (
                    <>
                        <Text style={styles.sectionLabel}>About Which Teacher?</Text>
                        {allClassTeachers.length === 0 ? (
                            <View style={styles.infoBoxWarn}>
                                <Text style={styles.infoValue}>
                                    No teachers found for this class.
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.optionList}>
                                {allClassTeachers.map((t) => {
                                    const active = selectedAboutTid === t.tid;
                                    return (
                                        <TouchableOpacity
                                            key={t.tid}
                                            style={[styles.optionRow, active && styles.optionRowActive]}
                                            onPress={() => setSelectedAboutTid(t.tid)}
                                        >
                                            <View>
                                                <Text style={[styles.optionTitle, active && styles.optionTitleActive]}>
                                                    {t.tname}
                                                </Text>
                                                <Text style={styles.optionSub}>{t.role}</Text>
                                            </View>
                                            <Text style={styles.radio}>{active ? '●' : '○'}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}
                    </>
                ) : null}

                {/* Description */}
                <Text style={styles.sectionLabel}>Description</Text>
                <TextInput
                    style={styles.textArea}
                    placeholder="Write details of your complaint..."
                    placeholderTextColor="#9CA3AF"
                    value={description}
                    onChangeText={setDescription}
                    multiline
                    textAlignVertical="top"
                />
            </ScrollView>

            <View style={styles.footer}>
                <TouchableOpacity
                    style={[styles.submitBtn, submitting && styles.submitDisabled]}
                    onPress={handleSubmit}
                    disabled={submitting}
                    activeOpacity={0.85}
                >
                    {submitting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                        <Text style={styles.submitText}>Submit Complaint</Text>
                    )}
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#F3F6FA' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#E5E7EB',
    },
    backBtn: { width: 36 },
    backText: { fontSize: 22, color: '#111827', fontWeight: '600' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
    spacer: { width: 36 },
    scroll: { padding: 16, paddingBottom: 30 },
    childBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#EFF6FF',
        borderRadius: 12,
        padding: 12,
        borderLeftWidth: 4,
        borderLeftColor: '#2979FF',
        marginBottom: 14,
    },
    childBannerInfo: { flex: 1 },
    childBannerLabel: { fontSize: 10, fontWeight: '800', color: '#2979FF', letterSpacing: 0.7 },
    childBannerValue: { fontSize: 15, fontWeight: '700', color: '#111827', marginTop: 2 },
    sectionLabel: {
        fontSize: 13,
        fontWeight: '700',
        color: '#374151',
        marginTop: 12,
        marginBottom: 8,
    },
    toggleRow: { flexDirection: 'row', gap: 10 },
    toggleBtn: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderWidth: 1.5,
        borderColor: '#D1D5DB',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
    },
    toggleBtnActive: { backgroundColor: '#2979FF', borderColor: '#2979FF' },
    toggleText: { fontSize: 14, fontWeight: '700', color: '#374151' },
    toggleTextActive: { color: '#FFFFFF' },
    loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
    loadingText: { fontSize: 12, color: '#6B7280' },
    issueTypeRow: { flexDirection: 'row', gap: 8 },
    issueCard: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D1D5DB',
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
    },
    issueCardActive: { backgroundColor: '#E8F0FE', borderColor: '#2979FF' },
    issueTitle: { fontSize: 12, fontWeight: '700', color: '#1F2937', textAlign: 'center' },
    issueTitleActive: { color: '#1D4ED8' },
    issueHint: { fontSize: 10, color: '#6B7280', textAlign: 'center', marginTop: 2 },
    issueHintActive: { color: '#2563EB' },
    infoBoxBlue: {
        backgroundColor: '#EFF6FF',
        borderRadius: 10,
        padding: 12,
        marginTop: 10,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    infoBoxWarn: {
        backgroundColor: '#FFFBEB',
        borderRadius: 10,
        padding: 12,
        marginTop: 10,
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    infoLabel: { fontSize: 10, fontWeight: '800', color: '#2563EB', marginBottom: 2 },
    infoValue: { fontSize: 13, fontWeight: '600', color: '#1F2937' },
    optionList: { gap: 8 },
    optionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 10,
        padding: 12,
    },
    optionRowActive: { backgroundColor: '#EFF6FF', borderColor: '#2979FF' },
    optionTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
    optionTitleActive: { color: '#1D4ED8' },
    optionSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
    radio: { fontSize: 18, color: '#2979FF', fontWeight: '700' },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D1D5DB',
        borderRadius: 999,
        paddingHorizontal: 13,
        paddingVertical: 8,
    },
    chipActive: { backgroundColor: '#2979FF', borderColor: '#2979FF' },
    chipText: { fontSize: 12, fontWeight: '600', color: '#374151' },
    chipTextActive: { color: '#FFFFFF' },
    textArea: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D1D5DB',
        borderRadius: 12,
        padding: 12,
        minHeight: 120,
        fontSize: 14,
        color: '#111827',
    },
    footer: {
        padding: 16,
        backgroundColor: '#FFFFFF',
        borderTopWidth: 1,
        borderTopColor: '#E5E7EB',
    },
    submitBtn: {
        backgroundColor: '#2979FF',
        paddingVertical: 14,
        borderRadius: 28,
        alignItems: 'center',
    },
    submitDisabled: { opacity: 0.65 },
    submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});