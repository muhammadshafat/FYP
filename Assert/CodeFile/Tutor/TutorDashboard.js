import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StatusBar,
  Platform,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Sound from 'react-native-nitro-sound';
import API, {
  getStudentDiarybyTutor,
  getParentRequests,
  updateTutorRequestStatus,
  deleteParentRequest,
  getTutorStudents,
  removeTutorStudent,
  getTutorFlexibleHours,
  saveTutorFlexibleHours,
} from '../../services/api';
import {
  CUSTOM_TIME_OPTIONS,
  PRESET_FLEXIBLE_SLOTS,
  formatSlotLabel,
  formatTimeLabel,
  normalizeFlexibleHoursList,
  toMinutes,
} from '../../services/flexibleHours';
import NoteRemarksModal from '../NoteRemarksModal';
import StudentAvatar from '../StudentAvatar';

// Returns the first value that is not null or undefined (keeps 0 and '').
function firstDefined(values, fallback) {
  for (let i = 0; i < values.length; i++) {
    if (values[i] !== null && values[i] !== undefined) {
      return values[i];
    }
  }
  return fallback;
}

function hasKey(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/* Normalizes backend status variants (approved/declined/...) to pending | accepted | rejected. */
const normalizeStatus = (value) => {
  const raw = String(firstDefined([value], 'pending')).toLowerCase().trim();
  if (['rejected', 'declined', 'cancelled', 'canceled'].includes(raw)) return 'rejected';
  if (['accepted', 'approved'].includes(raw)) return 'accepted';
  return 'pending';
};

/* Accepts [..], { data: [..] } or { Data: [..] }. */
const toRows = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.Data)) return payload.Data;
  return [];
};

/* BadRequest("...") returns a plain string body, otherwise { message }. */
const getErrorMessage = (err, fallback) => {
  const d = err?.response?.data;
  return (typeof d === 'string' ? d : d?.message) || fallback;
};

const audioPlayer = Sound;

const getVoicePath = (item) =>
  item?.VoiceNote || item?.voiceNote || item?.VoiceUrl || item?.voiceUrl || null;

