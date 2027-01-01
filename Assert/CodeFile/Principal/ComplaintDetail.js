import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    TextInput,
    StatusBar,
    Alert,
    Platform,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deleteComplaint, updateComplaintStatus } from '../../services/api';
import StudentAvatar from '../StudentAvatar';

// Returns the first matching field value that is not empty, null, or undefined
function getField(obj, ...keys) {
    for (let i = 0; i < keys.length; i += 1) {
        const key = keys[i];
        if (obj && obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
            return obj[key];
        }
    }
    return '';
}

// Formats a raw date string into a readable label like "Oct 11, 2023"
function formatDate(raw) {
    if (!raw) {
        return '—';
    }
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) {
        return String(raw).slice(0, 10);
    }
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function ComplaintDetailScreen({ route, navigation }) {
    const complaint = route?.params?.complaint || {};
    const cid = Number(getField(complaint, 'cid', 'Cid', 'id') || 0);
    const initialStatus = String(getField(complaint, 'status', 'Status') || 'Pending');
    const initialResponse = String(getField(complaint, 'response', 'Response') || '');

    const [status, setStatus] = useState(initialStatus);
    const [reply, setReply] = useState(initialResponse);
    const [saving, setSaving] = useState(false);

    const isResolved = status.toLowerCase() === 'resolved';
    const complaintTo = getField(complaint, 'complaintTo', 'ComplaintTo') || 'Principal';
    const parentName = getField(complaint, 'parentName', 'ParentName') || '—';
    const studentName = getField(complaint, 'studentName', 'StudentName') || '—';
    const studentPicture = getField(complaint, 'studentPicture', 'StudentPicture');
    const className = getField(complaint, 'className', 'ClassName');
    const section = getField(complaint, 'section', 'Section');
    const classLabel = [className, section].filter(Boolean).join(' - ') || '—';
    const targetTeacher = getField(complaint, 'targetTeacherName', 'TargetTeacherName');
    const aboutTeacher = getField(complaint, 'aboutTeacherName', 'AboutTeacherName');
    const subjectName = getField(complaint, 'subjectName', 'SubjectName');
    const category = getField(complaint, 'category', 'Category') || 'General';
    const description = getField(complaint, 'description', 'Description') || '—';
    const submittedOn = formatDate(getField(complaint, 'cdate', 'Cdate', 'submittedOn'));

    let sentToText = complaintTo;
    if (complaintTo === 'Teacher' && targetTeacher) {
        sentToText = targetTeacher + ' (Teacher)';
    }

    let submittedDateText = submittedOn;
    if (cid) {
        submittedDateText = submittedOn + ' • #' + cid;
    }

    let resolveButtonText = 'Mark as Resolved';
    if (isResolved) {
        resolveButtonText = '✓ Marked as Resolved';
    }

    let resolveButtonOpacity = 0.8;
    if (isResolved) {
        resolveButtonOpacity = 1;
    }

    function handleGoBack() {
        if (navigation) {
            navigation.goBack();
        }
    }

    async function confirmMarkResolved() {
        try {
            setSaving(true);
            await updateComplaintStatus(cid, 'Resolved', reply.trim() || null);
            setStatus('Resolved');
            Alert.alert('Success', 'Complaint marked as resolved.');
        } catch (err) {
            let errorMessage = 'Unable to update complaint status.';
            if (err?.response?.data?.message) {
                errorMessage = err.response.data.message;
            }
            Alert.alert('Error', errorMessage);
        } finally {
            setSaving(false);
        }
    }

    function handleMarkResolved() {
        if (!cid) {
            return;
        }
        Alert.alert(
            'Mark as Resolved',
            'Are you sure you want to mark this complaint as resolved?',
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Confirm', onPress: confirmMarkResolved },
            ]
        );
    }

    async function confirmDelete() {
        try {
            setSaving(true);
            await deleteComplaint(cid);
            if (navigation) {
                navigation.goBack();
            }
        } catch (err) {
            let errorMessage = 'Unable to delete complaint.';
            if (err?.response?.data?.message) {
                errorMessage = err.response.data.message;
            }
            Alert.alert('Error', errorMessage);
        } finally {
            setSaving(false);
        }
    }

    function handleDelete() {
        if (!cid) {
            return;
        }
        Alert.alert(
            'Delete Complaint',
            'Are you sure you want to delete this complaint? This action cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: confirmDelete },
            ]
        );
    }

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.headerBtn}
                    onPress={handleGoBack}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Complaint Details</Text>
                <View style={styles.headerBtn} />
            </View>

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.submittedCard}>
                    <View>
                        <Text style={styles.submittedLabel}>SUBMITTED ON</Text>
                        <Text style={styles.submittedDate}>{submittedDateText}</Text>
                    </View>
                    <View style={[styles.badge, isResolved ? styles.badgeResolved : styles.badgePending]}>
                        <Text style={[styles.badgeText, isResolved ? styles.badgeTextResolved : styles.badgeTextPending]}>
                            {status.toUpperCase()}
                        </Text>
                    </View>
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Inquiry Info</Text>

                    <View style={styles.infoGrid}>
                        <View style={styles.infoCol}>
                            <Text style={styles.infoLabel}>PARENT</Text>
                            <Text style={styles.infoValue}>{parentName}</Text>
                        </View>
                        <View style={styles.infoCol}>
                            <Text style={styles.infoLabel}>STUDENT</Text>
                            <View style={styles.studentInlineRow}>
                                <StudentAvatar picture={studentPicture} name={studentName} size={32} />
                                <Text style={styles.infoValue}>{studentName}</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.infoGrid}>
                        <View style={styles.infoCol}>
                            <Text style={styles.infoLabel}>CLASS</Text>
                            <Text style={[styles.infoValue, styles.classText]}>{classLabel}</Text>
                        </View>
                        <View style={styles.infoCol}>
                            <Text style={styles.infoLabel}>SENT TO</Text>
                            <Text style={styles.infoValue}>
                                {sentToText}
                            </Text>
                        </View>
                    </View>

                    {(aboutTeacher || subjectName) ? (
                        <>
                            <View style={styles.divider} />
                            <View style={styles.infoGrid}>
                                {aboutTeacher ? (
                                    <View style={styles.infoCol}>
                                        <Text style={styles.infoLabel}>ABOUT TEACHER</Text>
                                        <Text style={styles.infoValue}>{aboutTeacher}</Text>
                                    </View>
                                ) : null}
                                {subjectName ? (
                                    <View style={styles.infoCol}>
                                        <Text style={styles.infoLabel}>SUBJECT</Text>
                                        <Text style={styles.infoValue}>{subjectName}</Text>
                                    </View>
                                ) : null}
                            </View>
                        </>
                    ) : null}
                </View>

                <View style={styles.card}>
                    <Text style={styles.complaintTitle}>{category}</Text>
                    <Text style={styles.paragraph}>{description}</Text>
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Response / Resolution Note</Text>
                    <TextInput
                        style={styles.replyInput}
                        placeholder="Add an optional note for the parent..."
                        placeholderTextColor="#9CA3AF"
                        value={reply}
                        onChangeText={setReply}
                        multiline
                        editable={!saving}
                        textAlignVertical="top"
                    />
                </View>

                <View style={styles.bottomSpacer} />
            </ScrollView>

            <View style={styles.actionBar}>
                <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={handleDelete}
                    disabled={saving}
                    activeOpacity={0.75}
                >
                    <Text style={styles.deleteIcon}>🗑</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.resolveBtn, isResolved && styles.resolveBtnDone]}
                    onPress={isResolved ? undefined : handleMarkResolved}
                    disabled={saving || isResolved}
                    activeOpacity={resolveButtonOpacity}
                >
                    {saving ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                        <Text style={styles.resolveBtnText}>
                            {resolveButtonText}
                        </Text>
                    )}
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#F2F4F7' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#EEEEEE',
        elevation: 2,
    },
    headerBtn: { width: 36, alignItems: 'center', justifyContent: 'center' },
    backArrow: { fontSize: 22, color: '#333333' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#1A1A1A' },
    scroll: { flex: 1 },
    scrollContent: { padding: 16, gap: 14 },
    submittedCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#EFF6FF',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderLeftWidth: 4,
        borderLeftColor: '#1976D2',
    },
    submittedLabel: { fontSize: 10, fontWeight: '700', color: '#64748B', letterSpacing: 0.8 },
    submittedDate: { fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginTop: 2 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgePending: { backgroundColor: '#FEF3C7' },
    badgeResolved: { backgroundColor: '#DCFCE7' },
    badgeText: { fontSize: 10, fontWeight: '800' },
    badgeTextPending: { color: '#B45309' },
    badgeTextResolved: { color: '#15803D' },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 16,
        elevation: 2,
    },
    sectionTitle: { fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginBottom: 12 },
    infoGrid: { flexDirection: 'row', gap: 12 },
    infoCol: { flex: 1 },
    infoLabel: { fontSize: 10, fontWeight: '700', color: '#9CA3AF', letterSpacing: 0.7, marginBottom: 3 },
    studentInlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
    infoValue: { fontSize: 14, fontWeight: '700', color: '#1A1A1A', flexShrink: 1 },
    classText: { color: '#1976D2' },
    divider: { height: 1, backgroundColor: '#F0F0F0', marginVertical: 12 },
    complaintTitle: { fontSize: 16, fontWeight: '800', color: '#1A1A1A', marginBottom: 8 },
    paragraph: { fontSize: 14, color: '#374151', lineHeight: 22 },
    replyInput: {
        borderWidth: 1,
        borderColor: '#D1D5DB',
        borderRadius: 10,
        padding: 12,
        minHeight: 84,
        fontSize: 14,
        color: '#111827',
        backgroundColor: '#F9FAFB',
    },
    bottomSpacer: { height: 90 },
    actionBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: Platform.OS === 'ios' ? 24 : 14,
        borderTopWidth: 1,
        borderTopColor: '#EEEEEE',
        elevation: 8,
    },
    deleteBtn: {
        width: 50,
        height: 50,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#FFCDD2',
        backgroundColor: '#FFF5F5',
        alignItems: 'center',
        justifyContent: 'center',
    },
    deleteIcon: { fontSize: 20 },
    resolveBtn: {
        flex: 1,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#1976D2',
        alignItems: 'center',
        justifyContent: 'center',
    },
    resolveBtnDone: { backgroundColor: '#43A047' },
    resolveBtnText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
});
