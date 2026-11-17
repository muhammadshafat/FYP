import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    FlatList,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, RADIUS, SHADOW } from './theme';
import { getStudentDiary } from '../../services/api';

export default function StudentDiaryScreen({ navigation, route }) {

    // ==========================================
    // STUDENT
    // ==========================================

    const child = route?.params?.child;
    const sid = child?.sid;

    // ==========================================
    // STATE
    // ==========================================

    // API category:
    // Homework
    // Note
    const [activeTab, setActiveTab] = useState('Homework');

    const [loading, setLoading] = useState(false);

    // Current API result
    const [diaryData, setDiaryData] = useState([]);

    // ==========================================
    // GET STUDENT DIARY
    // ==========================================

    const fetchDiary = async (category) => {

        if (!sid) {
            console.log('Student ID not found');
            setDiaryData([]);
            return;
        }

        try {

            setLoading(true);

            console.log(
                'getStudentDiary:',
                'sid =',
                sid,
                'category =',
                category
            );

            // ==================================
            // API CALL
            // ==================================

            const res = await getStudentDiary(
                sid,
                category
            );

            const data = res?.data || [];

            console.log(
                'Student Diary Response:',
                data
            );

            setDiaryData(data);

        } catch (error) {

            console.log(
                'Student Diary Error:',
                error?.response?.data || error?.message
            );

            setDiaryData([]);

            Alert.alert(
                'Error',
                'Unable to load student diary.'
            );

        } finally {

            setLoading(false);

        }
    };

    // ==========================================
    // LOAD DATA WHEN TAB CHANGES
    // ==========================================

    useEffect(() => {

        fetchDiary(activeTab);

    }, [activeTab, sid]);

    // ==========================================
    // CHANGE TAB
    // ==========================================

    const handleTabChange = (category) => {

        console.log(
            'Changing diary category:',
            category
        );

        // This will cause useEffect to call:
        //
        // getStudentDiary(sid, 'Homework')
        //
        // OR
        //
        // getStudentDiary(sid, 'Note')

        setActiveTab(category);
    };

    // ==========================================
    // OPEN NOTE COMMENTS
    // ==========================================

    const openNote = (item) => {

        console.log(
            'Opening diary note:',
            item
        );

        navigation.navigate('DiaryComment', {

            // Student ID
            sid: sid,

            // Important:
            // unique diary/note ID
            did: item.did,

            // Complete note
            note: item,

        });
    };

    // ==========================================
    // RENDER ITEM
    // ==========================================

    const renderItem = ({ item }) => {

        // ======================================
        // HOMEWORK
        // ======================================

        if (activeTab === 'Homework') {

            return (
                <View style={styles.hwCard}>

                    {/* SUBJECT */}
                    <Text style={styles.subjectName}>
                        {item.sname || 'Subject'}
                    </Text>

                    {/* HOMEWORK */}
                    <Text style={styles.description}>
                        {item.description || ''}
                    </Text>

                </View>
            );
        }

        // ======================================
        // NOTE
        // ======================================

        return (
            <TouchableOpacity
                activeOpacity={0.75}
                style={styles.noteCard}
                onPress={() => openNote(item)}
            >

                {/* NOTE HEADER */}
                <View style={styles.noteHeader}>

                    {/* SUBJECT */}
                    <Text style={styles.noteSubject}>
                        {item.sname || 'Subject'}
                    </Text>

                    {/* NEW REPLY */}
                    {item.hasReply === true &&
                        item.replyRead === false && (

                            <View
                                style={
                                    styles.notificationBadge
                                }
                            >
                                <Text
                                    style={
                                        styles.notificationText
                                    }
                                >
                                    NEW
                                </Text>
                            </View>

                        )}

                </View>

                {/* NOTE DESCRIPTION */}
                <Text style={styles.noteDescription}>
                    {item.description || ''}
                </Text>

                {/* TEACHER */}
                <View style={styles.teacherRow}>

                    <Text style={styles.teacherLabel}>
                        TEACHER:
                    </Text>

                    <Text style={styles.teacherName}>
                        {item.tname || 'Unknown'}
                    </Text>

                </View>

                {/* COMMENT LINK */}
                <View style={styles.commentRow}>

                    <Text style={styles.commentLink}>
                        View / Comment
                    </Text>

                    <Text style={styles.commentArrow}>
                        →
                    </Text>

                </View>

            </TouchableOpacity>
        );
    };

    // ==========================================
    // EMPTY STATE
    // ==========================================

    const renderEmpty = () => {

        if (loading) {
            return null;
        }

        return (
            <View style={styles.emptyContainer}>

                <Text style={styles.emptyIcon}>
                    📝
                </Text>

                <Text style={styles.emptyTitle}>
                    No {activeTab}
                </Text>

                <Text style={styles.emptyText}>
                    No {activeTab.toLowerCase()} records
                    available for this student.
                </Text>

            </View>
        );
    };

    // ==========================================
    // SCREEN
    // ==========================================

    return (
        <SafeAreaView style={styles.safe}>

            {/* ==================================
                HEADER
            ================================== */}

            <View style={styles.header}>

                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                >
                    <Text style={styles.backArrow}>
                        ←
                    </Text>
                </TouchableOpacity>

                <Text style={styles.headerTitle}>
                    {child?.sname ? `${child.sname}'s Diary` : 'Student Diary'}
                </Text>

                <View style={styles.headerRight} />

            </View>

            {/* ==================================
                TABS
            ================================== */}

            <View style={styles.tabRow}>

                {/* HOMEWORK */}

                <TouchableOpacity
                    activeOpacity={0.7}
                    style={[
                        styles.tabButton,

                        activeTab === 'Homework' &&
                            styles.activeTabButton,
                    ]}
                    onPress={() =>
                        handleTabChange('Homework')
                    }
                >

                    <Text
                        style={[
                            styles.tabText,

                            activeTab === 'Homework' &&
                                styles.activeTabText,
                        ]}
                    >
                        Homework
                    </Text>

                </TouchableOpacity>


                {/* NOTE */}

                <TouchableOpacity
                    activeOpacity={0.7}
                    style={[
                        styles.tabButton,

                        activeTab === 'Note' &&
                            styles.activeTabButton,
                    ]}
                    onPress={() =>
                        handleTabChange('Note')
                    }
                >

                    <Text
                        style={[
                            styles.tabText,

                            activeTab === 'Note' &&
                                styles.activeTabText,
                        ]}
                    >
                        Note
                    </Text>

                </TouchableOpacity>

            </View>

            {/* ==================================
                LOADING
            ================================== */}

            {loading ? (

                <View style={styles.loadingContainer}>

                    <ActivityIndicator
                        size="large"
                        color={COLORS.blue}
                    />

                </View>

            ) : (

                /* ==================================
                   DIARY LIST
                ================================== */

                <FlatList
                    data={diaryData}

                    keyExtractor={(item, index) => {

                        if (item.did) {
                            return String(item.did);
                        }

                        return String(index);
                    }}

                    renderItem={renderItem}

                    ListEmptyComponent={renderEmpty}

                    contentContainerStyle={[
                        styles.listContent,

                        diaryData.length === 0 &&
                            styles.emptyList,
                    ]}

                    ItemSeparatorComponent={() => (
                        <View
                            style={{
                                height: 12,
                            }}
                        />
                    )}

                    showsVerticalScrollIndicator={false}

                    refreshing={loading}

                    onRefresh={() =>
                        fetchDiary(activeTab)
                    }
                />

            )}

        </SafeAreaView>
    );
}