const getVoiceDurationSeconds = (item) => {
  const raw = Number(firstDefined([item?.VoiceDuration, item?.voiceDuration], undefined));
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return raw >= 1000 ? Math.max(1, Math.round(raw / 1000)) : Math.round(raw);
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

function getRequestStatusLabel(status) {
  if (status === 'pending') return '● Pending';
  if (status === 'accepted') return '✓ Accepted';
  return '✕ Declined';
}

export default function TutorDashboard({ navigation, route }) {
  // Tutor data passed via navigation params
  const tutor = route?.params?.tutor || {};
  const tutorName = tutor?.name || tutor?.tname || 'Tutor';
  const tutorEmail = tutor?.email || '';
  const tutorId = Number(firstDefined([tutor?.id, tutor?.Id, tutor?.tuid, tutor?.Tuid], 0)) || 0;

  // ── Mode Switch: 'requests' | 'students' ─────────────
  const [activeTab, setActiveTab] = useState('students');

  // ── Requests State ──────────────────────────────────
  const [requests, setRequests] = useState([]);
  const [requestFilter, setRequestFilter] = useState('all'); // all | pending | accepted | rejected
  const [requestSearch, setRequestSearch] = useState('');

  // ── Students State ──────────────────────────────────
  const [students, setStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // ── Diary Quick View Modal State ────────────────────
  const [diaryModalVisible, setDiaryModalVisible] = useState(false);
  const [selectedStudentForDiary, setSelectedStudentForDiary] = useState(null);
  const [diaryCategory, setDiaryCategory] = useState('Homework'); // Homework | Note
  const [selectedDiarySubject, setSelectedDiarySubject] = useState('all');
  const [diaryEntries, setDiaryEntries] = useState([]);
  const [loadingDiary, setLoadingDiary] = useState(false);
  const [selectedNoteForRemarks, setSelectedNoteForRemarks] = useState(null);

  // ── Voice Note Playback State (Quick Diary Modal) ───
  const [playingDid, setPlayingDid] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playPosition, setPlayPosition] = useState(0);
  const [playDuration, setPlayDuration] = useState(0);
  // Tracks whether the audio player has started so we only stop it when needed.
  const audioStartedRef = useRef(false);
  // Tracks whether this screen is still mounted before updating playback state.
  const mountedRef = useRef(true);

  async function stopVoicePlayback() {
    audioPlayer.removePlayBackListener();
    audioPlayer.removePlaybackEndListener();
    if (audioStartedRef.current) {
      audioStartedRef.current = false;
      try {
        await audioPlayer.stopPlayer();
      } catch {
        // ignore if player was already stopped
      }
    }
    if (mountedRef.current) {
      setPlayingDid(null);
      setIsPlaying(false);
      setPlayPosition(0);
      setPlayDuration(0);
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      audioPlayer.removePlayBackListener();
      audioPlayer.removePlaybackEndListener();
      if (audioStartedRef.current) {
        audioStartedRef.current = false;
        audioPlayer.stopPlayer().catch(() => {});
      }
    };
  }, []);

  const toggleVoicePlayback = async (item) => {
    const voiceUrl = getVoiceUrl(getVoicePath(item));
    if (!voiceUrl) return;
    const diaryId = firstDefined([item.Did, item.did], undefined);

    try {
      if (playingDid === diaryId && audioStartedRef.current) {
        if (isPlaying) {
          await audioPlayer.pausePlayer();
          setIsPlaying(false);
        } else {
          await audioPlayer.resumePlayer();
          setIsPlaying(true);
        }
        return;
      }

      await stopVoicePlayback();
      setPlayingDid(diaryId);

      audioPlayer.addPlayBackListener((event) => {
        if (!mountedRef.current) return;
        setPlayPosition(event.currentPosition || 0);
        setPlayDuration(event.duration || 0);
        if (event.duration > 0 && event.currentPosition >= event.duration) {
          stopVoicePlayback();
        }
      });

      audioPlayer.addPlaybackEndListener(() => {
        stopVoicePlayback();
      });

      await audioPlayer.startPlayer(voiceUrl);
      audioStartedRef.current = true;
      setIsPlaying(true);
    } catch (err) {
      console.log('Tutor voice playback error:', err?.message || err);
      await stopVoicePlayback();
      Alert.alert('Could not play voice note', 'Check your connection and try again.');
    }
  };

  // ── Flexible Hours State ─────────────────────────────
  const [flexibleHours, setFlexibleHours] = useState([]);
  const [hoursModalVisible, setHoursModalVisible] = useState(false);
  const [draftSlots, setDraftSlots] = useState([]);
  const [loadingHours, setLoadingHours] = useState(false);
  const [savingHours, setSavingHours] = useState(false);
  const [customStartTime, setCustomStartTime] = useState('15:00:00');
  const [customEndTime, setCustomEndTime] = useState('16:00:00');
  const [timePickerTarget, setTimePickerTarget] = useState(null); // 'start' | 'end' | null

  // ── Load requests and assigned students ──────────────
  // Kept in useCallback because it is used inside useFocusEffect below.
  const loadData = useCallback(async () => {
    setLoadingStudents(true);
    try {
      let reqPromise = Promise.resolve({ data: [] });
      let enrolledPromise = Promise.resolve({ data: [] });
      let hoursPromise = Promise.resolve({ data: [] });

      if (tutorId > 0) {
        reqPromise = getParentRequests(tutorId).catch((err) => {
          console.log('Error fetching parent requests:', err.message);
          return { data: [] };
        });
        enrolledPromise = getTutorStudents(tutorId).catch((err) => {
          console.log('Error fetching tutor students:', err.message);
          return { data: [] };
        });
        hoursPromise = getTutorFlexibleHours(tutorId).catch((err) => {
          console.log('Error fetching flexible hours:', err.message);
          return { data: [] };
        });
      }

      const [reqRes, enrolledRes, hoursRes] = await Promise.all([
        reqPromise,
        enrolledPromise,
        hoursPromise,
      ]);

      setFlexibleHours(normalizeFlexibleHoursList(hoursRes?.data));
      const serverReqs = toRows(reqRes.data);
      const mappedRequests = [];

      for (let i = 0; i < serverReqs.length; i++) {
        const r = serverReqs[i];
        const sid = firstDefined([r.sid, r.Sid, r.stid, r.Stid], undefined);
        const cid = firstDefined([r.cid, r.Cid], undefined);
        const createdAt = firstDefined([r.createdAt, r.CreatedAt], undefined);
        const createdDate = createdAt ? new Date(createdAt) : null;
        const startTime = firstDefined([r.startTime, r.StartTime], undefined);
        const endTime = firstDefined([r.endTime, r.EndTime], undefined);
        const slotLabel = startTime && endTime ? formatSlotLabel(startTime, endTime) : '';
        const defaultClassName = cid ? `Class ${cid}` : 'Class';
        const formattedDate =
          createdDate && !Number.isNaN(createdDate.getTime())
            ? createdDate.toLocaleDateString()
            : '';

        mappedRequests.push({
          id: String(firstDefined([r.id, r.Id], undefined)),
          studentId: sid,
          studentName: firstDefined(
            [r.studentName, r.StudentName, r.stname, r.Stname],
            `Student #${sid}`
          ),
          studentPicture: firstDefined(
            [r.studentPicture, r.StudentPicture, r.picture, r.Picture],
            null
          ),
          className: firstDefined(
            [r.className, r.ClassName, r.classname, r.Classname],
            defaultClassName
          ),
          parentName: firstDefined([r.parentName, r.ParentName], 'Parent'),
          parentPhone: firstDefined([r.parentPhone, r.ParentPhone], ''),
          subject: firstDefined(
            [r.subjectName, r.SubjectName, r.subname, r.Subname],
            'Course Tuition'
          ),
          message: firstDefined([r.message, r.Message], ''),
          schedule: firstDefined([r.schedule, r.Schedule], slotLabel),
          fee: firstDefined([r.fee, r.Fee], ''),
          status: normalizeStatus(firstDefined([r.status, r.Status], undefined)),
          date: formattedDate,
          cid,
        });
      }
      setRequests(mappedRequests);

      const enrolled = toRows(enrolledRes.data);
      console.log('TutorDashboard tutorId:', tutorId);
      console.log('Tutor requests:', serverReqs.length, serverReqs[0]);
      console.log('Tutor students:', enrolled.length, enrolled[0]);

      // Merge enrolled students and accepted requests without duplicates
      const studentsByKey = {};
      const tutorStudents = [];

      for (let i = 0; i < enrolled.length; i++) {
        const s = enrolled[i];
        const sid = Number(firstDefined([s.sid, s.Sid, s.stid, s.Stid], 0));
        const name = firstDefined([s.sname, s.Sname, s.studentName, s.StudentName], undefined);
        if (!name) continue;

        const key = sid > 0 ? String(sid) : String(name);
        if (!hasKey(studentsByKey, key)) {
          const studentClass = firstDefined([s.cname, s.Cname, s.ClassName], undefined);
          const studentSection = firstDefined([s.section, s.Section, s.ClassSection], undefined);
          const studentObj = {
            sid: sid > 0 ? sid : name,
            sname: name,
            picture: firstDefined([s.picture, s.Picture, s.studentPicture], null),
            cid: firstDefined([s.cid, s.Cid], undefined),
            className: [studentClass, studentSection].filter(Boolean).join(' - ') || 'Class',
            subjectName: firstDefined([s.subjectName, s.SubjectName], ''),
            parentName: firstDefined([s.parentName, s.ParentName], ''),
            parentPhone: firstDefined([s.parentPhone, s.ParentPhone], ''),
            acceptedRequests: Number(firstDefined([s.acceptedRequests, s.AcceptedRequests], 1)) || 1,
          };
          studentsByKey[key] = studentObj;
          tutorStudents.push(studentObj);
        }
      }

      for (let i = 0; i < mappedRequests.length; i++) {
        const r = mappedRequests[i];
        if (r.status !== 'accepted' || r.studentId == null) continue;

        const key = String(r.studentId);
        if (!hasKey(studentsByKey, key)) {
          const studentObj = {
            sid: Number(r.studentId) || r.studentId,
            sname: r.studentName,
            picture: r.studentPicture || null,
            cid: r.cid,
            className: r.className,
            subjectName: r.subject || '',
            parentName: r.parentName || '',
            parentPhone: r.parentPhone || '',
            acceptedRequests: 1,
          };
          studentsByKey[key] = studentObj;
          tutorStudents.push(studentObj);
        } else if (r.subject) {
          const existing = studentsByKey[key];
          const rawParts = String(existing.subjectName || '').split(',');
          const parts = [];
          let alreadyListed = false;
          const lowerSubject = r.subject.toLowerCase();

          for (let j = 0; j < rawParts.length; j++) {
            const trimmed = rawParts[j].trim();
            if (trimmed) {
              parts.push(trimmed);
              if (trimmed.toLowerCase() === lowerSubject) {
                alreadyListed = true;
              }
            }
          }

          if (!alreadyListed) {
            parts.push(r.subject);
            existing.subjectName = parts.join(', ');
          }
        }
      }

      setStudents(tutorStudents);
    } catch (err) {
      console.log('Error loading data:', err.message);
      setRequests([]);
      setStudents([]);
    } finally {
      setLoadingStudents(false);
      setRefreshing(false);
    }
  }, [tutorId]);

  const openFlexibleHoursModal = async () => {
    setDraftSlots(flexibleHours);
    setTimePickerTarget(null);
    setHoursModalVisible(true);

    if (tutorId > 0) {
      setLoadingHours(true);
      try {
        const res = await getTutorFlexibleHours(tutorId);
        const latest = normalizeFlexibleHoursList(res?.data);
        setFlexibleHours(latest);
        setDraftSlots(latest);
      } catch (err) {
        console.log('Refresh flexible hours error:', err?.response?.data || err?.message);
      } finally {
        setLoadingHours(false);
      }
    }
  };

  const toggleDraftSlot = (slot) => {
    const exists = draftSlots.some(
      (s) => s.startTime === slot.startTime && s.endTime === slot.endTime
    );
    if (exists) {
      setDraftSlots((prev) =>
        prev.filter((s) => !(s.startTime === slot.startTime && s.endTime === slot.endTime))
      );
      return;
    }
    setDraftSlots((prev) => normalizeFlexibleHoursList([...prev, slot]));
  };

  const addCustomSlot = () => {
    if (toMinutes(customEndTime) <= toMinutes(customStartTime)) {
      Alert.alert('Invalid Time Range', 'End time must be after start time.');
      return;
    }
    const alreadyAdded = draftSlots.some(
      (s) => s.startTime === customStartTime && s.endTime === customEndTime
    );
    if (alreadyAdded) {
      Alert.alert('Already Added', 'This flexible time slot is already selected.');
      return;
    }
    const nextSlot = {
      startTime: customStartTime,
      endTime: customEndTime,
      label: formatSlotLabel(customStartTime, customEndTime),
    };
    setDraftSlots((prev) => normalizeFlexibleHoursList([...prev, nextSlot]));
  };

  const handleSaveFlexibleHours = async () => {
    if (!tutorId) {
      Alert.alert('Error', 'Tutor ID is missing. Please log in again.');
      return;
    }
    setSavingHours(true);
    try {
      const payload = draftSlots.map((s) => ({
        startTime: s.startTime,
        endTime: s.endTime,
      }));
      const res = await saveTutorFlexibleHours(tutorId, payload);
      const saved = normalizeFlexibleHoursList(firstDefined([res?.data], payload));
      setFlexibleHours(saved);
      setHoursModalVisible(false);
      Alert.alert(
        'Flexible Hours Saved',
        saved.length > 0
          ? `${saved.length} flexible hour slot${saved.length > 1 ? 's' : ''} saved. Parents can now select these hours.`
          : 'Your flexible hours have been cleared.'
      );
    } catch (err) {
      console.log('Save flexible hours error:', err?.response?.data || err.message);
      Alert.alert(
        'Could Not Save',
        getErrorMessage(err, 'Failed to save flexible hours. Please try again.')
      );
    } finally {
      setSavingHours(false);
    }
  };

  // Reload data whenever this screen comes back into focus.
  // useFocusEffect requires its callback to be wrapped in useCallback.
  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  // ── Requests Counts ─────────────────────────────────
  function calculateRequestCounts() {
    let pending = 0;
    let acceptedInRequests = 0;
    let rejected = 0;

    for (let i = 0; i < requests.length; i++) {
      const status = requests[i].status;
      if (status === 'pending') pending += 1;
      else if (status === 'accepted') acceptedInRequests += 1;
      else if (status === 'rejected') rejected += 1;
    }

    let acceptedFromStudents = 0;
    for (let i = 0; i < students.length; i++) {
      acceptedFromStudents += Number(students[i].acceptedRequests) || 1;
    }

    const accepted = Math.max(acceptedInRequests, acceptedFromStudents);
    return { all: requests.length, pending, accepted, rejected };
  }

  const requestCounts = calculateRequestCounts();

  // ── Filtered Requests ───────────────────────────────
  function getFilteredRequests() {
    const result = [];
    const searchQuery = requestSearch.toLowerCase();
    const hasSearch = requestSearch.trim().length > 0;

    for (let i = 0; i < requests.length; i++) {
      const item = requests[i];
      // Status filter
      if (requestFilter !== 'all' && item.status !== requestFilter) {
        continue;
      }
      // Text search
      if (hasSearch) {
        const matchStudent = item.studentName?.toLowerCase().includes(searchQuery);
        const matchParent = item.parentName?.toLowerCase().includes(searchQuery);
        const matchSubject = item.subject?.toLowerCase().includes(searchQuery);
        const matchClass = item.className?.toLowerCase().includes(searchQuery);
        if (!matchStudent && !matchParent && !matchSubject && !matchClass) {
          continue;
        }
      }
      result.push(item);
    }

    return result;
  }

  const filteredRequests = getFilteredRequests();

  // ── Filtered Students ───────────────────────────────
  function getFilteredStudents() {
    const result = [];
    const searchQuery = studentSearch.toLowerCase();
    const hasSearch = studentSearch.trim().length > 0;

    for (let i = 0; i < students.length; i++) {
      const item = students[i];
      // Text search
      if (hasSearch) {
        const matchName = item.sname?.toLowerCase().includes(searchQuery);
        const matchClass = item.className?.toLowerCase().includes(searchQuery);
        const matchId = String(item.sid).includes(searchQuery);
        if (!matchName && !matchClass && !matchId) {
          continue;
        }
      }
      result.push(item);
    }

    return result;
  }

  const filteredStudents = getFilteredStudents();

  // ── Request Actions (Accept / Reject) ───────────────
  const handleAcceptRequest = (req) => {
    Alert.alert(
      'Accept Tuition Request',
      `Are you sure you want to accept the tuition request for ${req.studentName} from parent ${req.parentName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Accept',
          style: 'default',
          onPress: async () => {
            try {
              const numId = Number(req.id);
              if (!isNaN(numId) && numId > 0) {
                // Backend accepts: pending | approved | rejected
                await updateTutorRequestStatus(numId, 'approved');
              } else {
                throw new Error('This request has no valid server ID.');
              }
              setRequests((prev) =>
                prev.map((r) =>
                  r.id === req.id ? { ...r, status: 'accepted' } : r
                )
              );
              loadData();
              Alert.alert(
                'Request Accepted',
                `You accepted ${req.studentName}. They are now in your student list.`
              );
            } catch (err) {
              console.log('Error accepting request:', err?.response?.data || err.message);
              Alert.alert(
                'Could not accept request',
                getErrorMessage(err, 'Please try again when you are connected to the server.')
              );
            }
          },
        },
      ]
    );
  };

  const handleRejectRequest = (req) => {
    Alert.alert(
      'Decline Tuition Request',
      `Are you sure you want to decline this request from parent ${req.parentName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Decline',
          style: 'destructive',
          onPress: async () => {
            try {
              const numId = Number(req.id);
              if (!isNaN(numId) && numId > 0) {
                await updateTutorRequestStatus(numId, 'rejected');
              } else {
                throw new Error('This request has no valid server ID.');
              }
              setRequests((prev) =>
                prev.map((r) =>
                  r.id === req.id ? { ...r, status: 'rejected' } : r
                )
              );
            } catch (err) {
              console.log('Error rejecting request:', err?.response?.data || err.message);
              Alert.alert(
                'Could not decline request',
                getErrorMessage(err, 'Please try again when you are connected to the server.')
              );
            }
          },
        },
      ]
    );
  };

  const handleReopenRequest = async (req) => {
    try {
      const numId = Number(req.id);
      if (!isNaN(numId) && numId > 0) {
        await updateTutorRequestStatus(numId, 'pending');
      } else {
        throw new Error('This request has no valid server ID.');
      }
      setRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: 'pending' } : r))
      );
      Alert.alert('Request Re-opened', 'This request is now back to pending status.');
    } catch (err) {
      console.log('Error reopening on server:', err?.response?.data || err.message);
      Alert.alert(
        'Could not reopen request',
        getErrorMessage(err, 'Please try again when you are connected to the server.')
      );
    }
  };

  const handleRemoveAcceptedRequest = (req) => {
    const numId = Number(req.id);
    if (!numId || Number.isNaN(numId)) {
      Alert.alert('Error', 'This request has no valid server ID.');
      return;
    }
    Alert.alert(
      'Remove Accepted Parent',
      `Remove ${req.parentName} (${req.studentName} — ${req.subject})? Their student diary will no longer be shown.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteParentRequest(numId);
              setRequests((prev) => prev.filter((r) => r.id !== req.id));
              await loadData();
              Alert.alert('Removed', 'Parent removed and diary access revoked.');
            } catch (err) {
              Alert.alert(
                'Could not remove',
                getErrorMessage(err, 'Please try again when connected to the server.')
              );
            }
          },
        },
      ]
    );
  };

  const handleRemoveStudent = (student) => {
    const sid = Number(student?.sid);
    if (!tutorId || !sid) return;
    Alert.alert(
      'Remove Accepted Student',
      `Remove ${student.sname}${student.parentName ? ` (Parent: ${student.parentName})` : ''} from your students? Their diary will no longer be shown.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeTutorStudent(tutorId, sid);
              setStudents((prev) => prev.filter((s) => Number(s.sid) !== sid));
              await loadData();
              Alert.alert('Removed', `${student.sname} has been removed from your list.`);
            } catch (err) {
              Alert.alert(
                'Could not remove',
                getErrorMessage(err, 'Please try again when connected to the server.')
              );
            }
          },
        },
      ]
    );
  };

  // ── Open Student Diary ──────────────────────────────
  const openStudentDiaryScreen = (student) => {
    // Pass tutor role + assigned subjects so StudentDiary shows only subjects assigned to this tutor
    const assignedSubjects = String(student.subjectName || student.subject || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    navigation.navigate('studentdiary', {
      child: {
        sid: student.sid || student.studentId,
        sname: student.sname || student.studentName,
        picture: student.picture || student.studentPicture || null,
        cname: student.className || student.cname || `Class ${student.cid || 1}`,
        cid: student.cid,
      },
      viewerRole: 'tutor',
      tutorId,
      tutorName,
      assignedSubjects,
    });
  };

  // ── In-Screen Quick Diary Viewer ────────────────────
  const openDiaryQuickView = (student) => {
    setSelectedStudentForDiary(student);
    setDiaryCategory('Homework');
    setSelectedDiarySubject('all');
    setDiaryEntries([]); // avoid flashing the previous student's entries
    setDiaryModalVisible(true);
    fetchDiaryForStudent(student, 'Homework');
  };

  const fetchDiaryForStudent = async (student, category) => {
    if (!tutorId) {
      setDiaryEntries([]);
      return;
    }
    setLoadingDiary(true);
    try {
      const res = await getStudentDiarybyTutor(tutorId);
      const rows = toRows(res.data);

      // lowercase and strip all whitespace so "Home Work" == "HomeWork"
      const norm = (v) => String(firstDefined([v], '')).toLowerCase().replace(/\s+/g, '');
      const targetSid = Number(firstDefined([student?.sid, student?.studentId], 0));
      const studentName = norm(firstDefined([student?.sname, student?.studentName], ''));
      const wantedCategory = norm(category);

      const filtered = [];
      for (let i = 0; i < rows.length; i++) {
        const e = rows[i];
        const entrySid = Number(firstDefined([e.Sid, e.sid, e.Stid, e.stid], 0));
        const entryName = norm(firstDefined([e.StudentName, e.studentName], ''));
        const entryCategory = norm(firstDefined([e.Category, e.category], ''));
        const matchesStudent =
          targetSid > 0 && entrySid > 0
            ? entrySid === targetSid
            : entryName === studentName;
        if (matchesStudent && entryCategory === wantedCategory) {
          filtered.push(e);
        }
      }

      filtered.sort((a, b) => {
        const dateA = firstDefined([a.DDate, a.ddate], 0);
        const dateB = firstDefined([b.DDate, b.ddate], 0);
        const dateDiff = new Date(dateB) - new Date(dateA);
        if (dateDiff !== 0) return dateDiff;
        const idA = Number(firstDefined([a.Did, a.did], 0));
        const idB = Number(firstDefined([b.Did, b.did], 0));
        return idB - idA;
      });

      setDiaryEntries(filtered);
    } catch (err) {
      console.log('Diary fetch error:', err?.response?.data || err.message);
      setDiaryEntries([]);
    } finally {
      setLoadingDiary(false);
    }
  };

  const handleDiaryCategoryChange = (category) => {
    stopVoicePlayback();
    setDiaryCategory(category);
    if (selectedStudentForDiary) {
      fetchDiaryForStudent(selectedStudentForDiary, category);
    }
  };

  const rawAssignedSubjects =
    selectedStudentForDiary?.subjectName || selectedStudentForDiary?.subject || '';
  const assignedDiarySubjects = String(rawAssignedSubjects)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  function getVisibleDiaryEntries() {
    if (selectedDiarySubject === 'all') {
      return diaryEntries;
    }
    const wanted = selectedDiarySubject.toLowerCase();
    const result = [];
    for (let i = 0; i < diaryEntries.length; i++) {
      const e = diaryEntries[i];
      const sname = String(firstDefined([e.SubjectName, e.subjectName], ''))
        .trim()
        .toLowerCase();
      if (sname === wanted) {
        result.push(e);
      }
    }
    return result;
  }

  const visibleDiaryEntries = getVisibleDiaryEntries();

  // ── Logout ──────────────────────────────────────────
  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout from Tutor Portal?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: () => {
          navigation.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          });
        },
      },
    ]);
  };

  // ── Button Helpers for Modals and Tabs ──────────────
  function handleShowParentContact(item) {
    Alert.alert(
      'Parent Contact Details',
      `Name: ${item.parentName}\nPhone: ${item.parentPhone}\nSchedule: ${item.schedule}`
    );
  }

  function handleSelectStudentsTab() {
    setActiveTab('students');
    loadData();
  }

  function handleCloseDiaryModal() {
    stopVoicePlayback();
    setDiaryModalVisible(false);
  }

  function handleOpenFullDiaryFromModal() {
    stopVoicePlayback();
    setDiaryModalVisible(false);
    if (selectedStudentForDiary) {
      openStudentDiaryScreen(selectedStudentForDiary);
    }
  }

  function handleRemarkAdded(did) {
    setDiaryEntries((prev) =>
      prev.map((entry) => {
        const entryDid = Number(firstDefined([entry.Did, entry.did], 0));
        if (entryDid === Number(did)) {
          const currentCount = Number(firstDefined([entry.RemarkCount, entry.remarkCount], 0));
          return {
            ...entry,
            RemarkCount: currentCount + 1,
          };
        }
        return entry;
      })
    );
  }

  function handleSelectTimeOption(item) {
    if (timePickerTarget === 'start') {
      setCustomStartTime(item.timeSpan);
      if (toMinutes(customEndTime) <= toMinutes(item.timeSpan)) {
        const nextIdx = CUSTOM_TIME_OPTIONS.findIndex(
          (o) => toMinutes(o.timeSpan) >= toMinutes(item.timeSpan) + 60
        );
        if (nextIdx >= 0) {
          setCustomEndTime(CUSTOM_TIME_OPTIONS[nextIdx].timeSpan);
        }
      }
    } else {
      setCustomEndTime(item.timeSpan);
    }
    setTimePickerTarget(null);
  }

  function renderTimeOption({ item }) {
    const active =
      timePickerTarget === 'start'
        ? customStartTime === item.timeSpan
        : customEndTime === item.timeSpan;

    return (
      <TouchableOpacity
        style={[
          styles.timeOptionRow,
          active && styles.timeOptionRowActive,
        ]}
        onPress={() => handleSelectTimeOption(item)}
      >
        <Text
          style={[
            styles.timeOptionText,
            active && styles.timeOptionTextActive,
          ]}
        >
          {item.label}
        </Text>
      </TouchableOpacity>
    );
  }

  function renderDiaryEntryCard(item, idx) {
    const ddate = firstDefined([item.DDate, item.ddate], undefined);
    const parsed = ddate ? new Date(ddate) : null;
    const classLine = [
      firstDefined([item.ClassName, item.className], undefined),
      firstDefined([item.ClassSection, item.classSection], undefined),
    ]
      .filter(Boolean)
      .join(' - ');
    const diaryId = firstDefined([item.Did, item.did], undefined);
    const teacherName = firstDefined([item.TeacherName, item.teacherName], '');
    const descText = String(firstDefined([item.Description, item.description], '')).trim();
    const hasVoice = Boolean(getVoicePath(item));
    const isThisPlaying = playingDid === diaryId;
    const totalSecs =
      isThisPlaying && playDuration > 0
        ? Math.round(playDuration / 1000)
        : getVoiceDurationSeconds(item);
    const currentSecs = isThisPlaying ? Math.round(playPosition / 1000) : 0;
    const metaLine = [teacherName, classLine].filter(Boolean).join(' • ');
    const subjectTitle = firstDefined([item.SubjectName, item.subjectName], 'Subject');
    const remarkCount = Number(firstDefined([item.RemarkCount, item.remarkCount], 0));
    const remarkLabel = remarkCount > 0 ? `💬 Remarks (${remarkCount})` : '💬 Remarks';

    let descriptionElement = null;
    if (descText) {
      descriptionElement = <Text style={styles.diaryDesc}>{descText}</Text>;
    } else if (!hasVoice) {
      descriptionElement = <Text style={styles.diaryDesc}>No description</Text>;
    }

    let playButtonLabel = '▶ Listen Voice';
    if (isThisPlaying && isPlaying) {
      playButtonLabel = '⏸ Pause';
    } else if (isThisPlaying) {
      playButtonLabel = '▶ Resume';
    }

    let voiceTimerLabel = '🎤 Voice note';
    if (isThisPlaying) {
      voiceTimerLabel = `${formatVoiceTime(currentSecs)} / ${formatVoiceTime(totalSecs)}`;
    } else if (totalSecs > 0) {
      voiceTimerLabel = `🎤 ${formatVoiceTime(totalSecs)}`;
    }

    return (
      <View key={firstDefined([diaryId], idx)} style={styles.diaryCard}>
        <View style={styles.diaryCardHeader}>
          <Text style={styles.diarySubject}>{subjectTitle}</Text>
          {parsed && !Number.isNaN(parsed.getTime()) ? (
            <Text style={styles.diaryDate}>{parsed.toLocaleDateString()}</Text>
          ) : null}
        </View>
        {descriptionElement}
        {hasVoice ? (
          <View style={styles.voiceBox}>
            <TouchableOpacity
              style={[
                styles.voicePlayBtn,
                isThisPlaying && isPlaying && styles.voicePlayBtnActive,
              ]}
              onPress={() => toggleVoicePlayback(item)}
            >
              <Text style={styles.voicePlayBtnText}>{playButtonLabel}</Text>
            </TouchableOpacity>
            <Text style={styles.voiceTimerText}>{voiceTimerLabel}</Text>
            {isThisPlaying ? (
              <TouchableOpacity style={styles.voiceStopBtn} onPress={stopVoicePlayback}>
                <Text style={styles.voiceStopBtnText}>■</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
        {metaLine ? <Text style={styles.diaryTeacher}>{metaLine}</Text> : null}
        {diaryCategory === 'Note' ? (
          <TouchableOpacity
            style={styles.noteRemarksBtn}
            onPress={() => setSelectedNoteForRemarks(item)}
          >
            <Text style={styles.noteRemarksBtnText}>{remarkLabel}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  function renderDiaryModalContent() {
    if (loadingDiary) {
      return (
        <View style={styles.modalLoader}>
          <ActivityIndicator size="small" color="#2563EB" />
          <Text style={styles.loadingText}>Fetching diary entries...</Text>
        </View>
      );
    }

    if (visibleDiaryEntries.length === 0) {
      return (
        <View style={styles.modalEmpty}>
          <Text style={styles.modalEmptyIcon}>📝</Text>
          <Text style={styles.modalEmptyTitle}>No {diaryCategory} Today</Text>
          <Text style={styles.modalEmptyText}>
            {selectedDiarySubject !== 'all'
              ? `No ${diaryCategory.toLowerCase()} posted today for ${selectedDiarySubject}.`
              : `No ${diaryCategory.toLowerCase()} posted today for your assigned subject(s).`}
          </Text>
        </View>
      );
    }

    return (
      <ScrollView
        style={styles.modalScroll}
        contentContainerStyle={{ paddingBottom: 16 }}
      >
        {visibleDiaryEntries.map(renderDiaryEntryCard)}
      </ScrollView>
    );
  }

  // ── Render Request Card ─────────────────────────────
  const renderRequestItem = ({ item }) => {
    const isPending = item.status === 'pending';
    const isAccepted = item.status === 'accepted';
    const isRejected = item.status === 'rejected';

    return (
      <View style={styles.card}>
        {/* Top Header: Student & Status Badge */}
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <StudentAvatar
              picture={item.studentPicture}
              name={item.studentName || 'S'}
              size={40}
            />
            <View>
              <Text style={styles.studentNameTitle}>{item.studentName}</Text>
              <Text style={styles.classSubtitle}>{item.className}</Text>
            </View>
          </View>

          {/* Status Badge */}
          <View
            style={[
              styles.statusBadge,
              isPending && styles.statusBadgePending,
              isAccepted && styles.statusBadgeAccepted,
              isRejected && styles.statusBadgeRejected,
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                isPending && styles.statusTextPending,
                isAccepted && styles.statusTextAccepted,
                isRejected && styles.statusTextRejected,
              ]}
            >
              {getRequestStatusLabel(item.status)}
            </Text>
          </View>
        </View>

        {/* Subject Requested */}
        <View style={styles.subjectBox}>
          <Text style={styles.subjectLabel}>Subject Required:</Text>
          <Text style={styles.subjectValue}>{item.subject}</Text>
        </View>

        {/* Message / Parent Note */}
        {item.message ? (
          <View style={styles.messageBox}>
            <Text style={styles.messageQuotes}>“</Text>
            <Text style={styles.messageText}>{item.message}</Text>
          </View>
        ) : null}

        {/* Meta Info: Parent, Phone, Fee, Time */}
        <View style={styles.metaGrid}>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>👤 Parent:</Text>
            <Text style={styles.metaValue}>{item.parentName}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>📞 Contact:</Text>
            <Text style={styles.metaValue}>{item.parentPhone}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>⏰ Schedule:</Text>
            <Text style={styles.metaValue}>{item.schedule}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>💰 Fee Offer:</Text>
            <Text style={styles.metaValueHighlight}>{item.fee}</Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.cardActions}>
          {isPending && (
            <View style={styles.actionBtnRow}>
              <TouchableOpacity
                style={[styles.btn, styles.btnReject]}
                onPress={() => handleRejectRequest(item)}
                activeOpacity={0.8}
              >
                <Text style={styles.btnRejectText}>✕ Reject</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.btn, styles.btnAccept]}
                onPress={() => handleAcceptRequest(item)}
                activeOpacity={0.8}
              >
                <Text style={styles.btnAcceptText}>✓ Accept</Text>
              </TouchableOpacity>
            </View>
          )}

          {isAccepted && (
            <View style={styles.acceptedRow}>
              <TouchableOpacity
                style={[styles.btn, styles.btnDiaryDirect]}
                onPress={() => openStudentDiaryScreen(item)}
                activeOpacity={0.8}
              >
                <Text style={styles.btnDiaryDirectText}>
                  📖 View Diary
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.btn, styles.btnContact]}
                onPress={() => handleShowParentContact(item)}
                activeOpacity={0.8}
              >
                <Text style={styles.btnContactText}>📞 Contact</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.btn, styles.btnReject]}
                onPress={() => handleRemoveAcceptedRequest(item)}
                activeOpacity={0.8}
              >
                <Text style={styles.btnRejectText}>Remove</Text>
              </TouchableOpacity>
            </View>
          )}

          {isRejected && (
            <View style={styles.rejectedRow}>
              <Text style={styles.rejectedNote}>Request was declined</Text>
              <TouchableOpacity
                onPress={() => handleReopenRequest(item)}
                style={styles.btnReopen}
              >
                <Text style={styles.btnReopenText}>Re-open Request</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    );
  };

  // ── Render Student Card ─────────────────────────────
  const renderStudentItem = ({ item }) => {
    return (
      <View style={styles.studentCard}>
        <TouchableOpacity
          style={styles.studentCardLeft}
          onPress={() => openDiaryQuickView(item)}
          activeOpacity={0.7}
        >
          <StudentAvatar
            picture={item.picture || item.studentPicture}
            name={item.sname}
            size={46}
          />
          <View style={styles.studentDetails}>
            <Text style={styles.studentName}>{item.sname}</Text>
            <View style={styles.studentPillsRow}>
              <View style={styles.classPill}>
                <Text style={styles.classPillText}>
                  {item.className || `Class ${item.cid || 'N/A'}`}
                </Text>
              </View>
              <Text style={styles.studentIdText}>Roll #{item.sid}</Text>
            </View>
            {item.subjectName ? (
              <Text style={styles.studentIdText} numberOfLines={1}>
                Subject: {item.subjectName}
              </Text>
            ) : null}
          </View>
        </TouchableOpacity>

        {/* Diary & Remove Actions */}
        <View style={styles.studentCardRight}>
          <TouchableOpacity
            style={styles.viewDiaryButton}
            onPress={() => openDiaryQuickView(item)}
            activeOpacity={0.75}
          >
            <Text style={styles.viewDiaryButtonText}>Diary 📓</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.removeStudentBtn}
            onPress={() => handleRemoveStudent(item)}
            activeOpacity={0.75}
          >
            <Text style={styles.removeStudentBtnText}>Remove</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // ── Main Render ─────────────────────────────────────
  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F4F7FB" />

      {/* ── Top Header ── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.tutorAvatar}>
            <Text style={styles.tutorAvatarText}>
              {tutorName.charAt(0)?.toUpperCase() || 'T'}
            </Text>
          </View>
          <View>
            <Text style={styles.headerGreeting}>TUTOR PORTAL</Text>
            <Text style={styles.headerTitle}>Welcome, {tutorName}</Text>
            {tutorEmail ? (
              <Text style={styles.headerEmail}>{tutorEmail}</Text>
            ) : null}
          </View>
        </View>

        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={handleLogout}
          activeOpacity={0.7}
        >
          <Text style={styles.logoutBtnText}>Logout</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.schoolRequestButton}
        onPress={() => navigation.navigate('RequestToSchool', { tutor })}
        activeOpacity={0.85}
      >
        <Text style={styles.schoolRequestButtonText}>Request to School</Text>
        <Text style={styles.schoolRequestButtonArrow}>›</Text>
      </TouchableOpacity>

      {/* ── Flexible Hours Card ── */}
      <TouchableOpacity
        style={styles.flexHoursCard}
        onPress={openFlexibleHoursModal}
        activeOpacity={0.85}
      >
        <View style={styles.flexHoursTopRow}>
          <View style={styles.flexHoursTitleWrap}>
            <Text style={styles.flexHoursTitle}>🕒 Flexible Hours</Text>
            <Text style={styles.flexHoursSubtitle}>
              {flexibleHours.length > 0
                ? `${flexibleHours.length} tutoring slot${flexibleHours.length > 1 ? 's' : ''} visible to parents`
                : 'Set your available tutoring hours for parents'}
            </Text>
          </View>
          <View style={styles.flexHoursActionBadge}>
            <Text style={styles.flexHoursActionText}>
              {flexibleHours.length > 0 ? 'Edit Hours' : 'Set Hours'}
            </Text>
          </View>
        </View>

        {flexibleHours.length > 0 ? (
          <View style={styles.flexHoursPreviewWrap}>
            {flexibleHours.map((slot) => (
              <View
                key={`${slot.startTime}-${slot.endTime}`}
                style={styles.flexHoursPreviewChip}
              >
                <Text style={styles.flexHoursPreviewChipText}>{slot.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </TouchableOpacity>

      {/* ── Top Stat Banner ── */}
      <View style={styles.statsBanner}>
        <View style={styles.statBox}>
          <Text style={styles.statNumber}>{requestCounts.pending}</Text>
          <Text style={styles.statLabel}>Pending Req</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: '#16A34A' }]}>
            {requestCounts.accepted}
          </Text>
          <Text style={styles.statLabel}>Accepted</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statBox}>
          <Text style={[styles.statNumber, { color: '#2563EB' }]}>
            {students.length}
          </Text>
          <Text style={styles.statLabel}>My Students</Text>
        </View>
      </View>

      {/* ── PRIMARY 2-BUTTON SEGMENT NAVIGATION ── */}
      <View style={styles.segmentContainer}>
        {/* Button 1: Open Parent Requests screen */}
        <TouchableOpacity
          style={[
            styles.segmentBtn,
            activeTab === 'requests' && styles.segmentBtnActive,
          ]}
          onPress={() => navigation.navigate('parentRequest', { tutor })}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.segmentBtnText,
              activeTab === 'requests' && styles.segmentBtnTextActive,
            ]}
          >
            📬 Parent Requests
          </Text>
          {requestCounts.pending > 0 && (
            <View
              style={[
                styles.badgeCounter,
                activeTab === 'requests'
                  ? styles.badgeCounterActive
                  : styles.badgeCounterInactive,
              ]}
            >
              <Text
                style={[
                  styles.badgeCounterText,
                  activeTab === 'requests' && styles.badgeCounterTextActive,
                ]}
              >
                {requestCounts.pending}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Button 2: My Students */}
        <TouchableOpacity
          style={[
            styles.segmentBtn,
            activeTab === 'students' && styles.segmentBtnActive,
          ]}
          onPress={handleSelectStudentsTab}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.segmentBtnText,
              activeTab === 'students' && styles.segmentBtnTextActive,
            ]}
          >
            👥 My Students
          </Text>
          <View
            style={[
              styles.badgeCounter,
              activeTab === 'students'
                ? styles.badgeCounterActive
                : styles.badgeCounterInactive,
            ]}
          >
            <Text
              style={[
                styles.badgeCounterText,
                activeTab === 'students' && styles.badgeCounterTextActive,
              ]}
            >
              {students.length}
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* ── TAB 1: PARENT REQUESTS VIEW ── */}
      {activeTab === 'requests' && (
        <View style={styles.tabContent}>
          {/* Search Bar */}
          <View style={styles.searchBox}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search by student, parent, or subject..."
              placeholderTextColor="#94A3B8"
              value={requestSearch}
              onChangeText={setRequestSearch}
              clearButtonMode="while-editing"
            />
            {requestSearch.length > 0 && (
              <TouchableOpacity onPress={() => setRequestSearch('')}>
                <Text style={styles.clearSearchText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Status Filter Chips */}
          <View style={styles.filterRow}>
            {[
              { key: 'all', label: `All (${requestCounts.all})` },
              { key: 'pending', label: `Pending (${requestCounts.pending})` },
              { key: 'accepted', label: `Accepted (${requestCounts.accepted})` },
              { key: 'rejected', label: `Declined (${requestCounts.rejected})` },
            ].map((f) => {
              const selected = requestFilter === f.key;
              return (
                <TouchableOpacity
                  key={f.key}
                  style={[
                    styles.filterChip,
                    selected && styles.filterChipActive,
                  ]}
                  onPress={() => setRequestFilter(f.key)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      selected && styles.filterChipTextActive,
                    ]}
                  >
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* List of Requests */}
          <FlatList
            data={filteredRequests}
            keyExtractor={(item) => item.id}
            renderItem={renderRequestItem}
            contentContainerStyle={styles.listContainer}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyIcon}>📭</Text>
                <Text style={styles.emptyTitle}>No Requests Found</Text>
                <Text style={styles.emptyText}>
                  {requestSearch
                    ? 'No requests match your current search criteria.'
                    : `No ${requestFilter !== 'all' ? requestFilter : ''} tuition requests available.`}
                </Text>
              </View>
            }
          />
        </View>
      )}

      {/* ── TAB 2: MY STUDENTS VIEW ── */}
      {activeTab === 'students' && (
        <View style={styles.tabContent}>
          {/* Search Bar */}
          <View style={styles.searchBox}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search students by name, roll no, or class..."
              placeholderTextColor="#94A3B8"
              value={studentSearch}
              onChangeText={setStudentSearch}
              clearButtonMode="while-editing"
            />
            {studentSearch.length > 0 && (
              <TouchableOpacity onPress={() => setStudentSearch('')}>
                <Text style={styles.clearSearchText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Info callout */}
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerIcon}>💡</Text>
            <Text style={styles.infoBannerText}>
              Tap on any student to open and review their specific school diary.
            </Text>
          </View>

          {/* Loading indicator */}
          {loadingStudents ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#2563EB" />
              <Text style={styles.loadingText}>Loading students roster...</Text>
            </View>
          ) : (
            <FlatList
              data={filteredStudents}
              keyExtractor={(item) => String(item.sid)}
              renderItem={renderStudentItem}
              contentContainerStyle={styles.listContainer}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
              }
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyIcon}>👥</Text>
                  <Text style={styles.emptyTitle}>No Students Found</Text>
                  <Text style={styles.emptyText}>
                    {studentSearch
                      ? 'No students match your search.'
                      : 'No students enrolled at this time.'}
                  </Text>
                </View>
              }
            />
          )}
        </View>
      )}

      {/* ── IN-SCREEN QUICK DIARY MODAL ── */}
      <Modal
        visible={diaryModalVisible}
        animationType="slide"
        transparent
        onRequestClose={handleCloseDiaryModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View style={styles.flexOne}>
                <Text style={styles.modalTitle}>
                  📖 {selectedStudentForDiary?.sname || selectedStudentForDiary?.studentName}'s Today's Diary
                </Text>
                <Text style={styles.modalSubtitle}>
                  {[
                    selectedStudentForDiary?.className || 'Student Diary Details',
                    assignedDiarySubjects.length > 0
                      ? `Assigned: ${assignedDiarySubjects.join(', ')}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleCloseDiaryModal}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Assigned Subject Filter Chips */}
            {assignedDiarySubjects.length > 0 ? (
              <View style={styles.diarySubjectFilterRow}>
                {assignedDiarySubjects.length > 1 ? (
                  <TouchableOpacity
                    style={[
                      styles.diarySubjectChip,
                      selectedDiarySubject === 'all' && styles.diarySubjectChipActive,
                    ]}
                    onPress={() => setSelectedDiarySubject('all')}
                  >
                    <Text
                      style={[
                        styles.diarySubjectChipText,
                        selectedDiarySubject === 'all' && styles.diarySubjectChipTextActive,
                      ]}
                    >
                      All Assigned
                    </Text>
                  </TouchableOpacity>
                ) : null}
                {assignedDiarySubjects.map((sub) => {
                  const active =
                    assignedDiarySubjects.length === 1 || selectedDiarySubject === sub;
                  return (
                    <TouchableOpacity
                      key={sub}
                      style={[
                        styles.diarySubjectChip,
                        active && styles.diarySubjectChipActive,
                      ]}
                      onPress={() =>
                        setSelectedDiarySubject(assignedDiarySubjects.length === 1 ? 'all' : sub)
                      }
                    >
                      <Text
                        style={[
                          styles.diarySubjectChipText,
                          active && styles.diarySubjectChipTextActive,
                        ]}
                      >
                        📘 {sub}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            {/* Category Tabs: Homework / Note */}
            <View style={styles.modalTabs}>
              <TouchableOpacity
                style={[
                  styles.modalTabBtn,
                  diaryCategory === 'Homework' && styles.modalTabBtnActive,
                ]}
                onPress={() => handleDiaryCategoryChange('Homework')}
              >
                <Text
                  style={[
                    styles.modalTabText,
                    diaryCategory === 'Homework' && styles.modalTabTextActive,
                  ]}
                >
                  📝 Homework
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalTabBtn,
                  diaryCategory === 'Note' && styles.modalTabBtnActive,
                ]}
                onPress={() => handleDiaryCategoryChange('Note')}
              >
                <Text
                  style={[
                    styles.modalTabText,
                    diaryCategory === 'Note' && styles.modalTabTextActive,
                  ]}
                >
                  📌 Notes
                </Text>
              </TouchableOpacity>
            </View>

            {/* Modal Diary Content */}
            {renderDiaryModalContent()}

            {/* Open Full Screen Button */}
            <TouchableOpacity
              style={styles.modalFullBtn}
              onPress={handleOpenFullDiaryFromModal}
            >
              <Text style={styles.modalFullBtnText}>
                Open Full Diary Screen ↗
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <NoteRemarksModal
        visible={selectedNoteForRemarks !== null}
        note={selectedNoteForRemarks}
        onClose={() => setSelectedNoteForRemarks(null)}
        canAdd
        authorRole="tutor"
        authorId={tutorId}
        authorName={tutorName}
        onRemarkAdded={handleRemarkAdded}
      />

      {/* ── SET FLEXIBLE HOURS MODAL ── */}
      <Modal
        visible={hoursModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setHoursModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.flexModalContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.flexOne}>
                <Text style={styles.modalTitle}>🕒 Set Flexible Hours</Text>
                <Text style={styles.modalSubtitle}>
                  Parents will see and choose from these tutoring hours
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setHoursModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {loadingHours ? (
                <ActivityIndicator size="small" color="#2563EB" style={styles.flexHoursLoader} />
              ) : null}

              {/* Selected Slots Summary */}
              <View style={styles.flexSectionHeaderRow}>
                <Text style={styles.flexSectionLabel}>
                  Selected Flexible Hours ({draftSlots.length})
                </Text>
                {draftSlots.length > 0 ? (
                  <TouchableOpacity
                    onPress={() => setDraftSlots([])}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.clearHoursText}>Clear All</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {draftSlots.length === 0 ? (
                <Text style={styles.flexEmptyNote}>
                  No hours selected yet. Tap quick slots below or add a custom time range.
                </Text>
              ) : (
                <View style={styles.flexChipGrid}>
                  {draftSlots.map((slot) => (
                    <TouchableOpacity
                      key={`${slot.startTime}-${slot.endTime}`}
                      style={styles.selectedHourChip}
                      onPress={() => toggleDraftSlot(slot)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.selectedHourChipText}>{slot.label}</Text>
                      <Text style={styles.selectedHourRemove}>✕</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* Quick 1-Hour Slots */}
              <Text style={styles.flexSectionLabel}>Quick 1-Hour Slots</Text>
              <View style={styles.flexChipGrid}>
                {PRESET_FLEXIBLE_SLOTS.map((slot) => {
                  const isSelected = draftSlots.some(
                    (s) => s.startTime === slot.startTime && s.endTime === slot.endTime
                  );
                  return (
                    <TouchableOpacity
                      key={slot.label}
                      style={[
                        styles.presetSlotChip,
                        isSelected && styles.presetSlotChipActive,
                      ]}
                      onPress={() => toggleDraftSlot(slot)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.presetSlotText,
                          isSelected && styles.presetSlotTextActive,
                        ]}
                      >
                        {slot.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Custom Flexible Range */}
              <Text style={styles.flexSectionLabel}>Add Custom Time Range</Text>
              <View style={styles.customRangeRow}>
                <TouchableOpacity
                  style={styles.timeBoxBtn}
                  onPress={() => setTimePickerTarget('start')}
                >
                  <Text style={styles.timeBoxLabel}>From</Text>
                  <Text style={styles.timeBoxValue}>
                    {formatTimeLabel(customStartTime)}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.timeBoxBtn}
                  onPress={() => setTimePickerTarget('end')}
                >
                  <Text style={styles.timeBoxLabel}>To</Text>
                  <Text style={styles.timeBoxValue}>
                    {formatTimeLabel(customEndTime)}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.addCustomBtn}
                  onPress={addCustomSlot}
                  activeOpacity={0.85}
                >
                  <Text style={styles.addCustomBtnText}>+ Add</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <TouchableOpacity
              style={[styles.saveHoursBtn, savingHours && styles.btnDisabled]}
              onPress={handleSaveFlexibleHours}
              disabled={savingHours}
              activeOpacity={0.85}
            >
              {savingHours ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveHoursBtnText}>Save Flexible Hours</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* In-Modal Time Picker Overlay (replaces nested Modal which breaks on iOS) */}
          {timePickerTarget !== null ? (
            <TouchableOpacity
              style={styles.timePickerOverlay}
              activeOpacity={1}
              onPress={() => setTimePickerTarget(null)}
            >
              <View
                style={styles.timePickerCard}
                onStartShouldSetResponder={() => true}
              >
                <View style={styles.timePickerHeaderRow}>
                  <Text style={styles.timePickerTitle}>
                    {timePickerTarget === 'start'
                      ? 'Select Start Time'
                      : 'Select End Time'}
                  </Text>
                  <TouchableOpacity onPress={() => setTimePickerTarget(null)}>
                    <Text style={styles.modalCloseText}>✕</Text>
                  </TouchableOpacity>
                </View>
                <FlatList
                  data={CUSTOM_TIME_OPTIONS}
                  keyExtractor={(item) => item.timeSpan}
                  renderItem={renderTimeOption}
                />
              </View>
            </TouchableOpacity>
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ─── STYLES ─────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },

  // ── Header ──
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tutorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
      },
      android: { elevation: 3 },
    }),
  },
  tutorAvatarText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  headerGreeting: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 0.8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerEmail: {
    fontSize: 12,
    color: '#64748B',
  },
  schoolRequestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#2563EB',
  },
  schoolRequestButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  schoolRequestButtonArrow: {
    color: '#FFFFFF',
    fontSize: 24,
    lineHeight: 24,
  },
  logoutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  logoutBtnText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '700',
  },

  // ── Stats Banner ──
  statsBanner: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    justifyContent: 'space-around',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
      },
      android: { elevation: 2 },
    }),
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '800',
    color: '#D97706',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
  },

  // ── 2-Button Segment Switcher ──
  segmentContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 10,
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
    gap: 6,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  segmentBtnActive: {
    backgroundColor: '#2563EB',
    ...Platform.select({
      ios: {
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
      },
      android: { elevation: 3 },
    }),
  },
  segmentBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  segmentBtnTextActive: {
    color: '#FFFFFF',
  },
  badgeCounter: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    minWidth: 20,
    alignItems: 'center',
  },
  badgeCounterActive: {
    backgroundColor: '#FFFFFF',
  },
  badgeCounterInactive: {
    backgroundColor: '#CBD5E1',
  },
  badgeCounterText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
  },
  badgeCounterTextActive: {
    color: '#2563EB',
  },

  // ── Tab Content Container ──
  tabContent: {
    flex: 1,
  },

  // ── Search & Filter ──
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchIcon: {
    fontSize: 15,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 0,
  },
  clearSearchText: {
    fontSize: 14,
    color: '#94A3B8',
    padding: 4,
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 8,
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  filterChipActive: {
    backgroundColor: '#1E293B',
    borderColor: '#1E293B',
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },

  // ── Info Callout ──
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 8,
  },
  infoBannerIcon: {
    fontSize: 14,
  },
  infoBannerText: {
    fontSize: 12,
    color: '#1E40AF',
    fontWeight: '500',
    flex: 1,
  },

  // ── Lists ──
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 12,
  },

  // ── Request Card ──
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
      },
      android: { elevation: 2 },
    }),
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  studentAvatarMini: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentAvatarTextMini: {
    color: '#1D4ED8',
    fontSize: 16,
    fontWeight: '700',
  },
  studentNameTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  classSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },

  // ── Status Badges ──
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgePending: {
    backgroundColor: '#FEF3C7',
  },
  statusBadgeAccepted: {
    backgroundColor: '#DCFCE7',
  },
  statusBadgeRejected: {
    backgroundColor: '#FEE2E2',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusTextPending: {
    color: '#B45309',
  },
  statusTextAccepted: {
    color: '#15803D',
  },
  statusTextRejected: {
    color: '#B91C1C',
  },

  // ── Subject & Message ──
  subjectBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#2563EB',
  },
  subjectLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  subjectValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 2,
  },
  messageBox: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  messageQuotes: {
    fontSize: 18,
    lineHeight: 18,
    color: '#64748B',
    marginRight: 4,
  },
  messageText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
    fontStyle: 'italic',
    flex: 1,
  },

  // ── Meta Info Grid ──
  metaGrid: {
    gap: 4,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginBottom: 12,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  metaValue: {
    fontSize: 12,
    color: '#0F172A',
    fontWeight: '600',
  },
  metaValueHighlight: {
    fontSize: 12,
    color: '#16A34A',
    fontWeight: '700',
  },

  // ── Action Buttons ──
  cardActions: {
    marginTop: 2,
  },
  actionBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnAccept: {
    backgroundColor: '#16A34A',
  },
  btnAcceptText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  btnReject: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#DC2626',
  },
  btnRejectText: {
    color: '#DC2626',
    fontSize: 14,
    fontWeight: '700',
  },
  acceptedRow: {
    gap: 8,
  },
  btnDiaryDirect: {
    backgroundColor: '#2563EB',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnDiaryDirectText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  btnContact: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  btnContactText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  rejectedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  rejectedNote: {
    fontSize: 12,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  btnReopen: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  btnReopenText: {
    fontSize: 12,
    color: '#2563EB',
    fontWeight: '600',
    textDecorationLine: 'underline',
  },

  // ── Student Card ──
  studentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
      },
      android: { elevation: 2 },
    }),
  },
  studentCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  studentAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  studentAvatarText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  studentDetails: {
    flex: 1,
  },
  studentName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  studentPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  classPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  classPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  studentIdText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
  },
  studentCardRight: {
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 6,
  },
  viewDiaryButton: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    minWidth: 74,
    alignItems: 'center',
  },
  removeStudentBtn: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    minWidth: 74,
    alignItems: 'center',
  },
  removeStudentBtnText: {
    color: '#DC2626',
    fontSize: 11.5,
    fontWeight: '700',
  },
  viewDiaryButtonText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  cardArrow: {
    fontSize: 22,
    color: '#94A3B8',
    lineHeight: 22,
  },

  // ── Empty & Loading States ──
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    paddingHorizontal: 20,
  },
  emptyIcon: {
    fontSize: 44,
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 8,
    fontSize: 13,
    color: '#64748B',
  },

  // ── Modal Styles ──
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  modalTabs: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 4,
    marginBottom: 14,
    gap: 6,
  },
  modalTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalTabBtnActive: {
    backgroundColor: '#2563EB',
  },
  modalTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  modalTabTextActive: {
    color: '#FFFFFF',
  },
  modalLoader: {
    paddingVertical: 30,
    alignItems: 'center',
  },
  modalEmpty: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  modalEmptyIcon: {
    fontSize: 34,
    marginBottom: 8,
  },
  modalEmptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalEmptyText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
  },
  modalScroll: {
    maxHeight: 280,
  },
  diaryCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  diaryCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  diarySubject: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  diaryDate: {
    fontSize: 11,
    color: '#94A3B8',
  },
  diarySubjectFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  diarySubjectChip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  diarySubjectChipActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#2563EB',
  },
  diarySubjectChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  diarySubjectChipTextActive: {
    color: '#1D4ED8',
    fontWeight: '700',
  },
  diaryDesc: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 18,
    marginBottom: 6,
  },
  diaryTeacher: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
  },
  voiceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    gap: 8,
  },
  voicePlayBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  voicePlayBtnActive: {
    backgroundColor: '#1D4ED8',
  },
  voicePlayBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  voiceTimerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#1E3A8A',
  },
  voiceStopBtn: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
  },
  voiceStopBtnText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '800',
  },
  modalFullBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  modalFullBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  flexOne: {
    flex: 1,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  flexHoursCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  flexHoursTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  flexHoursTitleWrap: {
    flex: 1,
  },
  flexHoursTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  flexHoursSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  flexHoursActionBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  flexHoursActionText: {
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '700',
  },
  flexHoursPreviewWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  flexHoursPreviewChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  flexHoursPreviewChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  flexModalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    maxHeight: '88%',
  },
  flexSectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 12,
    marginBottom: 8,
  },
  flexEmptyNote: {
    fontSize: 12,
    color: '#64748B',
    fontStyle: 'italic',
    marginBottom: 6,
  },
  flexChipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectedHourChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DBEAFE',
    borderColor: '#93C5FD',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  selectedHourChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E40AF',
  },
  selectedHourRemove: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1E40AF',
  },
  presetSlotChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  presetSlotChipActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  presetSlotText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  presetSlotTextActive: {
    color: '#FFFFFF',
  },
  customRangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  timeBoxBtn: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  timeBoxLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  timeBoxValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  addCustomBtn: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  addCustomBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  saveHoursBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 14,
  },
  saveHoursBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  timePickerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 28,
  },
  timePickerHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  timePickerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    maxHeight: 360,
  },
  timePickerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  flexHoursLoader: {
    marginVertical: 8,
  },
  flexSectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clearHoursText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#DC2626',
    marginTop: 4,
  },
  timeOptionRow: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  timeOptionRowActive: {
    backgroundColor: '#EFF6FF',
  },
  timeOptionText: {
    fontSize: 14,
    color: '#1E293B',
  },
  timeOptionTextActive: {
    fontWeight: '700',
    color: '#2563EB',
  },
  noteRemarksBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  noteRemarksBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },
});