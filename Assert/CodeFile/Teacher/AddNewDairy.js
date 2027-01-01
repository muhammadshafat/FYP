import React, { useState, useEffect, useRef } from 'react';

import {
    View,
    Text,
    Alert,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    TextInput,
    ScrollView,
    KeyboardAvoidingView,
    ActivityIndicator,
    Platform,
    PermissionsAndroid,
    Linking,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import Sound from 'react-native-nitro-sound';

import {
    getTeacherClasses,
    getTeacherSubjects,
    getClassStudents,
    addDiary,
    addNoteDiary,
    uploadVoice,
} from '../../services/api';
import StudentAvatar from '../StudentAvatar';

const BLUE = '#2979FF';
const BLUE_LIGHT = '#E8F0FE';
const GRAY_BORDER = '#E0E4EA';
const TEXT_DARK = '#1A2233';
const TEXT_MID = '#5A6478';
const TEXT_LIGHT = '#9AA3B2';
const WHITE = '#FFFFFF';
const RED = '#E53935';

const STUDENT_LIST_MAX_HEIGHT = 320;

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

const normalizeRecordingUri = (uri) => {
    if (!uri) return null;

    const value = String(uri).trim();
    if (value.startsWith('file:')) {
        // The Android recorder can return file:////absolute/path. FormData
        // needs the canonical file:///absolute/path URI to read the file.
        return value.replace(/^file:\/{4,}/i, 'file:///');
    }

    return value.startsWith('/') ? `file://${value}` : value;
};

// ONE SHARED RECORDER / PLAYER INSTANCE
const audioRecorderPlayer = Sound;

// ERROR MESSAGE
const getErrorMessage = (error) => {

    const status = error?.response?.status;
    const data = error?.response?.data;

    if (!error?.response) {
        return `No response from server (${error?.message || 'network error'}). Check API address.`;
    }

    let detail = '';

    if (typeof data === 'string') {
        detail = data;
    } else if (data?.errors && typeof data.errors === 'object') {
        const lines = [];
        const entries = Object.entries(data.errors);
        for (let i = 0; i < entries.length; i++) {
            const field = entries[i][0];
            const msgs = entries[i][1];
            const combined = [].concat(msgs).join(', ');
            lines.push(`${field}: ${combined}`);
        }
        detail = lines.join('\n');
    } else if (data?.message || data?.title || data?.error) {
        detail = data.message || data.title || data.error;
    }

    return `Error ${status}${detail ? `\n${detail}` : ''}`;
};

// FORMAT SECONDS AS MM:SS
const formatTime = (s) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// ASK FOR MICROPHONE PERMISSION (iOS asks automatically on first record)
const requestMicPermission = async () => {

    if (Platform.OS !== 'android') return true;

    try {

        const result = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            {
                title: 'Microphone permission',
                message: 'Allow microphone access to record voice notes.',
                buttonPositive: 'Allow',
                buttonNegative: 'Deny',
            }
        );

        return result === PermissionsAndroid.RESULTS.GRANTED;

    } catch (error) {

        console.log('Permission error:', error);

        return false;
    }
};


