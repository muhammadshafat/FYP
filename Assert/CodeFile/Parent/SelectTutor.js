
import React, { useState, useEffect, useCallback } from 'react';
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
  getTutorFlexibleHours,
} from '../../services/api';
import {
  normalizeFlexibleHoursList,
  normalizeScheduleLabel,
  toTimeSpan,
} from '../../services/flexibleHours';

// ------------------------------------------------
// HELPERS
// ------------------------------------------------

// Helper: returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
  for (let i = 0; i < values.length; i++) {
    if (values[i] !== null && values[i] !== undefined) {
      return values[i];
    }
  }
  return fallback;
}

const getArray = (response) => {
  const data = firstDefined([response?.data], response);
  return Array.isArray(data) ? data : [];
};

// Supports common API response shapes.
const extractBookedSchedules = (response) => {
  const data = firstDefined([response?.data], response);

  if (!Array.isArray(data)) {
    throw new Error('Booked schedules response is not an array.');
  }

  const labels = [];
  for (let i = 0; i < data.length; i++) {
    const item = data[i];
    let rawValue = '';

    if (typeof item === 'string') {
      rawValue = item;
    } else if (item && typeof item === 'object') {
      let schedule = item;
      if (item.schedule && typeof item.schedule === 'object') {
        schedule = item.schedule;
      }

      const startTime = firstDefined([schedule.startTime, schedule.StartTime], undefined);
      const endTime = firstDefined([schedule.endTime, schedule.EndTime], undefined);

      if (startTime != null && endTime != null) {
        rawValue = `${startTime} - ${endTime}`;
      } else {
        rawValue = firstDefined([
          schedule.schedule,
          schedule.preferredSchedule,
          schedule.Schedule,
          schedule.PreferredSchedule,
          schedule.preferred_schedule,
          schedule.timeSlot,
          schedule.timeslot,
        ], '');
      }
    }

    const trimmed = String(rawValue || '').trim();
    if (trimmed) {
      labels.push(trimmed);
    }
  }

  return labels;
};

// Helper: normalize tutor records from the API
const normalizeTutorsList = (response, defaultClassName) => {
  return getArray(response)
    .map((tutor) => ({
      ...tutor,

      tuid: Number(firstDefined([
        tutor.tuid,
        tutor.tutorId,
        tutor.id,
      ], undefined)),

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
        defaultClassName,

      classSection:
        tutor.classSection ||
        tutor.section ||
        '',

      subjectName:
        tutor.subjectName ||
        tutor.sname ||
        'Not available',

      feePerMonth: Number(firstDefined([
        tutor.feePerMonth,
        tutor.fee,
      ], 0)),
    }))
    .filter((tutor) => tutor.tuid > 0);
};