// ==================================================
// STYLES
// ==================================================

const styles = StyleSheet.create({

    // ==============================================
    // SCREEN
    // ==============================================

    safe: {
        flex: 1,
        backgroundColor: COLORS.white,
    },

    // ==============================================
    // HEADER
    // ==============================================

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',

        paddingHorizontal: 16,
        paddingVertical: 12,

        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },

    backButton: {
        width: 40,
        padding: 4,
    },

    backArrow: {
        fontSize: 24,
        color: COLORS.textPrimary,
    },

    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: COLORS.textPrimary,
    },

    headerRight: {
        width: 40,
    },

    // ==============================================
    // TABS
    // ==============================================

    tabRow: {
        flexDirection: 'row',

        paddingHorizontal: 16,
        paddingVertical: 12,

        gap: 10,
    },

    tabButton: {
        flex: 1,

        borderWidth: 1.5,
        borderColor: COLORS.border,

        borderRadius: RADIUS.full,

        paddingVertical: 10,

        alignItems: 'center',
    },

    activeTabButton: {
        backgroundColor: COLORS.blue,
        borderColor: COLORS.blue,
    },

    tabText: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.textSecondary,
    },

    activeTabText: {
        color: COLORS.white,
    },

    // ==============================================
    // LIST
    // ==============================================

    listContent: {
        padding: 16,
        paddingBottom: 30,
    },

    emptyList: {
        flexGrow: 1,
    },

    // ==============================================
    // HOMEWORK CARD
    // ==============================================

    hwCard: {
        backgroundColor: COLORS.white,

        borderRadius: RADIUS.lg,

        padding: 14,

        ...SHADOW.sm,

        borderWidth: 1,
        borderColor: COLORS.divider,
    },

    subjectName: {
        fontSize: 15,
        fontWeight: '700',

        color: COLORS.textPrimary,

        marginBottom: 6,
    },

    description: {
        fontSize: 13,

        color: COLORS.textSecondary,

        lineHeight: 20,
    },

    // ==============================================
    // NOTE CARD
    // ==============================================

    noteCard: {
        backgroundColor: COLORS.white,

        borderRadius: RADIUS.lg,

        padding: 16,

        ...SHADOW.sm,

        borderWidth: 1,
        borderColor: COLORS.divider,
    },

    noteHeader: {
        flexDirection: 'row',

        alignItems: 'center',

        justifyContent: 'space-between',

        marginBottom: 8,
    },

    noteSubject: {
        flex: 1,

        fontSize: 16,

        fontWeight: '700',

        color: COLORS.textPrimary,
    },

    // ==============================================
    // NEW NOTIFICATION
    // ==============================================

    notificationBadge: {
        backgroundColor: '#EF4444',

        paddingHorizontal: 8,
        paddingVertical: 4,

        borderRadius: 10,

        marginLeft: 8,
    },

    notificationText: {
        color: COLORS.white,

        fontSize: 9,

        fontWeight: '800',
    },

    // ==============================================
    // NOTE DESCRIPTION
    // ==============================================

    noteDescription: {
        fontSize: 14,

        color: COLORS.textSecondary,

        lineHeight: 21,

        marginBottom: 14,
    },

    // ==============================================
    // TEACHER
    // ==============================================

    teacherRow: {
        flexDirection: 'row',

        alignItems: 'center',

        paddingTop: 10,

        borderTopWidth: 1,

        borderTopColor: COLORS.divider,
    },

    teacherLabel: {
        fontSize: 10,

        fontWeight: '600',

        color: COLORS.textMuted,

        marginRight: 5,
    },

    teacherName: {
        fontSize: 12,

        fontWeight: '700',

        color: COLORS.textPrimary,
    },

    // ==============================================
    // COMMENT LINK
    // ==============================================

    commentRow: {
        flexDirection: 'row',

        alignItems: 'center',

        justifyContent: 'flex-end',

        marginTop: 12,
    },

    commentLink: {
        fontSize: 12,

        fontWeight: '700',

        color: COLORS.blue,
    },

    commentArrow: {
        fontSize: 16,

        fontWeight: '700',

        color: COLORS.blue,

        marginLeft: 5,
    },

    // ==============================================
    // LOADING
    // ==============================================

    loadingContainer: {
        flex: 1,

        justifyContent: 'center',

        alignItems: 'center',
    },

    // ==============================================
    // EMPTY
    // ==============================================

    emptyContainer: {
        flex: 1,

        justifyContent: 'center',

        alignItems: 'center',

        paddingHorizontal: 40,
    },

    emptyIcon: {
        fontSize: 40,

        marginBottom: 12,
    },

    emptyTitle: {
        fontSize: 18,

        fontWeight: '700',

        color: COLORS.textPrimary,

        marginBottom: 6,
    },

    emptyText: {
        fontSize: 13,

        color: COLORS.textSecondary,

        textAlign: 'center',

        lineHeight: 20,
    },

});