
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

export default function NotificationInbox({ navigation, route }) {

    const params = route?.params || {};

    // GET ROLE
    const role = String(
        params.role || (params.parent ? 'parent' : 'teacher')
    ).toLowerCase();

    // GET RECIPIENT ID
    const rawId =
        params.recipientId ??
        params.parentId ??
        params.teacherId ??
        params.parent?.pid ??
        params.parent?.Pid ??
        params.parent?.id ??
        params.teacher?.tid ??
        params.teacher?.Tid ??
        params.teacher?.id;

    const recipientId = rawId == null
        ? ''
        : String(rawId).trim();

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');

    // LOAD NOTIFICATIONS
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
            const rows = Array.isArray(body)
                ? body
                : Array.isArray(body?.data)
                    ? body.data
                    : Array.isArray(body?.notifications)
                        ? body.notifications
                        : [];

            setItems(rows);

            // Opening the inbox marks unread notifications as read.
            // Wrapped separately so a mark-read failure never hides loaded notifications.
            try {
                const unreadRows = rows.filter((item) => {
                    const readValue = item?.isRead ?? item?.IsRead ?? false;
                    return !(
                        readValue === true ||
                        readValue === 1 ||
                        String(readValue).trim().toLowerCase() === 'true' ||
                        String(readValue).trim() === '1'
                    );
                });

                if (unreadRows.length > 0 && typeof markNotificationRead === 'function') {
                    const idsToMark = unreadRows
                        .map((item) => item?.notificationId ?? item?.NotificationId)
                        .filter((id) => id !== undefined && id !== null);

                    const markResults = await Promise.allSettled(
                        idsToMark.map((id) => markNotificationRead(id))
                    );

                    const markedIds = new Set();
                    idsToMark.forEach((id, idx) => {
                        if (markResults[idx]?.status === 'fulfilled') {
                            markedIds.add(String(id));
                        }
                    });

                    if (markedIds.size > 0) {
                        setItems((current) =>
                            current.map((item) => {
                                const id = item?.notificationId ?? item?.NotificationId;
                                return markedIds.has(String(id))
                                    ? { ...item, isRead: true, IsRead: true }
                                    : item;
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

    // REFRESH WHEN SCREEN OPENS
    useFocusEffect(
        useCallback(() => {
            loadNotifications();
        }, [loadNotifications])
    );

    // RENDER NOTIFICATION CARD
    const renderItem = ({ item }) => {

        const type =
            item.notificationType ??
            item.NotificationType ??
            'Notification';

        const title =
            item.title ??
            item.Title ??
            'School notification';

        const message =
            item.message ??
            item.Message ??
            '';

        const id =
            item.notificationId ??
            item.NotificationId;

        const isRead =
            item.isRead ??
            item.IsRead ??
            false;

        const itemRecipientId =
            item.recipientId ??
            item.RecipientId ??
            recipientId;

        const isFinance = String(type).toLowerCase() === 'finance';
        const isRecall = Boolean(item.isRecall ?? item.IsRecall) || String(title).startsWith('[RECALL');
        const studentName = item.studentName ?? item.StudentName ?? null;
        const studentPicture = item.studentPicture ?? item.StudentPicture ?? null;
        const classLabel = item.classLabel ?? item.ClassLabel ?? null;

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

    return (
        <SafeAreaView style={styles.safe}>

            <StatusBar
                barStyle="dark-content"
                backgroundColor={BG}
            />

            {/* HEADER */}
            <View style={styles.header}>

                <TouchableOpacity
                    onPress={() => navigation.goBack()}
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

            {/* LOADING */}
            {loading ? (

                <View style={styles.center}>

                    <ActivityIndicator
                        size="large"
                        color={BLUE}
                    />

                    <Text style={styles.helper}>
                        Loading notifications…
                    </Text>

                </View>

            ) : error ? (

                /* ERROR */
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
                        onPress={() => loadNotifications()}
                    >
                        <Text style={styles.retryText}>
                            Try again
                        </Text>
                    </TouchableOpacity>

                </View>

            ) : (

                /* NOTIFICATION LIST */
                <FlatList
                    data={items}
                    keyExtractor={(item, index) =>
                        String(
                            item.notificationId ??
                            item.NotificationId ??
                            `${recipientId}-${index}`
                        )
                    }
                    renderItem={renderItem}
                    contentContainerStyle={
                        items.length
                            ? styles.list
                            : styles.emptyList
                    }
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => loadNotifications(true)}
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

            )}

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
