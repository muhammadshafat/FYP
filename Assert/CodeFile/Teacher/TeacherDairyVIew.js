import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Sound from 'react-native-nitro-sound';

import API, {
  getTeacherDiaries,
  resendTeacherNotes,
  updateTeacherNoteStatus,
} from '../../services/api';
import NoteRemarksModal from '../NoteRemarksModal';
import StudentAvatar from '../StudentAvatar';

const audioPlayer = Sound;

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

const getDiaryRows = (responseData) => {
  if (Array.isArray(responseData)) {
    return responseData;
  }
  if (Array.isArray(responseData?.data)) {
    return responseData.data;
  }
  return [];
};

const getSubjectTagLabel = (item, isNote, isSubjectNote) => {
  if (isNote) {
    if (isSubjectNote) {
      return `Subject: ${item.sname || 'Subject'}`;
    }
    return 'General Note';
  }
  return item.sname || 'Subject';
};

const getFooterCategoryLabel = (item, isNote, isSubjectNote) => {
  if (isNote) {
    if (isSubjectNote) {
      return 'Note • Parent & Subject Tutor';
    }
    return 'Note • Parent & Teacher Only';
  }
  return item.category || 'Diary';
};

// Group notes into batches so each sent note shows live parent response counts
const buildNoteBatches = (allDiaries) => {
  const groupsByKey = {};
  const groupList = []; // Keeps the exact insertion order

  for (let i = 0; i < allDiaries.length; i++) {
    const note = allDiaries[i];
    if (String(note.category || '').toLowerCase() !== 'note') {
      continue;
    }

    const key = String(note.batchKey || `single_${note.did}`);
    if (!Object.prototype.hasOwnProperty.call(groupsByKey, key)) {
      const newGroup = {
        batchKey: key,
        description: note.description || 'Voice / Note',
        cname: note.cname || 'Class',
        section: note.section || '',
        sname: note.sname || 'General Note',
        noteType: note.noteType || 'general',
        ddate: note.ddate,
        items: [],
      };
      groupsByKey[key] = newGroup;
      groupList.push(newGroup);
    }
    groupsByKey[key].items.push(note);
  }

  const result = [];
  for (let i = 0; i < groupList.length; i++) {
    const group = groupList[i];
    let completedCount = 0;
    let repliedCount = 0;

    for (let j = 0; j < group.items.length; j++) {
      const item = group.items[j];
      const statusLower = String(item.noteStatus || '').toLowerCase();
      if (statusLower === 'completed') {
        completedCount++;
      }
      if (Number(item.parentRemarkCount || 0) > 0 || statusLower === 'parent replied') {
        repliedCount++;
      }
    }

    result.push({
      ...group,
      totalCount: group.items.length,
      completedCount,
      repliedCount,
      pendingCount: group.items.length - completedCount,
    });
  }

  return result;
};

const getVoicePath = (item) =>
  item?.voiceNote || item?.VoiceNote || item?.voiceUrl || item?.VoiceUrl || null;

