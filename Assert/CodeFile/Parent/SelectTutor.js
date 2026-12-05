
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
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getSubjectsByClass,
  parentgetTutorsByClass,
  parentsendTutorRequest,
  getParentTutorRequests,
  bookedschedules,

} from '../../services/api';

// ------------------------------------------------
// HELPERS
// ------------------------------------------------

const getArray = (response) => {
  const data = response?.data ?? response;
  return Array.isArray(data) ? data : [];
};

const SCHEDULE_OPTIONS = [
  '3 PM - 4 PM',
  '4 PM - 5 PM',
  '5 PM - 6 PM',
  '6 PM - 7 PM',
  '7 PM - 8 PM',
  '8 PM - 9 PM',
];

// Convert different time formats into the same format.
// Example: 15:00 - 16:00 becomes 3 PM - 4 PM.
const formatTime = (value) => {
  const time = String(value || '').trim().toUpperCase();

  const match = time.match(
    /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/
  );

  if (!match) return null;

  let hour = Number(match[1]);
  const minutes = Number(match[2] || 0);
  const period = match[3];

  if (minutes !== 0 || hour > 24 || hour < 0) return null;

  if (period) {
    if (hour < 1 || hour > 12) return null;

    if (period === 'AM') {
      hour = hour === 12 ? 0 : hour;
    } else {
      hour = hour === 12 ? 12 : hour + 12;
    }
  }

  if (hour > 23) return null;

  const displayHour = hour % 12 || 12;
  const displayPeriod = hour >= 12 ? 'PM' : 'AM';

  return `${displayHour} ${displayPeriod}`;
};

const normalizeSchedule = (value) => {
  if (!value) return '';

  const normalized = String(value)
    .trim()
    .toUpperCase()
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ');

  const parts = normalized.split('-');

  if (parts.length !== 2) {
    return normalized;
  }

  const start = formatTime(parts[0]);
  const end = formatTime(parts[1]);

  if (!start || !end) {
    return normalized;
  }

  return `${start} - ${end}`;
};

// Supports common API response shapes.
const extractBookedSchedules = (response) => {
  let data = response?.data ?? response;

  if (data && !Array.isArray(data) && typeof data === 'object') {
    if (Array.isArray(data.schedules)) {
      data = data.schedules;
    } else if (Array.isArray(data.bookedSchedules)) {
      data = data.bookedSchedules;
    } else if (Array.isArray(data.data)) {
      data = data.data;
    } else if (Array.isArray(data.result)) {
      data = data.result;
    } else {
      throw new Error('Unexpected booked schedules API response.');
    }
  }

  if (!Array.isArray(data)) {
    throw new Error('Booked schedules response is not an array.');
  }

  return data
    .map((item) => {
      if (typeof item === 'string') {
        return item;
      }

      if (!item || typeof item !== 'object') {
        return '';
      }

      return (
        item.schedule ??
        item.preferredSchedule ??
        item.Schedule ??
        item.PreferredSchedule ??
        item.preferred_schedule ??
        item.timeSlot ??
        item.timeslot ??
        ''
      );
    })
    .map(value => String(value || '').trim())
    .filter(Boolean);
};

// ------------------------------------------------
// MAIN COMPONENT
// ------------------------------------------------

