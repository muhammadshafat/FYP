import React, { useCallback, useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    FlatList,
    ActivityIndicator,
    RefreshControl,
    StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { getParentComplaints } from '../../services/api';
import StudentAvatar from '../StudentAvatar';

const FILTER_TABS = ['All', 'Pending', 'Resolved'];

// Helper: returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
    for (let i = 0; i < values.length; i++) {
        if (values[i] !== null && values[i] !== undefined) {
            return values[i];
        }
    }
    return fallback;
}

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

export default function ViewComplaintScreen({ navigation, route }) {
    // Route parameters
    const parent = route?.params?.parent || {};
    const child = route?.params?.child || {};
    const pid = String(firstDefined([parent?.pid, child?.pid], '')).trim();
    const sid = Number(firstDefined([child?.sid, child?.Sid], 0)) || null;

    // State variables
    const [filterTab, setFilterTab] = useState('All');
    const [complaints, setComplaints] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Load data from backend
    // Keep useCallback because loadComplaints is used in useFocusEffect's dependency array
    const loadComplaints = useCallback(async (showLoader = true) => {
        if (!pid) {
            setComplaints([]);
            setLoading(false);
            setRefreshing(false);
            return;
        }
        try {
            if (showLoader) setLoading(true);
            const res = await getParentComplaints(pid, sid);
            const list = Array.isArray(res?.data) ? res.data : [];
            setComplaints(list);
        } catch (err) {
            console.log('Parent complaints error:', err?.response?.data || err?.message);
            setComplaints([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [pid, sid]);

    // Keep useCallback because useFocusEffect requires a memoized callback to avoid infinite loops
    useFocusEffect(
        useCallback(() => {
            loadComplaints();
        }, [loadComplaints])
    );

    // Button handlers
    const handleGoBack = () => {
        navigation?.goBack();
    };

    const handleOpenNewComplaint = () => {
        navigation?.navigate('entercomplaint', { parent, child });
    };

    const onRefresh = () => {
        setRefreshing(true);
        loadComplaints(false);
    };

    const getComplaintKey = (item, idx) => {
        return String(firstDefined([item.cid, item.Cid], idx));
    };

    // Filter complaints by selected tab
    const filtered = complaints.filter((item) => {
        if (filterTab === 'All') return true;
        const st = String(getField(item, 'status', 'Status') || 'Pending').toLowerCase();
        return st === filterTab.toLowerCase();
    });

    // Empty list view
    const renderEmpty = () => (
        <View style={styles.center}>
            <Text style={styles.emptyTitle}>No complaints found</Text>
            <Text style={styles.emptyText}>
                Tap the + button below to submit a new complaint.
            </Text>
        </View>
    );

    // Render one complaint card
    const renderItem = ({ item }) => {
        const cid = getField(item, 'cid', 'Cid');
        const status = String(getField(item, 'status', 'Status') || 'Pending');
        const isResolved = status.toLowerCase() === 'resolved';
        const complaintTo = getField(item, 'complaintTo', 'ComplaintTo') || 'Principal';
        const category = getField(item, 'category', 'Category') || 'General';
        const description = getField(item, 'description', 'Description');
        const response = getField(item, 'response', 'Response');
        const studentName = getField(item, 'studentName', 'StudentName') || child?.sname || '';
        const studentPicture = getField(item, 'studentPicture', 'StudentPicture') || child?.picture || child?.Picture || null;
        const className = getField(item, 'className', 'ClassName');
        const section = getField(item, 'section', 'Section');
        const targetTeacher = getField(item, 'targetTeacherName', 'TargetTeacherName');
        const aboutTeacher = getField(item, 'aboutTeacherName', 'AboutTeacherName');
        const subjectName = getField(item, 'subjectName', 'SubjectName');
        const cdate = formatDate(getField(item, 'cdate', 'Cdate'));

        const classLabel = [className, section].filter(Boolean).join(' - ');
        const toLabel =
            complaintTo === 'Teacher' && targetTeacher
                ? `Teacher: ${targetTeacher}`
                : 'Principal';

        return (
            <View style={styles.card}>
                <View style={styles.cardAccent} />
                <View style={styles.cardBody}>
                    <View style={styles.cardTop}>
                        <Text style={styles.cardDate}>{cdate} • #{cid}</Text>
                        <View style={[styles.badge, isResolved ? styles.badgeResolved : styles.badgePending]}>
                            <Text style={[styles.badgeText, isResolved ? styles.badgeTextResolved : styles.badgeTextPending]}>
                                {status.toUpperCase()}
                            </Text>
                        </View>
                    </View>

                    <Text style={styles.cardTitle}>{category}</Text>
                    <Text style={styles.cardDesc}>{description}</Text>

                    <View style={styles.metaWrap}>
                        <Text style={styles.metaItem}>To: {toLabel}</Text>
                        {aboutTeacher ? (
                            <Text style={styles.metaItem}>About Teacher: {aboutTeacher}</Text>
                        ) : null}
                        {subjectName ? (
                            <Text style={styles.metaItem}>Subject: {subjectName}</Text>
                        ) : null}
                        {studentName ? (
                            <View style={styles.studentMetaRow}>
                                <StudentAvatar picture={studentPicture} name={studentName} size={24} />
                                <Text style={styles.metaItem}>
                                    Student: {studentName}{classLabel ? ` (${classLabel})` : ''}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    {response ? (
                        <View style={styles.replyBox}>
                            <Text style={styles.replyLabel}>Response</Text>
                            <Text style={styles.replyText}>{response}</Text>
                        </View>
                    ) : null}
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            <View style={styles.header}>
                <TouchableOpacity onPress={handleGoBack} style={styles.backBtn}>
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Complaint Status</Text>
                <View style={styles.spacer} />
            </View>

            <View style={styles.filterTabs}>
                {FILTER_TABS.map((tab) => (
                    <TouchableOpacity
                        key={tab}
                        style={styles.filterTabBtn}
                        onPress={() => setFilterTab(tab)}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.filterTabText, filterTab === tab && styles.filterTabTextActive]}>
                            {tab}
                        </Text>
                        {filterTab === tab ? <View style={styles.filterTabUnderline} /> : null}
                    </TouchableOpacity>
                ))}
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color="#2979FF" />
                    <Text style={styles.emptyText}>Loading complaints...</Text>
                </View>
            ) : (
                <FlatList
                    data={filtered}
                    keyExtractor={getComplaintKey}
                    renderItem={renderItem}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#2979FF']} />
                    }
                    ListEmptyComponent={renderEmpty}
                />
            )}

            <TouchableOpacity
                style={styles.fab}
                onPress={handleOpenNewComplaint}
                activeOpacity={0.85}
            >
                <Text style={styles.fabText}>+</Text>
            </TouchableOpacity>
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
    backArrow: { fontSize: 22, color: '#111827' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
    spacer: { width: 36 },
    filterTabs: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#E5E7EB',
    },
    filterTabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
    filterTabText: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
    filterTabTextActive: { color: '#2979FF', fontWeight: '700' },
    filterTabUnderline: {
        position: 'absolute',
        bottom: 0,
        left: 16,
        right: 16,
        height: 2.5,
        backgroundColor: '#2979FF',
        borderRadius: 2,
    },
    list: { padding: 14, paddingBottom: 90, flexGrow: 1 },
    card: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        overflow: 'hidden',
        marginBottom: 12,
        elevation: 2,
    },
    cardAccent: { width: 4, backgroundColor: '#2979FF' },
    cardBody: { flex: 1, padding: 14 },
    cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    cardDate: { fontSize: 11, color: '#9CA3AF', fontWeight: '600' },
    badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    badgePending: { backgroundColor: '#FEF3C7' },
    badgeResolved: { backgroundColor: '#DCFCE7' },
    badgeText: { fontSize: 10, fontWeight: '800' },
    badgeTextPending: { color: '#B45309' },
    badgeTextResolved: { color: '#15803D' },
    cardTitle: { fontSize: 15, fontWeight: '700', color: '#111827', marginTop: 6 },
    cardDesc: { fontSize: 13, color: '#374151', marginTop: 4, lineHeight: 19 },
    metaWrap: { marginTop: 10, gap: 4 },
    studentMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
    metaItem: { fontSize: 12, color: '#6B7280', flexShrink: 1 },
    replyBox: {
        marginTop: 10,
        padding: 10,
        borderRadius: 8,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
    },
    replyLabel: { fontSize: 10, fontWeight: '800', color: '#15803D', marginBottom: 2 },
    replyText: { fontSize: 12, color: '#166534' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: '#374151' },
    emptyText: { fontSize: 13, color: '#6B7280', marginTop: 6, textAlign: 'center' },
    fab: {
        position: 'absolute',
        bottom: 24,
        right: 20,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#2979FF',
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 5,
    },
    fabText: { color: '#FFFFFF', fontSize: 28, fontWeight: '400', lineHeight: 30 },
});
