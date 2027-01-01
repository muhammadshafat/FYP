import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  deleteParentRequest,
  getParentRequests,
  updateTutorRequestStatus,
} from '../../services/api';
import { formatSlotLabel } from '../../services/flexibleHours';

const STATUS = {
  pending: { bg: '#FEF3C7', fg: '#92400E', label: 'Pending' },
  accepted: { bg: '#DCFCE7', fg: '#15803D', label: 'Accepted' },
  rejected: { bg: '#FEE2E2', fg: '#B91C1C', label: 'Declined' },
};

const FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'rejected', label: 'Declined' },
];

// Helper functions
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

/* Normalizes backend status variants to pending / accepted / rejected. */
const normalizeStatus = (value) => {
  const raw = String(firstDefined([value], 'pending')).toLowerCase().trim();
  if (raw === 'declined' || raw === 'rejected' || raw === 'cancelled' || raw === 'canceled') {
    return 'rejected';
  }
  if (raw === 'accepted' || raw === 'approved') return 'accepted';
  return 'pending';
};

const formatDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString();
};

/* Accepts camelCase or PascalCase keys from Parent_tutor_requestDto. */
const mapRequest = (r) => {
  const sid = firstDefined([r.sid, r.Sid, r.stid, r.Stid], undefined);
  const cid = firstDefined([r.cid, r.Cid], undefined);
  const createdAt = firstDefined([r.createdAt, r.CreatedAt], undefined);
  const startTime = firstDefined([r.startTime, r.StartTime], undefined);
  const endTime = firstDefined([r.endTime, r.EndTime], undefined);
  const slotLabel = startTime && endTime ? formatSlotLabel(startTime, endTime) : '';
  const defaultClassName = cid ? `Class ${cid}` : 'Class';

  return {
    id: String(firstDefined([r.id, r.Id], undefined)),
    studentId: sid,
    studentName: firstDefined(
      [r.studentName, r.StudentName, r.stname, r.Stname],
      `Student #${sid}`
    ),
    className: firstDefined(
      [r.className, r.ClassName, r.classname, r.Classname],
      defaultClassName
    ),
    parentId: firstDefined([r.parentId, r.ParentId, r.pid, r.Pid], null),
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
    date: formatDate(createdAt),
  };
};

/* Flat requests -> parent -> students -> requests */
const groupByParent = (requests) => {
  const parentsByKey = {};
  const studentLookupsByParent = {};
  const parentList = [];

  for (let i = 0; i < requests.length; i++) {
    const req = requests[i];
    const parentKey =
      req.parentId != null ? `id:${req.parentId}` : `${req.parentName}|${req.parentPhone}`;

    if (!hasKey(parentsByKey, parentKey)) {
      const parentObj = {
        id: parentKey,
        name: req.parentName,
        phone: req.parentPhone,
        students: [],
      };
      parentsByKey[parentKey] = parentObj;
      studentLookupsByParent[parentKey] = {};
      parentList.push(parentObj);
    }

    const parent = parentsByKey[parentKey];
    const studentsByKey = studentLookupsByParent[parentKey];
    const studentKey = String(firstDefined([req.studentId, req.studentName], ''));

    if (!hasKey(studentsByKey, studentKey)) {
      const studentObj = {
        id: studentKey,
        name: req.studentName,
        className: req.className,
        requests: [],
      };
      studentsByKey[studentKey] = studentObj;
      parent.students.push(studentObj);
    }

    studentsByKey[studentKey].requests.push(req);
  }

  return parentList;
};

function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.pending;
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <Text style={[styles.badgeText, { color: s.fg }]}>{s.label}</Text>
    </View>
  );
}