const SelectTutorScreen = ({ navigation, route }) => {

  // ------------------------------------------------
  // DATA RECEIVED FROM PREVIOUS SCREEN
  // ------------------------------------------------

  const parent = route?.params?.parent || {};

  const selectedStudent =
    route?.params?.selectedStudent ||
    route?.params?.student ||
    route?.params?.selectedChild ||
    route?.params?.child ||
    {};

  const pid = parent?.pid || route?.params?.pid;

  const studentId =
    selectedStudent?.sid ||
    selectedStudent?.studentId ||
    selectedStudent?.id;

  const studentName =
    selectedStudent?.sname ||
    selectedStudent?.studentName ||
    selectedStudent?.name ||
    'Student';

  const classId =
    selectedStudent?.cid ||
    selectedStudent?.classId;

  const className =
    selectedStudent?.cname ||
    selectedStudent?.className ||
    `Class ${classId || ''}`;

  const parentName =
    parent?.pname ||
    parent?.parentName ||
    parent?.name ||
    'Parent';

  const parentPhone =
    parent?.phoneno ||
    parent?.phoneNo ||
    parent?.phone ||
    parent?.phoneNumber ||
    '';

  // ------------------------------------------------
  // STATES
  // ------------------------------------------------

  const [tutors, setTutors] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedTutor, setSelectedTutor] = useState(null);

  const [loadingTutors, setLoadingTutors] = useState(true);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState(
    route?.params?.initialTab === 'sent' ? 'sent' : 'find'
  );

  const [searchText, setSearchText] = useState('');

  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [sendingRequest, setSendingRequest] = useState(false);

  // Schedule states
  const [preferredSchedule, setPreferredSchedule] = useState('');
  const [bookedSchedules, setBookedSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [scheduleError, setScheduleError] = useState(false);

  const [sentRequests, setSentRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  // ------------------------------------------------
  // AVAILABLE SCHEDULES
  // ------------------------------------------------

  const availableSchedules = useMemo(() => {
    const booked = bookedSchedules.map(normalizeSchedule);

    return SCHEDULE_OPTIONS.filter(
      schedule => !booked.includes(normalizeSchedule(schedule))
    );
  }, [bookedSchedules]);

  // ------------------------------------------------
  // NORMALIZE SUBJECT DATA
  // ------------------------------------------------

  const normalizeSubjects = (response) => {
    return getArray(response)
      .map((subject) => ({
        ...subject,

        sid: Number(
          subject.sid ??
          subject.subid ??
          subject.subjectId ??
          subject.id
        ),

        sname:
          subject.sname ||
          subject.subjectName ||
          subject.name ||
          'Unknown Subject',
      }))
      .filter(subject => subject.sid > 0);
  };

  // ------------------------------------------------
  // NORMALIZE TUTOR DATA
  // ------------------------------------------------

  const normalizeTutors = (response) => {
    return getArray(response)
      .map((tutor) => ({
        ...tutor,

        tuid: Number(
          tutor.tuid ??
          tutor.tutorId ??
          tutor.id
        ),

        name:
          tutor.name ||
          tutor.tname ||
          tutor.tutorName ||
          tutor.tutorname ||
          'Unknown Tutor',

        email:
          tutor.email ||
          tutor.tutorEmail ||
          '',

        qualification:
          tutor.qualification ||
          tutor.education ||
          'Not provided',

        experience:
          tutor.experience != null
            ? `${tutor.experience} years`
            : 'Not provided',

        className:
          tutor.className ||
          tutor.cname ||
          className,

        classSection:
          tutor.classSection ||
          tutor.section ||
          '',

        subjectName:
          tutor.subjectName ||
          tutor.sname ||
          'Not available',

        feePerMonth: Number(
          tutor.feePerMonth ??
          tutor.fee ??
          0
        ),
      }))
      .filter(tutor => tutor.tuid > 0);
  };

  // ------------------------------------------------
  // LOAD TUTORS USING CLASS ID AND SUBJECT ID
  // ------------------------------------------------

  const fetchTutorsByClassAndSubject = async (cid, sid) => {
    const classID = Number(cid);
    const subjectID = Number(sid);

    if (
      !classID ||
      classID <= 0 ||
      !subjectID ||
      subjectID <= 0
    ) {
      setTutors([]);
      return;
    }

    try {
      setLoadingTutors(true);
      setTutors([]);
      setSelectedTutor(null);

      const response = await parentgetTutorsByClass(
        classID,
        subjectID
      );

      const tutorData = normalizeTutors(response);
      setTutors(tutorData);

      console.log('Tutor API Response:', response?.data);
      console.log('Normalized Tutors:', tutorData);

    } catch (error) {
      console.log(
        'Get Tutors Error:',
        error?.response?.data || error.message
      );

      setTutors([]);

      Alert.alert(
        'Error',
        'Unable to load tutors for the selected class and subject.'
      );

    } finally {
      setLoadingTutors(false);
    }
  };

  // ------------------------------------------------
  // LOAD SUBJECTS USING SELECTED STUDENT CLASS ID
  // ------------------------------------------------

  const fetchClassData = useCallback(async () => {
    const cid = Number(classId);

    if (!cid || cid <= 0) {
      setSubjects([]);
      setTutors([]);
      setSelectedSubject(null);
      setLoadingSubjects(false);
      setLoadingTutors(false);
      return;
    }

    setLoadingSubjects(true);
    setLoadingTutors(true);

    setSubjects([]);
    setTutors([]);
    setSelectedSubject(null);

    try {
      console.log('Selected Student Class ID:', cid);

      const subjectResponse = await getSubjectsByClass(cid);
      const subjectData = normalizeSubjects(subjectResponse);

      setSubjects(subjectData);

      if (subjectData.length === 0) {
        setSelectedSubject(null);
        setTutors([]);
        return;
      }

      const firstSubject = subjectData[0];
      setSelectedSubject(firstSubject);

      const tutorResponse = await parentgetTutorsByClass(
        cid,
        firstSubject.sid
      );

      const tutorData = normalizeTutors(tutorResponse);
      setTutors(tutorData);

      console.log('Selected Class ID:', cid);
      console.log('Selected Subject ID:', firstSubject.sid);
      console.log('Tutors:', tutorData);

    } catch (error) {
      console.log(
        'Class Data Loading Error:',
        error?.response?.data || error.message
      );

      setSubjects([]);
      setTutors([]);
      setSelectedSubject(null);

      Alert.alert(
        'Error',
        'Unable to load subjects or tutors.'
      );

    } finally {
      setLoadingSubjects(false);
      setLoadingTutors(false);
    }
  }, [classId]);

  // ------------------------------------------------
  // SELECT SUBJECT AND LOAD MATCHING TUTORS
  // ------------------------------------------------

  const handleSubjectSelect = async (subject) => {
    const cid = Number(classId);
    const sid = Number(subject.sid);

    if (!cid || cid <= 0 || !sid || sid <= 0) {
      Alert.alert('Error', 'Invalid class or subject ID.');
      return;
    }

    setSelectedSubject(subject);
    setSelectedTutor(null);
    setTutors([]);

    await fetchTutorsByClassAndSubject(cid, sid);
  };

  // ------------------------------------------------
  // LOAD PARENT REQUESTS
  // ------------------------------------------------

  const fetchSentRequests = useCallback(async () => {
    if (!pid) {
      setSentRequests([]);
      return;
    }

    setLoadingRequests(true);

    try {
      const response = await getParentTutorRequests(pid);
      setSentRequests(getArray(response));

    } catch (error) {
      console.log(
        'Parent tutor requests error:',
        error?.response?.data || error.message
      );

      setSentRequests([]);

    } finally {
      setLoadingRequests(false);
    }
  }, [pid]);

  // ------------------------------------------------
  // FETCH BOOKED SCHEDULES FOR SELECTED TUTOR
  // ------------------------------------------------

  const fetchBookedSchedules = async (tuid) => {
    const tutorID = Number(tuid);

    if (!tutorID || tutorID <= 0) {
      setBookedSchedules([]);
      setScheduleError(true);
      return;
    }

    try {
      setLoadingSchedules(true);
      setScheduleError(false);
      setBookedSchedules([]);
      setPreferredSchedule('');

      console.log('Fetching booked schedules for Tutor ID:', tutorID);

      const response = await bookedschedules(tutorID);

      console.log('Booked Schedules API Response:', response?.data ?? response);

      const booked = extractBookedSchedules(response);

      setBookedSchedules(booked);

      console.log('Booked schedules:', booked);
      console.log(
        'Available schedules:',
        SCHEDULE_OPTIONS.filter(
          schedule =>
            !booked
              .map(normalizeSchedule)
              .includes(normalizeSchedule(schedule))
        )
      );

    } catch (error) {
      console.log(
        'Booked schedules error:',
        error?.response?.data || error.message
      );

      setBookedSchedules([]);
      setScheduleError(true);

    } finally {
      setLoadingSchedules(false);
    }
  };

  // ------------------------------------------------
  // INITIAL DATA LOADING
  // ------------------------------------------------

  useEffect(() => {
    fetchClassData();
    fetchSentRequests();
  }, [fetchClassData, fetchSentRequests]);

  useEffect(() => {
    setActiveTab(
      route?.params?.initialTab === 'sent' ? 'sent' : 'find'
    );
  }, [route?.params?.initialTab]);

  // ------------------------------------------------
  // REFRESH
  // ------------------------------------------------

  const onRefresh = async () => {
    setRefreshing(true);

    try {
      await Promise.all([
        fetchClassData(),
        fetchSentRequests(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  // ------------------------------------------------
  // FILTER TUTORS
  // ------------------------------------------------

  const filteredTutors = useMemo(() => {
    const search = searchText.trim().toLowerCase();

    if (!search) return tutors;

    return tutors.filter((tutor) => {
      return (
        tutor.name?.toLowerCase().includes(search) ||
        tutor.email?.toLowerCase().includes(search) ||
        tutor.qualification?.toLowerCase().includes(search) ||
        tutor.subjectName?.toLowerCase().includes(search)
      );
    });
  }, [tutors, searchText]);

  // ------------------------------------------------
  // OPEN REQUEST MODAL
  // ------------------------------------------------

  const openRequestModal = async (tutor) => {
    if (!studentId || !classId) {
      Alert.alert(
        'Missing Student Information',
        'Student ID or class ID was not received from the previous screen.'
      );
      return;
    }

    if (!pid) {
      Alert.alert(
        'Missing Parent Information',
        'Parent ID was not received from the previous screen.'
      );
      return;
    }

    if (!selectedSubject) {
      Alert.alert(
        'Select Subject',
        'Please select a subject first.'
      );
      return;
    }

    setSelectedTutor(tutor);
    setPreferredSchedule('');
    setBookedSchedules([]);
    setScheduleError(false);
    setRequestModalVisible(true);

    await fetchBookedSchedules(tutor.tuid);
  };

  // ------------------------------------------------
  // SEND TUTOR REQUEST
  // ------------------------------------------------

  
const handleSendRequest = async () => {
  if (!selectedTutor || !selectedSubject) {
    Alert.alert('Error', 'Please select a tutor and subject.');
    return;
  }

  if (!studentId || !preferredSchedule) {
    Alert.alert('Error', 'Student ID and schedule are required.');
    return;
  }

  if (loadingSchedules || scheduleError) {
    Alert.alert('Error', 'Please load tutor schedules first.');
    return;
  }

  if (!availableSchedules.includes(preferredSchedule)) {
    Alert.alert('Unavailable', 'Please select an available schedule.');
    return;
  }

  // Split selected schedule
  const [start, end] = preferredSchedule.split('-').map(t => t.trim());

  // Convert 3 PM into 15:00:00
  const convertToTimeSpan = (time) => {
    const [hourText, period] = time.split(' ');
    let hour = Number(hourText);

    if (period === 'PM' && hour !== 12) hour += 12;
    if (period === 'AM' && hour === 12) hour = 0;

    return `${String(hour).padStart(2, '0')}:00:00`;
  };

  // Payload matching Parent_tutor_requestDto
  const payload = {
    tuid: Number(selectedTutor.tuid),
    stid: Number(studentId),
    subid: Number(selectedSubject.sid),
    startTime: convertToTimeSpan(start),
    endTime: convertToTimeSpan(end),
    status: 'pending',
  };

  try {
    setSendingRequest(true);

    console.log('Tutor Request Payload:', payload);

    await parentsendTutorRequest(payload);

    Alert.alert(
      'Success',
      'Your tutor request has been sent successfully.'
    );

    setRequestModalVisible(false);
    setSelectedTutor(null);
    setPreferredSchedule('');

    await fetchSentRequests();

  } catch (error) {
    console.log(
      'Send tutor request error:',
      error?.response?.data || error.message
    );

    Alert.alert(
      'Request Failed',
      error?.response?.data?.message ||
      'Unable to send tutor request. Please try again.'
    );

  } finally {
    setSendingRequest(false);
  }
};


  // ------------------------------------------------
  // TUTOR CARD
  // ------------------------------------------------

  const renderTutor = ({ item }) => (
    <View style={styles.tutorCard}>

      <View style={styles.tutorCardHeader}>
        <View style={styles.tutorAvatar}>
          <Text style={styles.tutorAvatarText}>
            {item.name?.charAt(0)?.toUpperCase() || 'T'}
          </Text>
        </View>

        <View style={styles.tutorInfo}>
          <Text style={styles.tutorName}>
            {item.name}
          </Text>

          <Text style={styles.tutorEmail}>
            {item.email || 'Email not available'}
          </Text>
        </View>
      </View>

      <View style={styles.tutorDetails}>
        <Text style={styles.detailText}>
          Qualification: {item.qualification}
        </Text>

        <Text style={styles.detailText}>
          Experience: {item.experience}
        </Text>
      </View>

      <View style={styles.tutorClassBox}>
        <Text style={styles.courseHeading}>
          Course Details
        </Text>

        <Text style={styles.tutorClassText}>
          Class: {item.className}
          {item.classSection ? ` (${item.classSection})` : ''}
        </Text>

        <Text style={styles.tutorClassText}>
          Subject: {item.subjectName}
        </Text>

        <Text style={styles.feeText}>
          Monthly Fee: Rs. {item.feePerMonth.toLocaleString('en-PK')}
        </Text>
      </View>

      <TouchableOpacity
        style={styles.requestButton}
        onPress={() => openRequestModal(item)}
      >
        <Text style={styles.requestButtonText}>
          Send Tutor Request
        </Text>
      </TouchableOpacity>

    </View>
  );

  // ------------------------------------------------
  // SENT REQUEST CARD
  // ------------------------------------------------

  const renderSentRequest = ({ item }) => {
    const status = String(
      item.status || item.requestStatus || 'pending'
    ).toLowerCase();

    const statusColor =
      status === 'accept' || status === 'accepted'
        ? '#16834A'
        : status === 'reject' || status === 'rejected'
        ? '#D64545'
        : '#D18B16';

    return (
      <View style={styles.requestCard}>
        <Text style={styles.requestTutorName}>
          {item.tutorName || item.tutor || item.name || 'Tutor'}
        </Text>

        <Text style={styles.detailText}>
          Student: {item.studentName || studentName}
        </Text>

        <Text style={styles.detailText}>
          Class: {item.className || className}
        </Text>

        <Text style={styles.detailText}>
          Subject: {item.subjectName || item.sname || 'Not available'}
        </Text>

        <Text style={styles.detailText}>
          Fee: Rs. {Number(item.feePerMonth || item.fee || 0).toLocaleString('en-PK')}
        </Text>

        <Text style={styles.detailText}>
          Schedule: {item.schedule || item.preferredSchedule || 'Not available'}
        </Text>

        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Status</Text>

          <Text style={[styles.statusValue, { color: statusColor }]}>
            {status.toUpperCase()}
          </Text>
        </View>
      </View>
    );
  };

  // ------------------------------------------------
  // SCREEN UI
  // ------------------------------------------------

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor="#173B68"
        barStyle="light-content"
      />

      {/* HEADER */}

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>

        <View>
          <Text style={styles.headerTitle}>Find a Tutor</Text>
          <Text style={styles.headerSubtitle}>
            Select a tutor for your child
          </Text>
        </View>
      </View>

      {/* TABS */}

      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[
            styles.tabButton,
            activeTab === 'find' && styles.activeTab,
          ]}
          onPress={() => setActiveTab('find')}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'find' && styles.activeTabText,
            ]}
          >
            Find Tutors
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabButton,
            activeTab === 'sent' && styles.activeTab,
          ]}
          onPress={() => {
            setActiveTab('sent');
            fetchSentRequests();
          }}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'sent' && styles.activeTabText,
            ]}
          >
            My Requests
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'find' ? (
        <FlatList
          data={filteredTutors}
          keyExtractor={(item, index) =>
            String(item.tuid || index)
          }
          renderItem={renderTutor}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
            />
          }
          ListHeaderComponent={
            <>
              <View style={styles.studentCard}>
                <Text style={styles.sectionTitle}>
                  Selected Student
                </Text>

                <Text style={styles.studentInfo}>
                  Student: {studentName}
                </Text>

                <Text style={styles.studentInfo}>
                  Student ID: {studentId || 'Not received'}
                </Text>

                <Text style={styles.studentInfo}>
                  Class: {className}
                </Text>

                <Text style={styles.studentInfo}>
                  Class ID: {classId || 'Not received'}
                </Text>

                <Text style={styles.helperText}>
                  Subjects are loaded using the student's class.
                  Tutors are loaded using the selected class and subject.
                </Text>
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>
                  Select Subject
                </Text>

                {loadingSubjects ? (
                  <ActivityIndicator
                    size="small"
                    color="#173B68"
                  />
                ) : subjects.length === 0 ? (
                  <Text style={styles.emptyText}>
                    No subjects found for this class.
                  </Text>
                ) : (
                  <View style={styles.subjectContainer}>
                    {subjects.map((subject) => (
                      <TouchableOpacity
                        key={String(subject.sid)}
                        style={[
                          styles.subjectButton,
                          selectedSubject?.sid === subject.sid &&
                            styles.selectedSubjectButton,
                        ]}
                        onPress={() => handleSubjectSelect(subject)}
                      >
                        <Text
                          style={[
                            styles.subjectText,
                            selectedSubject?.sid === subject.sid &&
                              styles.selectedSubjectText,
                          ]}
                        >
                          {subject.sname}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>
                  Available Tutors
                </Text>

                <TextInput
                  style={styles.searchInput}
                  placeholder="Search tutor by name, email or qualification"
                  placeholderTextColor="#888"
                  value={searchText}
                  onChangeText={setSearchText}
                />

                {loadingTutors && (
                  <ActivityIndicator
                    size="large"
                    color="#173B68"
                    style={styles.loader}
                  />
                )}

                {!loadingTutors && tutors.length === 0 && (
                  <Text style={styles.emptyText}>
                    No tutors are available for this class and subject.
                  </Text>
                )}

                {!loadingTutors &&
                  tutors.length > 0 &&
                  filteredTutors.length === 0 && (
                    <Text style={styles.emptyText}>
                      No tutors match your search.
                    </Text>
                  )}
              </View>
            </>
          }
        />
      ) : (
        <FlatList
          data={sentRequests}
          keyExtractor={(item, index) =>
            String(item.id || item.requestId || index)
          }
          renderItem={renderSentRequest}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
            />
          }
          ListEmptyComponent={
            loadingRequests ? (
              <ActivityIndicator
                size="large"
                color="#173B68"
                style={styles.loader}
              />
            ) : (
              <Text style={styles.emptyText}>
                You have not sent any tutor requests yet.
              </Text>
            )
          }
        />
      )}

      {/* REQUEST MODAL */}

      <Modal
        visible={requestModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRequestModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalContainer}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.modalTitle}>
                Send Tutor Request
              </Text>

              <View style={styles.modalSummaryBox}>
                <Text style={styles.modalSummaryText}>
                  Tutor: {selectedTutor?.name || ''}
                </Text>

                <Text style={styles.modalSummaryText}>
                  Qualification: {selectedTutor?.qualification || ''}
                </Text>

                <Text style={styles.modalSummaryText}>
                  Experience: {selectedTutor?.experience || ''}
                </Text>

                <Text style={styles.modalSummaryText}>
                  Student: {studentName}
                </Text>

                <Text style={styles.modalSummaryText}>
                  Class: {className}
                </Text>

                <Text style={styles.modalSummaryText}>
                  Subject: {selectedSubject?.sname || ''}
                </Text>

                <Text style={styles.modalSummaryText}>
                  Monthly Fee: Rs. {Number(selectedTutor?.feePerMonth || 0).toLocaleString('en-PK')}
                </Text>
              </View>

              {/* PREFERRED SCHEDULE */}

              <Text style={styles.inputLabel}>
                Preferred Schedule
              </Text>

              {loadingSchedules ? (
                <View style={styles.scheduleLoading}>
                  <ActivityIndicator
                    size="small"
                    color="#173B68"
                  />
                  <Text style={styles.scheduleLoadingText}>
                    Checking available schedules...
                  </Text>
                </View>
              ) : scheduleError ? (
                <View>
                  <Text style={styles.noScheduleText}>
                    Unable to load schedules.
                  </Text>

                  <TouchableOpacity
                    style={styles.retryScheduleButton}
                    onPress={() => fetchBookedSchedules(selectedTutor?.tuid)}
                  >
                    <Text style={styles.retryScheduleText}>
                      Retry
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : availableSchedules.length === 0 ? (
                <Text style={styles.noScheduleText}>
                  No available schedules for this tutor.
                </Text>
              ) : (
                <View style={styles.scheduleContainer}>
                  {availableSchedules.map(schedule => (
                    <TouchableOpacity
                      key={schedule}
                      style={[
                        styles.scheduleButton,
                        preferredSchedule === schedule &&
                          styles.selectedScheduleButton,
                      ]}
                      onPress={() => setPreferredSchedule(schedule)}
                    >
                      <Text
                        style={[
                          styles.scheduleButtonText,
                          preferredSchedule === schedule &&
                            styles.selectedScheduleButtonText,
                        ]}
                      >
                        {schedule}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* SEND REQUEST BUTTON */}

              <TouchableOpacity
                style={[
                  styles.submitButton,
                  (sendingRequest ||
                    loadingSchedules ||
                    scheduleError ||
                    availableSchedules.length === 0) &&
                    styles.disabledButton,
                ]}
                onPress={handleSendRequest}
                disabled={
                  sendingRequest ||
                  loadingSchedules ||
                  scheduleError ||
                  availableSchedules.length === 0
                }
              >
                {sendingRequest ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitButtonText}>
                    Send Request
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setRequestModalVisible(false)}
                disabled={sendingRequest}
              >
                <Text style={styles.cancelButtonText}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

export default SelectTutorScreen;

// ------------------------------------------------
// STYLES
// ------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6FA',
  },

  header: {
    backgroundColor: '#173B68',
    paddingHorizontal: 18,
    paddingVertical: 18,
    flexDirection: 'row',
    alignItems: 'center',
  },

  backButton: {
    marginRight: 15,
    paddingHorizontal: 5,
  },

  backText: {
    color: '#FFFFFF',
    fontSize: 32,
    lineHeight: 35,
  },

  headerTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: 'bold',
  },

  headerSubtitle: {
    color: '#DCE7F5',
    fontSize: 12,
    marginTop: 3,
  },

  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E8EF',
  },

  tabButton: {
    flex: 1,
    paddingVertical: 15,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },

  activeTab: {
    borderBottomColor: '#173B68',
  },

  tabText: {
    color: '#777777',
    fontSize: 14,
    fontWeight: '600',
  },

  activeTabText: {
    color: '#173B68',
  },

  listContent: {
    padding: 15,
    paddingBottom: 35,
  },

  studentCard: {
    backgroundColor: '#EAF1FA',
    borderRadius: 12,
    padding: 16,
    marginBottom: 15,
    borderLeftWidth: 4,
    borderLeftColor: '#173B68',
  },

  sectionCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 15,
    elevation: 2,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#173B68',
    marginBottom: 12,
  },

  studentInfo: {
    fontSize: 14,
    color: '#333333',
    marginBottom: 6,
  },

  helperText: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 8,
    lineHeight: 18,
  },

  subjectContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },

  subjectButton: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#173B68',
    marginRight: 8,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },

  selectedSubjectButton: {
    backgroundColor: '#173B68',
  },

  subjectText: {
    color: '#173B68',
    fontSize: 13,
    fontWeight: '600',
  },

  selectedSubjectText: {
    color: '#FFFFFF',
  },

  searchInput: {
    backgroundColor: '#F4F6FA',
    borderWidth: 1,
    borderColor: '#E0E5ED',
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: '#222222',
    fontSize: 14,
  },

  tutorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
  },

  tutorCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },

  tutorAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EAF1FA',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },

  tutorAvatarText: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#173B68',
  },

  tutorInfo: {
    flex: 1,
  },

  tutorName: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#173B68',
  },

  tutorEmail: {
    fontSize: 12,
    color: '#777777',
    marginTop: 4,
  },

  tutorDetails: {
    borderTopWidth: 1,
    borderTopColor: '#EDF0F5',
    paddingTop: 12,
  },

  detailText: {
    color: '#444444',
    fontSize: 13,
    marginBottom: 7,
    lineHeight: 19,
  },

  tutorClassBox: {
    backgroundColor: '#F1F5FA',
    padding: 13,
    borderRadius: 8,
    marginTop: 8,
  },

  courseHeading: {
    color: '#173B68',
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 10,
  },

  tutorClassText: {
    color: '#173B68',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },

  feeText: {
    color: '#16834A',
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 8,
  },

  requestButton: {
    backgroundColor: '#173B68',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 14,
  },

  requestButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },

  requestCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    elevation: 2,
  },

  requestTutorName: {
    color: '#173B68',
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 12,
  },

  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF0F5',
  },

  statusLabel: {
    color: '#555555',
    fontWeight: '600',
  },

  statusValue: {
    fontWeight: 'bold',
    fontSize: 13,
  },

  emptyText: {
    color: '#777777',
    textAlign: 'center',
    fontSize: 14,
    paddingVertical: 18,
  },

  loader: {
    marginVertical: 20,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 18,
  },

  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 20,
    maxHeight: '90%',
  },

  modalTitle: {
    color: '#173B68',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 16,
  },

  modalSummaryBox: {
    backgroundColor: '#EAF1FA',
    padding: 13,
    borderRadius: 9,
    marginBottom: 16,
  },

  modalSummaryText: {
    color: '#333333',
    fontSize: 13,
    marginBottom: 6,
  },

  inputLabel: {
    color: '#333333',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 7,
    marginTop: 8,
  },

  scheduleContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 5,
    marginBottom: 10,
  },

  scheduleButton: {
    borderWidth: 1,
    borderColor: '#173B68',
    borderRadius: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginRight: 8,
    marginBottom: 9,
    backgroundColor: '#FFFFFF',
  },

  selectedScheduleButton: {
    backgroundColor: '#173B68',
    borderColor: '#173B68',
  },

  scheduleButtonText: {
    color: '#173B68',
    fontSize: 13,
    fontWeight: '600',
  },

  selectedScheduleButtonText: {
    color: '#FFFFFF',
  },

  scheduleLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
  },

  scheduleLoadingText: {
    color: '#666666',
    marginLeft: 10,
    fontSize: 13,
  },

  noScheduleText: {
    color: '#D64545',
    fontSize: 13,
    marginVertical: 12,
  },

  retryScheduleButton: {
    backgroundColor: '#173B68',
    padding: 10,
    borderRadius: 7,
    alignItems: 'center',
    marginBottom: 10,
  },

  retryScheduleText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  submitButton: {
    backgroundColor: '#173B68',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },

  disabledButton: {
    opacity: 0.6,
  },

  submitButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },

  cancelButton: {
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 5,
  },

  cancelButtonText: {
    color: '#666666',
    fontSize: 14,
    fontWeight: '600',
  },
});
  