// REUSABLE SELECT LIST
const SelectList = ({
    label,
    options = [],
    value,
    onSelect,
    labelKey,
    valueKey,
    multiSelect = false,
    showAvatar = false,
    highlightAssigned = false,
    emptyText = 'No data found',
    loading = false,
    maxHeight,
    headerRight,
    footerText,
}) => {

    const isActive = (option) => {

        if (multiSelect) {
            return (value || []).some(
                item => item[valueKey] === option[valueKey]
            );
        }

        return value?.[valueKey] === option?.[valueKey];
    };

    const getOptionLabel = (option) => {

        // DISPLAY CLASS NAME WITH SECTION
        if (labelKey === 'cname') {
            return `${option.cname || 'Class'} (${option.section || 'No Section'})`;
        }

        // DISPLAY STUDENT NAME WITH FATHER NAME IN BRACKETS
        if (showAvatar && option.fatherName) {
            return `${option[labelKey] || ''} (${option.fatherName})`;
        }

        return option[labelKey] || '';
    };

    const items = options.map((option, index) => {

        const active = isActive(option);
        const isAssigned = highlightAssigned && Boolean(option.assignedToday);

        return (

            <TouchableOpacity
                key={String(option[valueKey])}
                style={[
                    styles.listItem,
                    isAssigned && styles.assignedItem,
                    active && styles.activeItem,
                    index === options.length - 1 && styles.lastItem,
                ]}
                onPress={() => onSelect(option)}
                activeOpacity={0.7}
            >

                <View style={styles.itemLeftRow}>
                    {showAvatar ? (
                        <StudentAvatar
                            picture={firstDefined([option.picture, option.Picture], undefined)}
                            name={getOptionLabel(option)}
                            size={34}
                        />
                    ) : null}
                    <Text
                        style={[
                            styles.itemText,
                            isAssigned && styles.assignedItemText,
                            active && styles.activeItemText,
                        ]}
                    >
                        {getOptionLabel(option)}
                    </Text>
                    {isAssigned ? (
                        <View style={styles.assignedBadge}>
                            <Text style={styles.assignedBadgeText}>✓ Assigned</Text>
                        </View>
                    ) : null}
                </View>

                <View
                    style={[
                        styles.selectionCircle,
                        active && styles.selectionActive,
                        multiSelect && styles.checkbox,
                    ]}
                >
                    {active && (
                        <Text style={styles.checkMark}>✓</Text>
                    )}
                </View>

            </TouchableOpacity>
        );
    });

    const renderListBody = () => {
        if (loading) {
            return (
                <ActivityIndicator
                    color={BLUE}
                    style={styles.loader}
                />
            );
        }

        if (options.length === 0) {
            return (
                <Text style={styles.emptyText}>
                    {emptyText}
                </Text>
            );
        }

        if (maxHeight) {
            return (
                <ScrollView
                    style={{ maxHeight }}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                >
                    {items}
                </ScrollView>
            );
        }

        return items;
    };

    return (

        <View style={styles.section}>

            <View style={styles.sectionHeader}>

                <Text style={styles.sectionTitle}>
                    {label}
                </Text>

                {headerRight}

            </View>

            <View style={styles.listContainer}>
                {renderListBody()}
            </View>

            {footerText ? (
                <Text style={styles.footerText}>
                    {footerText}
                </Text>
            ) : null}

        </View>
    );
};