function RequestRow({ request, busy, onDecide, onRemove }) {
  function handleReject() {
    onDecide(request, 'rejected');
  }

  function handleAccept() {
    onDecide(request, 'accepted');
  }

  function handleRemove() {
    onRemove(request);
  }

  return (
    <View style={styles.requestRow}>
      <View style={styles.requestTop}>
        <Text style={styles.requestTitle}>{request.subject}</Text>
        <StatusBadge status={request.status} />
      </View>
      {request.message ? <Text style={styles.requestMessage}>{request.message}</Text> : null}
      <Text style={styles.requestMeta}>
        {[request.schedule, request.fee ? `Fee ${request.fee}` : '', request.date]
          .filter(Boolean)
          .join('  ·  ')}
      </Text>

      {request.status === 'pending' ? (
        <View style={styles.actions}>
          {busy ? (
            <ActivityIndicator color="#2563EB" />
          ) : (
            <>
              <TouchableOpacity
                accessibilityRole="button"
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={[styles.actionButton, styles.rejectButton]}
                onPress={handleReject}
              >
                <Text style={styles.rejectText}>Reject</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={[styles.actionButton, styles.acceptButton]}
                onPress={handleAccept}
              >
                <Text style={styles.acceptText}>Accept</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      ) : null}

      {request.status === 'accepted' ? (
        <View style={styles.actions}>
          {busy ? (
            <ActivityIndicator color="#DC2626" />
          ) : (
            <TouchableOpacity
              accessibilityRole="button"
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              style={[styles.actionButton, styles.rejectButton]}
              onPress={handleRemove}
            >
              <Text style={styles.rejectText}>Remove Parent</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}
    </View>
  );
}

function ParentCard({ parent, expanded, onToggle, updatingId, onDecide, onRemove }) {
  let pendingCount = 0;
  for (let i = 0; i < parent.students.length; i++) {
    const studentRequests = parent.students[i].requests;
    for (let j = 0; j < studentRequests.length; j++) {
      if (studentRequests[j].status === 'pending') {
        pendingCount += 1;
      }
    }
  }

  return (
    <View style={styles.card}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.cardHeader}
        onPress={onToggle}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{parent.name?.charAt(0)?.toUpperCase() || 'P'}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.parentName}>{parent.name}</Text>
          <Text style={styles.parentMeta}>
            {parent.phone ? `${parent.phone}  ·  ` : ''}
            {parent.students.length} {parent.students.length === 1 ? 'student' : 'students'}
          </Text>
        </View>
        {pendingCount > 0 ? (
          <View style={styles.pendingPill}>
            <Text style={styles.pendingPillText}>{pendingCount} pending</Text>
          </View>
        ) : null}
        <Text style={styles.chevron}>{expanded ? '⌃' : '⌄'}</Text>
      </TouchableOpacity>

      {expanded ? (
        <View style={styles.cardBody}>
          {parent.students.map((student) => (
            <View key={student.id} style={styles.studentBlock}>
              <Text style={styles.studentName}>{student.name}</Text>
              <Text style={styles.studentMeta}>{student.className}</Text>
              {student.requests.map((request) => (
                <RequestRow
                  key={request.id}
                  request={request}
                  busy={updatingId === request.id}
                  onDecide={onDecide}
                  onRemove={onRemove}
                />
              ))}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default function ParentRequests({ navigation, route }) {
  // Tutor info from navigation params
  const tutor = route?.params?.tutor || {};
  const tuid = Number(firstDefined([tutor.id, tutor.tuid], 0));

  // State variables
  const [requests, setRequests] = useState([]);
  const [filter, setFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  // Remembers whether we already auto-expanded the first parent card (without causing a re-render).
  const didAutoExpand = useRef(false);

  // Load data from backend
  // Kept in useCallback because it is used in the useEffect dependency array below.
  const loadRequests = useCallback(async () => {
    if (!tuid) {
      setRequests([]);
      return;
    }
    try {
      const res = await getParentRequests(tuid);
      let rows = [];
      if (Array.isArray(res.data)) {
        rows = res.data;
      } else if (Array.isArray(res.data?.data)) {
        rows = res.data.data;
      }
      setRequests(rows.map(mapRequest));
    } catch (error) {
      Alert.alert(
        'Could not load requests',
        error?.response?.data?.message || 'Please check your connection and try again.'
      );
    }
  }, [tuid]);

  useEffect(() => {
    let active = true;
    loadRequests().finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [loadRequests]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadRequests();
    setRefreshing(false);
  };

  // Kept in useMemo because parents below depends on filteredRequests.
  const filteredRequests = useMemo(() => {
    if (filter === 'all') return requests;
    return requests.filter((r) => r.status === filter);
  }, [requests, filter]);

  // Kept in useMemo because it is listed in the auto-expand useEffect dependency array.
  const parents = useMemo(() => groupByParent(filteredRequests), [filteredRequests]);

  useEffect(() => {
    if (!didAutoExpand.current && parents.length) {
      didAutoExpand.current = true;
      setExpandedId(parents[0].id);
    }
  }, [parents]);

  // Button handlers
  const applyDecision = async (request, status) => {
    const numId = Number(request.id);
    if (!numId) {
      Alert.alert('Could not update request', 'This request has no valid server ID.');
      return;
    }
    setUpdatingId(request.id);
    try {
      const serverStatus = status === 'accepted' ? 'approved' : status;
      await updateTutorRequestStatus(numId, serverStatus);
      setRequests((current) =>
        current.map((r) => (r.id === request.id ? { ...r, status } : r))
      );
      Alert.alert(
        status === 'accepted' ? 'Request Accepted' : 'Request Declined',
        status === 'accepted'
          ? `${request.studentName}'s diary is now visible in your Tutor Dashboard.`
          : `You declined the request from ${request.parentName}.`
      );
    } catch (error) {
      const data = error?.response?.data;
      const serverMessage = typeof data === 'string' ? data : data?.message;
      Alert.alert(
        'Could not update request',
        serverMessage || 'Please try again when you are connected to the server.'
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const decide = (request, status) => {
    const accepting = status === 'accepted';
    Alert.alert(
      accepting ? 'Accept request' : 'Decline request',
      accepting
        ? `Accept the request for ${request.studentName} from ${request.parentName}? Their diary will become visible.`
        : `Decline the request from ${request.parentName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: accepting ? 'Accept' : 'Decline',
          style: accepting ? 'default' : 'destructive',
          onPress: () => applyDecision(request, status),
        },
      ]
    );
  };

  const executeRemoveAccepted = async (request, numId) => {
    setUpdatingId(request.id);
    try {
      await deleteParentRequest(numId);
      setRequests((current) => current.filter((r) => r.id !== request.id));
      Alert.alert('Removed', 'Parent request removed and diary access revoked.');
    } catch (error) {
      const data = error?.response?.data;
      const serverMessage = typeof data === 'string' ? data : data?.message;
      Alert.alert(
        'Could not remove',
        serverMessage || 'Please try again when connected to the server.'
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const removeAccepted = (request) => {
    const numId = Number(request.id);
    if (!numId) return;
    Alert.alert(
      'Remove Accepted Parent',
      `Remove ${request.parentName} (${request.studentName} — ${request.subject})? Their student diary will no longer be shown.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => executeRemoveAccepted(request, numId),
        },
      ]
    );
  };

  // Render helpers
  function countRequestsForTab(tabKey) {
    if (tabKey === 'all') {
      return requests.length;
    }
    let count = 0;
    for (let i = 0; i < requests.length; i++) {
      if (requests[i].status === tabKey) {
        count += 1;
      }
    }
    return count;
  }

  function renderFilterTab(tab) {
    const count = countRequestsForTab(tab.key);
    const active = filter === tab.key;

    function handleSelectFilter() {
      setFilter(tab.key);
    }

    return (
      <TouchableOpacity
        key={tab.key}
        style={[styles.filterTab, active && styles.filterTabActive]}
        onPress={handleSelectFilter}
      >
        <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
          {tab.label} ({count})
        </Text>
      </TouchableOpacity>
    );
  }

  function renderParentCard({ item }) {
    function handleToggle() {
      setExpandedId((cur) => (cur === item.id ? null : item.id));
    }

    return (
      <ParentCard
        parent={item}
        expanded={expandedId === item.id}
        onToggle={handleToggle}
        updatingId={updatingId}
        onDecide={decide}
        onRemove={removeAccepted}
      />
    );
  }

  function handleGoBack() {
    navigation.goBack();
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={handleGoBack}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Parent Requests</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.filterRow}>{FILTER_TABS.map(renderFilterTab)}</View>

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#2563EB" />
          <Text style={styles.mutedText}>Loading requests…</Text>
        </View>
      ) : (
        <FlatList
          data={parents}
          extraData={{ expandedId, updatingId, filter }}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListHeaderComponent={
            <Text style={styles.intro}>
              Accept a request to view the student's diary, reject pending ones, or remove accepted parents.
            </Text>
          }
          ListEmptyComponent={
            <Text style={styles.helperText}>No {filter === 'all' ? '' : `${filter} `}parent requests found.</Text>
          }
          renderItem={renderParentCard}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
  flex: { flex: 1 },
  header: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: { width: 40, height: 40, alignItems: 'flex-start', justifyContent: 'center' },
  backButtonText: { color: '#2563EB', fontSize: 34, lineHeight: 38 },
  title: { flex: 1, color: '#0F172A', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  headerSpacer: { width: 40 },
  filterRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  filterTab: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  filterTabActive: { backgroundColor: '#2563EB' },
  filterTabText: { color: '#475569', fontSize: 11.5, fontWeight: '700' },
  filterTabTextActive: { color: '#FFFFFF' },
  content: { padding: 18, paddingBottom: 28 },
  intro: { color: '#64748B', fontSize: 14, lineHeight: 20, marginBottom: 16 },
  loadingRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 18 },
  mutedText: { color: '#64748B', fontSize: 13 },
  helperText: { color: '#64748B', fontSize: 13, marginVertical: 6, textAlign: 'center' },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
    overflow: 'hidden',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  cardBody: { paddingHorizontal: 14, paddingBottom: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  parentName: { color: '#0F172A', fontSize: 15, fontWeight: '700' },
  parentMeta: { color: '#64748B', fontSize: 12, marginTop: 2 },
  pendingPill: { backgroundColor: '#FEF3C7', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  pendingPillText: { color: '#92400E', fontSize: 11, fontWeight: '700' },
  chevron: { color: '#64748B', fontSize: 21 },

  studentBlock: {
    borderLeftWidth: 3,
    borderLeftColor: '#2563EB',
    paddingLeft: 12,
    marginTop: 14,
    marginBottom: 6,
  },
  studentName: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  studentMeta: { color: '#64748B', fontSize: 12, marginTop: 2, marginBottom: 8 },

  requestRow: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 8,
  },
  requestTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  requestTitle: { flex: 1, color: '#1E293B', fontSize: 14, fontWeight: '600' },
  requestMessage: { color: '#334155', fontSize: 12, lineHeight: 17, marginTop: 6, fontStyle: 'italic' },
  requestMeta: { color: '#64748B', fontSize: 12, marginTop: 6 },
  badge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '700' },

  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, minHeight: 38 },
  actionButton: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  acceptButton: { backgroundColor: '#16A34A' },
  acceptText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  rejectButton: { backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#DC2626' },
  rejectText: { color: '#DC2626', fontSize: 13, fontWeight: '700' },
});