// Helper: load flexible hours for a list of unique tutors and return a map by tutor id
const fetchFlexibleHoursMap = async (tutorList) => {
  const uniqueIds = [];
  const items = tutorList || [];

  for (let i = 0; i < items.length; i++) {
    const id = Number(items[i].tuid);
    if (id > 0 && !uniqueIds.includes(id)) {
      uniqueIds.push(id);
    }
  }

  if (uniqueIds.length === 0) return {};

  const results = await Promise.all(
    uniqueIds.map(async (tuid) => {
      try {
        const res = await getTutorFlexibleHours(tuid);
        return [tuid, normalizeFlexibleHoursList(res?.data)];
      } catch (err) {
        console.log(`Flexible hours fetch error for tutor ${tuid}:`, err?.message);
        return [tuid, []];
      }
    })
  );

  const map = {};
  for (let i = 0; i < results.length; i++) {
    const pair = results[i];
    map[pair[0]] = pair[1];
  }
  return map;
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

  // Schedule & Flexible Hours states
  const [flexibleHoursByTutor, setFlexibleHoursByTutor] = useState({});
  const [tutorFlexibleHours, setTutorFlexibleHours] = useState([]);
  const [preferredSchedule, setPreferredSchedule] = useState('');
  const [bookedSchedules, setBookedSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [scheduleError, setScheduleError] = useState(false);

  const [sentRequests, setSentRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  // ------------------------------------------------
  // AVAILABLE SCHEDULES (FROM TUTOR FLEXIBLE HOURS)
  // ------------------------------------------------

  const bookedLabels = [];
  for (let i = 0; i < bookedSchedules.length; i++) {
    bookedLabels.push(normalizeScheduleLabel(bookedSchedules[i]));
  }

  const availableSchedules = [];
  for (let i = 0; i < tutorFlexibleHours.length; i++) {
    const slot = tutorFlexibleHours[i];
    if (!bookedLabels.includes(normalizeScheduleLabel(slot.label))) {
      availableSchedules.push(slot);
    }
  }

  // ------------------------------------------------
  // NORMALIZE SUBJECT DATA
  // ------------------------------------------------

  const normalizeSubjects = (response) => {
    return getArray(response)
      .map((subject) => ({
        ...subject,

        sid: Number(firstDefined([
          subject.sid,
          subject.subid,
          subject.subjectId,
          subject.id,
        ], undefined)),

        sname:
          subject.sname ||
          subject.subjectName ||
          subject.name ||
          'Unknown Subject',
      }))
      .filter((subject) => subject.sid > 0);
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

      const tutorData = normalizeTutorsList(response, className);
      setTutors(tutorData);
      const hoursMap = await fetchFlexibleHoursMap(tutorData);
      if (Object.keys(hoursMap).length > 0) {
        setFlexibleHoursByTutor((prev) => ({ ...prev, ...hoursMap }));
      }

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

  // Keep useCallback because fetchClassData is in the useEffect dependency array below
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

      const tutorData = normalizeTutorsList(tutorResponse, className);
      setTutors(tutorData);
      const hoursMap = await fetchFlexibleHoursMap(tutorData);
      if (Object.keys(hoursMap).length > 0) {
        setFlexibleHoursByTutor((prev) => ({ ...prev, ...hoursMap }));
      }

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
  }, [classId, className]);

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

  // Keep useCallback because fetchSentRequests is in the useEffect dependency array below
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
  // FETCH FLEXIBLE HOURS & BOOKED SCHEDULES FOR TUTOR
  // ------------------------------------------------

  const fetchBookedSchedules = async (tuid) => {
    const tutorID = Number(tuid);

    if (!tutorID || tutorID <= 0) {
      setTutorFlexibleHours([]);
      setBookedSchedules([]);
      setScheduleError(true);
      return;
    }

    try {
      setLoadingSchedules(true);
      setScheduleError(false);
      setBookedSchedules([]);
      setPreferredSchedule('');

      console.log('Fetching flexible hours & booked schedules for Tutor ID:', tutorID);

      const [flexRes, bookedRes] = await Promise.all([
        getTutorFlexibleHours(tutorID),
        bookedschedules(tutorID),
      ]);

      const flexSlots = normalizeFlexibleHoursList(flexRes?.data);
      const booked = extractBookedSchedules(bookedRes);

      setTutorFlexibleHours(flexSlots);
      setFlexibleHoursByTutor((prev) => ({ ...prev, [tutorID]: flexSlots }));
      setBookedSchedules(booked);

      console.log('Tutor flexible hours:', flexSlots);
      console.log('Booked schedules:', booked);

    } catch (error) {
      console.log(
        'Schedules fetch error:',
        error?.response?.data || error.message
      );

      setTutorFlexibleHours([]);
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

  const search = searchText.trim().toLowerCase();
  let filteredTutors = tutors;
  if (search) {
    filteredTutors = tutors.filter((tutor) => {
      return (
        tutor.name?.toLowerCase().includes(search) ||
        tutor.email?.toLowerCase().includes(search) ||
        tutor.qualification?.toLowerCase().includes(search) ||
        tutor.subjectName?.toLowerCase().includes(search)
      );
    });
  }

  // ------------------------------------------------
  // BUTTON HANDLERS
  // ------------------------------------------------

  const handleGoBack = () => {
    navigation.goBack();
  };

  const handleSelectFindTab = () => {
    setActiveTab('find');
  };

  const handleSelectSentTab = () => {
    setActiveTab('sent');
    fetchSentRequests();
  };

  const handleCloseRequestModal = () => {
    setRequestModalVisible(false);
  };

  const handleRetrySchedules = () => {
    fetchBookedSchedules(selectedTutor?.tuid);
  };

  const isSubmitDisabled =
    sendingRequest ||
    loadingSchedules ||
    scheduleError ||
    availableSchedules.length === 0;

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
    setTutorFlexibleHours(flexibleHoursByTutor[tutor.tuid] || []);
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
      Alert.alert('Error', 'Please select one of the tutor’s flexible hours.');
      return;
    }

    if (loadingSchedules || scheduleError) {
      Alert.alert('Error', 'Please load tutor flexible hours first.');
      return;
    }

    const chosenSlot = availableSchedules.find(
      (slot) => slot.label === preferredSchedule
    );
    if (!chosenSlot) {
      Alert.alert('Unavailable', 'Please select an available flexible hour.');
      return;
    }

    const startTime = toTimeSpan(chosenSlot.startTime);
    const endTime = toTimeSpan(chosenSlot.endTime);

    // Payload matching Parent_tutor_requestDto
    const payload = {
      tuid: Number(selectedTutor.tuid),
      stid: Number(studentId),
      subid: Number(selectedSubject.sid),
      startTime,
      endTime,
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

  const renderTutor = ({ item }) => {
    const flexSlots = flexibleHoursByTutor[item.tuid] || [];

    return (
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

        <View style={styles.flexCardBox}>
          <Text style={styles.flexCardHeading}>Flexible Hours</Text>
          {flexSlots.length > 0 ? (
            <View style={styles.flexCardChips}>
              {flexSlots.map((slot) => (
                <View
                  key={`${item.tuid}-${slot.startTime}-${slot.endTime}`}
                  style={styles.flexCardChip}
                >
                  <Text style={styles.flexCardChipText}>{slot.label}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.flexCardEmpty}>
              Flexible hours not set by tutor yet
            </Text>
          )}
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
  };

  // ------------------------------------------------
  // SENT REQUEST CARD
  // ------------------------------------------------

  const renderSentRequest = ({ item }) => {
    const status = String(
      item.status || item.requestStatus || 'pending'
    ).toLowerCase();

    let statusColor = '#D18B16';
    if (status === 'accept' || status === 'accepted') {
      statusColor = '#16834A';
    } else if (status === 'reject' || status === 'rejected') {
      statusColor = '#D64545';
    }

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
  // SECTION RENDER HELPERS
  // ------------------------------------------------

  const renderSubjectsSection = () => {
    if (loadingSubjects) {
      return (
        <ActivityIndicator
          size="small"
          color="#173B68"
        />
      );
    }

    if (subjects.length === 0) {
      return (
        <Text style={styles.emptyText}>
          No subjects found for this class.
        </Text>
      );
    }

    return (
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
    );
  };

  const renderFindHeader = () => (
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

        {renderSubjectsSection()}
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
  );

  const renderSentEmpty = () => {
    if (loadingRequests) {
      return (
        <ActivityIndicator
          size="large"
          color="#173B68"
          style={styles.loader}
        />
      );
    }

    return (
      <Text style={styles.emptyText}>
        You have not sent any tutor requests yet.
      </Text>
    );
  };

  const renderScheduleSection = () => {
    if (loadingSchedules) {
      return (
        <View style={styles.scheduleLoading}>
          <ActivityIndicator
            size="small"
            color="#173B68"
          />
          <Text style={styles.scheduleLoadingText}>
            Loading flexible hours...
          </Text>
        </View>
      );
    }

    if (scheduleError) {
      return (
        <View>
          <Text style={styles.noScheduleText}>
            Unable to load flexible hours.
          </Text>

          <TouchableOpacity
            style={styles.retryScheduleButton}
            onPress={handleRetrySchedules}
          >
            <Text style={styles.retryScheduleText}>
              Retry
            </Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (tutorFlexibleHours.length === 0) {
      return (
        <Text style={styles.noScheduleText}>
          This tutor has not set any flexible hours yet.
        </Text>
      );
    }

    if (availableSchedules.length === 0) {
      return (
        <Text style={styles.noScheduleText}>
          All flexible hours for this tutor are currently booked.
        </Text>
      );
    }

    return (
      <View style={styles.scheduleContainer}>
        {availableSchedules.map((slot) => (
          <TouchableOpacity
            key={`${slot.startTime}-${slot.endTime}`}
            style={[
              styles.scheduleButton,
              preferredSchedule === slot.label &&
                styles.selectedScheduleButton,
            ]}
            onPress={() => setPreferredSchedule(slot.label)}
          >
            <Text
              style={[
                styles.scheduleButtonText,
                preferredSchedule === slot.label &&
                  styles.selectedScheduleButtonText,
              ]}
            >
              {slot.label}
            </Text>
          </TouchableOpacity>
        ))}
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
          onPress={handleGoBack}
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
          onPress={handleSelectFindTab}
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
          onPress={handleSelectSentTab}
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
          ListHeaderComponent={renderFindHeader}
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
          ListEmptyComponent={renderSentEmpty}
        />
      )}

      {/* REQUEST MODAL */}

      <Modal
        visible={requestModalVisible}
        transparent
        animationType="slide"
        onRequestClose={handleCloseRequestModal}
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

              {/* TUTOR FLEXIBLE HOURS */}

              <Text style={styles.inputLabel}>
                Tutor Flexible Hours
              </Text>

              {renderScheduleSection()}

              {/* SEND REQUEST BUTTON */}

              <TouchableOpacity
                style={[
                  styles.submitButton,
                  isSubmitDisabled && styles.disabledButton,
                ]}
                onPress={handleSendRequest}
                disabled={isSubmitDisabled}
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
                onPress={handleCloseRequestModal}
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

  flexCardBox: {
    marginTop: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 10,
  },

  flexCardHeading: {
    color: '#173B68',
    fontSize: 13,
    fontWeight: 'bold',
    marginBottom: 6,
  },

  flexCardChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },

  flexCardChip: {
    backgroundColor: '#EAF1FA',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  flexCardChipText: {
    color: '#173B68',
    fontSize: 12,
    fontWeight: '600',
  },

  flexCardEmpty: {
    color: '#777777',
    fontSize: 12,
    fontStyle: 'italic',
  },
});
  