const AddNewDiaryScreen = ({ navigation, route }) => {

    const teacher = route?.params?.teacher;
    const tid = Number(teacher?.tid);

    // State variables
    const [classes, setClasses] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [students, setStudents] = useState([]);

    const [selectedClass, setSelectedClass] = useState(null);
    const [selectedSubject, setSelectedSubject] = useState(null);
    const [selectedStudents, setSelectedStudents] = useState([]);

    const [category, setCategory] = useState('HomeWork');
    // 'general' (parent + teacher only) | 'subject' (parent + teacher + tutors teaching that subject)
    const [noteType, setNoteType] = useState('general');
    const [description, setDescription] = useState('');

    const [loadingClasses, setLoadingClasses] = useState(false);
    const [loadingClassData, setLoadingClassData] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // Voice note state
    const [isRecording, setIsRecording] = useState(false);
    const [recordSeconds, setRecordSeconds] = useState(0);
    const [voiceUri, setVoiceUri] = useState(null);
    const [isPlaying, setIsPlaying] = useState(false);

    // Refs (values kept across renders without triggering re-renders)
    const latestClassRef = useRef(null); // Tracks latest selected class to ignore stale API responses
    const submittingRef = useRef(false); // Prevents double submission while a save request is running
    const mountedRef = useRef(true); // Tracks whether this screen is still mounted before updating state

    // Voice note refs
    const isRecordingRef = useRef(false); // Tracks live recording status inside cleanup callbacks
    const playerStartedRef = useRef(false); // Tracks whether audio playback started for stop/resume

    useEffect(() => {

        mountedRef.current = true;

        return () => {

            mountedRef.current = false;

            // STOP RECORDING / PLAYBACK AND REMOVE LISTENERS
            audioRecorderPlayer.removeRecordBackListener();
            audioRecorderPlayer.removePlayBackListener();
            audioRecorderPlayer.removePlaybackEndListener();

            if (isRecordingRef.current) {
                audioRecorderPlayer.stopRecorder().catch(() => {});
            }

            if (playerStartedRef.current) {
                audioRecorderPlayer.stopPlayer().catch(() => {});
            }

        };

    }, []);


    // LOAD TEACHER CLASSES
    useEffect(() => {

        if (!tid) return;

        let cancelled = false;

        const loadClasses = async () => {

            try {

                setLoadingClasses(true);

                const res = await getTeacherClasses(tid);

                if (cancelled) return;

                // STORE CLASS NAME, SECTION AND CID
                setClasses(
                    (res?.data || []).map(c => ({
                        cid: Number(c.cid),
                        cname: c.cname,
                        section: c.section,
                        schoolId: c.schoolId,
                    }))
                );

            } catch (error) {

                console.log(
                    'Classes error:',
                    error?.response?.data || error.message
                );

                if (!cancelled) {
                    Alert.alert(
                        'Could not load classes',
                        'Check your connection and try again.'
                    );
                }

            } finally {

                if (!cancelled) {
                    setLoadingClasses(false);
                }

            }
        };

        loadClasses();

        return () => {
            cancelled = true;
        };

    }, [tid]);


    // CLASS SELECTION
    const handleClassSelect = async (cls) => {

        latestClassRef.current = cls.cid;

        setSelectedClass(cls);
        setSelectedSubject(null);
        setSelectedStudents([]);

        setSubjects([]);
        setStudents([]);

        try {

            setLoadingClassData(true);

            const [subResult, stuResult] = await Promise.allSettled([
                getTeacherSubjects(tid, cls.cid),
                getClassStudents(cls.cid),
            ]);

            if (
                !mountedRef.current ||
                latestClassRef.current !== cls.cid
            ) {
                return;
            }

            const failedParts = [];

            const isNotFound = (result) =>
                result.status === 'rejected' &&
                result.reason?.response?.status === 404;


            // SUBJECTS
            if (isNotFound(subResult)) {

                setSubjects([]);

            } else if (subResult.status === 'fulfilled') {

                setSubjects(
                    (subResult.value?.data || []).map(s => ({
                        sid: Number(s.sid),
                        sname: s.sname,
                        assignedToday: Boolean(firstDefined([s.assignedToday, s.AssignedToday], false)),
                    }))
                );

            } else {

                failedParts.push('subjects');

                console.log(
                    'Subjects error:',
                    subResult.reason?.response?.data ||
                    subResult.reason?.message
                );

            }


            // STUDENTS
            if (isNotFound(stuResult)) {

                setStudents([]);

            } else if (stuResult.status === 'fulfilled') {

                setStudents(
                    (stuResult.value?.data || []).map(s => ({
                        sid: Number(s.sid),
                        sname: s.sname,
                        picture: firstDefined([s.picture, s.Picture], null),
                        fatherName: String(
                            firstDefined([s.fatherName, s.FatherName, s.parentName, s.ParentName], '')
                        ).trim(),
                    }))
                );

            } else {

                failedParts.push('students');

                console.log(
                    'Students error:',
                    stuResult.reason?.response?.data ||
                    stuResult.reason?.message
                );

            }

            if (failedParts.length > 0) {

                Alert.alert(
                    'Could not load class data',
                    `Failed to load ${failedParts.join(' and ')}. Tap the class again to retry.`
                );

            }

        } finally {

            if (
                mountedRef.current &&
                latestClassRef.current === cls.cid
            ) {
                setLoadingClassData(false);
            }

        }
    };


    // MULTIPLE STUDENT SELECTION
    const handleStudentSelect = (student) => {

        setSelectedStudents(previous => {

            const alreadySelected = previous.some(
                item => item.sid === student.sid
            );

            if (alreadySelected) {
                return previous.filter(
                    item => item.sid !== student.sid
                );
            }

            return [...previous, student];

        });
    };


    const allSelected =
        students.length > 0 &&
        selectedStudents.length === students.length;


    const handleToggleAllStudents = () => {

        setSelectedStudents(
            allSelected ? [] : [...students]
        );

    };


    // ---------------- VOICE NOTE ----------------

    // STOP AND RESET PLAYER (SAFE TO CALL ANYTIME)
    const resetPlayer = async () => {

        audioRecorderPlayer.removePlayBackListener();
        audioRecorderPlayer.removePlaybackEndListener();

        if (playerStartedRef.current) {

            playerStartedRef.current = false;

            try {
                await audioRecorderPlayer.stopPlayer();
            } catch (error) {
                console.log('Stop player error:', error);
            }
        }

        if (mountedRef.current) {
            setIsPlaying(false);
        }
    };


    const startRecording = async () => {

        try {

            const granted = await requestMicPermission();

            if (!granted) {
                Alert.alert(
                    'Permission needed',
                    'Allow microphone access to record voice notes.'
                );
                return;
            }

            // STOP ANY PLAYBACK FIRST
            await resetPlayer();

            setVoiceUri(null);
            setRecordSeconds(0);

            audioRecorderPlayer.removeRecordBackListener();
            audioRecorderPlayer.addRecordBackListener((e) => {

                if (mountedRef.current) {
                    const secs =
                        typeof e?.recordSecs === 'number' && e.recordSecs > 0
                            ? Math.floor(e.recordSecs)
                            : Math.floor((e?.currentPosition || 0) / 1000);
                    setRecordSeconds(secs);
                }

            });

            // DEFAULT SETTINGS RECORD AAC (.m4a on iOS, .mp4 container on Android)
            await audioRecorderPlayer.startRecorder(undefined, {
                OutputFormatAndroid: 2, // MPEG_4 container
                AudioEncoderAndroid: 3, // AAC
                AudioQuality: 'medium',
                AudioSamplingRate: 44100,
                AudioEncodingBitRate: 128000,
                AudioChannels: 1,
                AVFormatIDKeyIOS: 'aac',
                AVSampleRateKeyIOS: 44100,
                AVNumberOfChannelsKeyIOS: 1,
                AVEncoderAudioQualityKeyIOS: 96,
            });

            isRecordingRef.current = true;
            setIsRecording(true);

        } catch (error) {

            console.log('Start recording error:', error);

            audioRecorderPlayer.removeRecordBackListener();
            isRecordingRef.current = false;
            setIsRecording(false);

            const errorMessage = String(error?.message || error || 'Unknown recorder error');
            const permissionDenied = /record permission not granted|microphone.*denied|permission.*denied/i.test(errorMessage);

            if (Platform.OS === 'ios' && permissionDenied) {
                Alert.alert(
                    'Microphone access is off',
                    'Allow microphone access for FYP in Settings > Privacy & Security > Microphone, then try recording again.',
                    [
                        { text: 'Cancel', style: 'cancel' },
                        {
                            text: 'Open Settings',
                            onPress: () => Linking.openSettings(),
                        },
                    ]
                );
            } else {
                Alert.alert(
                    'Could not start recording',
                    `${errorMessage}\n\nCheck microphone access and try again.`
                );
            }

        }
    };


    const stopRecording = async () => {

        try {

            const rawUri = await audioRecorderPlayer.stopRecorder();
            const uri = normalizeRecordingUri(rawUri);

            audioRecorderPlayer.removeRecordBackListener();

            isRecordingRef.current = false;

            setIsRecording(false);
            if (!uri || rawUri === 'recorder already stopped') {
                throw new Error('Recorder returned an empty audio path.');
            }

            setVoiceUri(uri);

        } catch (error) {

            console.log('Stop recording error:', error);

            audioRecorderPlayer.removeRecordBackListener();

            isRecordingRef.current = false;
            setIsRecording(false);

            Alert.alert(
                'Could not finish recording',
                `${error?.message || 'The recorder could not save the audio file.'}\n\nTry recording again.`
            );

        }
    };


    const togglePlayback = async () => {

        try {

            // PAUSE
            if (isPlaying) {

                await audioRecorderPlayer.pausePlayer();
                setIsPlaying(false);

                return;
            }

            // RESUME
            if (playerStartedRef.current) {

                await audioRecorderPlayer.resumePlayer();
                setIsPlaying(true);

                return;
            }

            if (!voiceUri) {
                throw new Error('No recorded audio file to play.');
            }

            // REGISTER LISTENERS BEFORE STARTING SO INITIAL TICKS ARE NOT MISSED
            audioRecorderPlayer.removePlayBackListener();
            audioRecorderPlayer.removePlaybackEndListener();

            audioRecorderPlayer.addPlayBackListener((e) => {

                if (
                    e.duration > 0 &&
                    e.currentPosition >= e.duration
                ) {
                    // PLAYBACK FINISHED
                    resetPlayer();
                }

            });

            audioRecorderPlayer.addPlaybackEndListener(() => {
                resetPlayer();
            });

            // START FROM BEGINNING
            await audioRecorderPlayer.startPlayer(voiceUri);

            playerStartedRef.current = true;
            setIsPlaying(true);

        } catch (error) {

            console.log('Playback error:', error);

            audioRecorderPlayer.removePlayBackListener();
            audioRecorderPlayer.removePlaybackEndListener();
            playerStartedRef.current = false;
            setIsPlaying(false);

            Alert.alert('Could not play', 'Please record again.');

        }
    };


    const deleteVoice = async () => {

        await resetPlayer();

        setVoiceUri(null);
        setRecordSeconds(0);

    };


    const needsSubject = category === 'HomeWork' || noteType === 'subject';

    // VALIDATION (description optional when a voice note exists; subject optional for general note)
    const isValid = Boolean(
        selectedClass &&
        (!needsSubject || selectedSubject) &&
        !isRecording &&
        (description.trim().length > 0 || voiceUri) &&
        (category === 'HomeWork' || selectedStudents.length > 0)
    );


    // Category and note-type button handlers
    const handleSelectHomework = () => {
        setCategory('HomeWork');
    };

    const handleSelectNote = () => {
        setCategory('Note');
    };

    const handleSelectGeneralNote = () => {
        setNoteType('general');
        setSelectedSubject(null);
    };

    const handleSelectSubjectNote = () => {
        setNoteType('subject');
    };

    // GO BACK TO PREVIOUS SCREEN
    const handleBack = () => {

        if (submitting) return;

        if (navigation.canGoBack()) {
            navigation.goBack();
        }

    };


    // SUBMIT
    const handleSubmit = async () => {

        if (submittingRef.current) return;

        if (!isValid) {
            let missingMessage = 'Select a class, at least one student, and add a description or voice note.';
            if (category === 'HomeWork') {
                missingMessage = 'Select a class, a subject, and add a description or voice note.';
            } else if (noteType === 'subject') {
                missingMessage = 'Select a class, a subject, at least one student, and add a description or voice note.';
            }

            Alert.alert('Missing information', missingMessage);

            return;
        }

        submittingRef.current = true;
        setSubmitting(true);

        try {

            const trimmedDescription = description.trim();

            // UPLOAD VOICE NOTE (ONCE, REUSED FOR EVERY STUDENT)
            let voiceNote = null;

            if (voiceUri) {

                try {

                    const res = await uploadVoice(voiceUri);

                    voiceNote =
                        res.data?.voiceNote ||
                        res.data?.VoiceNote ||
                        res.data?.voiceUrl ||
                        res.data?.VoiceUrl ||
                        null;

                    if (!voiceNote) {
                        throw new Error(
                            'The server did not return a saved voice note path.'
                        );
                    }

                } catch (error) {

                    console.log(
                        'Voice upload error:',
                        error?.response?.data || error.message
                    );

                    Alert.alert(
                        'Voice upload failed',
                        getErrorMessage(error)
                    );

                    return;
                }
            }

            // HOMEWORK
            if (category === 'HomeWork') {

                await addDiary({
                    tid,
                    cid: Number(selectedClass.cid),
                    sid: Number(selectedSubject.sid),
                    sid_Student: 0,
                    description: trimmedDescription,
                    category: 'HomeWork',
                    voiceNote: voiceNote,
                    voiceDuration: voiceUri ? Math.max(1, recordSeconds) : null,
                });

                Alert.alert(
                    'Saved',
                    'Homework added successfully.'
                );

                navigation.goBack();

                return;
            }


            // NOTES FOR SELECTED STUDENTS (shared batchKey groups all selected students together)
            const noteBatchKey = `note_${tid}_${Date.now()}`;
            const results = await Promise.allSettled(

                selectedStudents.map(student =>

                    addNoteDiary({
                        tid,
                        cid: Number(selectedClass.cid),
                        sid: noteType === 'subject' ? Number(selectedSubject.sid) : 0,
                        sid_Student: Number(student.sid),
                        description: trimmedDescription,
                        category: 'Note',
                        noteType,
                        batchKey: noteBatchKey,
                        voiceNote: voiceNote,
                        voiceDuration: voiceUri ? Math.max(1, recordSeconds) : null,
                    })

                )

            );


            const failed = [];
            let firstError = null;
            for (let i = 0; i < selectedStudents.length; i++) {
                const result = results[i];
                if (result.status === 'rejected') {
                    failed.push(selectedStudents[i]);
                    if (firstError === null) {
                        firstError = result.reason;
                    }
                    console.log(
                        'Note error:',
                        result.reason?.response?.status,
                        result.reason?.response?.data ||
                        result.reason?.message
                    );
                }
            }


            if (failed.length === 0) {

                Alert.alert(
                    'Saved',
                    `Note added for ${selectedStudents.length} student(s).`
                );

                navigation.goBack();

                return;
            }


            if (mountedRef.current) {
                setSelectedStudents(failed);
            }

            const savedCount = selectedStudents.length - failed.length;

            Alert.alert(
                savedCount > 0 ? 'Partially saved' : 'Could not save',

                savedCount > 0
                    ? `${savedCount} saved, ${failed.length} failed. Failed students remain selected.`
                    : `No notes were saved.\n${getErrorMessage(firstError)}`
            );

        } catch (error) {

            console.log(
                'Submit error:',
                error?.response?.data || error.message
            );

            Alert.alert(
                'Could not save',
                getErrorMessage(error)
            );

        } finally {

            submittingRef.current = false;

            if (mountedRef.current) {
                setSubmitting(false);
            }

        }

    };

    // Render helper for the voice recorder/player bar
    const renderVoiceControls = () => {
        if (isRecording) {
            return (
                <>
                    <View style={styles.recDot} />

                    <Text style={styles.voiceTime}>
                        {formatTime(recordSeconds)}
                    </Text>

                    <TouchableOpacity
                        style={styles.voiceStopBtn}
                        onPress={stopRecording}
                    >
                        <Text style={styles.voiceBtnText}>
                            ■ Stop
                        </Text>
                    </TouchableOpacity>
                </>
            );
        }

        if (voiceUri) {
            return (
                <>
                    <TouchableOpacity
                        style={styles.voicePlayBtn}
                        onPress={togglePlayback}
                        disabled={submitting}
                    >
                        <Text style={styles.voiceBtnText}>
                            {isPlaying ? '❚❚ Pause' : '▶ Play'}
                        </Text>
                    </TouchableOpacity>

                    <Text style={styles.voiceTime}>
                        {formatTime(recordSeconds)}
                    </Text>

                    <TouchableOpacity
                        onPress={deleteVoice}
                        disabled={submitting}
                    >
                        <Text style={styles.voiceDeleteText}>
                            Delete
                        </Text>
                    </TouchableOpacity>
                </>
            );
        }

        return (
            <TouchableOpacity
                style={styles.voiceRecordBtn}
                onPress={startRecording}
                disabled={submitting}
            >
                <Text style={styles.voiceBtnText}>
                    🎤 Record
                </Text>
            </TouchableOpacity>
        );
    };

    return (

        <SafeAreaView style={styles.safe}>

            <StatusBar barStyle="dark-content" />

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >

                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >

                    <View style={styles.headerRow}>

                        <TouchableOpacity
                            style={styles.backButton}
                            onPress={handleBack}
                            disabled={submitting}
                            activeOpacity={0.7}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                            <Text style={styles.backText}>←</Text>
                        </TouchableOpacity>

                        <Text style={styles.heading}>
                            Add New Diary
                        </Text>

                    </View>


                    {/* HOMEWORK AND NOTE BUTTONS */}

                    <View style={styles.categoryContainer}>

                        <TouchableOpacity
                            style={[
                                styles.categoryButton,
                                category === 'HomeWork' &&
                                styles.categoryActive,
                            ]}
                            onPress={handleSelectHomework}
                            disabled={submitting}
                        >

                            <Text
                                style={[
                                    styles.categoryText,
                                    category === 'HomeWork' &&
                                    styles.categoryTextActive,
                                ]}
                            >
                                Homework
                            </Text>

                        </TouchableOpacity>


                        <TouchableOpacity
                            style={[
                                styles.categoryButton,
                                category === 'Note' &&
                                styles.categoryActive,
                            ]}
                            onPress={handleSelectNote}
                            disabled={submitting}
                        >

                            <Text
                                style={[
                                    styles.categoryText,
                                    category === 'Note' &&
                                    styles.categoryTextActive,
                                ]}
                            >
                                Note
                            </Text>

                        </TouchableOpacity>

                    </View>


                    {/* NOTE CATEGORY: GENERAL VS SUBJECT-RELATED */}

                    {category === 'Note' && (

                        <View style={styles.section}>

                            <Text style={styles.sectionTitle}>
                                Note Category
                            </Text>

                            <View style={styles.noteTypeRow}>

                                <TouchableOpacity
                                    style={[
                                        styles.noteTypeButton,
                                        noteType === 'general' &&
                                        styles.noteTypeActive,
                                    ]}
                                    onPress={handleSelectGeneralNote}
                                    disabled={submitting}
                                >
                                    <Text
                                        style={[
                                            styles.noteTypeText,
                                            noteType === 'general' &&
                                            styles.noteTypeTextActive,
                                        ]}
                                    >
                                        General Note
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[
                                        styles.noteTypeButton,
                                        noteType === 'subject' &&
                                        styles.noteTypeActive,
                                    ]}
                                    onPress={handleSelectSubjectNote}
                                    disabled={submitting}
                                >
                                    <Text
                                        style={[
                                            styles.noteTypeText,
                                            noteType === 'subject' &&
                                            styles.noteTypeTextActive,
                                        ]}
                                    >
                                        Subject Related
                                    </Text>
                                </TouchableOpacity>

                            </View>

                            <Text style={styles.noteTypeHint}>
                                {noteType === 'subject'
                                    ? 'Visible to Parent, Teacher, and Tutor(s) who teach the selected subject.'
                                    : 'Visible to Parent and Teacher only (hidden from tutors).'}
                            </Text>

                        </View>

                    )}


                    {/* CLASS LIST */}

                    <SelectList
                        label="Select Class (One only)"
                        options={classes}
                        value={selectedClass}
                        onSelect={handleClassSelect}
                        labelKey="cname"
                        valueKey="cid"
                        loading={loadingClasses}
                        emptyText="No classes found"
                    />


                    {/* SELECTED CLASS DISPLAY */}

                    {selectedClass && (

                        <View style={styles.selectedClassBox}>

                            <Text style={styles.selectedClassLabel}>
                                Selected Class
                            </Text>

                            <Text style={styles.selectedClassName}>
                                {selectedClass.cname} ({selectedClass.section || 'No Section'})
                            </Text>

                        </View>

                    )}


                    {/* SUBJECT LIST (required for Homework and Subject-Related Notes only) */}

                    {selectedClass && needsSubject && (

                        <SelectList
                            label="Select Subject (One only)"
                            options={subjects}
                            value={selectedSubject}
                            onSelect={setSelectedSubject}
                            labelKey="sname"
                            valueKey="sid"
                            highlightAssigned={category === 'HomeWork'}
                            loading={loadingClassData}
                            emptyText="No subjects found"
                        />

                    )}


                    {/* STUDENT LIST FOR NOTE */}

                    {category === 'Note' && selectedClass && (

                        <SelectList
                            label="Select Students (Multiple allowed)"
                            options={students}
                            value={selectedStudents}
                            onSelect={handleStudentSelect}
                            labelKey="sname"
                            valueKey="sid"
                            multiSelect
                            showAvatar
                            loading={loadingClassData}
                            emptyText="No students found"
                            maxHeight={STUDENT_LIST_MAX_HEIGHT}
                            footerText={`Selected students: ${selectedStudents.length}`}
                            headerRight={

                                students.length > 0 ? (

                                    <TouchableOpacity
                                        onPress={handleToggleAllStudents}
                                    >

                                        <Text style={styles.selectAllText}>
                                            {allSelected ? 'Clear all' : 'Select all'}
                                        </Text>

                                    </TouchableOpacity>

                                ) : null

                            }
                        />

                    )}


                    {/* DESCRIPTION */}

                    <View style={styles.section}>

                        <Text style={styles.sectionTitle}>
                            Description
                        </Text>

                        <TextInput
                            style={styles.input}
                            placeholder={
                                category === 'HomeWork'
                                    ? 'Write homework description...'
                                    : 'Write note for selected students...'
                            }
                            placeholderTextColor={TEXT_LIGHT}
                            multiline
                            value={description}
                            onChangeText={setDescription}
                            textAlignVertical="top"
                            editable={!submitting}
                        />

                    </View>


                    {/* VOICE NOTE */}

                    <View style={styles.section}>

                        <Text style={styles.sectionTitle}>
                            Voice Note (optional)
                        </Text>

                        <View style={styles.voiceBox}>
                            {renderVoiceControls()}
                        </View>

                    </View>

                </ScrollView>


                {/* SUBMIT BUTTON */}

                <TouchableOpacity
                    style={[
                        styles.submitButton,
                        (!isValid || submitting) && styles.submitDisabled,
                    ]}
                    onPress={handleSubmit}
                    disabled={!isValid || submitting}
                >

                    {submitting ? (

                        <ActivityIndicator color={WHITE} />

                    ) : (

                        <Text style={styles.submitText}>
                            Submit {category === 'HomeWork' ? 'Homework' : 'Note'}
                        </Text>

                    )}

                </TouchableOpacity>

            </KeyboardAvoidingView>

        </SafeAreaView>

    );

};

