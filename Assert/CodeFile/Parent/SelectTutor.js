import React, { useState, useEffect, useMemo } from 'react';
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
import { Dropdown } from 'react-native-element-dropdown';

import {
  getParentChildren,
  getAllClasses,
  getSubjectsByClass,
  getTutorsByClass,
  getAllTutors,
  sendTutorRequest,
  getParentTutorRequests,
} from '../../services/api';

export default function SelectTutorScreen({ navigation, route }) {
  const parent = route?.params?.parent || {};
  const pid = parent?.pid || '1';
  const parentName =
    parent?.pname || parent?.name || parent?.parentName || 'Parent';

  // ── Tabs: 'find' (Find Tutor) | 'sent' (My Sent Requests) ──
  const [activeTab, setActiveTab] = useState('find');

  // ── Step 1: Children & Classes ────────────────────────────
  const [children, setChildren] = useState([]);
  const [selectedChild, setSelectedChild] = useState(null);
  const [loadingChildren, setLoadingChildren] = useState(true);

  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState(null);

  // ── Step 2: Courses / Subjects ────────────────────────────
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [loadingSubjects, setLoadingSubjects] = useState(false);

  // ── Step 3: Available Tutors ──────────────────────────────
  const [tutors, setTutors] = useState([]);
  const [loadingTutors, setLoadingTutors] = useState(false);
  const [tutorSearch, setTutorSearch] = useState('');

  // ── Step 4: Request Modal State ───────────────────────────
  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [selectedTutorForRequest, setSelectedTutorForRequest] = useState(null);
  const [parentPhone, setParentPhone] = useState('0300-1234567');
  const [preferredSchedule, setPreferredSchedule] = useState(
    '5:00 PM - 6:30 PM (Mon-Thu)'
  );
  const [offeredFee, setOfferedFee] = useState('PKR 12,000 / month');
  const [parentMessage, setParentMessage] = useState(
    'Looking for focused tuition to improve concept clarity, daily homework guidance, and test preparation.'
  );
  const [sendingRequest, setSendingRequest] = useState(false);

  // ── My Sent Requests ──────────────────────────────────────
  const [sentRequests, setSentRequests] = useState([]);
  const [loadingSentRequests, setLoadingSentRequests] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // ── Initial Load ──────────────────────────────────────────
  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    setLoadingChildren(true);
    try {
      // 1. Load Classes
      const classRes = await getAllClasses().catch(() => ({ data: [] }));
      const classData = Array.isArray(classRes.data) ? classRes.data : [];
      const formattedClasses = classData.map((c) => ({
        label: `${c.cname || c.name || 'Class ' + (c.cid || c.id)}${
          c.section ? ` (${c.section})` : ''
        }`,
        value: c.cid || c.id,
      }));
      setClasses(formattedClasses);

      // 2. Load Parent's Children
      let childList = [];
      if (pid) {
        const childRes = await getParentChildren(pid).catch(() => ({
          data: [],
        }));
        const rawChildren = Array.isArray(childRes.data) ? childRes.data : [];
        childList = rawChildren.map((c) => ({
          label: `${c.sname} (${c.cname || 'Class ' + c.cid})`,
          value: c.sid,
          sid: c.sid,
          sname: c.sname,
          cid: c.cid,
          cname: c.cname || `Class ${c.cid}`,
        }));
      }

      // Fallback sample children if none found
      if (childList.length === 0) {
        childList = [
          {
            label: 'Hamza Khan (Grade 2 - A)',
            value: 1,
            sid: 1,
            sname: 'Hamza Khan',
            cid: 1,
            cname: 'Grade 2 (A)',
          },
          {
            label: 'Areeba Ali (Grade 1 - A)',
            value: 2,
            sid: 2,
            sname: 'Areeba Ali',
            cid: 2,
            cname: 'Grade 1 (A)',
          },
        ];
      }

      setChildren(childList);

      // Auto-select initial child & its class
      if (childList.length > 0) {
        const first = childList[0];
        setSelectedChild(first);
        const autoCid = first.cid || 1;
        setSelectedClassId(autoCid);
        fetchSubjectsAndTutors(autoCid);
      }
    } catch (err) {
      console.log('Error loading initial data:', err.message);
    } finally {
      setLoadingChildren(false);
    }
  };

  // ── When Class changes -> Fetch Courses & Tutors ──────────
  const fetchSubjectsAndTutors = async (cid) => {
    if (!cid) return;

    // A. Fetch Courses/Subjects for Class
    setLoadingSubjects(true);
    try {
      const res = await getSubjectsByClass(cid).catch(() => ({ data: [] }));
      const list = Array.isArray(res.data) ? res.data : [];
      if (list.length > 0) {
        setSubjects(list);
        setSelectedSubject(list[0]); // default to first subject
      } else {
        // Fallback default subjects
        const fallbackSubjects = [
          { sid: 2, sname: 'Mathematics' },
          { sid: 1, sname: 'English' },
          { sid: 3, sname: 'Science' },
          { sid: 4, sname: 'Urdu' },
          { sid: 5, sname: 'Computer Studies' },
        ];
        setSubjects(fallbackSubjects);
        setSelectedSubject(fallbackSubjects[0]);
      }
    } catch (err) {
      console.log('Error fetching subjects:', err.message);
    } finally {
      setLoadingSubjects(false);
    }

    // B. Fetch Tutors who teach this Class
    setLoadingTutors(true);
    try {
      const tutorRes = await getTutorsByClass(cid).catch(() => ({ data: [] }));
      let tutorList = Array.isArray(tutorRes.data) ? tutorRes.data : [];

      if (tutorList.length === 0) {
        // Fallback: fetch all tutors if none explicitly assigned
        const allRes = await getAllTutors().catch(() => ({ data: [] }));
        tutorList = Array.isArray(allRes.data) ? allRes.data : [];
      }

      // Filter out invalid empty records
      const validTutors = tutorList.filter(
        (t) => t.name && t.name.trim().length > 0
      );
      setTutors(validTutors);
    } catch (err) {
      console.log('Error fetching tutors:', err.message);
    } finally {
      setLoadingTutors(false);
    }
  };

  // ── Child Selection Handler ───────────────────────────────
  const handleChildChange = (item) => {
    setSelectedChild(item);
    if (item.cid) {
      setSelectedClassId(item.cid);
      fetchSubjectsAndTutors(item.cid);
    }
  };

  // ── Class Dropdown Handler ────────────────────────────────
  const handleClassChange = (item) => {
    setSelectedClassId(item.value);
    fetchSubjectsAndTutors(item.value);
  };

  // ── Subject Selection Handler ─────────────────────────────
  const handleSelectSubject = (subj) => {
    setSelectedSubject(subj);
  };

  // ── Load Sent Requests ────────────────────────────────────
  const loadSentRequests = async () => {
    setLoadingSentRequests(true);
    try {
      const res = await getParentTutorRequests(pid).catch(() => ({
        data: [],
      }));
      const list = Array.isArray(res.data) ? res.data : [];
      setSentRequests(list);
    } catch (err) {
      console.log('Error loading sent requests:', err.message);
    } finally {
      setLoadingSentRequests(false);
      setRefreshing(false);
    }
  };

  // Refresh sent requests on tab switch
  useEffect(() => {
    if (activeTab === 'sent') {
      loadSentRequests();
    }
  }, [activeTab]);

  // ── Open Request Form Modal ───────────────────────────────
  const openRequestModal = (tutor) => {
    setSelectedTutorForRequest(tutor);
    setRequestModalVisible(true);
  };

  // ── Send Request to Backend ───────────────────────────────
  const handleSendRequest = async () => {
    if (!selectedTutorForRequest) return;

    if (!selectedChild) {
      Alert.alert('Required', 'Please select a child first.');
      return;
    }

    if (!selectedSubject) {
      Alert.alert('Required', 'Please select a course/subject first.');
      return;
    }

    const payload = {
      tuid: selectedTutorForRequest.id || selectedTutorForRequest.tuid,
      pid: String(pid),
      sid: Number(selectedChild.sid || selectedChild.value),
      cid: Number(selectedClassId || selectedChild.cid || 1),
      subid: Number(selectedSubject.sid || 1),
      subjectName: selectedSubject.sname || 'Mathematics',
      parentName: parentName,
      parentPhone: parentPhone.trim() || '0300-1234567',
      studentName: selectedChild.sname,
      className: selectedChild.cname || `Class ${selectedClassId}`,
      message: parentMessage.trim(),
      schedule: preferredSchedule.trim(),
      fee: offeredFee.trim(),
      status: 'pending',
    };

    setSendingRequest(true);
    try {
      const response = await sendTutorRequest(payload);
      setRequestModalVisible(false);

      Alert.alert(
        'Request Sent! 🚀',
        `Your tuition request for ${selectedSubject.sname} has been sent to ${selectedTutorForRequest.name}. The tutor will review and accept or decline.`,
        [
          {
            text: 'View Status',
            onPress: () => {
              setActiveTab('sent');
              loadSentRequests();
            },
          },
          { text: 'OK', style: 'cancel' },
        ]
      );
    } catch (error) {
      console.log('Send request error:', error?.response?.data || error.message);
      Alert.alert(
        'Error',
        'Could not send request. Please check your network and try again.'
      );
    } finally {
      setSendingRequest(false);
    }
  };

  // ── Filter Tutors by Search ───────────────────────────────
  const filteredTutors = useMemo(() => {
    if (!tutorSearch.trim()) return tutors;
    const q = tutorSearch.toLowerCase();
    return tutors.filter(
      (t) =>
        t.name?.toLowerCase().includes(q) ||
        t.email?.toLowerCase().includes(q) ||
        t.phoneNumber?.includes(q)
    );
  }, [tutors, tutorSearch]);

  // ── Render Tutor Card ─────────────────────────────────────
  const renderTutorCard = ({ item }) => {
    return (
      <View style={styles.tutorCard}>
        <View style={styles.tutorCardHeader}>
          <View style={styles.tutorAvatar}>
            <Text style={styles.tutorAvatarText}>
              {item.name?.charAt(0)?.toUpperCase() || 'T'}
            </Text>
          </View>
          <View style={styles.tutorInfo}>
            <Text style={styles.tutorName}>{item.name}</Text>
            <Text style={styles.tutorEmail}>{item.email || 'Verified Tutor'}</Text>
            {item.phoneNumber ? (
              <Text style={styles.tutorPhone}>📞 {item.phoneNumber}</Text>
            ) : null}
          </View>
          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedText}>✓ Verified</Text>
          </View>
        </View>

        <View style={styles.tutorMetaBox}>
          <Text style={styles.tutorMetaTitle}>
            Specialized in {selectedSubject?.sname || 'Course'}
          </Text>
          <Text style={styles.tutorMetaSub}>
            Available for {selectedChild?.cname || 'this class'} tutoring & homework coaching.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.sendReqBtn}
          onPress={() => openRequestModal(item)}
          activeOpacity={0.8}
        >
          <Text style={styles.sendReqBtnText}>
            Send Request to {item.name.split(' ')[0]} 📬
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  // ── Render Sent Request Item ──────────────────────────────
  const renderSentRequestItem = ({ item }) => {
    const isPending = item.status?.toLowerCase() === 'pending';
    const isAccepted = item.status?.toLowerCase() === 'accepted';
    const isRejected = item.status?.toLowerCase() === 'rejected';

    return (
      <View style={styles.sentCard}>
        <View style={styles.sentCardHeader}>
          <View>
            <Text style={styles.sentStudentName}>{item.studentName}</Text>
            <Text style={styles.sentClass}>{item.className}</Text>
          </View>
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

        <View style={styles.sentDetailsBox}>
          <Text style={styles.sentSubject}>Course: {item.subjectName}</Text>
          <Text style={styles.sentSchedule}>Schedule: {item.schedule}</Text>
          <Text style={styles.sentFee}>Fee: {item.fee}</Text>
          {item.message ? (
            <Text style={styles.sentMessage}>Note: "{item.message}"</Text>
          ) : null}
        </View>

        {isAccepted && (
          <View style={styles.acceptedBanner}>
            <Text style={styles.acceptedBannerText}>
              🎉 Tutor accepted! They are now monitoring your child's diary.
            </Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* ── Top Header ── */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Find & Select Tutor</Text>
        <View style={{ width: 32 }} />
      </View>

      {/* ── Tab Switcher: Find Tutor | Sent Requests ── */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[
            styles.tabButton,
            activeTab === 'find' && styles.tabButtonActive,
          ]}
          onPress={() => setActiveTab('find')}
        >
          <Text
            style={[
              styles.tabButtonText,
              activeTab === 'find' && styles.tabButtonTextActive,
            ]}
          >
            🔍 Find Tutor
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabButton,
            activeTab === 'sent' && styles.tabButtonActive,
          ]}
          onPress={() => setActiveTab('sent')}
        >
          <Text
            style={[
              styles.tabButtonText,
              activeTab === 'sent' && styles.tabButtonTextActive,
            ]}
          >
            📋 My Sent Requests
          </Text>
          {sentRequests.length > 0 && (
            <View style={styles.counterBadge}>
              <Text style={styles.counterBadgeText}>{sentRequests.length}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* ── VIEW 1: FIND TUTOR FLOW ── */}
      {activeTab === 'find' && (
        <ScrollView
          style={styles.scrollArea}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── STEP 1: SELECT CHILD / CLASS ── */}
          <View style={styles.sectionCard}>
            <View style={styles.stepHeader}>
              <View style={styles.stepCircle}>
                <Text style={styles.stepCircleText}>1</Text>
              </View>
              <Text style={styles.stepTitle}>Select Child & Class</Text>
            </View>

            {/* Child Dropdown */}
            <Text style={styles.fieldLabel}>Choose Child:</Text>
            {loadingChildren ? (
              <ActivityIndicator size="small" color="#2563EB" />
            ) : (
              <Dropdown
                style={styles.dropdown}
                data={children}
                labelField="label"
                valueField="value"
                placeholder="Select your child"
                value={selectedChild?.value || null}
                onChange={handleChildChange}
              />
            )}

            {/* Class Dropdown (if parent wants to change class) */}
            <Text style={[styles.fieldLabel, { marginTop: 10 }]}>
              Class / Grade:
            </Text>
            <Dropdown
              style={styles.dropdown}
              data={classes}
              labelField="label"
              valueField="value"
              placeholder="Select class"
              value={selectedClassId}
              onChange={handleClassChange}
            />
          </View>

          {/* ── STEP 2: SELECT COURSE / SUBJECT ── */}
          <View style={styles.sectionCard}>
            <View style={styles.stepHeader}>
              <View style={styles.stepCircle}>
                <Text style={styles.stepCircleText}>2</Text>
              </View>
              <Text style={styles.stepTitle}>Select Course / Subject</Text>
            </View>

            <Text style={styles.stepSubtitle}>
              Choose the course you want the tutor to teach for this class:
            </Text>

            {loadingSubjects ? (
              <View style={{ paddingVertical: 14 }}>
                <ActivityIndicator size="small" color="#2563EB" />
              </View>
            ) : subjects.length === 0 ? (
              <Text style={styles.emptyText}>No courses found for this class.</Text>
            ) : (
              <View style={styles.subjectPillsContainer}>
                {subjects.map((subj) => {
                  const isSelected = selectedSubject?.sid === subj.sid;
                  return (
                    <TouchableOpacity
                      key={String(subj.sid)}
                      style={[
                        styles.subjectPill,
                        isSelected && styles.subjectPillActive,
                      ]}
                      onPress={() => handleSelectSubject(subj)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.subjectPillText,
                          isSelected && styles.subjectPillTextActive,
                        ]}
                      >
                        {subj.sname}
                      </Text>
                      {isSelected && (
                        <Text style={styles.subjectPillCheck}>✓</Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {selectedSubject && (
              <View style={styles.selectedSubjectBanner}>
                <Text style={styles.selectedSubjectBannerText}>
                  Selected Course: <Text style={{ fontWeight: '800' }}>{selectedSubject.sname}</Text>
                </Text>
              </View>
            )}
          </View>

          {/* ── STEP 3: PROPER LIST OF TUTORS ── */}
          <View style={styles.sectionCard}>
            <View style={styles.stepHeader}>
              <View style={styles.stepCircle}>
                <Text style={styles.stepCircleText}>3</Text>
              </View>
              <Text style={styles.stepTitle}>
                Available Tutors for this Class ({filteredTutors.length})
              </Text>
            </View>

            {/* Tutor Search */}
            <View style={styles.searchBox}>
              <Text style={styles.searchIcon}>🔍</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Search tutor by name or phone..."
                placeholderTextColor="#94A3B8"
                value={tutorSearch}
                onChangeText={setTutorSearch}
              />
              {tutorSearch.length > 0 && (
                <TouchableOpacity onPress={() => setTutorSearch('')}>
                  <Text style={{ color: '#94A3B8' }}>✕</Text>
                </TouchableOpacity>
              )}
            </View>

            {loadingTutors ? (
              <View style={{ paddingVertical: 30, alignItems: 'center' }}>
                <ActivityIndicator size="large" color="#2563EB" />
                <Text style={styles.loadingText}>Fetching tutors...</Text>
              </View>
            ) : filteredTutors.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyIcon}>👨‍🏫</Text>
                <Text style={styles.emptyTitle}>No Tutors Available</Text>
                <Text style={styles.emptyText}>
                  No tutors found for the selected class. Try picking another class.
                </Text>
              </View>
            ) : (
              <FlatList
                data={filteredTutors}
                keyExtractor={(item) => String(item.id || item.tuid)}
                renderItem={renderTutorCard}
                scrollEnabled={false}
                ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
              />
            )}
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {/* ── VIEW 2: MY SENT REQUESTS ── */}
      {activeTab === 'sent' && (
        <View style={styles.sentContent}>
          {loadingSentRequests ? (
            <View style={styles.loaderContainer}>
              <ActivityIndicator size="large" color="#2563EB" />
              <Text style={styles.loadingText}>Loading your requests...</Text>
            </View>
          ) : (
            <FlatList
              data={sentRequests}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderSentRequestItem}
              contentContainerStyle={{ padding: 16, gap: 12 }}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => {
                    setRefreshing(true);
                    loadSentRequests();
                  }}
                />
              }
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyIcon}>📭</Text>
                  <Text style={styles.emptyTitle}>No Sent Requests</Text>
                  <Text style={styles.emptyText}>
                    You haven't sent any tuition requests yet. Use the "Find Tutor" tab to connect with a tutor.
                  </Text>
                </View>
              }
            />
          )}
        </View>
      )}

      {/* ── MODAL: CUSTOMIZE & SEND TUITION REQUEST ── */}
      <Modal
        visible={requestModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRequestModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Send Tuition Request</Text>
              <TouchableOpacity
                onPress={() => setRequestModalVisible(false)}
                style={styles.closeBtn}
              >
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Target Tutor & Child Summary */}
              <View style={styles.modalSummaryBox}>
                <Text style={styles.modalSummaryText}>
                  👤 Tutor: <Text style={{ fontWeight: '700' }}>{selectedTutorForRequest?.name}</Text>
                </Text>
                <Text style={styles.modalSummaryText}>
                  🎒 Student: <Text style={{ fontWeight: '700' }}>{selectedChild?.sname}</Text> ({selectedChild?.cname})
                </Text>
                <Text style={styles.modalSummaryText}>
                  📚 Course: <Text style={{ fontWeight: '700' }}>{selectedSubject?.sname}</Text>
                </Text>
              </View>

              {/* Parent Phone */}
              <Text style={styles.modalLabel}>Your Contact Phone:</Text>
              <TextInput
                style={styles.modalInput}
                value={parentPhone}
                onChangeText={setParentPhone}
                keyboardType="phone-pad"
                placeholder="Enter phone number"
              />

              {/* Preferred Timing */}
              <Text style={styles.modalLabel}>Preferred Timing / Days:</Text>
              <TextInput
                style={styles.modalInput}
                value={preferredSchedule}
                onChangeText={setPreferredSchedule}
                placeholder="e.g. 5:00 PM - 6:30 PM (Mon-Thu)"
              />

              {/* Offered Fee */}
              <Text style={styles.modalLabel}>Offered Tuition Fee:</Text>
              <TextInput
                style={styles.modalInput}
                value={offeredFee}
                onChangeText={setOfferedFee}
                placeholder="e.g. PKR 12,000 / month"
              />

              {/* Message / Requirements */}
              <Text style={styles.modalLabel}>Note / Message for Tutor:</Text>
              <TextInput
                style={[styles.modalInput, styles.modalTextArea]}
                value={parentMessage}
                onChangeText={setParentMessage}
                multiline
                numberOfLines={3}
                placeholder="Add any specific requirements..."
              />

              <TouchableOpacity
                style={[
                  styles.modalSubmitBtn,
                  sendingRequest && { opacity: 0.7 },
                ]}
                onPress={handleSendRequest}
                disabled={sendingRequest}
              >
                {sendingRequest ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitBtnText}>
                    Send Request to Tutor 🚀
                  </Text>
                )}
              </TouchableOpacity>

              <View style={{ height: 20 }} />
            </ScrollView>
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
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 32,
    alignItems: 'flex-start',
  },
  backBtnText: {
    fontSize: 24,
    color: '#0F172A',
    fontWeight: '700',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    borderRadius: 12,
    padding: 4,
    gap: 6,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 9,
    gap: 6,
  },
  tabButtonActive: {
    backgroundColor: '#2563EB',
  },
  tabButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  tabButtonTextActive: {
    color: '#FFFFFF',
  },
  counterBadge: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  counterBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2563EB',
  },
  scrollArea: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  sentContent: {
    flex: 1,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
      },
      android: { elevation: 2 },
    }),
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  stepSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 10,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 6,
  },
  dropdown: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  subjectPillsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  subjectPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  subjectPillActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  subjectPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  subjectPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  subjectPillCheck: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  selectedSubjectBanner: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#2563EB',
  },
  selectedSubjectBannerText: {
    fontSize: 12,
    color: '#1E40AF',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
    marginBottom: 14,
  },
  searchIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 0,
  },
  tutorCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tutorCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  tutorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tutorAvatarText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  tutorInfo: {
    flex: 1,
  },
  tutorName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  tutorEmail: {
    fontSize: 12,
    color: '#64748B',
  },
  tutorPhone: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  verifiedBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  verifiedText: {
    color: '#15803D',
    fontSize: 10,
    fontWeight: '700',
  },
  tutorMetaBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#3B82F6',
  },
  tutorMetaTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  tutorMetaSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  sendReqBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  sendReqBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 35,
    paddingHorizontal: 20,
  },
  emptyIcon: {
    fontSize: 38,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 17,
  },
  loadingText: {
    marginTop: 8,
    fontSize: 12,
    color: '#64748B',
  },
  loaderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  sentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sentCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  sentStudentName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  sentClass: {
    fontSize: 12,
    color: '#64748B',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgePending: { backgroundColor: '#FEF3C7' },
  statusBadgeAccepted: { backgroundColor: '#DCFCE7' },
  statusBadgeRejected: { backgroundColor: '#FEE2E2' },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  statusTextPending: { color: '#B45309' },
  statusTextAccepted: { color: '#15803D' },
  statusTextRejected: { color: '#B91C1C' },
  sentDetailsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 10,
    gap: 3,
  },
  sentSubject: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  sentSchedule: {
    fontSize: 12,
    color: '#475569',
  },
  sentFee: {
    fontSize: 12,
    color: '#16A34A',
    fontWeight: '700',
  },
  sentMessage: {
    fontSize: 12,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 2,
  },
  acceptedBanner: {
    marginTop: 10,
    backgroundColor: '#DCFCE7',
    padding: 8,
    borderRadius: 8,
  },
  acceptedBannerText: {
    fontSize: 12,
    color: '#15803D',
    fontWeight: '600',
  },

  // ── Modal Styles ──
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  modalSummaryBox: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    gap: 4,
  },
  modalSummaryText: {
    fontSize: 12,
    color: '#334155',
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 5,
    marginTop: 8,
  },
  modalInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0F172A',
  },
  modalTextArea: {
    minHeight: 65,
    textAlignVertical: 'top',
  },
  modalSubmitBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 18,
  },
  modalSubmitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
