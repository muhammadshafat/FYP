
import React, { useEffect, useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import Sound from 'react-native-nitro-sound';

import API, { getTeacherDiaries } from '../../services/api';
import NoteRemarksModal from '../NoteRemarksModal';

const audioPlayer = Sound;

const getVoicePath = (item) =>
  item?.voiceNote || item?.VoiceNote || item?.voiceUrl || item?.VoiceUrl || null;

const getVoiceDurationSeconds = (item) => {
  const secs = Number(item?.voiceDuration ?? item?.VoiceDuration);
  return Number.isFinite(secs) && secs > 0 ? secs : 0;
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

const formatVoiceTime = (secs) => {
  const safe = Math.max(0, Math.floor(Number(secs) || 0));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
};

const TeacherDiaryView = ({ navigation, route }) => {

  const teacher = route?.params?.teacher;

  const tid = Number(teacher?.tid);
  const tname = teacher?.tname || 'Teacher';

  const [diaries, setDiaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedNoteForRemarks, setSelectedNoteForRemarks] = useState(null);
  const [playingDid, setPlayingDid] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const stopPlayback = async () => {
    audioPlayer.removePlayBackListener();
    audioPlayer.removePlaybackEndListener();
    try {
      await audioPlayer.stopPlayer();
    } catch {
      // ignore if player wasn't running
    }
    setPlayingDid(null);
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => {
      audioPlayer.removePlayBackListener();
      audioPlayer.removePlaybackEndListener();
      audioPlayer.stopPlayer().catch(() => {});
    };
  }, []);

  const toggleVoicePlayback = async (item) => {
    const voiceUrl = getVoiceUrl(getVoicePath(item));
    if (!voiceUrl) return;
    const diaryId = item.did ?? item.Did;
    try {
      if (playingDid === diaryId) {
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
        if (event.duration > 0 && event.currentPosition >= event.duration) {
          stopPlayback();
        }
      });
      audioPlayer.addPlaybackEndListener(() => {
        stopPlayback();
      });
      await audioPlayer.startPlayer(voiceUrl);
      setIsPlaying(true);
    } catch {
      await stopPlayback();
      Alert.alert('Could not play voice note', 'Check your connection and try again.');
    }
  };

  // GO BACK TO TEACHER PANEL
  const handleGoBack = () => {
    navigation.navigate('teacherdashboard', {
      teacher: teacher,
    });
  };

  // FETCH TEACHER DIARIES
  const fetchDiaries = async (isRefresh = false) => {

    if (!tid || Number.isNaN(tid)) {
      setLoading(false);
      Alert.alert('Error', 'Teacher ID is missing. Please login again.');
      return;
    }

    try {

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const res = await getTeacherDiaries(tid);
      const responseData = res?.data;

      setDiaries(
        Array.isArray(responseData)
          ? responseData
          : Array.isArray(responseData?.data)
            ? responseData.data
            : []
      );

    } catch (err) {

      console.log(
        'Teacher Diaries Error:',
        err?.response?.data || err.message
      );

      Alert.alert(
        'Error',
        err?.response?.data?.message ||
        err?.response?.data?.title ||
        'Failed to load teacher diaries.'
      );

    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDiaries();
  }, [tid]);

  // FORMAT TIME
  const formatTime = (date) => {

    if (!date) return '';

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return '';
    }

    return parsedDate.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // FORMAT CLASS AND SECTION
  const getClassSection = (item) => {

    const className = item.cname || 'Class';
    const section = item.section;

    return section
      ? `${className} (${section})`
      : className;
  };

  const handleRemarkAdded = (did) => {
    setDiaries((prev) =>
      prev.map((d) =>
        Number(d.did ?? d.Did) === Number(did)
          ? { ...d, remarkCount: Number(d.remarkCount ?? 0) + 1 }
          : d
      )
    );
  };

  // RENDER DIARY CARD
  const renderDiary = ({ item }) => {
    const isNote = String(item.category || '').toLowerCase() === 'note';
    const noteType = String(item.noteType || 'general').toLowerCase();
    const isSubjectNote = isNote && noteType === 'subject';
    const remarkCount = Number(item.remarkCount ?? 0);

    return (
      <View style={styles.card}>

        <View style={[styles.accent, isNote && styles.accentNote]} />

        <View style={styles.cardBody}>

          <View style={styles.rowBetween}>

            <View style={styles.tagRow}>

              {/* CLASS + SECTION */}
              <Text style={styles.tagBlue}>
                {getClassSection(item)}
              </Text>

              {/* SUBJECT OR NOTE TYPE */}
              <Text style={[styles.tagGrey, isSubjectNote && styles.tagSubject]}>
                {isNote
                  ? (isSubjectNote ? `Subject: ${item.sname || 'Subject'}` : 'General Note')
                  : (item.sname || 'Subject')}
              </Text>

              {isNote && item.studentName ? (
                <Text style={styles.tagStudent}>
                  👤 {item.studentName}
                </Text>
              ) : null}

            </View>

            <Text style={styles.time}>
              {formatTime(item.ddate)}
            </Text>

          </View>

          {/* DESCRIPTION */}
          <Text style={styles.desc}>
            {item.description || (getVoicePath(item) ? '🎤 Voice note attached' : 'No description')}
          </Text>

          {/* VOICE NOTE */}
          {getVoicePath(item) ? (
            <View style={styles.voiceRow}>
              <TouchableOpacity
                style={styles.voiceBtn}
                onPress={() => toggleVoicePlayback(item)}
                activeOpacity={0.8}
              >
                <Text style={styles.voiceBtnText}>
                  {playingDid === (item.did ?? item.Did) && isPlaying
                    ? '❚❚ Pause Voice'
                    : '▶ Play Voice'}
                </Text>
              </TouchableOpacity>
              <Text style={styles.voiceDuration}>
                {getVoiceDurationSeconds(item) > 0
                  ? formatVoiceTime(getVoiceDurationSeconds(item))
                  : 'Audio'}
              </Text>
            </View>
          ) : null}

          {/* CATEGORY & REMARKS */}
          <View style={styles.footerRow}>
            <Text style={styles.category}>
              {isNote
                ? (isSubjectNote ? 'Note • Parent & Subject Tutor' : 'Note • Parent & Teacher Only')
                : (item.category || 'Diary')}
            </Text>

            {isNote ? (
              <TouchableOpacity
                style={styles.remarksBtn}
                onPress={() => setSelectedNoteForRemarks(item)}
              >
                <Text style={styles.remarksBtnText}>
                  💬 Remarks{remarkCount > 0 ? ` (${remarkCount})` : ''}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

        </View>

      </View>
    );
  };

  return (

    <SafeAreaView style={styles.container}>

      {/* HEADER */}
      <View style={styles.header}>

        <TouchableOpacity
          style={styles.backButton}
          onPress={handleGoBack}
          activeOpacity={0.7}
        >
          <Text style={styles.backText}>
            ← Back
          </Text>
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          📖 {tname}'s Diaries
        </Text>

      </View>

      {/* CONTENT */}
      <View style={styles.content}>

        <Text style={styles.sectionTitle}>
          ALL DIARIES
        </Text>

        {loading ? (

          <ActivityIndicator
            size="large"
            color="#1976D2"
            style={{ marginTop: 30 }}
          />

        ) : (

          <FlatList
            data={diaries}
            keyExtractor={(item, index) =>
              String(item.did ?? index)
            }
            renderItem={renderDiary}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => fetchDiaries(true)}
              />
            }
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                No diaries found.
              </Text>
            }
            showsVerticalScrollIndicator={false}
          />

        )}

      </View>

      <NoteRemarksModal
        visible={selectedNoteForRemarks !== null}
        note={selectedNoteForRemarks}
        onClose={() => setSelectedNoteForRemarks(null)}
        canAdd
        authorRole="teacher"
        authorId={tid}
        authorName={tname}
        onRemarkAdded={handleRemarkAdded}
      />

    </SafeAreaView>
  );
};

