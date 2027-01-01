import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// ─── Constants ────────────────────────────────────────────────────────────────
const BLUE = '#2979FF';
const BLUE_LIGHT = '#E8F0FE';
const GRAY_BG = '#F2F4F7';
const GRAY_BORDER = '#E0E4EA';
const TEXT_DARK = '#1A2233';
const TEXT_MID = '#5A6478';
const TEXT_LIGHT = '#9AA3B2';
const WHITE = '#FFFFFF';

// ─── Helpers ──────────────────────────────────────────────────────────────────
// Returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
    for (let i = 0; i < values.length; i += 1) {
        if (values[i] !== null && values[i] !== undefined) {
            return values[i];
        }
    }
    return fallback;
}

// ─── Today's Date ─────────────────────────────────────────────────────────────
function getFormattedDate() {
    const now = new Date();
    return now.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
    });
}

// ─── Principal helper ─────────────────────────────────────────────────────────
// Login can pass the principal under several names, or as the params themselves.
function getPrincipalFromParams(params) {
    const p = firstDefined([params], {});
    const nested = firstDefined(
        [p.principal, p.principalData, p.user, p.loggedInUser],
        null
    );

    if (nested && typeof nested === 'object') {
        return nested;
    }

    // Login passed the principal object directly as params, e.g. { pid, pname, email }
    const directId = firstDefined([p.pid, p.Pid, p.principalId, p.id], undefined);
    if (directId) {
        return p;
    }

    return {};
}

// ─── Management Grid Items ────────────────────────────────────────────────────
const MANAGEMENT_ITEMS = [
    { id: 'create_teacher', label: 'Manage Teachers', icon: '👤', route: 'CreateTeacher' },
    { id: 'create_Class', label: 'Classes & Sections', icon: '🏫', route: 'AddNewClass' },
    { id: 'manage_classes', label: 'Class Teachers', icon: '🗂️', route: 'ManageClasses' },
    { id: 'assign_teachers', label: 'Assign Teachers', icon: '📋', route: 'AssignTeacher' },
    { id: 'complaints', label: 'Complaints', icon: '💬', route: 'viewcomplaint' },
    { id: 'create_student', label: 'Manage Students', icon: '🎓', route: 'AddNewStudent' },
    { id: 'create_Parent', label: 'Manage Parents', icon: '👪', route: 'AddNewParent' },
    { id: 'create_Tutor', label: 'Manage Tutors', icon: '🧑‍🏫', route: 'AddNewTutor' },
    { id: 'tutor_requests', label: 'Tutor Requests', icon: '📩', route: 'TutorRequest' },
    { id: 'tutor_Pool', label: 'Tutor Pool', icon: '✅', route: 'TutorPool' },
    { id: 'notifications', label: 'Send Notifications', icon: '🔔', route: 'PrincipalNotifications' },
];

// ─── Management Card ──────────────────────────────────────────────────────────
function ManagementCard({ item, onPress }) {
    function handlePress() {
        onPress(item);
    }

    return (
        <TouchableOpacity
            style={card.wrapper}
            onPress={handlePress}
            activeOpacity={0.82}
        >
            <View style={card.iconBox}>
                <Text style={card.icon}>{item.icon}</Text>
            </View>
            <Text style={card.label}>{item.label}</Text>
        </TouchableOpacity>
    );
}

