
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    StatusBar,
    Animated,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Dropdown } from 'react-native-element-dropdown';
import { getParentChildren, getRecipientNotifications } from '../../services/api';
import StudentAvatar from '../StudentAvatar';

// Helper: returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
    for (let i = 0; i < values.length; i++) {
        if (values[i] !== null && values[i] !== undefined) {
            return values[i];
        }
    }
    return fallback;
}

// ======================================================
// MAIN SCREEN
// ======================================================

const ParentDashboard = ({ navigation, route }) => {

    // PARENT DATA
    const parent = route?.params?.parent;
    const pid = parent?.pid;
    const pname = parent?.pname || parent?.name || parent?.parentName || 'User';

    // STATE VARIABLES
    // CHILDREN
    const [children, setChildren] = useState([]);
    const [selectedChild, setSelectedChild] = useState(null);
    const [loadingChildren, setLoadingChildren] = useState(true);

    // NOTIFICATIONS (unread badge)
    const [unreadCount, setUnreadCount] = useState(0);

    // ANIMATION
    // useRef keeps the animated value persistent across re-renders
    const headerAnim = useRef(new Animated.Value(0)).current;
    // useRef keeps the animated value persistent across re-renders
    const cardAnim = useRef(new Animated.Value(0)).current;

    // INITIAL LOAD
    useEffect(() => {
        loadChildren();

        Animated.stagger(120, [
            Animated.spring(headerAnim, { toValue: 1, useNativeDriver: true }),
            Animated.spring(cardAnim, { toValue: 1, useNativeDriver: true }),
        ]).start();
    }, []);

    // Refresh unread count on first load and whenever we come back to this screen
    // Keep useCallback because loadUnreadCount is in the useEffect dependency array below
    const loadUnreadCount = useCallback(async () => {
        if (pid === undefined || pid === null || String(pid).trim() === '') return;
        try {
            const res = await getRecipientNotifications('parent', String(pid).trim());
            const body = res?.data;
            let list = [];
            if (Array.isArray(body)) {
                list = body;
            } else if (Array.isArray(body?.data)) {
                list = body.data;
            }
            const unread = list.filter((n) => {
                const readValue = firstDefined([n?.isRead, n?.IsRead], false);
                return !(
                    readValue === true ||
                    readValue === 1 ||
                    String(readValue).trim().toLowerCase() === 'true' ||
                    String(readValue).trim() === '1'
                );
            }).length;
            setUnreadCount(unread);
        } catch (err) {
            console.log('Unread count error:', err?.response?.data || err?.message);
        }
    }, [pid]);

    useEffect(() => {
        loadUnreadCount();
        const unsubscribe = navigation.addListener('focus', loadUnreadCount);
        return unsubscribe;
    }, [navigation, loadUnreadCount]);

    // GET CHILDREN
    const loadChildren = async () => {
        if (!pid) {
            console.log('Parent ID not found');
            setLoadingChildren(false);
            return;
        }

        try {
            setLoadingChildren(true);
            const res = await getParentChildren(pid);
            const data = res?.data || [];

            const formatted = data.map((item) => ({
                label: `${item.sname} (${item.cname})`,
                value: item.sid,
                data: item,
            }));

            setChildren(formatted);
            if (formatted.length > 0 && !selectedChild) {
                setSelectedChild(formatted[0]);
            }
        } catch (err) {
            console.log('Get Children Error:', err?.response?.data || err?.message);
            Alert.alert('Error', 'Unable to load children.');
        } finally {
            setLoadingChildren(false);
        }
    };

    const handleChildChange = (item) => setSelectedChild(item);

    const checkChild = () => {
        if (!selectedChild) {
            Alert.alert('Select Child', 'Please select a child first.');
            return false;
        }
        return true;
    };

    // NAVIGATION HELPERS
    const openDiary = () => {
        if (!checkChild()) return;
        navigation.navigate('studentdiary', { child: selectedChild.data, parent });
    };

    const openComplaintStatus = () => {
        if (!checkChild()) return;
        navigation.navigate('Viewcomplaint', {
            parent,
            child: selectedChild.data,
        });
    };

    const openNewComplaint = () => {
        if (!checkChild()) return;
        navigation.navigate('entercomplaint', {
            parent,
            child: selectedChild.data,
        });
    };

    const openSelectTutor = () => {
        navigation.navigate('SelectTutor', {
            parent: parent,
            child: selectedChild?.data,
        });
    };

    const openSentRequests = () => {
        navigation.navigate('SelectTutor', {
            parent: parent,
            child: selectedChild?.data,
            initialTab: 'sent',
        });
    };

    // RENDER HELPERS
    const renderChildDropdownItem = (item) => (
        <View style={styles.childDropdownItem}>
            <StudentAvatar
                picture={firstDefined([item?.data?.picture, item?.data?.Picture], undefined)}
                name={item?.data?.sname || item?.label}
                size={34}
            />
            <Text style={styles.childDropdownText}>{item.label}</Text>
        </View>
    );

    // Sends the parent object AND the parent id to the notification screen
    const openNotifications = () => {
        navigation.navigate('notificationinbox', {
            role: 'parent',
            parent,
            parentId: pid,
            recipientId: pid,
        });
    };

    // LOGOUT
    const handleLogout = () => {
        navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    };

    const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);

    // ==================================================
    // UI
    // ==================================================

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="dark-content" backgroundColor="#F2F4F8" />

            {/* HEADER */}
            <Animated.View style={[styles.header, { opacity: headerAnim }]}>
                <View style={styles.headerLeft}>
                    <View style={styles.avatar}>
                        <Text style={{ fontSize: 20 }}>👤</Text>
                    </View>
                    <View>
                        <Text style={styles.headerLabel}>DASHBOARD</Text>
                        <Text style={styles.headerName}>Welcome, {pname}</Text>
                    </View>
                </View>

                <View style={styles.headerRight}>
                    {/* NOTIFICATION BELL */}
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

                    {/* LOGOUT */}
                    <TouchableOpacity
                        style={styles.logoutButton}
                        onPress={handleLogout}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.logoutText}>Logout</Text>
                    </TouchableOpacity>
                </View>
            </Animated.View>

            {/* CHILD DROPDOWN */}
            <View style={styles.dropdownCard}>
                <Text style={styles.dropdownLabel}>Select Child</Text>

                {loadingChildren ? (
                    <ActivityIndicator size="small" color="#2979FF" />
                ) : (
                    <Dropdown
                        style={styles.dropdown}
                        data={children}
                        labelField="label"
                        valueField="value"
                        placeholder="Choose your child"
                        value={selectedChild?.value || null}
                        onChange={handleChildChange}
                        renderItem={renderChildDropdownItem}
                    />
                )}

                {selectedChild?.data ? (
                    <View style={styles.selectedChildPreview}>
                        <StudentAvatar
                            picture={firstDefined([selectedChild.data.picture, selectedChild.data.Picture], undefined)}
                            name={selectedChild.data.sname}
                            size={48}
                        />
                        <View style={styles.selectedChildMeta}>
                            <Text style={styles.selectedChildName}>{selectedChild.data.sname}</Text>
                            <Text style={styles.selectedChildClass}>
                                {[selectedChild.data.cname, selectedChild.data.section].filter(Boolean).join(' - ')}
                            </Text>
                        </View>
                    </View>
                ) : null}
            </View>

            {/* CONTENT */}
            <Animated.View style={[styles.content, { opacity: cardAnim }]}>
                {/* DIARY CARD */}
                <View style={styles.card}>
                    <Text style={styles.cardTitle}>📖 View Diary</Text>
                    <TouchableOpacity style={styles.primaryBtn} onPress={openDiary} activeOpacity={0.7}>
                        <Text style={styles.btnText}>Open Digital Diary</Text>
                    </TouchableOpacity>
                </View>

                {/* COMPLAINT CARD */}
                <View style={styles.card}>
                    <Text style={styles.cardTitle}>⚠ Complaints</Text>
                    <View style={styles.complaintButtons}>
                        <TouchableOpacity style={styles.outlineBtn} onPress={openComplaintStatus} activeOpacity={0.7}>
                            <Text style={styles.outlineText}>View Status</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.primaryBtnSmall} onPress={openNewComplaint} activeOpacity={0.7}>
                            <Text style={styles.btnText}>New Report</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* TUTOR CARD */}
                <View style={styles.card}>
                    <Text style={styles.cardTitle}>🎓 Select Tutor</Text>
                    <TouchableOpacity style={styles.primaryBtn} onPress={openSelectTutor} activeOpacity={0.7}>
                        <Text style={styles.btnText}>Select Tutor</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.outlineBtn, { marginTop: 10, width: '100%', alignItems: 'center' }]}
                        onPress={openSentRequests}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.outlineText}>View Sent Requests</Text>
                    </TouchableOpacity>
                </View>

                {/* NOTIFICATIONS CARD */}
                <View style={styles.card}>
                    <View style={styles.cardTitleRow}>
                        <Text style={styles.cardTitle}>🔔 Notifications</Text>
                        {unreadCount > 0 ? (
                            <View style={styles.unreadPill}>
                                <Text style={styles.unreadPillText}>{badgeText} new</Text>
                            </View>
                        ) : null}
                    </View>
                    <TouchableOpacity style={styles.primaryBtn} onPress={openNotifications} activeOpacity={0.7}>
                        <Text style={styles.btnText}>View Notifications</Text>
                    </TouchableOpacity>
                </View>
            </Animated.View>
        </SafeAreaView>
    );
};

