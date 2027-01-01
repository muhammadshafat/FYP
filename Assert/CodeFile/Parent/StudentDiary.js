import React, { useEffect, useRef, useState } from 'react';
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
import Sound from 'react-native-nitro-sound';

import { COLORS, RADIUS, SHADOW } from './theme';
import API, { getStudentDiary, getStudentDiarybyTutor } from '../../services/api';
import NoteRemarksModal from '../NoteRemarksModal';
import StudentAvatar from '../StudentAvatar';

const audioPlayer = Sound;

const getVoicePath = (item) =>
    item?.voiceNote || item?.VoiceNote || item?.voiceUrl || item?.VoiceUrl || null;

const getVoiceDurationSeconds = (item) => {
    const raw = item?.voiceDuration ?? item?.VoiceDuration;
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return num >= 1000 ? Math.max(1, Math.round(num / 1000)) : Math.round(num);
};

const getVoiceUrl = (voicePath) => {
    if (!voicePath) return null;

    const value = String(voicePath).trim();
    if (/^https?:\/\//i.test(value)) return value;

    const host = String(API.defaults.baseURL || '')
        .replace(/\/api\/?$/i, '')
        .replace(/\/$/, '');

    return `${host}/${value.replace(/^\/+/, '')}`;
};

const formatVoiceTime = (milliseconds) => {
    const seconds = Math.max(0, Math.floor((Number(milliseconds) || 0) / 1000));
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

export default function StudentDiaryScreen({ navigation, route }) {

    // ==========================================
    // STUDENT
    // ==========================================

    const child = route?.params?.child;
    const parent = route?.params?.parent || {};
    const sid = child?.sid;
    const parentId = String(parent?.pid ?? child?.pid ?? '').trim();
    const parentName = parent?.pname ?? parent?.name ?? 'Parent';
    const viewerRole = String(route?.params?.viewerRole || 'parent').toLowerCase();
    const isTutorView = viewerRole === 'tutor';
    const tutorId = Number(route?.params?.tutorId || 0);
    const tutorName = route?.params?.tutorName || 'Tutor';
    const assignedSubjects = Array.isArray(route?.params?.assignedSubjects)
        ? route.params.assignedSubjects.map((s) => String(s || '').trim()).filter(Boolean)
        : [];
    const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('all');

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
    const [selectedNoteForRemarks, setSelectedNoteForRemarks] = useState(null);

    // Voice note playback state
    const [playingDid, setPlayingDid] = useState(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [playPosition, setPlayPosition] = useState(0);
    const [playDuration, setPlayDuration] = useState(0);
    const startedRef = useRef(false);
    const mountedRef = useRef(true);

    const stopPlayback = async () => {
        audioPlayer.removePlayBackListener();
        audioPlayer.removePlaybackEndListener();

        if (startedRef.current) {
            startedRef.current = false;
            try {
                await audioPlayer.stopPlayer();
            } catch (error) {
                console.log('Stop voice note error:', error?.message || error);
            }
        }

        if (mountedRef.current) {
            setPlayingDid(null);
            setIsPlaying(false);
            setPlayPosition(0);
            setPlayDuration(0);
        }
    };

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            audioPlayer.removePlayBackListener();
            audioPlayer.removePlaybackEndListener();
            if (startedRef.current) {
                startedRef.current = false;
                audioPlayer.stopPlayer().catch(() => {});
            }
        };
    }, []);

    const toggleVoicePlayback = async (item) => {
        const voiceUrl = getVoiceUrl(getVoicePath(item));
        if (!voiceUrl) return;

        const diaryId = item.did ?? item.Did;
        try {
            if (playingDid === diaryId && startedRef.current) {
                if (isPlaying) {
                    await audioPlayer.pausePlayer();
                    setIsPlaying(false);
                } else {
                    await audioPlayer.resumePlayer();
                    setIsPlaying(true);
                }
                return;
            }

            await stopPlayback();
            setPlayingDid(diaryId);

            audioPlayer.addPlayBackListener((event) => {
                if (!mountedRef.current) return;
                setPlayPosition(event.currentPosition || 0);
                setPlayDuration(event.duration || 0);
                if (event.duration > 0 && event.currentPosition >= event.duration) {
                    stopPlayback();
                }
            });

            audioPlayer.addPlaybackEndListener(() => {
                stopPlayback();
            });

            await audioPlayer.startPlayer(voiceUrl);
            startedRef.current = true;
            setIsPlaying(true);
        } catch (error) {
            console.log('Voice note playback error:', error?.message || error);
            startedRef.current = false;
            audioPlayer.removePlayBackListener();
            audioPlayer.removePlaybackEndListener();
            setPlayingDid(null);
            setIsPlaying(false);
            setPlayPosition(0);
            setPlayDuration(0);
            Alert.alert('Could not play voice note', 'Check your connection and try again.');
        }
    };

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

            // Tutors only see Homework + Subject-Related Notes for subjects they teach
            if (isTutorView && tutorId > 0) {
                const res = await getStudentDiarybyTutor(tutorId);
                const rows = Array.isArray(res?.data) ? res.data : [];
                const norm = (v) => String(v ?? '').toLowerCase().replace(/\s+/g, '');
                const wantedCat = norm(category);
                const filtered = rows
                    .filter((e) => {
                        const eSid = Number(e.Sid ?? e.sid ?? 0);
                        const eCat = norm(e.Category ?? e.category);
                        return eSid === Number(sid) && eCat === wantedCat;
                    })
                    .map((e) => ({
                        did: e.Did ?? e.did,
                        ddate: e.DDate ?? e.ddate,
                        description: e.Description ?? e.description,
                        category: e.Category ?? e.category,
                        noteType: e.NoteType ?? e.noteType,
                        subjectId: e.SubjectId ?? e.subjectId,
                        sname: e.SubjectName ?? e.subjectName ?? 'Subject',
                        tname: e.TeacherName ?? e.teacherName ?? 'Unknown',
                        VoiceNote: e.VoiceNote ?? e.voiceNote,
                        VoiceDuration: e.VoiceDuration ?? e.voiceDuration,
                        remarkCount: Number(e.RemarkCount ?? e.remarkCount ?? 0),
                    }));
                setDiaryData(filtered);
                return;
            }

            const res = await getStudentDiary(
                sid,
                category
            );

            const data = res?.data || [];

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

        stopPlayback();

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

        stopPlayback();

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

    const renderVoiceNote = (item, extraStyle) => {
        if (!getVoicePath(item)) return null;

        const diaryId = item.did ?? item.Did;
        const active = playingDid === diaryId;
        const savedSecs = getVoiceDurationSeconds(item);
        const timeText = active && playDuration > 0
            ? `${formatVoiceTime(playPosition)} / ${formatVoiceTime(playDuration)}`
            : savedSecs > 0
                ? formatVoiceTime(savedSecs * 1000)
                : '';

        return (
            <View style={[styles.voiceNoteRow, extraStyle]}>
                <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => toggleVoicePlayback(item)}
                    style={styles.voiceButton}
                    activeOpacity={0.8}
                >
                    <Text style={styles.voiceButtonText}>
                        {active && isPlaying
                            ? '❚❚  Pause voice note'
                            : '▶  Play voice note'}
                    </Text>
                </TouchableOpacity>
                <View style={styles.voiceMeta}>
                    <Text style={styles.voiceBadge}>🎤 Voice Note</Text>
                    {timeText ? (
                        <Text style={styles.voiceTime}>{timeText}</Text>
                    ) : null}
                </View>
            </View>
        );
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
                    {item.description ? (
                        <Text style={styles.description}>
                            {item.description}
                        </Text>
                    ) : null}

                    {/* TEACHER VOICE NOTE */}
                    {renderVoiceNote(item, { marginTop: 10, marginBottom: 0 })}

                </View>
            );
        }

        // ======================================
        // NOTE
        // ======================================
        const noteType = String(item.noteType ?? item.NoteType ?? 'general').toLowerCase();
        const isSubjectNote = noteType === 'subject';
        const remarkCount = Number(item.remarkCount ?? item.RemarkCount ?? 0);
        const noteStatus = String(item.noteStatus ?? item.NoteStatus ?? 'Pending');
        const resendCount = Number(item.resendCount ?? item.ResendCount ?? 0);
        const isCompletedNote = noteStatus.toLowerCase() === 'completed';
        const isRepliedNote = noteStatus.toLowerCase() === 'parent replied';

        return (
            <View style={[styles.noteCard, resendCount > 0 && !isCompletedNote && styles.resentNoteCard]}>
                {resendCount > 0 && !isCompletedNote ? (
                    <View style={styles.resentBanner}>
                        <Text style={styles.resentBannerText}>
                            🔁 RESENT BY TEACHER ({resendCount}x) — PLEASE RESPOND
                        </Text>
                    </View>
                ) : null}

                {/* NOTE HEADER */}
                <View style={styles.noteHeader}>

                    {/* SUBJECT */}
                    <Text style={styles.noteSubject}>
                        {item.sname || (isSubjectNote ? 'Subject Note' : 'General Note')}
                    </Text>

                    <View style={styles.notePillsRight}>
                        <View
                            style={[
                                styles.noteStatusPill,
                                isCompletedNote
                                    ? styles.noteStatusDone
                                    : isRepliedNote
                                        ? styles.noteStatusReplied
                                        : styles.noteStatusPending,
                            ]}
                        >
                            <Text
                                style={[
                                    styles.noteStatusText,
                                    isCompletedNote
                                        ? styles.noteStatusTextDone
                                        : isRepliedNote
                                            ? styles.noteStatusTextReplied
                                            : styles.noteStatusTextPending,
                                ]}
                            >
                                {isCompletedNote ? '✓ Completed' : isRepliedNote ? '💬 Replied' : '⏳ Pending'}
                            </Text>
                        </View>

                        <View
                            style={[
                                styles.noteTypePill,
                                isSubjectNote ? styles.noteTypePillSubject : styles.noteTypePillGeneral,
                            ]}
                        >
                            <Text
                                style={[
                                    styles.noteTypePillText,
                                    isSubjectNote ? styles.noteTypePillTextSubject : styles.noteTypePillTextGeneral,
                                ]}
                            >
                                {isSubjectNote ? 'Subject Note' : 'General'}
                            </Text>
                        </View>
                    </View>

                </View>

                {/* NOTE DESCRIPTION */}
                {item.description ? (
                    <Text style={styles.noteDescription}>
                        {item.description}
                    </Text>
                ) : null}

                {/* TEACHER VOICE NOTE */}
                {renderVoiceNote(item)}

                {/* TEACHER */}
                <View style={styles.teacherRow}>

                    <Text style={styles.teacherLabel}>
                        TEACHER:
                    </Text>

                    <Text style={styles.teacherName}>
                        {item.tname || 'Unknown'}
                    </Text>

                </View>

                {/* REMARKS LINK */}
                <TouchableOpacity
                    style={styles.commentRow}
                    onPress={() => setSelectedNoteForRemarks(item)}
                    activeOpacity={0.75}
                >
                    <Text style={styles.commentLink}>
                        View / Add Remarks
                        {remarkCount > 0 ? ` (${remarkCount})` : ''}
                    </Text>
                    <Text style={styles.commentArrow}>→</Text>
                </TouchableOpacity>

            </View>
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
                    {isTutorView ? `No ${activeTab} Today` : `No ${activeTab}`}
                </Text>

                <Text style={styles.emptyText}>
                    {isTutorView
                        ? `No ${activeTab.toLowerCase()} posted today for your assigned subject(s).`
                        : `No ${activeTab.toLowerCase()} records available for this student.`}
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

                <View style={styles.headerCenter}>
                    <StudentAvatar
                        picture={child?.picture ?? child?.Picture ?? child?.studentPicture}
                        name={child?.sname || 'Student'}
                        size={34}
                    />
                    <Text style={styles.headerTitle} numberOfLines={1}>
                        {isTutorView
                            ? (child?.sname ? `${child.sname}'s Today's Diary` : "Today's Diary")
                            : (child?.sname ? `${child.sname}'s Diary` : 'Student Diary')}
                    </Text>
                </View>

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

            {isTutorView && assignedSubjects.length > 0 ? (
                <View style={styles.tutorSubjectBar}>
                    {assignedSubjects.length > 1 ? (
                        <TouchableOpacity
                            style={[
                                styles.tutorSubjectChip,
                                selectedSubjectFilter === 'all' && styles.tutorSubjectChipActive,
                            ]}
                            onPress={() => setSelectedSubjectFilter('all')}
                        >
                            <Text
                                style={[
                                    styles.tutorSubjectChipText,
                                    selectedSubjectFilter === 'all' && styles.tutorSubjectChipTextActive,
                                ]}
                            >
                                All Assigned
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                    {assignedSubjects.map((sub) => {
                        const active =
                            assignedSubjects.length === 1 || selectedSubjectFilter === sub;
                        return (
                            <TouchableOpacity
                                key={sub}
                                style={[
                                    styles.tutorSubjectChip,
                                    active && styles.tutorSubjectChipActive,
                                ]}
                                onPress={() =>
                                    setSelectedSubjectFilter(
                                        assignedSubjects.length === 1 ? 'all' : sub
                                    )
                                }
                            >
                                <Text
                                    style={[
                                        styles.tutorSubjectChipText,
                                        active && styles.tutorSubjectChipTextActive,
                                    ]}
                                >
                                    📘 {sub}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            ) : null}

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
                    data={
                        isTutorView && selectedSubjectFilter !== 'all'
                            ? diaryData.filter(
                                  (item) =>
                                      String(item?.sname ?? item?.subjectName ?? '')
                                          .trim()
                                          .toLowerCase() === selectedSubjectFilter.toLowerCase()
                              )
                            : diaryData
                    }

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

            <NoteRemarksModal
                visible={selectedNoteForRemarks !== null}
                note={selectedNoteForRemarks}
                onClose={() => setSelectedNoteForRemarks(null)}
                canAdd={isTutorView || Boolean(parentId)}
                authorRole={isTutorView ? 'tutor' : 'parent'}
                authorId={isTutorView ? tutorId : parentId}
                authorName={isTutorView ? tutorName : parentName}
                onRemarkAdded={(did) => {
                    setDiaryData((prev) =>
                        prev.map((entry) =>
                            Number(entry.did ?? entry.Did) === Number(did)
                                ? {
                                    ...entry,
                                    remarkCount: Number(entry.remarkCount ?? entry.RemarkCount ?? 0) + 1,
                                    noteStatus:
                                        !isTutorView &&
                                        String(entry.noteStatus ?? entry.NoteStatus ?? 'Pending').toLowerCase() === 'pending'
                                            ? 'Parent Replied'
                                            : entry.noteStatus ?? entry.NoteStatus,
                                }
                                : entry
                        )
                    );
                }}
            />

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

    headerCenter: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },

    headerTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: COLORS.textPrimary,
        flexShrink: 1,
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

    resentNoteCard: {
        borderColor: '#F59E0B',
        borderWidth: 1.5,
        backgroundColor: '#FFFDF7',
    },

    resentBanner: {
        backgroundColor: '#FEF3C7',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 5,
        marginBottom: 10,
    },

    resentBannerText: {
        color: '#B45309',
        fontSize: 11,
        fontWeight: '800',
    },

    notePillsRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },

    noteStatusPill: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },

    noteStatusDone: { backgroundColor: '#DCFCE7' },
    noteStatusReplied: { backgroundColor: '#EDE9FE' },
    noteStatusPending: { backgroundColor: '#FEF3C7' },
    noteStatusText: { fontSize: 10, fontWeight: '800' },
    noteStatusTextDone: { color: '#15803D' },
    noteStatusTextReplied: { color: '#6D28D9' },
    noteStatusTextPending: { color: '#B45309' },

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
    // VOICE NOTE
    // ==============================================

    voiceNoteRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 12,
        borderRadius: RADIUS.md,
        backgroundColor: COLORS.blueLight,
    },

    voiceButton: {
        paddingVertical: 4,
        paddingRight: 8,
    },

    voiceButtonText: {
        color: COLORS.blue,
        fontSize: 13,
        fontWeight: '700',
    },

    voiceMeta: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },

    voiceBadge: {
        color: COLORS.blue,
        fontSize: 11,
        fontWeight: '700',
    },

    voiceTime: {
        color: COLORS.textSecondary,
        fontSize: 11,
        fontWeight: '600',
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

    noteTypePill: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },

    noteTypePillSubject: {
        backgroundColor: '#EDE9FE',
    },

    noteTypePillGeneral: {
        backgroundColor: '#F1F5F9',
    },

    noteTypePillText: {
        fontSize: 10,
        fontWeight: '700',
    },

    noteTypePillTextSubject: {
        color: '#6D28D9',
    },

    noteTypePillTextGeneral: {
        color: '#475569',
    },

    tutorSubjectBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        paddingHorizontal: 16,
        paddingBottom: 10,
    },

    tutorSubjectChip: {
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 16,
        paddingHorizontal: 11,
        paddingVertical: 5,
    },

    tutorSubjectChipActive: {
        backgroundColor: '#EFF6FF',
        borderColor: '#2563EB',
    },

    tutorSubjectChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
    },

    tutorSubjectChipTextActive: {
        color: '#1D4ED8',
        fontWeight: '700',
    },

});