
import React, { useCallback, useState } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
import { getRecipientNotifications, markNotificationRead } from '../services/api';
import StudentAvatar from './StudentAvatar';

const BLUE = '#2979FF';
const BG = '#F4F7FB';
const TEXT = '#172033';
const MUTED = '#687386';
const BORDER = '#E2E8F0';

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

const getNotificationRows = (body) => {
    if (Array.isArray(body)) {
        return body;
    }
    if (Array.isArray(body?.data)) {
        return body.data;
    }
    if (Array.isArray(body?.notifications)) {
        return body.notifications;
    }
    return [];
};

const isNotificationRead = (item) => {
    const readValue = firstDefined([item?.isRead, item?.IsRead], false);
    if (readValue === true || readValue === 1) {
        return true;
    }
    const text = String(readValue).trim().toLowerCase();
    return text === 'true' || text === '1';
};

export default function NotificationInbox({ navigation, route }) {

    const params = route?.params || {};

    // Account role and recipient ID
    const role = String(
        params.role || (params.parent ? 'parent' : 'teacher')
    ).toLowerCase();

    const rawId = firstDefined([
        params.recipientId,
        params.parentId,
        params.teacherId,
        params.parent?.pid,
        params.parent?.Pid,
        params.parent?.id,
        params.teacher?.tid,
        params.teacher?.Tid,
        params.teacher?.id,
    ], undefined);

    const recipientId = rawId == null
        ? ''
        : String(rawId).trim();

    // State variables
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');

    // Load notifications from backend
    // Kept in useCallback because it is used in useFocusEffect below.
    const loadNotifications = useCallback(async (isRefresh = false) => {

        if (!recipientId) {
            setItems([]);
            setError(`Could not find the ${role} ID for this account.`);
            setLoading(false);
            setRefreshing(false);
            return;
        }

        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }

        setError('');

        try {
            // Backend expects ROLE FIRST, ID SECOND
            const response = await getRecipientNotifications(role, recipientId);

            const body = response?.data;
            const rows = getNotificationRows(body);

            setItems(rows);

            // Opening the inbox marks unread notifications as read.
            // Wrapped separately so a mark-read failure never hides loaded notifications.
            try {
                const idsToMark = [];
                for (let i = 0; i < rows.length; i++) {
                    const row = rows[i];
                    if (!isNotificationRead(row)) {
                        const notificationId = firstDefined(
                            [row?.notificationId, row?.NotificationId],
                            undefined
                        );
                        if (notificationId !== undefined && notificationId !== null) {
                            idsToMark.push(notificationId);
                        }
                    }
                }

                if (idsToMark.length > 0 && typeof markNotificationRead === 'function') {
                    const markResults = await Promise.allSettled(
                        idsToMark.map((id) => markNotificationRead(id))
                    );

                    const markedIds = [];
                    for (let i = 0; i < idsToMark.length; i++) {
                        if (markResults[i]?.status === 'fulfilled') {
                            const key = String(idsToMark[i]);
                            if (!markedIds.includes(key)) {
                                markedIds.push(key);
                            }
                        }
                    }

                    if (markedIds.length > 0) {
                        setItems((current) =>
                            current.map((item) => {
                                const id = firstDefined(
                                    [item?.notificationId, item?.NotificationId],
                                    undefined
                                );
                                if (markedIds.includes(String(id))) {
                                    return { ...item, isRead: true, IsRead: true };
                                }
                                return item;
                            })
                        );
                    }
                }
            } catch (markError) {
                console.log('Mark notification read error:', markError?.message);
            }

        } catch (requestError) {

            console.log(
                'Notification Error:',
                requestError?.response?.data || requestError?.message
            );

            setItems([]);

            setError(
                requestError?.response?.data?.message ||
                requestError?.response?.data?.title ||
                requestError?.message ||
                'Could not load notifications. Pull down to try again.'
            );

        } finally {
            setLoading(false);
            setRefreshing(false);
        }

    }, [recipientId, role]);

    // Refresh when screen opens
    // Kept in useCallback because useFocusEffect requires a memoized callback.
    useFocusEffect(
        useCallback(() => {
            loadNotifications();
        }, [loadNotifications])
    );

    // Button handlers
    const handleGoBack = () => {
        navigation.goBack();
    };

    const handleRetry = () => {
        loadNotifications();
    };

    const handleRefresh = () => {
        loadNotifications(true);
    };

    const getItemKey = (item, index) => {
        return String(
            firstDefined(
                [item.notificationId, item.NotificationId],
                `${recipientId}-${index}`
            )
        );
    };

    // Render notification card
    const renderItem = ({ item }) => {

        const type = firstDefined(
            [item.notificationType, item.NotificationType],
            'Notification'
        );

        const title = firstDefined(
            [item.title, item.Title],
            'School notification'
        );

        const message = firstDefined(
            [item.message, item.Message],
            ''
        );

        const id = firstDefined(
            [item.notificationId, item.NotificationId],
            undefined
        );

        const isRead = firstDefined(
            [item.isRead, item.IsRead],
            false
        );

        const itemRecipientId = firstDefined(
            [item.recipientId, item.RecipientId],
            recipientId
        );

        const isFinance = String(type).toLowerCase() === 'finance';
        const isRecall = Boolean(firstDefined([item.isRecall, item.IsRecall], false)) || String(title).startsWith('[RECALL');
        const studentName = firstDefined([item.studentName, item.StudentName], null);
        const studentPicture = firstDefined([item.studentPicture, item.StudentPicture], null);
        const classLabel = firstDefined([item.classLabel, item.ClassLabel], null);

        return (
            <View style={[styles.card, isRecall && styles.recallCard]}>
                {isRecall ? (
                    <View style={styles.recallBanner}>
                        <Text style={styles.recallBannerText}>🔔 RECALL REMINDER FROM PRINCIPAL</Text>
                    </View>
                ) : null}

                <View style={styles.cardTop}>

                    <View style={[
                        styles.iconCircle,
                        isFinance && styles.financeIcon
                    ]}>
                        <Text style={styles.icon}>
                            {isFinance ? '💳' : '📣'}
                        </Text>
                    </View>

                    <View style={styles.cardHeading}>

                        <Text style={styles.type}>
                            {type}
                        </Text>

                        <Text style={styles.from}>
                            From your school principal
                        </Text>

                    </View>

                    <View style={[
                        styles.statusPill,
                        isRead ? styles.readPill : styles.unreadPill
                    ]}>
                        <Text style={[
                            styles.statusText,
                            isRead && styles.readText
                        ]}>
                            {isRead ? 'Read' : 'New'}
                        </Text>
                    </View>

                </View>

                <View style={styles.divider} />

                {studentName ? (
                    <View style={styles.studentTagRow}>
                        <StudentAvatar picture={studentPicture} name={studentName} size={30} />
                        <Text style={styles.studentTagText}>
                            For Student: {studentName}{classLabel ? ` (${classLabel})` : ''}
                        </Text>
                    </View>
                ) : null}

                {/* NOTIFICATION TITLE */}
                <Text style={styles.notificationTitle}>
                    {title}
                </Text>

                {/* NOTIFICATION MESSAGE */}
                <Text style={styles.message}>
                    {message || 'No message available.'}
                </Text>

                <View style={styles.divider} />

                {/* RECIPIENT INFORMATION */}
                <Text style={styles.rowLabel}>
                    Recipient ID
                </Text>

                <Text selectable style={styles.recipientId}>
                    {String(itemRecipientId)}
                </Text>

                {id != null && (
                    <Text style={styles.notificationId}>
                        Notification #{id}
                    </Text>
                )}

            </View>
        );
    };

    // Render screen body based on loading/error state
    const renderContent = () => {
        if (loading) {
            return (
                <View style={styles.center}>

                    <ActivityIndicator
                        size="large"
                        color={BLUE}
                    />

                    <Text style={styles.helper}>
                        Loading notifications…
                    </Text>

                </View>
            );
        }

        if (error) {
            return (
                <View style={styles.center}>

                    <Text style={styles.emptyIcon}>
                        ⚠️
                    </Text>

                    <Text style={styles.emptyTitle}>
                        Couldn’t load notifications
                    </Text>

                    <Text style={styles.helper}>
                        {error}
                    </Text>

                    <TouchableOpacity
                        style={styles.retryButton}
                        onPress={handleRetry}
                    >
                        <Text style={styles.retryText}>
                            Try again
                        </Text>
                    </TouchableOpacity>

                </View>
            );
        }

        return (
            <FlatList
                data={items}
                keyExtractor={getItemKey}
                renderItem={renderItem}
                contentContainerStyle={
                    items.length
                        ? styles.list
                        : styles.emptyList
                }
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={handleRefresh}
                        tintColor={BLUE}
                    />
                }
                ListEmptyComponent={

                    <View style={styles.center}>

                        <Text style={styles.emptyIcon}>
                            📭
                        </Text>

                        <Text style={styles.emptyTitle}>
                            No notifications yet
                        </Text>

                        <Text style={styles.helper}>
                            Principal notifications for this account
                            will appear here.
                        </Text>

                    </View>
                }
            />
        );
    };

    return (
        <SafeAreaView style={styles.safe}>

            <StatusBar
                barStyle="dark-content"
                backgroundColor={BG}
            />

            {/* HEADER */}
            <View style={styles.header}>

                <TouchableOpacity
                    onPress={handleGoBack}
                    style={styles.backButton}
                    accessibilityLabel="Go back"
                >
                    <Text style={styles.backText}>‹</Text>
                </TouchableOpacity>

                <View style={styles.headerCopy}>

                    <Text style={styles.title}>
                        Notifications
                    </Text>

                    <Text style={styles.subtitle}>
                        {role} inbox
                    </Text>

                </View>

                <View style={styles.headerIcon}>
                    <Text>🔔</Text>
                </View>

            </View>

            {/* CONTENT */}
            {renderContent()}

        </SafeAreaView>
    );
}

