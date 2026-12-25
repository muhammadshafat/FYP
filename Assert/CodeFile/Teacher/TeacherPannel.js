import React, { useCallback, useEffect, useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    StatusBar,
    Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getRecipientNotifications, getTeacherComplaints } from '../../services/api'; // adjust path to your api.js

// ─── Action Cards ───────────────────────────
const ACTIONS = [
    {
        id: 'add',
        icon: '⊕',
        title: 'Add Diary',
        description: 'Create new entry for your subjects',
    },
    {
        id: 'view',
        icon: '📄',
        title: 'View Diary',
        description: 'Review and manage existing entries',
    },
];

export default function TeacherPanelScreen({ navigation, route }) {
    const teacher = route?.params?.teacher;
    const tid = teacher?.tid;

    const [unreadCount, setUnreadCount] = useState(0);
    const [pendingComplaints, setPendingComplaints] = useState(0);

    // ── Unread count & pending complaints: loads on open and on return ──
    const loadUnreadCount = useCallback(async () => {
        if (tid === undefined || tid === null) return;
        try {
            const [notifRes, compRes] = await Promise.all([
                getRecipientNotifications('teacher', String(tid)).catch(() => ({ data: [] })),
                getTeacherComplaints(tid, 'Pending').catch(() => ({ data: [] })),
            ]);
            const list = Array.isArray(notifRes?.data) ? notifRes.data : [];
            setUnreadCount(list.filter((n) => !n.isRead && !n.IsRead).length);
            const compList = Array.isArray(compRes?.data) ? compRes.data : [];
            setPendingComplaints(compList.length);
        } catch (err) {
            console.log('Dashboard count error:', err?.response?.data || err?.message);
        }
    }, [tid]);

    useEffect(() => {
        loadUnreadCount();
        const unsubscribe = navigation.addListener('focus', loadUnreadCount);
        return unsubscribe;
    }, [navigation, loadUnreadCount]);

    // ── Opens the inbox with the teacher object AND the teacher id ──
    const openNotifications = () => {
        navigation.navigate('notificationinbox', {
            role: 'teacher',
            teacher,
            teacherId: tid,
        });
    };

    const openComplaints = () => {
        navigation.navigate('TeacherComplaints', {
            teacher,
            teacherId: tid,
        });
    };

    const handleAction = (id) => {
        if (id === 'add') {
            navigation.navigate('addnewdairy', { teacher });
        } else {
            navigation.replace('teacherdiaryview', { teacher });
        }
    };

    const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);

    return (
        <SafeAreaView style={styles.safeArea}>
            <StatusBar barStyle="dark-content" backgroundColor="#EAF4FD" />

            {/* ── Header ── */}
            <View style={styles.header}>
                <Text style={styles.backText}>Teacher Panel</Text>

                <View style={styles.headerRight}>
                    {/* Notification bell */}
                    <TouchableOpacity
                        accessibilityLabel="Open notifications"
                        style={styles.bellButton}
                        onPress={openNotifications}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.bellIcon}>🔔</Text>
                        {unreadCount > 0 ? (
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>{badgeText}</Text>
                            </View>
                        ) : null}
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() =>
                            navigation.reset({
                                index: 0,
                                routes: [{ name: 'Login' }],
                            })
                        }
                    >
                        <Text style={styles.logoutText}>Logout</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* ── Pink divider ── */}
            <View style={styles.headerDivider} />

            {/* ── Welcome ── */}
            <View style={styles.welcomeSection}>
                <Text style={styles.welcomeTitle}>Welcome {teacher?.tname}</Text>
                <Text style={styles.welcomeSub}>Manage your classroom activities</Text>
            </View>

            {/* ── Action Cards ── */}
            <View style={styles.cardsContainer}>
                {ACTIONS.map((action) => (
                    <TouchableOpacity
                        key={action.id}
                        style={styles.card}
                        onPress={() => handleAction(action.id)}
                    >
                        <View style={styles.cardIconCircle}>
                            <Text style={styles.cardIconText}>{action.icon}</Text>
                        </View>
                        <Text style={styles.cardTitle}>{action.title}</Text>
                        <Text style={styles.cardDesc}>{action.description}</Text>
                    </TouchableOpacity>
                ))}

                {/* ── Notifications card ── */}
                <TouchableOpacity
                    style={styles.notifCard}
                    onPress={openNotifications}
                    activeOpacity={0.8}
                >
                    <View style={styles.notifIconCircle}>
                        <Text style={styles.notifIconText}>🔔</Text>
                    </View>
                    <View style={styles.notifCopy}>
                        <Text style={styles.notifTitle}>Notifications</Text>
                        <Text style={styles.notifDesc}>
                            {unreadCount > 0
                                ? `${unreadCount} unread from the principal`
                                : 'Messages from the principal'}
                        </Text>
                    </View>
                    {unreadCount > 0 ? (
                        <View style={styles.unreadPill}>
                            <Text style={styles.unreadPillText}>{badgeText} new</Text>
                        </View>
                    ) : (
                        <Text style={styles.chevron}>›</Text>
                    )}
                </TouchableOpacity>

                {/* ── Complaints card ── */}
                <TouchableOpacity
                    style={styles.notifCard}
                    onPress={openComplaints}
                    activeOpacity={0.8}
                >
                    <View style={styles.notifIconCircle}>
                        <Text style={styles.notifIconText}>⚠️</Text>
                    </View>
                    <View style={styles.notifCopy}>
                        <Text style={styles.notifTitle}>Parent Complaints</Text>
                        <Text style={styles.notifDesc}>
                            {pendingComplaints > 0
                                ? `${pendingComplaints} pending complaint${pendingComplaints > 1 ? 's' : ''}`
                                : 'Class, subject & behavior reports'}
                        </Text>
                    </View>
                    {pendingComplaints > 0 ? (
                        <View style={styles.unreadPill}>
                            <Text style={styles.unreadPillText}>{pendingComplaints} pending</Text>
                        </View>
                    ) : (
                        <Text style={styles.chevron}>›</Text>
                    )}
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