const card = StyleSheet.create({
    wrapper: {
        width: '47%',
        backgroundColor: WHITE,
        borderRadius: 16,
        paddingVertical: 22,
        paddingHorizontal: 14,
        alignItems: 'center',
        marginBottom: 14,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.07,
        shadowRadius: 6,
        elevation: 3,
    },
    iconBox: {
        width: 52,
        height: 52,
        borderRadius: 14,
        backgroundColor: BLUE_LIGHT,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    icon: { fontSize: 22 },
    label: {
        fontSize: 13,
        fontWeight: '700',
        color: TEXT_DARK,
        textAlign: 'center',
        letterSpacing: 0.1,
    },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────
const PrincipalDashboardScreen = ({ navigation, route }) => {
    // Principal object coming from Login (contains pid, name, email ...)
    const principal = getPrincipalFromParams(route?.params);

    const principalName = firstDefined(
        [principal.pname, principal.Pname, principal.name, principal.Name],
        ''
    );

    // ─── Button handlers ──────────────────────────────────────────────────────
    function handleCardPress(item) {
        // Every management screen receives the principal
        navigation.navigate(item.route, { principal });
    }

    function handleLogout() {
        navigation.reset({
            index: 0,
            routes: [{ name: 'Login' }],
        });
    }

    // Group items into rows of 2 (last row centred when it has a single card)
    const rows = [];
    for (let i = 0; i < MANAGEMENT_ITEMS.length; i += 2) {
        rows.push(MANAGEMENT_ITEMS.slice(i, i + 2));
    }

    const avatarLetter = (principalName || 'P').trim().charAt(0).toUpperCase();

    return (
        <SafeAreaView style={s.safe}>
            <StatusBar barStyle="dark-content" backgroundColor={WHITE} />

            {/* ── Top App Bar ── */}
            <View style={s.appBar}>
                <View style={s.appBarLeft}>
                    <View style={s.avatar}>
                        <Text style={s.avatarText}>{avatarLetter}</Text>
                    </View>
                    <Text style={s.appBarTitle}>Principal Dashboard</Text>
                </View>

                <TouchableOpacity onPress={handleLogout} activeOpacity={0.7}>
                    <Text style={s.logoutText}>Logout</Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={s.scroll}
                contentContainerStyle={s.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* ── Welcome Banner ── */}
                <View style={s.banner}>
                    <View style={s.bannerLeft}>
                        <Text style={s.bannerTitle} numberOfLines={1}>
                            Welcome, {principalName || 'Principal'}
                        </Text>
                        <View style={s.bannerDateRow}>
                            <Text style={s.bannerDateIcon}>📅</Text>
                            <Text style={s.bannerDate}>{getFormattedDate()}</Text>
                        </View>
                    </View>
                    <View style={s.bannerIllustration}>
                        <Text style={s.bannerIllustrationIcon}>🏫</Text>
                    </View>
                </View>

                {/* ── Quick Actions strip ── */}
                <View style={s.quickActionsRow}>
                    <Text style={s.quickActionsLabel}>Section - Quick Actions</Text>
                    <Text style={s.quickActionsEllipsis}>…</Text>
                </View>

                {/* ── Management Section ── */}
                <Text style={s.sectionTitle}>Management</Text>

                <View style={s.grid}>
                    {rows.map((row, rowIdx) => (
                        <View
                            key={rowIdx}
                            style={[
                                s.gridRow,
                                row.length === 1 && s.gridRowCentered,
                            ]}
                        >
                            {row.map((item) => (
                                <ManagementCard
                                    key={item.id}
                                    item={item}
                                    onPress={handleCardPress}
                                />
                            ))}
                        </View>
                    ))}
                </View>

                <View style={{ height: 16 }} />
            </ScrollView>
        </SafeAreaView>
    );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: GRAY_BG,
    },

    // App Bar
    appBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: WHITE,
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: GRAY_BORDER,
    },
    appBarLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    avatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: BLUE,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        color: WHITE,
        fontWeight: '800',
        fontSize: 16,
    },
    appBarTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: TEXT_DARK,
        letterSpacing: 0.1,
    },
    logoutText: {
        color: '#DC2626',
        fontSize: 14,
        fontWeight: 'bold',
    },

    // Scroll
    scroll: { flex: 1 },
    scrollContent: { paddingHorizontal: 18, paddingTop: 18 },

    // Welcome Banner
    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: BLUE,
        borderRadius: 18,
        paddingHorizontal: 20,
        paddingVertical: 20,
        marginBottom: 6,
        shadowColor: BLUE,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.35,
        shadowRadius: 14,
        elevation: 6,
    },
    bannerLeft: { flex: 1, paddingRight: 10 },
    bannerTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: WHITE,
        marginBottom: 6,
        letterSpacing: 0.2,
    },
    bannerDateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    bannerDateIcon: { fontSize: 13 },
    bannerDate: {
        fontSize: 12,
        color: 'rgba(255,255,255,0.8)',
        fontWeight: '500',
    },
    bannerIllustration: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    bannerIllustrationIcon: { fontSize: 30 },

    // Quick Actions
    quickActionsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 18,
        marginBottom: 18,
    },
    quickActionsLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: TEXT_MID,
        letterSpacing: 0.1,
    },
    quickActionsEllipsis: {
        fontSize: 18,
        color: TEXT_LIGHT,
        fontWeight: '700',
    },

    // Section Title
    sectionTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: TEXT_DARK,
        letterSpacing: 0.2,
        marginBottom: 14,
    },

    // Grid
    grid: { width: '100%' },
    gridRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    gridRowCentered: {
        justifyContent: 'center',
    },
});

export default PrincipalDashboardScreen;