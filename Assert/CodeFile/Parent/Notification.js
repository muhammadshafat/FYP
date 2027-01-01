
import React, { useCallback, useEffect, useState } from 'react';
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

// Helper: returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
    for (let i = 0; i < values.length; i++) {
        if (values[i] !== null && values[i] !== undefined) {
            return values[i];
        }
    }
    return fallback;
}

// Helper: works for both parent and teacher dashboards
const resolveRecipient = (params) => {
    const role = String(params?.role || 'parent').toLowerCase();

    if (role === 'teacher') {
        const teacher = firstDefined([params?.teacher], {});
        const id = firstDefined([params?.teacherId, teacher.tid, teacher.Tid], undefined);
        let idText = null;
        if (id !== null && id !== undefined) {
            idText = String(id);
        }
        return { apiRole: 'Teacher', id: idText };
    }

    const parent = firstDefined([params?.parent], {});
    const id = firstDefined([params?.parentId, parent.pid, parent.Pid], undefined);
    let idText = null;
    if (id !== null && id !== undefined) {
        idText = String(id);
    }
    return { apiRole: 'Parent', id: idText };
};

// Helper: accepts camelCase or PascalCase from the API
const normalize = (n) => ({
    id: firstDefined([n.notificationId, n.NotificationId], undefined),
    type: firstDefined([n.notificationType, n.NotificationType], 'Announcement'),
    title: firstDefined([n.title, n.Title], ''),
    message: firstDefined([n.message, n.Message], ''),
    isRead: Boolean(firstDefined([n.isRead, n.IsRead], false)),
});

export default function NotificationInboxScreen({ navigation, route }) {
    // Route parameters
    const recipient = resolveRecipient(route?.params);
    const apiRole = recipient.apiRole;
    const recipientId = recipient.id;

    // State variables
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('all');

    // Load data from backend
    // Keep useCallback because load is in the useEffect dependency array below
    const load = useCallback(async (isRefresh = false) => {
        if (!recipientId) {
            setError('Account id not found. Please log in again.');
            setLoading(false);
            return;
        }

        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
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

    // Filter notifications
    const unreadCount = items.filter((n) => !n.isRead).length;
    let visible = items;
    if (filter === 'unread') {
        visible = items.filter((n) => !n.isRead);
    }

    // Button handlers
    const handleGoBack = () => {
        navigation.goBack();
    };

    const handleRefresh = () => {
        load(true);
    };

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

    // Empty state text
    let emptyTitle = 'No notifications yet';
    if (error) {
        emptyTitle = 'Something went wrong';
    } else if (filter === 'unread') {
        emptyTitle = 'No unread notifications';
    }

    const renderEmpty = () => (
        <View style={styles.empty}>
            <Text style={styles.emptyIcon}>{error ? '⚠️' : '🔔'}</Text>
            <Text style={styles.emptyTitle}>{emptyTitle}</Text>
            <Text style={styles.emptyText}>
                {error || 'Messages from the principal will appear here.'}
            </Text>
        </View>
    );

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
                    onPress={handleGoBack}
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
                            onRefresh={handleRefresh}
                            colors={[BLUE]}
                        />
                    }
                    ListEmptyComponent={renderEmpty}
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