// ─── Theme ───────────────────────────────────
const BLUE = '#3B82C4';
const LIGHT_BG = '#EAF4FD';
const WHITE = '#FFFFFF';
const DARK_TEXT = '#1C2D3E';
const GREY_TEXT = '#7E9BB5';
const BORDER = '#D5E6F3';
const PINK = '#E91E8C';
const RED = '#DC2626';

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: LIGHT_BG,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 18,
        paddingVertical: 12,
        backgroundColor: WHITE,
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    backText: {
        fontSize: 15,
        fontWeight: '700',
        color: DARK_TEXT,
    },
    logoutText: {
        color: RED,
        fontSize: 14,
        fontWeight: 'bold',
    },

    // Bell
    bellButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#E8F0FE',
        alignItems: 'center',
        justifyContent: 'center',
    },
    bellIcon: { fontSize: 18 },
    badge: {
        position: 'absolute',
        top: -4,
        right: -4,
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        paddingHorizontal: 4,
        backgroundColor: RED,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: WHITE,
    },
    badgeText: { color: WHITE, fontSize: 10, fontWeight: 'bold' },

    headerDivider: {
        height: 3,
        width: 36,
        backgroundColor: PINK,
        borderRadius: 2,
        alignSelf: 'center',
        marginVertical: 6,
    },

    welcomeSection: {
        alignItems: 'center',
        paddingVertical: 20,
    },
    welcomeTitle: {
        fontSize: 22,
        fontWeight: '700',
        color: DARK_TEXT,
    },
    welcomeSub: {
        fontSize: 13,
        color: GREY_TEXT,
        marginTop: 4,
    },

    cardsContainer: {
        flex: 1,
        paddingHorizontal: 22,
        gap: 16,
    },
    card: {
        backgroundColor: WHITE,
        borderRadius: 18,
        borderWidth: 1.5,
        borderColor: BORDER,
        alignItems: 'center',
        paddingVertical: 30,
        paddingHorizontal: 20,
        elevation: 3,
    },
    cardIconCircle: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: '#EAF4FB',
        borderWidth: 2,
        borderColor: BORDER,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    cardIconText: { fontSize: 32, color: BLUE },
    cardTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: DARK_TEXT,
        marginBottom: 6,
    },
    cardDesc: {
        fontSize: 12,
        color: GREY_TEXT,
        textAlign: 'center',
    },

    // Notifications card (compact row)
    notifCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: WHITE,
        borderRadius: 18,
        borderWidth: 1.5,
        borderColor: BORDER,
        paddingVertical: 16,
        paddingHorizontal: 18,
        elevation: 3,
    },
    notifIconCircle: {
        width: 46,
        height: 46,
        borderRadius: 23,
        backgroundColor: '#EAF4FB',
        borderWidth: 2,
        borderColor: BORDER,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 14,
    },
    notifIconText: { fontSize: 20 },
    notifCopy: { flex: 1 },
    notifTitle: { fontSize: 16, fontWeight: '700', color: DARK_TEXT },
    notifDesc: { fontSize: 12, color: GREY_TEXT, marginTop: 3 },
    unreadPill: {
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    unreadPillText: { color: RED, fontSize: 11, fontWeight: 'bold' },
    chevron: { fontSize: 26, color: GREY_TEXT },
});