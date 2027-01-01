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
import { getTeacherComplaints } from '../../services/api';
import StudentAvatar from '../StudentAvatar';

const FILTER_TABS = ['All', 'Pending', 'Resolved'];

// Helper functions
// Returns the first value that is not null or undefined (keeps 0, false, and '' valid)
const firstDefined = (values, fallback) => {
    for (let i = 0; i < values.length; i++) {
        if (values[i] !== null && values[i] !== undefined) {
            return values[i];
        }
    }
    return fallback;
};

const formatDate = (raw) => {
    if (!raw) return '—';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const getField = (obj, ...keys) => {
    for (const k of keys) {
        if (obj?.[k] !== undefined && obj?.[k] !== null && obj?.[k] !== '') {
            return obj[k];
        }
    }
    return '';
};

export default function TeacherComplaints({ navigation, route }) {
    const teacher = route?.params?.teacher || {};
    const tid = Number(firstDefined([teacher?.tid, teacher?.Tid, route?.params?.teacherId], 0));

    // State variables
    const [activeTab, setActiveTab] = useState('All');
    const [complaints, setComplaints] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Load complaints from backend
    // Kept in useCallback because it is used in useFocusEffect below.
    const loadComplaints = useCallback(async (showLoader = true) => {
        if (!tid) {
            setComplaints([]);
            setLoading(false);
            setRefreshing(false);
            return;
        }
        try {
            if (showLoader) setLoading(true);
            const res = await getTeacherComplaints(tid, activeTab);
            const list = Array.isArray(res?.data) ? res.data : [];
            setComplaints(list);
        } catch (err) {
            console.log('Teacher complaints error:', err?.response?.data || err?.message);
            setComplaints([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [tid, activeTab]);

    // Reload when the screen gains focus
    // Kept in useCallback because useFocusEffect requires a memoized callback.
    useFocusEffect(
        useCallback(() => {
            loadComplaints();
        }, [loadComplaints])
    );

    // Button handlers
    const onRefresh = () => {
        setRefreshing(true);
        loadComplaints(false);
    };

    const handleGoBack = () => {
        navigation.goBack();
    };

    const handleOpenComplaint = (complaint) => {
        navigation.navigate('complaintdetail', {
            complaint,
            role: 'teacher',
        });
    };

    const getItemKey = (item, idx) => {
        return String(firstDefined([item.cid, item.Cid], idx));
    };

    // Render complaint card
    const renderItem = ({ item }) => {
        const cid = getField(item, 'cid', 'Cid');
        const status = String(getField(item, 'status', 'Status') || 'Pending');
        const isResolved = status.toLowerCase() === 'resolved';
        const category = getField(item, 'category', 'Category') || 'General';
        const description = getField(item, 'description', 'Description');
        const studentName = getField(item, 'studentName', 'StudentName') || 'Student';
        const studentPicture = getField(item, 'studentPicture', 'StudentPicture');
        const parentName = getField(item, 'parentName', 'ParentName') || 'Parent';
        const className = getField(item, 'className', 'ClassName');
        const section = getField(item, 'section', 'Section');
        const subjectName = getField(item, 'subjectName', 'SubjectName');
        const cdate = formatDate(getField(item, 'cdate', 'Cdate'));

        const classLabel = [className, section].filter(Boolean).join(' - ') || '—';
        const typeLabel = subjectName ? `Subject: ${subjectName}` : 'Class / Behavior Issue';

        return (
            <TouchableOpacity
                style={styles.card}
                activeOpacity={0.85}
                onPress={() => handleOpenComplaint(item)}
            >
                <View style={styles.cardTop}>
                    <Text style={styles.category} numberOfLines={1}>{category}</Text>
                    <View style={[styles.badge, isResolved ? styles.badgeResolved : styles.badgePending]}>
                        <Text style={[styles.badgeText, isResolved ? styles.badgeTextResolved : styles.badgeTextPending]}>
                            {status.toUpperCase()}
                        </Text>
                    </View>
                </View>

                <View style={styles.typePill}>
                    <Text style={styles.typePillText}>{typeLabel}</Text>
                </View>

                <Text style={styles.desc} numberOfLines={2}>{description}</Text>

                <View style={styles.metaRow}>
                    <View style={styles.studentMetaRow}>
                        <StudentAvatar picture={studentPicture} name={studentName} size={28} />
                        <Text style={styles.meta}>{studentName} ({classLabel})</Text>
                    </View>
                    <Text style={styles.meta}>Parent: {parentName}</Text>
                </View>

                <View style={styles.footer}>
                    <Text style={styles.date}>{cdate} • #{cid}</Text>
                    <Text style={styles.viewLink}>View Details ›</Text>
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            <View style={styles.header}>
                <TouchableOpacity onPress={handleGoBack} style={styles.backBtn}>
                    <Text style={styles.backText}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Parent Complaints</Text>
                <View style={styles.spacer} />
            </View>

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

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color="#2563EB" />
                    <Text style={styles.emptyText}>Loading complaints...</Text>
                </View>
            ) : (
                <FlatList
                    data={complaints}
                    keyExtractor={getItemKey}
                    renderItem={renderItem}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#2563EB']} />
                    }
                    ListEmptyComponent={
                        <View style={styles.center}>
                            <Text style={styles.emptyTitle}>No complaints found</Text>
                            <Text style={styles.emptyText}>
                                {activeTab === 'All'
                                    ? 'You have no complaints from parents.'
                                    : `No ${activeTab.toLowerCase()} complaints.`}
                            </Text>
                        </View>
                    }
                />
            )}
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
    tabs: {
        flexDirection: 'row',
        margin: 14,
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        padding: 4,
        elevation: 2,
    },
    tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
    tabActive: { backgroundColor: '#2563EB' },
    tabText: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
    tabTextActive: { color: '#FFFFFF' },
    list: { paddingHorizontal: 14, paddingBottom: 24, flexGrow: 1 },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 15,
        marginBottom: 12,
        elevation: 2,
        borderLeftWidth: 4,
        borderLeftColor: '#2563EB',
    },
    cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    category: { flex: 1, fontSize: 15, fontWeight: '700', color: '#111827' },
    badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
    badgePending: { backgroundColor: '#FEF3C7' },
    badgeResolved: { backgroundColor: '#DCFCE7' },
    badgeText: { fontSize: 10, fontWeight: '800' },
    badgeTextPending: { color: '#B45309' },
    badgeTextResolved: { color: '#15803D' },
    typePill: {
        alignSelf: 'flex-start',
        marginTop: 6,
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    typePillText: { fontSize: 11, fontWeight: '600', color: '#1D4ED8' },
    desc: { fontSize: 13, color: '#374151', marginTop: 8, lineHeight: 19 },
    metaRow: { marginTop: 10, gap: 4 },
    studentMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    meta: { fontSize: 12, color: '#6B7280', flexShrink: 1 },
    footer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#F3F4F6',
    },
    date: { fontSize: 11, color: '#9CA3AF' },
    viewLink: { fontSize: 12, fontWeight: '700', color: '#2563EB' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: '#374151', marginBottom: 4 },
    emptyText: { fontSize: 13, color: '#6B7280', textAlign: 'center', marginTop: 6 },
});
