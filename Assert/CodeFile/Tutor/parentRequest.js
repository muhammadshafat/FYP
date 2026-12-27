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

/* Normalizes backend status variants to pending / accepted / rejected. */
const normalizeStatus = (value) => {
  const raw = String(value ?? 'pending').toLowerCase().trim();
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
  const sid = r.sid ?? r.Sid ?? r.stid ?? r.Stid;
  const cid = r.cid ?? r.Cid;
  const createdAt = r.createdAt ?? r.CreatedAt;
  const startTime = r.startTime ?? r.StartTime;
  const endTime = r.endTime ?? r.EndTime;
  const slotLabel = startTime && endTime ? formatSlotLabel(startTime, endTime) : '';
  return {
    id: String(r.id ?? r.Id),
    studentId: sid,
    studentName:
      r.studentName ?? r.StudentName ?? r.stname ?? r.Stname ?? `Student #${sid}`,
    className:
      r.className ?? r.ClassName ?? r.classname ?? r.Classname ?? (cid ? `Class ${cid}` : 'Class'),
    parentId: r.parentId ?? r.ParentId ?? r.pid ?? r.Pid ?? null,
    parentName: r.parentName ?? r.ParentName ?? 'Parent',
    parentPhone: r.parentPhone ?? r.ParentPhone ?? '',
    subject:
      r.subjectName ?? r.SubjectName ?? r.subname ?? r.Subname ?? 'Course Tuition',
    message: r.message ?? r.Message ?? '',
    schedule: r.schedule ?? r.Schedule ?? slotLabel,
    fee: r.fee ?? r.Fee ?? '',
    status: normalizeStatus(r.status ?? r.Status),
    date: formatDate(createdAt),
  };
};

/* Flat requests -> parent -> students -> requests */
const groupByParent = (requests) => {
  const parents = new Map();
  requests.forEach((req) => {
    const parentKey =
      req.parentId != null ? `id:${req.parentId}` : `${req.parentName}|${req.parentPhone}`;
    if (!parents.has(parentKey)) {
      parents.set(parentKey, {
        id: parentKey,
        name: req.parentName,
        phone: req.parentPhone,
        students: new Map(),
      });
    }
    const parent = parents.get(parentKey);
    const studentKey = String(req.studentId ?? req.studentName);
    if (!parent.students.has(studentKey)) {
      parent.students.set(studentKey, {
        id: studentKey,
        name: req.studentName,
        className: req.className,
        requests: [],
      });
    }
    parent.students.get(studentKey).requests.push(req);
  });
  return Array.from(parents.values()).map((p) => ({
    ...p,
    students: Array.from(p.students.values()),
  }));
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
                onPress={() => onDecide(request, 'rejected')}
              >
                <Text style={styles.rejectText}>Reject</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={[styles.actionButton, styles.acceptButton]}
                onPress={() => onDecide(request, 'accepted')}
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
              onPress={() => onRemove(request)}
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
  const pendingCount = parent.students.reduce(
    (sum, s) => sum + s.requests.filter((r) => r.status === 'pending').length,
    0
  );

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
  const tutor = route?.params?.tutor || {};
  const tuid = Number(tutor.id ?? tutor.tuid ?? 0);

  const [requests, setRequests] = useState([]);
  const [filter, setFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const didAutoExpand = useRef(false);

  const loadRequests = useCallback(async () => {
    if (!tuid) {
      setRequests([]);
      return;
    }
    try {
      const res = await getParentRequests(tuid);
      const rows = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.data?.data)
          ? res.data.data
          : [];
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

  const filteredRequests = useMemo(() => {
    if (filter === 'all') return requests;
    return requests.filter((r) => r.status === filter);
  }, [requests, filter]);

  const parents = useMemo(() => groupByParent(filteredRequests), [filteredRequests]);

  useEffect(() => {
    if (!didAutoExpand.current && parents.length) {
      didAutoExpand.current = true;
      setExpandedId(parents[0].id);
    }
  }, [parents]);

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
          onPress: async () => {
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
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Parent Requests</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.filterRow}>
        {FILTER_TABS.map((t) => {
          const count =
            t.key === 'all'
              ? requests.length
              : requests.filter((r) => r.status === t.key).length;
          const active = filter === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.filterTab, active && styles.filterTabActive]}
              onPress={() => setFilter(t.key)}
            >
              <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                {t.label} ({count})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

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
          renderItem={({ item }) => (
            <ParentCard
              parent={item}
              expanded={expandedId === item.id}
              onToggle={() => setExpandedId((cur) => (cur === item.id ? null : item.id))}
              updatingId={updatingId}
              onDecide={decide}
              onRemove={removeAccepted}
            />
          )}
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