export default TeacherDiaryView;


// STYLES
const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#f0f4f8',
  },

  header: {
    padding: 16,
    backgroundColor: '#fff',
  },

  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 7,
    paddingHorizontal: 12,
    backgroundColor: '#e3f2fd',
    borderRadius: 8,
    marginBottom: 12,
  },

  backText: {
    color: '#1976D2',
    fontSize: 14,
    fontWeight: 'bold',
  },

  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#222',
  },

  content: {
    flex: 1,
    padding: 16,
  },

  sectionTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },

  card: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 10,
    overflow: 'hidden',
    elevation: 2,
  },

  accent: {
    width: 4,
    backgroundColor: '#1976D2',
  },

  accentNote: {
    backgroundColor: '#7C3AED',
  },

  cardBody: {
    flex: 1,
    padding: 12,
  },

  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },

  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },

  tagBlue: {
    backgroundColor: '#dbeafe',
    color: '#1565c0',
    padding: 6,
    borderRadius: 10,
    fontSize: 11,
    fontWeight: 'bold',
    overflow: 'hidden',
  },

  tagGrey: {
    backgroundColor: '#eee',
    color: '#444',
    padding: 6,
    borderRadius: 10,
    fontSize: 11,
    overflow: 'hidden',
  },

  tagSubject: {
    backgroundColor: '#EDE9FE',
    color: '#6D28D9',
    fontWeight: 'bold',
  },

  tagStudent: {
    backgroundColor: '#DCFCE7',
    color: '#166534',
    padding: 6,
    borderRadius: 10,
    fontSize: 11,
    fontWeight: '600',
    overflow: 'hidden',
  },

  time: {
    fontSize: 10,
    color: '#888',
  },

  desc: {
    marginVertical: 8,
    fontSize: 14,
    color: '#333',
  },

  voiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },

  voiceBtn: {
    backgroundColor: '#1976D2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },

  voiceBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  voiceDuration: {
    fontSize: 12,
    color: '#555555',
    fontWeight: '600',
  },

  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  category: {
    color: '#1976D2',
    fontSize: 12,
    fontWeight: 'bold',
  },

  remarksBtn: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },

  remarksBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },

  emptyText: {
    textAlign: 'center',
    marginTop: 30,
    color: '#888',
  },

});