export default AddNewDiaryScreen;


// STYLES
const styles = StyleSheet.create({

    safe: {
        flex: 1,
        backgroundColor: '#F5F7FA',
    },

    scrollContent: {
        padding: 20,
        paddingBottom: 30,
    },

    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 18,
    },

    backButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: WHITE,
        borderWidth: 1,
        borderColor: GRAY_BORDER,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },

    backText: {
        fontSize: 20,
        fontWeight: '700',
        color: TEXT_DARK,
    },

    heading: {
        fontSize: 22,
        fontWeight: 'bold',
        color: TEXT_DARK,
    },

    categoryContainer: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 25,
    },

    categoryButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 10,
        alignItems: 'center',
        backgroundColor: WHITE,
        borderWidth: 1.5,
        borderColor: GRAY_BORDER,
    },

    categoryActive: {
        backgroundColor: BLUE,
        borderColor: BLUE,
    },

    categoryText: {
        fontSize: 15,
        fontWeight: '700',
        color: TEXT_MID,
    },

    categoryTextActive: {
        color: WHITE,
    },

    section: {
        marginBottom: 22,
    },

    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },

    sectionTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: TEXT_DARK,
        marginBottom: 10,
    },

    selectAllText: {
        fontSize: 13,
        fontWeight: '700',
        color: BLUE,
    },

    listContainer: {
        borderWidth: 1,
        borderColor: GRAY_BORDER,
        borderRadius: 12,
        backgroundColor: WHITE,
        overflow: 'hidden',
    },

    loader: {
        padding: 18,
    },

    listItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 15,
        paddingHorizontal: 15,
        borderBottomWidth: 1,
        borderBottomColor: GRAY_BORDER,
    },

    lastItem: {
        borderBottomWidth: 0,
    },

    activeItem: {
        backgroundColor: BLUE_LIGHT,
    },

    itemText: {
        fontSize: 14,
        color: TEXT_DARK,
        flexShrink: 1,
        paddingRight: 10,
    },

    activeItemText: {
        color: BLUE,
        fontWeight: '700',
    },

    selectionCircle: {
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 2,
        borderColor: GRAY_BORDER,
        alignItems: 'center',
        justifyContent: 'center',
    },

    itemLeftRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
        paddingRight: 8,
        flexWrap: 'wrap',
    },

    assignedItem: {
        backgroundColor: '#ECFDF5',
        borderLeftWidth: 4,
        borderLeftColor: '#16A34A',
    },

    assignedItemText: {
        color: '#166534',
        fontWeight: '700',
    },

    assignedBadge: {
        backgroundColor: '#DCFCE7',
        borderWidth: 1,
        borderColor: '#86EFAC',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 12,
    },

    assignedBadgeText: {
        color: '#15803D',
        fontSize: 11,
        fontWeight: '800',
    },

    selectionActive: {
        backgroundColor: BLUE,
        borderColor: BLUE,
    },

    checkbox: {
        borderRadius: 5,
    },

    checkMark: {
        color: WHITE,
        fontSize: 13,
        fontWeight: 'bold',
    },

    emptyText: {
        padding: 15,
        color: TEXT_LIGHT,
        fontSize: 13,
    },

    footerText: {
        color: BLUE,
        fontSize: 13,
        fontWeight: '700',
        marginTop: 8,
    },

    selectedClassBox: {
        backgroundColor: BLUE_LIGHT,
        borderWidth: 1,
        borderColor: '#BBD2FF',
        padding: 12,
        borderRadius: 10,
        marginBottom: 20,
    },

    selectedClassLabel: {
        fontSize: 12,
        color: TEXT_MID,
        marginBottom: 4,
    },

    selectedClassName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: BLUE,
    },

    input: {
        backgroundColor: WHITE,
        borderWidth: 1,
        borderColor: GRAY_BORDER,
        borderRadius: 10,
        padding: 14,
        minHeight: 120,
        fontSize: 14,
        color: TEXT_DARK,
    },

    // VOICE NOTE
    voiceBox: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: WHITE,
        borderWidth: 1,
        borderColor: GRAY_BORDER,
        borderRadius: 10,
        padding: 12,
        minHeight: 56,
    },

    voiceRecordBtn: {
        backgroundColor: BLUE,
        paddingVertical: 10,
        paddingHorizontal: 18,
        borderRadius: 8,
    },

    voicePlayBtn: {
        backgroundColor: BLUE,
        paddingVertical: 10,
        paddingHorizontal: 18,
        borderRadius: 8,
    },

    voiceStopBtn: {
        backgroundColor: RED,
        paddingVertical: 10,
        paddingHorizontal: 18,
        borderRadius: 8,
    },

    voiceBtnText: {
        color: WHITE,
        fontWeight: '700',
        fontSize: 14,
    },

    voiceTime: {
        fontSize: 15,
        fontWeight: '700',
        color: TEXT_DARK,
    },

    voiceDeleteText: {
        color: RED,
        fontWeight: '700',
        fontSize: 14,
    },

    recDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: RED,
    },

    submitButton: {
        backgroundColor: BLUE,
        padding: 16,
        marginHorizontal: 20,
        marginVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
    },

    submitDisabled: {
        backgroundColor: '#A8C4FF',
    },

    submitText: {
        color: WHITE,
        fontWeight: '700',
        fontSize: 15,
    },

    noteTypeRow: {
        flexDirection: 'row',
        gap: 10,
    },

    noteTypeButton: {
        flex: 1,
        borderWidth: 1.5,
        borderColor: GRAY_BORDER,
        backgroundColor: WHITE,
        borderRadius: 10,
        paddingVertical: 11,
        alignItems: 'center',
    },

    noteTypeActive: {
        backgroundColor: '#EDE9FE',
        borderColor: '#7C3AED',
    },

    noteTypeText: {
        fontSize: 13,
        fontWeight: '600',
        color: TEXT_MID,
    },

    noteTypeTextActive: {
        color: '#6D28D9',
        fontWeight: '700',
    },

    noteTypeHint: {
        fontSize: 12,
        color: TEXT_MID,
        marginTop: 6,
    },

});
