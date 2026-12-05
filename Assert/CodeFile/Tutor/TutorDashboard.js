import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
import {
  getStudentDiarybyTutor,
  getTutorRequests,
  updateTutorRequestStatus,
  getTutorStudents,
} from '../../services/api';

/* Normalizes backend status variants (approved/declined/...) to pending | accepted | rejected. */
const normalizeStatus = (value) => {
  const raw = String(value ?? 'pending').toLowerCase().trim();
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

export default function TutorDashboard({ navigation, route }) {
  // Tutor data passed via navigation params
  const tutor = route?.params?.tutor || {};
  const tutorName = tutor?.name || tutor?.tname || 'Tutor';
  const tutorEmail = tutor?.email || '';
  const tutorId = Number(tutor?.id ?? tutor?.Id ?? tutor?.tuid ?? tutor?.Tuid ?? 0) || 0;

  // ── Mode Switch: 'requests' | 'students' ─────────────
  const [activeTab, setActiveTab] = useState('requests');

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
  const [diaryEntries, setDiaryEntries] = useState([]);
  const [loadingDiary, setLoadingDiary] = useState(false);

  // ── Load requests and assigned students ──────────────
  const loadData = useCallback(async () => {
    setLoadingStudents(true);
    try {
      const [reqRes, enrolledRes] = await Promise.all([
        tutorId > 0
          ? getTutorRequests(tutorId).catch((err) => {
              console.log('Error fetching tutor requests:', err.message);
              return { data: [] };
            })
          : Promise.resolve({ data: [] }),
        tutorId > 0
          ? getTutorStudents(tutorId).catch((err) => {
              console.log('Error fetching tutor students:', err.message);
              return { data: [] };
            })
          : Promise.resolve({ data: [] }),
      ]);
      const serverReqs = toRows(reqRes.data);
      const mappedRequests = serverReqs.map((r) => {
        const sid = r.sid ?? r.Sid;
        const cid = r.cid ?? r.Cid;
        const createdAt = r.createdAt ?? r.CreatedAt;
        const createdDate = createdAt ? new Date(createdAt) : null;
        return {
          id: String(r.id ?? r.Id),
          studentId: sid,
          studentName: r.studentName ?? r.StudentName ?? `Student #${sid}`,
          className: r.className ?? r.ClassName ?? `Class ${cid}`,
          parentName: r.parentName ?? r.ParentName ?? 'Parent',
          parentPhone: r.parentPhone ?? r.ParentPhone ?? '',
          subject: r.subjectName ?? r.SubjectName ?? 'Course Tuition',
          message: r.message ?? r.Message ?? '',
          schedule: r.schedule ?? r.Schedule ?? '',
          fee: r.fee ?? r.Fee ?? '',
          status: normalizeStatus(r.status ?? r.Status),
          date:
            createdDate && !Number.isNaN(createdDate.getTime())
              ? createdDate.toLocaleDateString()
              : '',
          cid,
        };
      });
      setRequests(mappedRequests);

      const enrolled = toRows(enrolledRes.data);
      console.log('TutorDashboard tutorId:', tutorId);
      console.log('Tutor requests:', serverReqs.length, serverReqs[0]);
      console.log('Tutor students:', enrolled.length, enrolled[0]);

      // Show only this tutor's assigned students, plus students from accepted requests.
      const byId = new Map();
      // getTutorStudents currently hits the diary endpoint, so rows are diary entries
      // (StudentName, ClassName, ClassSection) and may have no Sid. Build one card per student.
      enrolled.forEach((s) => {
        const name = s.StudentName ?? s.studentName ?? s.sname ?? s.Sname;
        if (!name) return;
        const sid = s.sid ?? s.Sid ?? name; // falls back to the name when there is no id
        const key = String(sid);
        if (!byId.has(key)) {
          byId.set(key, {
            sid,
            sname: name,
            cid: s.cid ?? s.Cid,
            className:
              [s.ClassName ?? s.cname ?? s.Cname, s.ClassSection ?? s.section ?? s.Section]
                .filter(Boolean)
                .join(' - ') || 'Class',
          });
        }
      });
      mappedRequests
        .filter((r) => r.status === 'accepted' && r.studentId != null)
        .forEach((r) => {
          const key = String(r.studentId);
          if (!byId.has(key)) {
            byId.set(key, {
              sid: r.studentId,
              sname: r.studentName,
              cid: r.cid,
              className: r.className,
            });
          }
        });
      const tutorStudents = Array.from(byId.values());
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

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  // ── Requests Counts ─────────────────────────────────
  const requestCounts = useMemo(() => {
    const pending = requests.filter((r) => r.status === 'pending').length;
    const accepted = requests.filter((r) => r.status === 'accepted').length;
    const rejected = requests.filter((r) => r.status === 'rejected').length;
    return { all: requests.length, pending, accepted, rejected };
  }, [requests]);

  // ── Filtered Requests ───────────────────────────────
  const filteredRequests = useMemo(() => {
    return requests.filter((item) => {
      // Status filter
      if (requestFilter !== 'all' && item.status !== requestFilter) {
        return false;
      }
      // Text search
      if (requestSearch.trim()) {
        const q = requestSearch.toLowerCase();
        const matchStudent = item.studentName?.toLowerCase().includes(q);
        const matchParent = item.parentName?.toLowerCase().includes(q);
        const matchSubject = item.subject?.toLowerCase().includes(q);
        const matchClass = item.className?.toLowerCase().includes(q);
        return matchStudent || matchParent || matchSubject || matchClass;
      }
      return true;
    });
  }, [requests, requestFilter, requestSearch]);

  // ── Filtered Students ───────────────────────────────
  const filteredStudents = useMemo(() => {
    return students.filter((item) => {
      // Text search
      if (studentSearch.trim()) {
        const q = studentSearch.toLowerCase();
        const matchName = item.sname?.toLowerCase().includes(q);
        const matchClass = item.className?.toLowerCase().includes(q);
        const matchId = String(item.sid).includes(q);
        return matchName || matchClass || matchId;
      }
      return true;
    });
  }, [students, studentSearch]);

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

  // ── Open Student Diary ──────────────────────────────
  const openStudentDiaryScreen = (student) => {
    // Navigate directly to the existing studentdiary screen in App.js
    navigation.navigate('studentdiary', {
      child: {
        sid: student.sid || student.studentId,
        sname: student.sname || student.studentName,
        cname: student.className || student.cname || `Class ${student.cid || 1}`,
        cid: student.cid,
      },
    });
  };

  // ── In-Screen Quick Diary Viewer ────────────────────
  const openDiaryQuickView = (student) => {
    setSelectedStudentForDiary(student);
    setDiaryCategory('Homework');
    setDiaryEntries([]); // avoid flashing the previous student's entries
    setDiaryModalVisible(true);
    fetchDiaryForStudent(student, 'Homework');
  };

  // The tutor endpoint returns all of the tutor's diary entries (no student id),
  // so filter by student name and category on the client.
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
      const norm = (v) => String(v ?? '').toLowerCase().replace(/\s+/g, '');
      const studentName = norm(student?.sname ?? student?.studentName);
      const wantedCategory = norm(category);

      const filtered = rows
        .filter((e) => {
          const entryName = norm(e.StudentName ?? e.studentName);
          const entryCategory = norm(e.Category ?? e.category);
          return entryName === studentName && entryCategory === wantedCategory;
        })
        .sort(
          (a, b) =>
            new Date(b.DDate ?? b.ddate ?? 0) - new Date(a.DDate ?? a.ddate ?? 0)
        );

      setDiaryEntries(filtered);
    } catch (err) {
      console.log('Diary fetch error:', err?.response?.data || err.message);
      setDiaryEntries([]);
    } finally {
      setLoadingDiary(false);
    }
  };

  const handleDiaryCategoryChange = (category) => {
    setDiaryCategory(category);
    if (selectedStudentForDiary) {
      fetchDiaryForStudent(selectedStudentForDiary, category);
    }
  };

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
            <View style={styles.studentAvatarMini}>
              <Text style={styles.studentAvatarTextMini}>
                {item.studentName?.charAt(0) || 'S'}
              </Text>
            </View>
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
              {isPending ? '● Pending' : isAccepted ? '✓ Accepted' : '✕ Declined'}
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
                  📖 View {item.studentName.split(' ')[0]}'s Diary
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.btn, styles.btnContact]}
                onPress={() =>
                  Alert.alert(
                    'Parent Contact Details',
                    `Name: ${item.parentName}\nPhone: ${item.parentPhone}\nSchedule: ${item.schedule}`
                  )
                }
                activeOpacity={0.8}
              >
                <Text style={styles.btnContactText}>📞 Call Parent</Text>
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
      <TouchableOpacity
        style={styles.studentCard}
        onPress={() => openDiaryQuickView(item)}
        activeOpacity={0.7}
      >
        <View style={styles.studentCardLeft}>
          <View style={styles.studentAvatar}>
            <Text style={styles.studentAvatarText}>
              {item.sname?.charAt(0)?.toUpperCase() || 'S'}
            </Text>
          </View>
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
          </View>
        </View>

        {/* Right Arrow / Diary Action */}
        <View style={styles.studentCardRight}>
          <View style={styles.viewDiaryButton}>
            <Text style={styles.viewDiaryButtonText}>View Diary 📓</Text>
          </View>
          <Text style={styles.cardArrow}>›</Text>
        </View>
      </TouchableOpacity>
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
          onPress={() => setActiveTab('students')}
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
        onRequestClose={() => setDiaryModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>
                  📖 {selectedStudentForDiary?.sname || selectedStudentForDiary?.studentName}'s Diary
                </Text>
                <Text style={styles.modalSubtitle}>
                  {selectedStudentForDiary?.className || 'Student Diary Details'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setDiaryModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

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
            {loadingDiary ? (
              <View style={styles.modalLoader}>
                <ActivityIndicator size="small" color="#2563EB" />
                <Text style={styles.loadingText}>Fetching diary entries...</Text>
              </View>
            ) : diaryEntries.length === 0 ? (
              <View style={styles.modalEmpty}>
                <Text style={styles.modalEmptyIcon}>📝</Text>
                <Text style={styles.modalEmptyTitle}>No {diaryCategory} Found</Text>
                <Text style={styles.modalEmptyText}>
                  No active {diaryCategory.toLowerCase()} records found for this student.
                </Text>
              </View>
            ) : (
              <ScrollView
                style={styles.modalScroll}
                contentContainerStyle={{ paddingBottom: 16 }}
              >
                {diaryEntries.map((item, idx) => {
                  const ddate = item.DDate ?? item.ddate;
                  const parsed = ddate ? new Date(ddate) : null;
                  const classLine = [
                    item.ClassName ?? item.className,
                    item.ClassSection ?? item.classSection,
                  ]
                    .filter(Boolean)
                    .join(' - ');
                  return (
                    <View key={item.Did ?? item.did ?? idx} style={styles.diaryCard}>
                      <View style={styles.diaryCardHeader}>
                        <Text style={styles.diarySubject}>
                          {item.SubjectName ?? item.subjectName ?? 'Subject'}
                        </Text>
                        {parsed && !Number.isNaN(parsed.getTime()) ? (
                          <Text style={styles.diaryDate}>{parsed.toLocaleDateString()}</Text>
                        ) : null}
                      </View>
                      <Text style={styles.diaryDesc}>
                        {item.Description ?? item.description ?? 'No description'}
                      </Text>
                      {classLine ? <Text style={styles.diaryTeacher}>{classLine}</Text> : null}
                    </View>
                  );
                })}
              </ScrollView>
            )}

            {/* Open Full Screen Button */}
            <TouchableOpacity
              style={styles.modalFullBtn}
              onPress={() => {
                setDiaryModalVisible(false);
                if (selectedStudentForDiary) {
                  openStudentDiaryScreen(selectedStudentForDiary);
                }
              }}
            >
              <Text style={styles.modalFullBtnText}>
                Open Full Diary Screen ↗
              </Text>
            </TouchableOpacity>
          </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewDiaryButton: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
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
});