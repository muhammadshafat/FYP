
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getRecipientNotifications, markNotificationRead } from '../../services/api';

const BLUE = '#2979FF';
const BLUE_LIGHT = '#E8F0FE';
const TEXT_DARK = '#1A2233';
const TEXT_MID = '#5A6478';
const BORDER = '#E0E4EA';
const WHITE = '#FFFFFF';
const RED = '#DC2626';

const FILTERS = [
    { key: 'all', label: 'All' },
    { key: 'unread', label: 'Unread' },
];

// Works for both parent and teacher dashboards
const resolveRecipient = (params) => {
    const role = String(params?.role || 'parent').toLowerCase();

    if (role === 'teacher') {
        const teacher = params?.teacher ?? {};
        const id = params?.teacherId ?? teacher.tid ?? teacher.Tid;
        return { apiRole: 'Teacher', id: id != null ? String(id) : null };
    }

    const parent = params?.parent ?? {};
    const id = params?.parentId ?? parent.pid ?? parent.Pid;
    return { apiRole: 'Parent', id: id != null ? String(id) : null };
};

// Accepts camelCase or PascalCase from the API
const normalize = (n) => ({
    id: n.notificationId ?? n.NotificationId,
    type: n.notificationType ?? n.NotificationType ?? 'Announcement',
    title: n.title ?? n.Title ?? '',
    message: n.message ?? n.Message ?? '',
    isRead: Boolean(n.isRead ?? n.IsRead),
});

export default function NotificationInboxScreen({ navigation, route }) {
    const { apiRole, id: recipientId } = useMemo(
        () => resolveRecipient(route?.params),
        [route?.params]
    );

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('all');

    const load = useCallback(async (isRefresh = false) => {
        if (!recipientId) {
            setError('Account id not found. Please log in again.');
            setLoading(false);
            return;
        }

        isRefresh ? setRefreshing(true) : setLoading(true);
        setError('');

        try {
            const res = await getRecipientNotifications(apiRole.toLowerCase(), recipientId);
            const list = Array.isArray(res?.data) ? res.data : [];
            setItems(list.map(normalize));
        } catch (err) {
            console.log('Notifications error:', err?.response?.data || err?.message);
            setError('Unable to load notifications. Pull down to try again.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [apiRole, recipientId]);

    useEffect(() => {
        load();
    }, [load]);

    const unreadCount = items.filter((n) => !n.isRead).length;
    const visible = filter === 'unread' ? items.filter((n) => !n.isRead) : items;

    const openItem = async (item) => {
        if (item.isRead) return;

        // Update the screen right away, then tell the server
        setItems((current) =>
            current.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
        );

        try {
            await markNotificationRead(item.id);
        } catch (err) {
            // Put it back as unread if the server call failed
            setItems((current) =>
                current.map((n) => (n.id === item.id ? { ...n, isRead: false } : n))
            );
        }
    };

    const renderItem = ({ item }) => {
        const isFinance = item.type === 'Finance';
        return (
            <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => openItem(item)}
                style={[styles.card, !item.isRead && styles.cardUnread]}
            >
                <View style={[styles.iconWrap, isFinance && styles.iconWrapFinance]}>
                    <Text style={styles.icon}>{isFinance ? '💳' : '📣'}</Text>
                </View>

                <View style={styles.cardBody}>
                    <View style={styles.cardTop}>
                        <Text style={styles.cardTitle} numberOfLines={1}>{item.title}</Text>
                        {!item.isRead ? <View style={styles.dot} /> : null}
                    </View>
                    <Text style={styles.cardMessage}>{item.message}</Text>
                    <Text style={styles.cardType}>
                        {isFinance ? 'Fee reminder' : 'Announcement'}
                    </Text>
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={styles.safe}>
            <StatusBar barStyle="dark-content" backgroundColor={WHITE} />

            {/* HEADER */}
            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityLabel="Go back"
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Text style={styles.backText}>‹</Text>
                </TouchableOpacity>
                <View style={styles.headerCopy}>
                    <Text style={styles.headerTitle}>Notifications</Text>
                    <Text style={styles.headerSubtitle}>
                        {unreadCount > 0 ? `${unreadCount} unread` : 'You are all caught up'}
                    </Text>
                </View>
            </View>

            {/* FILTERS */}
            <View style={styles.filterRow}>
                {FILTERS.map((f) => {
                    const active = filter === f.key;
                    return (
                        <TouchableOpacity
                            key={f.key}
                            onPress={() => setFilter(f.key)}
                            style={[styles.filterChip, active && styles.filterChipActive]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                        >
                            <Text style={[styles.filterText, active && styles.filterTextActive]}>
                                {f.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {/* LIST */}
            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={BLUE} />
                </View>
            ) : (
                <FlatList
                    data={visible}
                    keyExtractor={(item) => String(item.id)}
                    renderItem={renderItem}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => load(true)}
                            colors={[BLUE]}
                        />
                    }
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <Text style={styles.emptyIcon}>{error ? '⚠️' : '🔔'}</Text>
                            <Text style={styles.emptyTitle}>
                                {error
                                    ? 'Something went wrong'
                                    : filter === 'unread'
                                        ? 'No unread notifications'
                                        : 'No notifications yet'}
                            </Text>
                            <Text style={styles.emptyText}>
                                {error || 'Messages from the principal will appear here.'}
                            </Text>
                        </View>
                    }
                />
            )}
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

    filterRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingVertical: 12 },
    filterChip: {
        paddingHorizontal: 18,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: BORDER,
        backgroundColor: WHITE,
    },
    filterChipActive: { borderColor: BLUE, backgroundColor: BLUE_LIGHT },
    filterText: { color: TEXT_MID, fontSize: 13, fontWeight: '700' },
    filterTextActive: { color: BLUE },

    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    list: { paddingHorizontal: 18, paddingBottom: 30, flexGrow: 1 },

    card: {
        flexDirection: 'row',
        backgroundColor: WHITE,
        borderRadius: 14,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: BORDER,
    },
    cardUnread: { borderColor: BLUE, backgroundColor: '#F7FAFF' },
    iconWrap: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: BLUE_LIGHT,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    iconWrapFinance: { backgroundColor: '#FEF3C7' },
    icon: { fontSize: 20 },
    cardBody: { flex: 1 },
    cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    cardTitle: { flex: 1, color: TEXT_DARK, fontSize: 15, fontWeight: '800' },
    dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: RED, marginLeft: 8 },
    cardMessage: { color: TEXT_MID, fontSize: 13, lineHeight: 19, marginTop: 4 },
    cardType: { color: BLUE, fontSize: 11, fontWeight: '700', marginTop: 8 },

    empty: { alignItems: 'center', paddingTop: 80, paddingHorizontal: 30 },
    emptyIcon: { fontSize: 40, marginBottom: 12 },
    emptyTitle: { color: TEXT_DARK, fontSize: 16, fontWeight: '800' },
    emptyText: { color: TEXT_MID, fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
});
