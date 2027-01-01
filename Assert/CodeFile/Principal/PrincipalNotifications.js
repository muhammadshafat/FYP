import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    RefreshControl,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    getAllClasses,
    getAllParents,
    getAllStudents,
    getAllTeachers,
    getPrincipalNotificationBatches,
    recallNotificationBatch,
    sendTargetedNotification,
    updateNotificationRecipientStatus,
} from '../../services/api';
import StudentAvatar from '../StudentAvatar';

const BLUE = '#2979FF';
const BLUE_LIGHT = '#E8F0FE';
const GREEN = '#16A34A';
const GREEN_LIGHT = '#DCFCE7';
const AMBER = '#D97706';
const AMBER_LIGHT = '#FEF3C7';
const RED = '#DC2626';
const TEXT_DARK = '#1A2233';
const TEXT_MID = '#5A6478';
const BORDER = '#E0E4EA';
const WHITE = '#FFFFFF';

const TYPES = [
    {
        key: 'Meeting',
        label: 'Meeting Call',
        icon: '🤝',
        title: 'Meeting with Principal',
        message: 'Kindly visit the Principal office regarding your child.',
    },
    {
        key: 'Finance',
        label: 'Fee Reminder',
        icon: '💳',
        title: 'Fee payment reminder',
        message: 'Kindly submit your pending school fee at your earliest convenience.',
    },
    {
        key: 'Announcement',
        label: 'Announcement',
        icon: '📣',
        title: 'School announcement',
        message: '',
    },
];

const TARGET_TABS = [
    { key: 'classes', label: 'Classes', hint: 'Notifies parents of students in selected class(es)' },
    { key: 'parents', label: 'Parents', hint: 'Select one or more parents' },
    { key: 'teachers', label: 'Teachers', hint: 'Select one or more teachers' },
    { key: 'students', label: 'Students', hint: 'Student notifications are shown to their parents' },
];

const getPrincipalId = (params) => {
    const principal = params?.principal ?? params?.principalData ?? params?.user ?? params ?? {};
    return Number(principal.pid ?? principal.Pid ?? principal.principalId ?? principal.id ?? 1) || 1;
};

const toList = (res) => {
    const data = res?.data ?? res;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    return [];
};

