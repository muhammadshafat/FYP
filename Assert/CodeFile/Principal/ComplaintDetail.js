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

const getField = (obj, ...keys) => {
    for (const k of keys) {
        if (obj?.[k] !== undefined && obj?.[k] !== null && obj?.[k] !== '') {
            return obj[k];
        }
    }
    return '';
};

const formatDate = (raw) => {
    if (!raw) return '—';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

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

    const handleMarkResolved = () => {
        if (!cid) return;
        Alert.alert(
            'Mark as Resolved',
            'Are you sure you want to mark this complaint as resolved?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Confirm',
                    onPress: async () => {
                        try {
                            setSaving(true);
                            await updateComplaintStatus(cid, 'Resolved', reply.trim() || null);
                            setStatus('Resolved');
                            Alert.alert('Success', 'Complaint marked as resolved.');
                        } catch (err) {
                            Alert.alert(
                                'Error',
                                err?.response?.data?.message || 'Unable to update complaint status.'
                            );
                        } finally {
                            setSaving(false);
                        }
                    },
                },
            ]
        );
    };

    const handleDelete = () => {
        if (!cid) return;
        Alert.alert(
            'Delete Complaint',
            'Are you sure you want to delete this complaint? This action cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setSaving(true);
                            await deleteComplaint(cid);
                            navigation?.goBack();
                        } catch (err) {
                            Alert.alert(
                                'Error',
                                err?.response?.data?.message || 'Unable to delete complaint.'
                            );
                        } finally {
                            setSaving(false);
                        }
                    },
                },
            ]
        );
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.headerBtn}
                    onPress={() => navigation?.goBack()}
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
                        <Text style={styles.submittedDate}>{submittedOn}{cid ? ` • #${cid}` : ''}</Text>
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
                                {complaintTo === 'Teacher' && targetTeacher
                                    ? `${targetTeacher} (Teacher)`
                                    : complaintTo}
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
                    onPress={!isResolved ? handleMarkResolved : undefined}
                    disabled={saving || isResolved}
                    activeOpacity={isResolved ? 1 : 0.8}
                >
                    {saving ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                        <Text style={styles.resolveBtnText}>
                            {isResolved ? '✓ Marked as Resolved' : 'Mark as Resolved'}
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