const styles = StyleSheet.create({

    safe: {
        flex: 1,
        backgroundColor: BG
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 18,
        paddingVertical: 14,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: BORDER
    },

    backButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: BG,
        marginRight: 12
    },

    backText: {
        color: TEXT,
        fontSize: 30,
        lineHeight: 34
    },

    headerCopy: {
        flex: 1
    },

    title: {
        color: TEXT,
        fontSize: 20,
        fontWeight: '800'
    },

    subtitle: {
        color: MUTED,
        fontSize: 12,
        marginTop: 3,
        textTransform: 'capitalize'
    },

    headerIcon: {
        width: 38,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 19,
        backgroundColor: '#EAF1FF'
    },

    list: {
        padding: 16,
        paddingBottom: 28
    },

    emptyList: {
        flexGrow: 1,
        padding: 24
    },

    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 28
    },

    helper: {
        color: MUTED,
        textAlign: 'center',
        lineHeight: 20,
        marginTop: 8
    },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: BORDER,
        elevation: 2
    },

    recallCard: {
        borderColor: '#F59E0B',
        borderWidth: 1.5,
        backgroundColor: '#FFFDF7'
    },

    recallBanner: {
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
        marginBottom: 10
    },

    recallBannerText: {
        color: '#B45309',
        fontSize: 11,
        fontWeight: '800'
    },

    studentTagRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
        marginBottom: 10
    },

    studentTagText: {
        color: '#1E40AF',
        fontSize: 12.5,
        fontWeight: '700',
        flex: 1
    },

    cardTop: {
        flexDirection: 'row',
        alignItems: 'center'
    },

    iconCircle: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#EEF4FF',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12
    },

    financeIcon: {
        backgroundColor: '#FFF5DB'
    },

    icon: {
        fontSize: 20
    },

    cardHeading: {
        flex: 1
    },

    type: {
        color: TEXT,
        fontSize: 15,
        fontWeight: '800'
    },

    from: {
        color: MUTED,
        fontSize: 12,
        marginTop: 4
    },

    statusPill: {
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 12
    },

    unreadPill: {
        backgroundColor: '#EAF1FF'
    },

    readPill: {
        backgroundColor: '#F1F3F5'
    },

    statusText: {
        color: BLUE,
        fontSize: 11,
        fontWeight: '700'
    },

    readText: {
        color: MUTED
    },

    divider: {
        height: 1,
        backgroundColor: BORDER,
        marginVertical: 14
    },

    notificationTitle: {
        color: TEXT,
        fontSize: 17,
        fontWeight: '800',
        marginBottom: 8
    },

    message: {
        color: '#465166',
        fontSize: 14,
        lineHeight: 22
    },

    rowLabel: {
        color: MUTED,
        fontSize: 11,
        textTransform: 'uppercase',
        letterSpacing: 0.5
    },

    recipientId: {
        color: TEXT,
        fontSize: 14,
        fontWeight: '700',
        marginTop: 4
    },

    notificationId: {
        color: MUTED,
        fontSize: 11,
        marginTop: 9
    },

    emptyIcon: {
        fontSize: 40,
        marginBottom: 10
    },

    emptyTitle: {
        color: TEXT,
        fontSize: 17,
        fontWeight: '800',
        textAlign: 'center'
    },

    retryButton: {
        marginTop: 16,
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: BLUE
    },

    retryText: {
        color: '#FFFFFF',
        fontWeight: '700'
    }

});