export default function PrincipalNotificationsScreen({ navigation, route }) {
    const principalId = useMemo(() => getPrincipalId(route?.params), [route?.params]);

    // Main screen mode: 'send' | 'records'
    const [screenTab, setScreenTab] = useState('send');

    // Compose state
    const [type, setType] = useState(TYPES[0]);
    const [title, setTitle] = useState(TYPES[0].title);
    const [message, setMessage] = useState(TYPES[0].message);
    const [activeTargetTab, setActiveTargetTab] = useState('parents');
    const [targetSearch, setTargetSearch] = useState('');

    // Multi-select target pools
    const [classes, setClasses] = useState([]);
    const [parents, setParents] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [students, setStudents] = useState([]);
    const [loadingTargets, setLoadingTargets] = useState(true);

    // Selected IDs
    const [selectedClassIds, setSelectedClassIds] = useState([]);
    const [selectedParentIds, setSelectedParentIds] = useState([]);
    const [selectedTeacherIds, setSelectedTeacherIds] = useState([]);
    const [selectedStudentIds, setSelectedStudentIds] = useState([]);
    const [sending, setSending] = useState(false);

    // Sent Records & Recall state
    const [batches, setBatches] = useState([]);
    const [loadingBatches, setLoadingBatches] = useState(false);
    const [refreshingBatches, setRefreshingBatches] = useState(false);
    const [expandedBatchId, setExpandedBatchId] = useState(null);
    const [busyActionId, setBusyActionId] = useState(null);

    const loadTargetLists = useCallback(async () => {
        try {
            setLoadingTargets(true);
            const [clsRes, parRes, tchRes, stuRes] = await Promise.all([
                getAllClasses().catch(() => ({ data: [] })),
                getAllParents().catch(() => ({ data: [] })),
                getAllTeachers().catch(() => ({ data: [] })),
                getAllStudents().catch(() => ({ data: [] })),
            ]);

            const clsList = toList(clsRes)
                .map((c) => {
                    const id = Number(c?.csid ?? c?.cid ?? c?.Cid ?? 0);
                    const cname = String(c?.cname ?? c?.Cname ?? 'Class').trim();
                    const section = String(c?.section ?? c?.Section ?? '').trim();
                    return { id, label: section ? `${cname} - ${section}` : cname };
                })
                .filter((c) => c.id > 0);

            const parList = toList(parRes)
                .map((p) => ({
                    id: String(p?.pid ?? p?.Pid ?? '').trim(),
                    name: String(p?.pname ?? p?.Pname ?? 'Parent').trim(),
                    phone: String(p?.phoneno ?? p?.Phoneno ?? '').trim(),
                }))
                .filter((p) => p.id !== '');

            const tchList = toList(tchRes)
                .map((t) => ({
                    id: Number(t?.tid ?? t?.Tid ?? 0),
                    name: String(t?.tname ?? t?.Tname ?? 'Teacher').trim(),
                    email: String(t?.email ?? t?.Email ?? '').trim(),
                }))
                .filter((t) => t.id > 0);

            const clsMap = {};
            clsList.forEach((c) => {
                clsMap[c.id] = c.label;
            });
            const parMap = {};
            parList.forEach((p) => {
                parMap[p.id] = p.name;
            });

            const stuList = toList(stuRes)
                .map((s) => {
                    const sid = Number(s?.sid ?? s?.Sid ?? 0);
                    const cid = Number(s?.cid ?? s?.Cid ?? 0);
                    const pid = String(s?.pid ?? s?.Pid ?? '').trim();
                    return {
                        id: sid,
                        name: String(s?.sname ?? s?.Sname ?? 'Student').trim(),
                        pid,
                        parentName: parMap[pid] || pid || 'No Parent Linked',
                        classLabel: clsMap[cid] || (cid ? `Class #${cid}` : ''),
                        picture: s?.picture ?? s?.Picture ?? null,
                    };
                })
                .filter((s) => s.id > 0);

            setClasses(clsList);
            setParents(parList);
            setTeachers(tchList);
            setStudents(stuList);
        } catch (err) {
            console.log('Target load error:', err?.message);
        } finally {
            setLoadingTargets(false);
        }
    }, []);

    const loadBatches = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshingBatches(true);
            else setLoadingBatches(true);
            const res = await getPrincipalNotificationBatches();
            const list = toList(res);
            setBatches(list);
            if (list.length > 0 && expandedBatchId === null) {
                setExpandedBatchId(list[0].batchId);
            }
        } catch (err) {
            console.log('Load batches error:', err?.response?.data || err?.message);
        } finally {
            setLoadingBatches(false);
            setRefreshingBatches(false);
        }
    }, [expandedBatchId]);

    useEffect(() => {
        loadTargetLists();
        loadBatches();
    }, [loadTargetLists, loadBatches]);

    const selectType = (nextType) => {
        setType(nextType);
        setTitle(nextType.title);
        setMessage(nextType.message);
    };

    const toggleId = (setter, id) => {
        setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const activePool = useMemo(() => {
        const q = targetSearch.trim().toLowerCase();
        if (activeTargetTab === 'classes') {
            return classes.filter((c) => !q || c.label.toLowerCase().includes(q));
        }
        if (activeTargetTab === 'parents') {
            return parents.filter((p) => !q || `${p.name} ${p.id} ${p.phone}`.toLowerCase().includes(q));
        }
        if (activeTargetTab === 'teachers') {
            return teachers.filter((t) => !q || `${t.name} ${t.email}`.toLowerCase().includes(q));
        }
        return students.filter((s) => !q || `${s.name} ${s.parentName} ${s.classLabel}`.toLowerCase().includes(q));
    }, [activeTargetTab, targetSearch, classes, parents, teachers, students]);

    const selectAllInActiveTab = () => {
        const ids = activePool.map((x) => x.id);
        if (activeTargetTab === 'classes') setSelectedClassIds(ids);
        else if (activeTargetTab === 'parents') setSelectedParentIds(ids);
        else if (activeTargetTab === 'teachers') setSelectedTeacherIds(ids);
        else setSelectedStudentIds(ids);
    };

    const clearActiveTab = () => {
        if (activeTargetTab === 'classes') setSelectedClassIds([]);
        else if (activeTargetTab === 'parents') setSelectedParentIds([]);
        else if (activeTargetTab === 'teachers') setSelectedTeacherIds([]);
        else setSelectedStudentIds([]);
    };

    const totalSelectedCount =
        selectedClassIds.length +
        selectedParentIds.length +
        selectedTeacherIds.length +
        selectedStudentIds.length;

    const handleSend = async () => {
        const cleanTitle = title.trim();
        const cleanMessage = message.trim();
        if (!cleanTitle || !cleanMessage) {
            Alert.alert('Missing Details', 'Please enter a title and message.');
            return;
        }
        if (totalSelectedCount === 0) {
            Alert.alert(
                'Select Recipients',
                'Please select at least one Class, Parent, Teacher, or Student.'
            );
            return;
        }

        setSending(true);
        try {
            const res = await sendTargetedNotification({
                principalId,
                notificationType: type.key,
                title: cleanTitle,
                message: cleanMessage,
                targetType: activeTargetTab,
                classIds: selectedClassIds,
                parentIds: selectedParentIds,
                teacherIds: selectedTeacherIds,
                studentIds: selectedStudentIds,
            });

            const data = res?.data || {};
            setSelectedClassIds([]);
            setSelectedParentIds([]);
            setSelectedTeacherIds([]);
            setSelectedStudentIds([]);

            await loadBatches();
            if (data.batchId) setExpandedBatchId(data.batchId);

            Alert.alert(
                'Notification Sent & Recorded',
                data.message || `Sent to ${data.totalSent || 0} recipient(s). You can track attendance and recall pending recipients in Sent Records.`,
                [{ text: 'View Record', onPress: () => setScreenTab('records') }]
            );
        } catch (error) {
            const detail = error?.response?.data?.message || error?.response?.data?.title;
            Alert.alert('Could Not Send', detail || 'Failed to send notification.');
        } finally {
            setSending(false);
        }
    };

    const handleToggleRecipientCame = async (record) => {
        const nextStatus =
            String(record.status || 'Pending').toLowerCase() === 'came' ? 'Pending' : 'Came';
        setBusyActionId(`rec-${record.recordId}`);
        try {
            await updateNotificationRecipientStatus(record.recordId, nextStatus, '');
            await loadBatches(true);
        } catch (err) {
            Alert.alert('Error', err?.response?.data?.message || 'Could not update status.');
        } finally {
            setBusyActionId(null);
        }
    };

    const handleRecallBatch = (batch, specificRecord = null) => {
        const targetText = specificRecord
            ? `${specificRecord.recipientName}${specificRecord.studentName ? ` (Student: ${specificRecord.studentName})` : ''}`
            : `the remaining ${batch.pendingCount} pending recipient(s) who have not come yet`;

        Alert.alert(
            'Recall Notification',
            `Send a reminder/recall notification to ${targetText}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Send Recall',
                    onPress: async () => {
                        setBusyActionId(specificRecord ? `rc-${specificRecord.recordId}` : `batch-${batch.batchId}`);
                        try {
                            const res = await recallNotificationBatch(
                                batch.batchId,
                                specificRecord ? { recordId: specificRecord.recordId } : {}
                            );
                            Alert.alert('Recall Sent', res?.data?.message || 'Recall notification sent.');
                            await loadBatches(true);
                        } catch (err) {
                            Alert.alert('Recall Info', err?.response?.data?.message || 'Could not recall notification.');
                        } finally {
                            setBusyActionId(null);
                        }
                    },
                },
            ]
        );
    };

    const isSelectedInActive = (id) => {
        if (activeTargetTab === 'classes') return selectedClassIds.includes(id);
        if (activeTargetTab === 'parents') return selectedParentIds.includes(id);
        if (activeTargetTab === 'teachers') return selectedTeacherIds.includes(id);
        return selectedStudentIds.includes(id);
    };

    const onPressTargetItem = (id) => {
        if (activeTargetTab === 'classes') toggleId(setSelectedClassIds, id);
        else if (activeTargetTab === 'parents') toggleId(setSelectedParentIds, id);
        else if (activeTargetTab === 'teachers') toggleId(setSelectedTeacherIds, id);
        else toggleId(setSelectedStudentIds, id);
    };

    const getTabSelectedCount = (key) => {
        if (key === 'classes') return selectedClassIds.length;
        if (key === 'parents') return selectedParentIds.length;
        if (key === 'teachers') return selectedTeacherIds.length;
        return selectedStudentIds.length;
    };

    const activeTargetMeta = TARGET_TABS.find((t) => t.key === activeTargetTab);

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <StatusBar barStyle="dark-content" backgroundColor={WHITE} />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityLabel="Go back"
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Text style={styles.backText}>‹</Text>
                </TouchableOpacity>
                <View style={styles.headerCopy}>
                    <Text style={styles.headerTitle}>Principal Notifications</Text>
                    <Text style={styles.headerSubtitle}>
                        Targeted alerts, attendance records & pending recall
                    </Text>
                </View>
            </View>

            {/* Top Mode Switcher */}
            <View style={styles.modeRow}>
                <TouchableOpacity
                    style={[styles.modeBtn, screenTab === 'send' && styles.modeBtnActive]}
                    onPress={() => setScreenTab('send')}
                >
                    <Text style={[styles.modeBtnText, screenTab === 'send' && styles.modeBtnTextActive]}>
                        ✉️ Send Notification
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.modeBtn, screenTab === 'records' && styles.modeBtnActive]}
                    onPress={() => {
                        setScreenTab('records');
                        loadBatches(true);
                    }}
                >
                    <Text style={[styles.modeBtnText, screenTab === 'records' && styles.modeBtnTextActive]}>
                        📋 Records & Recall ({batches.length})
                    </Text>
                </TouchableOpacity>
            </View>

            {screenTab === 'send' ? (
                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    {/* Notification Type */}
                    <Text style={styles.sectionLabel}>1. Notification Type</Text>
                    <View style={styles.typeRow}>
                        {TYPES.map((item) => {
                            const active = item.key === type.key;
                            return (
                                <TouchableOpacity
                                    key={item.key}
                                    onPress={() => selectType(item)}
                                    style={[styles.typeCard, active && styles.typeCardActive]}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.typeIcon}>{item.icon}</Text>
                                    <Text style={[styles.typeLabel, active && styles.typeLabelActive]}>
                                        {item.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* Target Audience Selector */}
                    <Text style={styles.sectionLabel}>2. Select Recipients (Multi-Select)</Text>
                    <View style={styles.targetTabRow}>
                        {TARGET_TABS.map((t) => {
                            const active = activeTargetTab === t.key;
                            const count = getTabSelectedCount(t.key);
                            return (
                                <TouchableOpacity
                                    key={t.key}
                                    style={[styles.targetTabBtn, active && styles.targetTabBtnActive]}
                                    onPress={() => {
                                        setActiveTargetTab(t.key);
                                        setTargetSearch('');
                                    }}
                                >
                                    <Text style={[styles.targetTabTxt, active && styles.targetTabTxtActive]}>
                                        {t.label}{count > 0 ? ` (${count})` : ''}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    <View style={styles.pickerBox}>
                        <Text style={styles.pickerHint}>{activeTargetMeta?.hint}</Text>

                        <View style={styles.pickerToolbar}>
                            <TextInput
                                style={styles.searchInput}
                                value={targetSearch}
                                onChangeText={setTargetSearch}
                                placeholder={`Search ${activeTargetTab}...`}
                                placeholderTextColor="#9AA3B2"
                            />
                            <TouchableOpacity style={styles.toolBtn} onPress={selectAllInActiveTab}>
                                <Text style={styles.toolBtnText}>All</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.toolBtnClear} onPress={clearActiveTab}>
                                <Text style={styles.toolBtnClearText}>Clear</Text>
                            </TouchableOpacity>
                        </View>

                        {loadingTargets ? (
                            <ActivityIndicator size="small" color={BLUE} style={styles.pickerLoader} />
                        ) : activePool.length === 0 ? (
                            <Text style={styles.emptySmall}>No {activeTargetTab} found.</Text>
                        ) : (
                            <ScrollView style={styles.targetList} nestedScrollEnabled>
                                {activePool.map((item) => {
                                    const selected = isSelectedInActive(item.id);
                                    return (
                                        <TouchableOpacity
                                            key={`${activeTargetTab}-${item.id}`}
                                            style={[styles.targetRow, selected && styles.targetRowActive]}
                                            onPress={() => onPressTargetItem(item.id)}
                                            activeOpacity={0.75}
                                        >
                                            {activeTargetTab === 'students' ? (
                                                <StudentAvatar
                                                    picture={item.picture}
                                                    name={item.name}
                                                    size={36}
                                                />
                                            ) : null}
                                            <View style={styles.targetRowCopy}>
                                                <Text style={[styles.targetRowTitle, selected && styles.targetRowTitleActive]}>
                                                    {activeTargetTab === 'classes' ? item.label : item.name}
                                                </Text>
                                                {activeTargetTab === 'parents' ? (
                                                    <Text style={styles.targetRowSub}>
                                                        CNIC: {item.id}{item.phone ? ` • ${item.phone}` : ''}
                                                    </Text>
                                                ) : null}
                                                {activeTargetTab === 'teachers' && item.email ? (
                                                    <Text style={styles.targetRowSub}>{item.email}</Text>
                                                ) : null}
                                                {activeTargetTab === 'students' ? (
                                                    <Text style={styles.targetRowSub}>
                                                        Parent: {item.parentName}{item.classLabel ? ` • ${item.classLabel}` : ''}
                                                    </Text>
                                                ) : null}
                                            </View>
                                            <View style={[styles.checkBox, selected && styles.checkBoxActive]}>
                                                {selected ? <Text style={styles.checkMark}>✓</Text> : null}
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        )}
                    </View>

                    {/* Selection Summary Strip */}
                    {totalSelectedCount > 0 ? (
                        <View style={styles.selectionSummary}>
                            <Text style={styles.selectionSummaryTxt}>
                                Selected: {[
                                    selectedClassIds.length ? `${selectedClassIds.length} Class(es)` : '',
                                    selectedParentIds.length ? `${selectedParentIds.length} Parent(s)` : '',
                                    selectedTeacherIds.length ? `${selectedTeacherIds.length} Teacher(s)` : '',
                                    selectedStudentIds.length ? `${selectedStudentIds.length} Student(s) → Parent(s)` : '',
                                ].filter(Boolean).join(' • ')}
                            </Text>
                        </View>
                    ) : null}

                    {/* Title & Message */}
                    <Text style={styles.sectionLabel}>3. Title & Message</Text>
                    <TextInput
                        value={title}
                        onChangeText={setTitle}
                        placeholder="Notification title"
                        placeholderTextColor="#9AA3B2"
                        maxLength={120}
                        style={styles.input}
                    />

                    <TextInput
                        value={message}
                        onChangeText={setMessage}
                        placeholder="Write your message..."
                        placeholderTextColor="#9AA3B2"
                        multiline
                        maxLength={1000}
                        textAlignVertical="top"
                        style={[styles.input, styles.messageInput]}
                    />
                    <Text style={styles.counter}>{message.length}/1000</Text>

                    <TouchableOpacity
                        onPress={handleSend}
                        disabled={sending}
                        activeOpacity={0.85}
                        style={[styles.sendButton, sending && styles.sendButtonDisabled]}
                    >
                        {sending ? (
                            <ActivityIndicator color={WHITE} />
                        ) : (
                            <Text style={styles.sendButtonText}>
                                Send Notification ({totalSelectedCount} Selected)
                            </Text>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            ) : (
                <ScrollView
                    contentContainerStyle={styles.content}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshingBatches}
                            onRefresh={() => loadBatches(true)}
                            colors={[BLUE]}
                        />
                    }
                >
                    {loadingBatches ? (
                        <ActivityIndicator size="large" color={BLUE} style={styles.recordsLoader} />
                    ) : batches.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyTitle}>No Sent Records Yet</Text>
                            <Text style={styles.emptySub}>
                                Notifications sent from the Send tab will appear here so you can mark who came and recall remaining pending recipients.
                            </Text>
                        </View>
                    ) : (
                        batches.map((batch) => {
                            const expanded = expandedBatchId === batch.batchId;
                            const recipients = Array.isArray(batch.recipients) ? batch.recipients : [];
                            const recallingBatch = busyActionId === `batch-${batch.batchId}`;

                            return (
                                <View key={batch.batchId} style={styles.batchCard}>
                                    <TouchableOpacity
                                        onPress={() => setExpandedBatchId(expanded ? null : batch.batchId)}
                                        activeOpacity={0.8}
                                    >
                                        <View style={styles.batchTopRow}>
                                            <View style={styles.batchTitleWrap}>
                                                <Text style={styles.batchTitle}>{batch.title}</Text>
                                                <Text style={styles.batchMeta}>
                                                    {batch.notificationType} • {batch.targetSummary} • {batch.createdAt}
                                                </Text>
                                            </View>
                                            <Text style={styles.expandIcon}>{expanded ? '▲' : '▼'}</Text>
                                        </View>

                                        <Text style={styles.batchMsg} numberOfLines={expanded ? 6 : 2}>
                                            {batch.message}
                                        </Text>

                                        {/* Live Attendance / Follow-up Counter Pills */}
                                        <View style={styles.statsRow}>
                                            <View style={styles.statPillBlue}>
                                                <Text style={styles.statTxtBlue}>Total: {batch.totalRecipients}</Text>
                                            </View>
                                            <View style={styles.statPillGreen}>
                                                <Text style={styles.statTxtGreen}>✓ Came: {batch.cameCount}</Text>
                                            </View>
                                            <View style={styles.statPillAmber}>
                                                <Text style={styles.statTxtAmber}>⏳ Pending: {batch.pendingCount}</Text>
                                            </View>
                                            {batch.totalRecalls > 0 ? (
                                                <View style={styles.statPillRed}>
                                                    <Text style={styles.statTxtRed}>🔔 Recalls: {batch.totalRecalls}</Text>
                                                </View>
                                            ) : null}
                                        </View>
                                    </TouchableOpacity>

                                    {expanded ? (
                                        <View style={styles.expandedSection}>
                                            {/* Recall Remaining Pending Button */}
                                            {batch.pendingCount > 0 ? (
                                                <TouchableOpacity
                                                    style={styles.recallAllBtn}
                                                    onPress={() => handleRecallBatch(batch)}
                                                    disabled={recallingBatch}
                                                    activeOpacity={0.85}
                                                >
                                                    {recallingBatch ? (
                                                        <ActivityIndicator size="small" color={WHITE} />
                                                    ) : (
                                                        <Text style={styles.recallAllBtnText}>
                                                            🔔 Recall Remaining ({batch.pendingCount} Pending)
                                                        </Text>
                                                    )}
                                                </TouchableOpacity>
                                            ) : (
                                                <View style={styles.allDoneBanner}>
                                                    <Text style={styles.allDoneText}>
                                                        ✓ All {batch.totalRecipients} recipient(s) have come / responded!
                                                    </Text>
                                                </View>
                                            )}

                                            {/* Individual Recipient Checklist */}
                                            {recipients.map((rec) => {
                                                const isCame = String(rec.status || '').toLowerCase() === 'came';
                                                const isBusy =
                                                    busyActionId === `rec-${rec.recordId}` ||
                                                    busyActionId === `rc-${rec.recordId}`;
                                                return (
                                                    <View
                                                        key={rec.recordId}
                                                        style={[
                                                            styles.recRow,
                                                            isCame ? styles.recRowCame : styles.recRowPending,
                                                        ]}
                                                    >
                                                        <StudentAvatar
                                                            picture={rec.studentPicture}
                                                            name={rec.studentName || rec.recipientName}
                                                            size={38}
                                                        />
                                                        <View style={styles.recCopy}>
                                                            <Text style={styles.recName}>
                                                                {rec.recipientName} ({rec.recipientRole})
                                                            </Text>
                                                            {rec.studentName ? (
                                                                <Text style={styles.recSub}>
                                                                    Student: {rec.studentName}
                                                                    {rec.classLabel ? ` • ${rec.classLabel}` : ''}
                                                                </Text>
                                                            ) : null}
                                                            <Text style={styles.recMeta}>
                                                                {isCame
                                                                    ? `✓ Came${rec.attendedAt ? ` at ${rec.attendedAt}` : ''}`
                                                                    : `⏳ Pending${rec.recallCount > 0 ? ` • Recalled ${rec.recallCount}x` : ''}`}
                                                            </Text>
                                                        </View>
                                                        <View style={styles.recActions}>
                                                            <TouchableOpacity
                                                                style={isCame ? styles.undoBtn : styles.cameBtn}
                                                                onPress={() => handleToggleRecipientCame(rec)}
                                                                disabled={isBusy}
                                                            >
                                                                <Text style={isCame ? styles.undoBtnText : styles.cameBtnText}>
                                                                    {isCame ? 'Undo' : '✓ Came'}
                                                                </Text>
                                                            </TouchableOpacity>
                                                            {!isCame ? (
                                                                <TouchableOpacity
                                                                    style={styles.singleRecallBtn}
                                                                    onPress={() => handleRecallBatch(batch, rec)}
                                                                    disabled={isBusy}
                                                                >
                                                                    <Text style={styles.singleRecallText}>Recall</Text>
                                                                </TouchableOpacity>
                                                            ) : null}
                                                        </View>
                                                    </View>
                                                );
                                            })}
                                        </View>
                                    ) : null}
                                </View>
                            );
                        })
                    )}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#F5F7FA' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: WHITE,
        borderBottomWidth: 1,
        borderBottomColor: BORDER,
    },
    backButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: BLUE_LIGHT,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    backText: { color: BLUE, fontSize: 30, lineHeight: 33, marginTop: -3 },
    headerCopy: { flex: 1 },
    headerTitle: { color: TEXT_DARK, fontSize: 17, fontWeight: '800' },
    headerSubtitle: { color: TEXT_MID, fontSize: 11.5, marginTop: 2 },
    modeRow: {
        flexDirection: 'row',
        backgroundColor: WHITE,
        margin: 14,
        marginBottom: 4,
        padding: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: BORDER,
    },
    modeBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
    modeBtnActive: { backgroundColor: BLUE },
    modeBtnText: { fontSize: 12.5, fontWeight: '700', color: TEXT_MID },
    modeBtnTextActive: { color: WHITE },
    content: { padding: 14, paddingBottom: 34 },
    sectionLabel: { color: TEXT_DARK, fontSize: 13.5, fontWeight: '800', marginBottom: 8, marginTop: 6 },
    typeRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
    typeCard: {
        flex: 1,
        paddingVertical: 12,
        paddingHorizontal: 8,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: BORDER,
        backgroundColor: WHITE,
        alignItems: 'center',
    },
    typeCardActive: { borderColor: BLUE, backgroundColor: BLUE_LIGHT },
    typeIcon: { fontSize: 20, marginBottom: 5 },
    typeLabel: { color: TEXT_MID, fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
    typeLabelActive: { color: BLUE },
    targetTabRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
    targetTabBtn: {
        flex: 1,
        paddingVertical: 9,
        borderRadius: 10,
        backgroundColor: WHITE,
        borderWidth: 1,
        borderColor: BORDER,
        alignItems: 'center',
    },
    targetTabBtnActive: { backgroundColor: BLUE, borderColor: BLUE },
    targetTabTxt: { fontSize: 11, fontWeight: '700', color: TEXT_MID },
    targetTabTxtActive: { color: WHITE },
    pickerBox: {
        backgroundColor: WHITE,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: BORDER,
        padding: 12,
        marginBottom: 12,
    },
    pickerHint: { fontSize: 11.5, color: TEXT_MID, marginBottom: 8 },
    pickerToolbar: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
    searchInput: {
        flex: 1,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: BORDER,
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 7,
        fontSize: 13,
        color: TEXT_DARK,
    },
    toolBtn: { backgroundColor: BLUE_LIGHT, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 },
    toolBtnText: { color: BLUE, fontWeight: '700', fontSize: 12 },
    toolBtnClear: { backgroundColor: '#FEE2E2', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 },
    toolBtnClearText: { color: RED, fontWeight: '700', fontSize: 12 },
    pickerLoader: { marginVertical: 16 },
    emptySmall: { textAlign: 'center', color: TEXT_MID, paddingVertical: 14, fontSize: 12.5 },
    targetList: { maxHeight: 220 },
    targetRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 9,
        paddingHorizontal: 8,
        borderRadius: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    targetRowActive: { backgroundColor: BLUE_LIGHT },
    targetRowCopy: { flex: 1 },
    targetRowTitle: { fontSize: 13.5, fontWeight: '700', color: TEXT_DARK },
    targetRowTitleActive: { color: BLUE },
    targetRowSub: { fontSize: 11.5, color: TEXT_MID, marginTop: 2 },
    checkBox: {
        width: 22,
        height: 22,
        borderRadius: 6,
        borderWidth: 1.8,
        borderColor: '#CBD5E1',
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkBoxActive: { backgroundColor: BLUE, borderColor: BLUE },
    checkMark: { color: WHITE, fontWeight: '800', fontSize: 13 },
    selectionSummary: {
        backgroundColor: '#EFF6FF',
        borderRadius: 10,
        padding: 10,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    selectionSummaryTxt: { color: '#1E40AF', fontSize: 12, fontWeight: '700' },
    input: {
        minHeight: 46,
        borderWidth: 1,
        borderColor: BORDER,
        borderRadius: 10,
        backgroundColor: WHITE,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: TEXT_DARK,
        fontSize: 14,
        marginBottom: 10,
    },
    messageInput: { minHeight: 110, marginBottom: 4 },
    counter: { alignSelf: 'flex-end', color: TEXT_MID, fontSize: 11, marginBottom: 14 },
    sendButton: {
        minHeight: 50,
        borderRadius: 12,
        backgroundColor: BLUE,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 3,
    },
    sendButtonDisabled: { opacity: 0.65 },
    sendButtonText: { color: WHITE, fontSize: 14.5, fontWeight: '800' },
    recordsLoader: { marginTop: 40 },
    emptyCard: {
        backgroundColor: WHITE,
        borderRadius: 14,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: BORDER,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: TEXT_DARK },
    emptySub: { fontSize: 12.5, color: TEXT_MID, textAlign: 'center', marginTop: 6, lineHeight: 18 },
    batchCard: {
        backgroundColor: WHITE,
        borderRadius: 14,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: BORDER,
    },
    batchTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    batchTitleWrap: { flex: 1, paddingRight: 8 },
    batchTitle: { fontSize: 15, fontWeight: '800', color: TEXT_DARK },
    batchMeta: { fontSize: 11.5, color: TEXT_MID, marginTop: 2 },
    expandIcon: { fontSize: 13, color: BLUE, fontWeight: '800' },
    batchMsg: { fontSize: 13, color: '#334155', marginTop: 8, lineHeight: 19 },
    statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
    statPillBlue: { backgroundColor: BLUE_LIGHT, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
    statTxtBlue: { color: BLUE, fontSize: 11.5, fontWeight: '800' },
    statPillGreen: { backgroundColor: GREEN_LIGHT, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
    statTxtGreen: { color: GREEN, fontSize: 11.5, fontWeight: '800' },
    statPillAmber: { backgroundColor: AMBER_LIGHT, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
    statTxtAmber: { color: AMBER, fontSize: 11.5, fontWeight: '800' },
    statPillRed: { backgroundColor: '#FEE2E2', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
    statTxtRed: { color: RED, fontSize: 11.5, fontWeight: '800' },
    expandedSection: {
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    recallAllBtn: {
        backgroundColor: '#D97706',
        borderRadius: 10,
        paddingVertical: 11,
        alignItems: 'center',
        marginBottom: 10,
    },
    recallAllBtnText: { color: WHITE, fontWeight: '800', fontSize: 13.5 },
    allDoneBanner: {
        backgroundColor: GREEN_LIGHT,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 10,
    },
    allDoneText: { color: '#166534', fontWeight: '800', fontSize: 12.5, textAlign: 'center' },
    recRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 10,
        borderRadius: 10,
        marginBottom: 8,
        borderWidth: 1,
    },
    recRowCame: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    recRowPending: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
    recCopy: { flex: 1 },
    recName: { fontSize: 13, fontWeight: '800', color: TEXT_DARK },
    recSub: { fontSize: 11.5, color: BLUE, fontWeight: '600', marginTop: 2 },
    recMeta: { fontSize: 11, color: TEXT_MID, marginTop: 2 },
    recActions: { alignItems: 'flex-end', gap: 6 },
    cameBtn: { backgroundColor: GREEN, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
    cameBtnText: { color: WHITE, fontSize: 11.5, fontWeight: '800' },
    undoBtn: { backgroundColor: '#E2E8F0', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
    undoBtnText: { color: TEXT_DARK, fontSize: 11.5, fontWeight: '700' },
    singleRecallBtn: {
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#F59E0B',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    singleRecallText: { color: '#B45309', fontSize: 11, fontWeight: '800' },
});
