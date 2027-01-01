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
import { getPrincipalComplaints } from '../../services/api';
import StudentAvatar from '../StudentAvatar';

// ─── Constants & helpers ──────────────────────────────────────────────────────
const FILTER_TABS = ['All', 'Pending', 'Resolved'];

// Returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
    for (let i = 0; i < values.length; i += 1) {
        if (values[i] !== null && values[i] !== undefined) {
            return values[i];
        }
    }
    return fallback;
}

function getField(obj, ...keys) {
    for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i];
        if (obj?.[k] !== undefined && obj?.[k] !== null && obj?.[k] !== '') {
            return obj[k];
        }
    }
    return '';
}

function formatDate(raw) {
    if (!raw) return '—';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function PrincipalComplaintsScreen({ navigation }) {
    // ─── State variables ──────────────────────────────────────────────────────
    const [complaints, setComplaints] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState('All');

    // ─── Load data from backend ───────────────────────────────────────────────
    // Kept in useCallback because it is used inside useFocusEffect below.
    const fetchComplaints = useCallback(async (showLoader = true) => {
        try {
            if (showLoader) setLoading(true);
            const res = await getPrincipalComplaints(activeTab);
            setComplaints(Array.isArray(res?.data) ? res.data : []);
        } catch (error) {
            console.log('Principal complaints error:', error?.response?.data || error?.message);
            setComplaints([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [activeTab]);

    // React Navigation requires useCallback inside useFocusEffect so it only runs when focused.
    useFocusEffect(
        useCallback(() => {
            fetchComplaints();
        }, [fetchComplaints])
    );

    // ─── Button handlers ──────────────────────────────────────────────────────
    function handleGoBack() {
        navigation?.goBack();
    }

    function onRefresh() {
        setRefreshing(true);
        fetchComplaints(false);
    }

    function handleOpenComplaint(item) {
        navigation.navigate('complaintdetail', {
            complaint: item,
            role: 'principal',
        });
    }

    // ─── Render helpers ───────────────────────────────────────────────────────
    function getEmptySubtitle() {
        if (activeTab === 'All') {
            return 'There are currently no complaints sent to the Principal.';
        }
        return `No ${activeTab.toLowerCase()} complaints.`;
    }

    function renderItem({ item }) {
        const cid = getField(item, 'cid', 'Cid');
        const status = String(getField(item, 'status', 'Status') || 'Pending');
        const isResolved = status.toLowerCase() === 'resolved';
        const category = getField(item, 'category', 'Category') || 'General';
        const description = getField(item, 'description', 'Description');
        const studentName = getField(item, 'studentName', 'StudentName', 'sname') || 'Student';
        const studentPicture = getField(item, 'studentPicture', 'StudentPicture');
        const parentName = getField(item, 'parentName', 'ParentName', 'pname') || 'Parent';
        const className = getField(item, 'className', 'ClassName');
        const section = getField(item, 'section', 'Section');
        const aboutTeacher = getField(item, 'aboutTeacherName', 'AboutTeacherName');
        const cdate = formatDate(getField(item, 'cdate', 'Cdate'));

        const classParts = [];
        if (className) classParts.push(className);
        if (section) classParts.push(section);
        const classLabel = classParts.join(' - ') || '—';

        return (
            <TouchableOpacity
                style={styles.card}
                activeOpacity={0.85}
                onPress={() => handleOpenComplaint(item)}
            >
                <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle} numberOfLines={1}>{category}</Text>
                    <View style={[styles.badge, isResolved ? styles.badgeResolved : styles.badgePending]}>
                        <Text style={[styles.badgeText, isResolved ? styles.badgeTextResolved : styles.badgeTextPending]}>
                            {status.toUpperCase()}
                        </Text>
                    </View>
                </View>

                {aboutTeacher ? (
                    <View style={styles.aboutPill}>
                        <Text style={styles.aboutPillText}>About Teacher: {aboutTeacher}</Text>
                    </View>
                ) : null}

                <View style={styles.cardRow}>
                    <View style={styles.cardCol}>
                        <Text style={styles.label}>STUDENT</Text>
                        <View style={styles.studentRow}>
                            <StudentAvatar picture={studentPicture} name={studentName} size={28} />
                            <Text style={styles.value} numberOfLines={2}>{studentName} ({classLabel})</Text>
                        </View>
                    </View>
                    <View style={styles.cardCol}>
                        <Text style={styles.label}>PARENT</Text>
                        <Text style={styles.value}>{parentName}</Text>
                    </View>
                </View>

                <Text style={styles.preview} numberOfLines={2}>{description}</Text>

                <View style={styles.cardFooter}>
                    <Text style={styles.dateText}>{cdate} • #{cid}</Text>
                    <Text style={styles.viewDetails}>View Details ›</Text>
                </View>
            </TouchableOpacity>
        );
    }

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={handleGoBack} style={styles.backBtn}>
                    <Text style={styles.back}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Complaints</Text>
                <View style={styles.spacer} />
            </View>

            {/* Filter tabs */}
            <View style={styles.tabs}>
                {FILTER_TABS.map((tab) => {
                    const active = activeTab === tab;
                    return (
                        <TouchableOpacity
                            key={tab}
                            style={[styles.tab, active && styles.tabActive]}
                            onPress={() => setActiveTab(tab)}
                        >
                            <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab}</Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {/* Complaint list */}
            {loading ? (
                <View style={styles.loader}>
                    <ActivityIndicator size="large" color="#1976D2" />
                    <Text style={styles.loadingText}>Loading complaints...</Text>
                </View>
            ) : (
                <FlatList
                    data={complaints}
                    keyExtractor={(item, idx) => String(firstDefined([item.cid, item.Cid], idx))}
                    renderItem={renderItem}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1976D2']} />
                    }
                    ListEmptyComponent={
                        <View style={styles.loader}>
                            <Text style={styles.emptyTitle}>No complaints found</Text>
                            <Text style={styles.loadingText}>{getEmptySubtitle()}</Text>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#F4F6F9' },
    loader: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
    loadingText: { marginTop: 8, fontSize: 13, color: '#6B7280', textAlign: 'center' },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: '#374151' },
    header: {
        paddingHorizontal: 16,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#E5E7EB',
    },
    backBtn: { width: 36 },
    back: { fontSize: 22, color: '#111827' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
    spacer: { width: 36 },
    tabs: {
        flexDirection: 'row',
        margin: 12,
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        padding: 4,
        elevation: 2,
    },
    tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
    tabActive: { backgroundColor: '#1976D2' },
    tabText: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
    tabTextActive: { color: '#FFFFFF' },
    list: { paddingHorizontal: 12, paddingBottom: 24, flexGrow: 1 },
    card: {
        backgroundColor: '#FFFFFF',
        padding: 14,
        borderRadius: 12,
        marginBottom: 12,
        elevation: 2,
        borderLeftWidth: 4,
        borderLeftColor: '#1976D2',
    },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    cardTitle: { fontSize: 15, fontWeight: '700', color: '#111827', flex: 1 },
    badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 20 },
    badgePending: { backgroundColor: '#FEF3C7' },
    badgeResolved: { backgroundColor: '#DCFCE7' },
    badgeText: { fontSize: 10, fontWeight: '800' },
    badgeTextPending: { color: '#B45309' },
    badgeTextResolved: { color: '#15803D' },
    aboutPill: {
        alignSelf: 'flex-start',
        marginTop: 6,
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    aboutPillText: { fontSize: 11, fontWeight: '700', color: '#B91C1C' },
    cardRow: { flexDirection: 'row', marginVertical: 8, gap: 10 },
    cardCol: { flex: 1 },
    label: { fontSize: 10, fontWeight: '700', color: '#9CA3AF' },
    studentRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    value: { fontSize: 13, fontWeight: '600', color: '#1F2937', marginTop: 2, flexShrink: 1 },
    preview: { fontSize: 13, color: '#4B5563', lineHeight: 18 },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#F3F4F6',
    },
    dateText: { fontSize: 11, color: '#9CA3AF' },
    viewDetails: { color: '#1976D2', fontWeight: '700', fontSize: 12 },
});