const getVoiceDurationSeconds = (item) => {
  const secs = Number(firstDefined([item?.voiceDuration, item?.VoiceDuration], undefined));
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

const getStatusStyle = (status) => {
  const st = String(status || 'Pending').toLowerCase();
  if (st === 'completed') return { pill: styles.statusDonePill, text: styles.statusDoneText, label: '✓ Completed' };
  if (st === 'parent replied') return { pill: styles.statusRepliedPill, text: styles.statusRepliedText, label: '💬 Parent Replied' };
  return { pill: styles.statusPendingPill, text: styles.statusPendingText, label: '⏳ Pending' };
};

const TeacherDiaryView = ({ navigation, route }) => {
  const teacher = route?.params?.teacher;
  const tid = Number(teacher?.tid);
  const tname = teacher?.tname || 'Teacher';

  // State variables
  const [viewTab, setViewTab] = useState('all'); // 'all' | 'followup'
  const [diaries, setDiaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedNoteForRemarks, setSelectedNoteForRemarks] = useState(null);
  const [playingDid, setPlayingDid] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [busyKey, setBusyKey] = useState(null);

  // Voice playback helpers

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
    const diaryId = firstDefined([item.did, item.Did], undefined);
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

  // Navigation and tab handlers
  const handleGoBack = () => {
    navigation.navigate('teacherdashboard', { teacher });
  };

  const handleShowAllTab = () => {
    setViewTab('all');
  };

  const handleShowFollowupTab = () => {
    setViewTab('followup');
  };

  const handleCloseRemarksModal = () => {
    setSelectedNoteForRemarks(null);
  };

  const handleRefresh = () => {
    fetchDiaries(true);
  };

  const getItemKey = (item, index) => {
    return String(firstDefined([item.did], index));
  };

  // Load diaries from backend
  // Kept in useCallback because it is used in the useEffect dependency array below.
  const fetchDiaries = useCallback(async (isRefresh = false) => {
    if (!tid || Number.isNaN(tid)) {
      setLoading(false);
      Alert.alert('Error', 'Teacher ID is missing. Please login again.');
      return;
    }

    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const res = await getTeacherDiaries(tid);
      setDiaries(getDiaryRows(res?.data));
    } catch (err) {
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
  }, [tid]);

  useEffect(() => {
    fetchDiaries();
  }, [fetchDiaries]);

  // Group Notes into Batches for the "Note Follow-Up & Resend" tab
  const noteBatches = buildNoteBatches(diaries);

  const formatTime = (date) => {
    if (!date) return '';
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) return '';
    return parsedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getClassSection = (item) => {
    const className = item.cname || 'Class';
    const section = item.section;
    return section ? `${className} (${section})` : className;
  };

  // Note action handlers
  const handleRemarkAdded = (did) => {
    setDiaries((prev) =>
      prev.map((d) =>
        Number(firstDefined([d.did, d.Did], undefined)) === Number(did)
          ? { ...d, remarkCount: Number(firstDefined([d.remarkCount], 0)) + 1 }
          : d
      )
    );
  };

  const handleToggleNoteStatus = async (item) => {
    const did = Number(firstDefined([item.did, item.Did], undefined));
    const isDone = String(item.noteStatus || '').toLowerCase() === 'completed';
    const nextStatus = isDone ? 'Pending' : 'Completed';
    setBusyKey(`st-${did}`);
    try {
      await updateTeacherNoteStatus(did, nextStatus);
      setDiaries((prev) =>
        prev.map((d) =>
          Number(firstDefined([d.did, d.Did], undefined)) === did
            ? { ...d, noteStatus: nextStatus }
            : d
        )
      );
    } catch (err) {
      Alert.alert('Error', err?.response?.data?.message || 'Could not update note status.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleResendSingle = (item) => {
    const did = Number(firstDefined([item.did, item.Did], undefined));
    Alert.alert(
      'Resend Note',
      `Resend this note to ${item.studentName ? `${item.studentName}'s parent` : 'the parent'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Resend',
          onPress: async () => {
            setBusyKey(`rs-${did}`);
            try {
              const res = await resendTeacherNotes({ tid, did });
              Alert.alert('Resent', res?.data?.message || 'Note resent to parent.');
              await fetchDiaries(true);
            } catch (err) {
              Alert.alert('Resend Info', err?.response?.data?.message || 'Could not resend note.');
            } finally {
              setBusyKey(null);
            }
          },
        },
      ]
    );
  };

  const handleResendBatchRemaining = (group) => {
    Alert.alert(
      'Resend to Remaining Parents',
      `Resend this note to the remaining ${group.pendingCount} parent(s) who are still Pending?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Resend Now',
          onPress: async () => {
            setBusyKey(`batch-${group.batchKey}`);
            try {
              const res = await resendTeacherNotes({ tid, batchKey: group.batchKey });
              Alert.alert('Resent', res?.data?.message || 'Notes resent to remaining parents.');
              await fetchDiaries(true);
            } catch (err) {
              Alert.alert('Resend Info', err?.response?.data?.message || 'Could not resend notes.');
            } finally {
              setBusyKey(null);
            }
          },
        },
      ]
    );
  };

  // Render single diary card
  const renderDiary = ({ item }) => {
    const isNote = String(item.category || '').toLowerCase() === 'note';
    const noteType = String(item.noteType || 'general').toLowerCase();
    const isSubjectNote = isNote && noteType === 'subject';
    const remarkCount = Number(firstDefined([item.remarkCount], 0));
    const resendCount = Number(firstDefined([item.resendCount], 0));
    const isDone = String(item.noteStatus || '').toLowerCase() === 'completed';
    const stMeta = getStatusStyle(item.noteStatus);
    const did = Number(firstDefined([item.did, item.Did], undefined));
    const voicePath = getVoicePath(item);
    let descriptionText = item.description;
    if (!descriptionText) {
      descriptionText = voicePath ? '🎤 Voice note attached' : 'No description';
    }

    return (
      <View style={styles.card}>
        <View style={[styles.accent, isNote && styles.accentNote]} />

        <View style={styles.cardBody}>
          <View style={styles.rowBetween}>
            <View style={styles.tagRow}>
              <Text style={styles.tagBlue}>{getClassSection(item)}</Text>

              <Text style={[styles.tagGrey, isSubjectNote && styles.tagSubject]}>
                {getSubjectTagLabel(item, isNote, isSubjectNote)}
              </Text>

              {isNote && item.studentName ? (
                <View style={styles.tagStudentRow}>
                  <StudentAvatar
                    picture={firstDefined([item.studentPicture, item.StudentPicture], undefined)}
                    name={item.studentName}
                    size={22}
                  />
                  <Text style={styles.tagStudentText}>{item.studentName}</Text>
                </View>
              ) : null}

              {isNote ? (
                <View style={[styles.statusPill, stMeta.pill]}>
                  <Text style={[styles.statusPillText, stMeta.text]}>{stMeta.label}</Text>
                </View>
              ) : null}

              {isNote && resendCount > 0 ? (
                <View style={styles.resentPill}>
                  <Text style={styles.resentPillText}>🔁 Resent {resendCount}x</Text>
                </View>
              ) : null}
            </View>

            <Text style={styles.time}>{formatTime(item.ddate)}</Text>
          </View>

          <Text style={styles.desc}>{descriptionText}</Text>

          {voicePath ? (
            <View style={styles.voiceRow}>
              <TouchableOpacity
                style={styles.voiceBtn}
                onPress={() => toggleVoicePlayback(item)}
                activeOpacity={0.8}
              >
                <Text style={styles.voiceBtnText}>
                  {playingDid === did && isPlaying ? '❚❚ Pause Voice' : '▶ Play Voice'}
                </Text>
              </TouchableOpacity>
              <Text style={styles.voiceDuration}>
                {getVoiceDurationSeconds(item) > 0
                  ? formatVoiceTime(getVoiceDurationSeconds(item))
                  : 'Audio'}
              </Text>
            </View>
          ) : null}

          <View style={styles.footerRow}>
            <Text style={styles.category}>
              {getFooterCategoryLabel(item, isNote, isSubjectNote)}
            </Text>

            {isNote ? (
              <View style={styles.noteActionsRow}>
                <TouchableOpacity
                  style={styles.remarksBtn}
                  onPress={() => setSelectedNoteForRemarks(item)}
                >
                  <Text style={styles.remarksBtnText}>
                    💬 Remarks{remarkCount > 0 ? ` (${remarkCount})` : ''}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={isDone ? styles.undoStatusBtn : styles.doneStatusBtn}
                  onPress={() => handleToggleNoteStatus(item)}
                  disabled={busyKey === `st-${did}`}
                >
                  <Text style={isDone ? styles.undoStatusText : styles.doneStatusText}>
                    {isDone ? 'Undo' : '✓ Done'}
                  </Text>
                </TouchableOpacity>

                {!isDone ? (
                  <TouchableOpacity
                    style={styles.resendBtn}
                    onPress={() => handleResendSingle(item)}
                    disabled={busyKey === `rs-${did}`}
                  >
                    <Text style={styles.resendBtnText}>🔁 Resend</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </View>
    );
  };

  // Render active tab body
  const renderContent = () => {
    if (loading) {
      return <ActivityIndicator size="large" color="#1976D2" style={styles.loader} />;
    }

    if (viewTab === 'all') {
      return (
        <FlatList
          data={diaries}
          keyExtractor={getItemKey}
          renderItem={renderDiary}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
          }
          ListEmptyComponent={<Text style={styles.emptyText}>No diaries found.</Text>}
          showsVerticalScrollIndicator={false}
        />
      );
    }

    return (
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        {noteBatches.length === 0 ? (
          <Text style={styles.emptyText}>No notes sent to parents yet.</Text>
        ) : (
          noteBatches.map((group) => {
            const resendingBatch = busyKey === `batch-${group.batchKey}`;
            return (
              <View key={group.batchKey} style={styles.batchCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.tagBlue}>
                    {group.cname}
                    {group.section ? ` (${group.section})` : ''} • {group.sname}
                  </Text>
                  <Text style={styles.time}>{formatTime(group.ddate)}</Text>
                </View>

                <Text style={styles.batchDesc}>{group.description}</Text>

                {/* Live Response Counters */}
                <View style={styles.counterRow}>
                  <View style={styles.cPillBlue}>
                    <Text style={styles.cTxtBlue}>Total: {group.totalCount}</Text>
                  </View>
                  <View style={styles.cPillGreen}>
                    <Text style={styles.cTxtGreen}>✓ Done: {group.completedCount}</Text>
                  </View>
                  <View style={styles.cPillAmber}>
                    <Text style={styles.cTxtAmber}>⏳ Pending: {group.pendingCount}</Text>
                  </View>
                  <View style={styles.cPillPurple}>
                    <Text style={styles.cTxtPurple}>💬 Replied: {group.repliedCount}</Text>
                  </View>
                </View>

                {/* Resend to Remaining Pending Parents */}
                {group.pendingCount > 0 ? (
                  <TouchableOpacity
                    style={styles.resendBatchBtn}
                    onPress={() => handleResendBatchRemaining(group)}
                    disabled={resendingBatch}
                  >
                    {resendingBatch ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.resendBatchBtnText}>
                        🔁 Resend Note to Remaining ({group.pendingCount} Pending)
                      </Text>
                    )}
                  </TouchableOpacity>
                ) : (
                  <View style={styles.allDoneBox}>
                    <Text style={styles.allDoneText}>
                      ✓ All {group.totalCount} parent(s) marked Completed!
                    </Text>
                  </View>
                )}

                {/* Individual Student / Parent Rows */}
                {group.items.map((stItem) => {
                  const isDone = String(stItem.noteStatus || '').toLowerCase() === 'completed';
                  const stMeta = getStatusStyle(stItem.noteStatus);
                  const did = Number(stItem.did);
                  return (
                    <View
                      key={did}
                      style={[styles.stRow, isDone ? styles.stRowDone : styles.stRowPending]}
                    >
                      <StudentAvatar
                        picture={firstDefined([stItem.studentPicture, stItem.StudentPicture], undefined)}
                        name={stItem.studentName || 'S'}
                        size={36}
                      />
                      <View style={styles.stCopy}>
                        <Text style={styles.stName}>
                          {stItem.studentName || 'Student'}
                          {stItem.parentName ? ` (${stItem.parentName})` : ''}
                        </Text>
                        <View style={styles.stBadgesRow}>
                          <View style={[styles.statusPill, stMeta.pill]}>
                            <Text style={[styles.statusPillText, stMeta.text]}>{stMeta.label}</Text>
                          </View>
                          {Number(stItem.resendCount || 0) > 0 ? (
                            <Text style={styles.stMetaTxt}>Resent {stItem.resendCount}x</Text>
                          ) : null}
                        </View>
                      </View>

                      <View style={styles.stActions}>
                        <TouchableOpacity
                          style={styles.remarksBtn}
                          onPress={() => setSelectedNoteForRemarks(stItem)}
                        >
                          <Text style={styles.remarksBtnText}>
                            💬 {Number(stItem.remarkCount || 0)}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={isDone ? styles.undoStatusBtn : styles.doneStatusBtn}
                          onPress={() => handleToggleNoteStatus(stItem)}
                          disabled={busyKey === `st-${did}`}
                        >
                          <Text style={isDone ? styles.undoStatusText : styles.doneStatusText}>
                            {isDone ? 'Undo' : '✓ Done'}
                          </Text>
                        </TouchableOpacity>
                        {!isDone ? (
                          <TouchableOpacity
                            style={styles.resendBtn}
                            onPress={() => handleResendSingle(stItem)}
                            disabled={busyKey === `rs-${did}`}
                          >
                            <Text style={styles.resendBtnText}>🔁</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            );
          })
        )}
      </ScrollView>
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
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>📖 {tname}&apos;s Diaries & Notes</Text>
      </View>

      {/* TAB SWITCHER */}
      <View style={styles.modeRow}>
        <TouchableOpacity
          style={[styles.modeBtn, viewTab === 'all' && styles.modeBtnActive]}
          onPress={handleShowAllTab}
        >
          <Text style={[styles.modeBtnText, viewTab === 'all' && styles.modeBtnTextActive]}>
            All Diaries ({diaries.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeBtn, viewTab === 'followup' && styles.modeBtnActive]}
          onPress={handleShowFollowupTab}
        >
          <Text style={[styles.modeBtnText, viewTab === 'followup' && styles.modeBtnTextActive]}>
            Note Follow-Up & Resend ({noteBatches.length})
          </Text>
        </TouchableOpacity>
      </View>

      {/* CONTENT */}
      <View style={styles.content}>{renderContent()}</View>

      <NoteRemarksModal
        visible={selectedNoteForRemarks !== null}
        note={selectedNoteForRemarks}
        onClose={handleCloseRemarksModal}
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f4f8' },
  header: { padding: 14, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#e3f2fd',
    borderRadius: 8,
    marginBottom: 8,
  },
  backText: { color: '#1976D2', fontSize: 13.5, fontWeight: 'bold' },
  headerTitle: { fontSize: 17, fontWeight: 'bold', color: '#222' },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 14,
    marginTop: 12,
    padding: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modeBtn: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center' },
  modeBtnActive: { backgroundColor: '#1976D2' },
  modeBtnText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  modeBtnTextActive: { color: '#FFFFFF' },
  content: { flex: 1, padding: 14 },
  loader: { marginTop: 30 },
  card: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 10,
    overflow: 'hidden',
    elevation: 2,
  },
  accent: { width: 4, backgroundColor: '#1976D2' },
  accentNote: { backgroundColor: '#7C3AED' },
  cardBody: { flex: 1, padding: 12 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center' },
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
  tagSubject: { backgroundColor: '#EDE9FE', color: '#6D28D9', fontWeight: 'bold' },
  tagStudentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  tagStudentText: { color: '#166534', fontSize: 11, fontWeight: '700' },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  statusPillText: { fontSize: 10.5, fontWeight: '800' },
  statusDonePill: { backgroundColor: '#DCFCE7' },
  statusDoneText: { color: '#15803D' },
  statusRepliedPill: { backgroundColor: '#EDE9FE' },
  statusRepliedText: { color: '#6D28D9' },
  statusPendingPill: { backgroundColor: '#FEF3C7' },
  statusPendingText: { color: '#B45309' },
  resentPill: { backgroundColor: '#FEE2E2', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 10 },
  resentPillText: { color: '#B91C1C', fontSize: 10.5, fontWeight: '800' },
  time: { fontSize: 10, color: '#888' },
  desc: { marginVertical: 8, fontSize: 14, color: '#333' },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  voiceBtn: { backgroundColor: '#1976D2', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  voiceBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  voiceDuration: { fontSize: 12, color: '#555555', fontWeight: '600' },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  category: { color: '#1976D2', fontSize: 11.5, fontWeight: 'bold' },
  noteActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  remarksBtn: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  remarksBtnText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  doneStatusBtn: { backgroundColor: '#16A34A', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  doneStatusText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  undoStatusBtn: { backgroundColor: '#E2E8F0', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  undoStatusText: { color: '#334155', fontSize: 11, fontWeight: '700' },
  resendBtn: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  resendBtnText: { color: '#B45309', fontSize: 11, fontWeight: '800' },
  emptyText: { textAlign: 'center', marginTop: 30, color: '#888' },
  batchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  batchDesc: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginTop: 8 },
  counterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  cPillBlue: { backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  cTxtBlue: { color: '#1D4ED8', fontSize: 11, fontWeight: '800' },
  cPillGreen: { backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  cTxtGreen: { color: '#15803D', fontSize: 11, fontWeight: '800' },
  cPillAmber: { backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  cTxtAmber: { color: '#B45309', fontSize: 11, fontWeight: '800' },
  cPillPurple: { backgroundColor: '#EDE9FE', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  cTxtPurple: { color: '#6D28D9', fontSize: 11, fontWeight: '800' },
  resendBatchBtn: {
    backgroundColor: '#D97706',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  resendBatchBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  allDoneBox: {
    backgroundColor: '#DCFCE7',
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  allDoneText: { color: '#166534', fontWeight: '800', fontSize: 12 },
  stRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 9,
    borderRadius: 10,
    marginTop: 6,
    borderWidth: 1,
  },
  stRowDone: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  stRowPending: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  stCopy: { flex: 1 },
  stName: { fontSize: 12.5, fontWeight: '800', color: '#0F172A' },
  stBadgesRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  stMetaTxt: { fontSize: 10.5, color: '#B91C1C', fontWeight: '700' },
  stActions: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