export default ParentDashboard;

// ======================================================
// STYLES
// ======================================================

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F2F4F8' },

    // HEADER
    header: {
        paddingHorizontal: 20,
        paddingVertical: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    avatar: {
        width: 45,
        height: 45,
        borderRadius: 25,
        backgroundColor: '#FDE68A',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    headerLabel: { fontSize: 10, color: '#2979FF', fontWeight: 'bold' },
    headerName: { fontSize: 18, fontWeight: 'bold', color: '#111827' },

    // BELL
    bellButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#E8F0FE',
        justifyContent: 'center',
        alignItems: 'center',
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
        backgroundColor: '#DC2626',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: '#F2F4F8',
    },
    badgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },

    // LOGOUT
    logoutButton: {
        width: 80,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#FEE2E2',
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 3,
    },
    logoutText: { color: '#DC2626', fontSize: 14, fontWeight: 'bold' },

    // DROPDOWN
    dropdownCard: {
        backgroundColor: '#fff',
        marginHorizontal: 16,
        padding: 14,
        borderRadius: 14,
        elevation: 3,
    },
    dropdownLabel: { fontSize: 12, color: '#6B7280', marginBottom: 6, fontWeight: '600' },
    dropdown: {
        height: 45,
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 10,
        paddingHorizontal: 10,
    },

    // CONTENT
    content: { flex: 1, padding: 16, gap: 15 },
    card: { backgroundColor: '#fff', padding: 20, borderRadius: 16, elevation: 3 },
    cardTitle: { fontSize: 16, fontWeight: 'bold', color: '#111827' },
    cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    unreadPill: {
        backgroundColor: '#FEE2E2',
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 12,
    },
    unreadPillText: { color: '#DC2626', fontSize: 11, fontWeight: 'bold' },

    // BUTTONS
    primaryBtn: {
        backgroundColor: '#2979FF',
        padding: 12,
        borderRadius: 25,
        alignItems: 'center',
        marginTop: 10,
    },
    primaryBtnSmall: {
        backgroundColor: '#2979FF',
        paddingVertical: 12,
        paddingHorizontal: 18,
        borderRadius: 25,
        alignItems: 'center',
        marginLeft: 5,
    },
    btnText: { color: '#fff', fontWeight: 'bold' },
    outlineBtn: {
        borderWidth: 1,
        borderColor: '#ccc',
        paddingVertical: 12,
        paddingHorizontal: 18,
        borderRadius: 25,
        flex: 1,
        alignItems: 'center',
        marginRight: 5,
    },
    outlineText: { color: '#374151', fontWeight: '600' },
    complaintButtons: { flexDirection: 'row', marginTop: 10 },
    childDropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    childDropdownText: { fontSize: 14, fontWeight: '600', color: '#111827', flex: 1 },
    selectedChildPreview: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
        gap: 12,
    },
    selectedChildMeta: { flex: 1 },
    selectedChildName: { fontSize: 15, fontWeight: '700', color: '#111827' },
    selectedChildClass: { fontSize: 12, color: '#2979FF', fontWeight: '600', marginTop: 2 },
});
