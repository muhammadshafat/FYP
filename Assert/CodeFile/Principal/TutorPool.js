import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getSchoolTutorRequests,
  updateSchoolTutorRequestStatus,
} from '../../services/api';

// ─── Constants & helpers ──────────────────────────────────────────────────────
// Frontend tab values mapped to exact MySQL status values
const TABS = [
  { label: 'Pending', value: 'pending', apiStatus: 'pending' },
  { label: 'Active', value: 'active', apiStatus: 'active' },
  { label: 'Suspended', value: 'suspended', apiStatus: 'suspended' },
];

// Returns the first value that is not null or undefined (keeps 0 and '')
function firstDefined(values, fallback) {
  for (let i = 0; i < values.length; i += 1) {
    if (values[i] !== null && values[i] !== undefined) {
      return values[i];
    }
  }
  return fallback;
}

// Convert backend status into frontend display status
function normalizeStatus(status) {
  const value = String(status || '').trim().toLowerCase();

  if (value === 'active' || value === 'accept' || value === 'accepted') {
    return 'active';
  }

  if (
    value === 'suspended' ||
    value === 'suspend' ||
    value === 'reject' ||
    value === 'rejected'
  ) {
    return 'suspended';
  }

  return 'pending';
}

// Backend repository returns flat records
function flattenRequests(data) {
  if (!Array.isArray(data)) {
    return [];
  }

  const list = [];
  for (let i = 0; i < data.length; i += 1) {
    const request = data[i];
    list.push({
      id: firstDefined([request.id, request.Id], undefined),
      tutorId: firstDefined([request.tutorId, request.TutorId], undefined),
      tutor:
        request.tutorName ||
        request.TutorName ||
        request.tutor ||
        'Unknown Tutor',
      schoolId: firstDefined([request.schoolId, request.SchoolId], undefined),
      status: normalizeStatus(firstDefined([request.status, request.Status], undefined)),
      classId: firstDefined([request.classId, request.ClassId], undefined),
      className: request.className || request.ClassName || '',
      classSection: request.classSection || request.ClassSection || '',
      subjectId: firstDefined([request.subjectId, request.SubjectId], undefined),
      subjectName: request.subjectName || request.SubjectName || '',
      feePerMonth: firstDefined([request.feePerMonth, request.FeePerMonth], 0),
    });
  }
  return list;
}

function getStatusBadgeStyle(status) {
  if (status === 'pending') {
    return styles.pendingBadge;
  }
  if (status === 'active') {
    return styles.acceptedBadge;
  }
  return styles.rejectedBadge;
}

export default function PrincipalTutorRequests({ navigation, route }) {
  const schoolId = Number(route?.params?.schoolId || 1);

  // ─── State variables ────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('pending');
  const [requests, setRequests] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  // Get exact status expected by repository
  const selectedTab = TABS.find((tab) => tab.value === activeTab);

  // ─── Load data from backend ─────────────────────────────────────────────────
  // Kept in useCallback because it is used in the useEffect dependency array below.
  const loadRequests = useCallback(
    async (showLoader = true) => {
      try {
        if (showLoader) {
          setLoading(true);
        }

        // Send pending, accept or reject
        const apiStatus = selectedTab.apiStatus;

        const response = await getSchoolTutorRequests(schoolId, apiStatus);

        console.log('GET REQUEST STATUS:', apiStatus);
        console.log('TUTOR REQUEST DATA:', response.data);

        setRequests(flattenRequests(response.data));
      } catch (error) {
        console.log('GET ERROR:', error.response?.data);
        console.log('GET ERROR STATUS:', error.response?.status);
        console.log('GET ERROR URL:', error.config?.url);

        Alert.alert(
          'Error',
          error.response?.data?.message ||
            error.response?.data?.title ||
            'Unable to load tutor requests.'
        );

        setRequests([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [schoolId, selectedTab.apiStatus]
  );

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  // ─── Button handlers ────────────────────────────────────────────────────────
  function handleGoBack() {
    navigation.goBack();
  }

  function onRefresh() {
    setRefreshing(true);
    loadRequests(false);
  }

  // Activate or suspend tutor
  function changeStatus(item, newStatus) {
    const dbStatus = newStatus === 'active' ? 'active' : 'suspended';
    const actionText = newStatus === 'active' ? 'activate' : 'suspend';

    Alert.alert(
      'Confirm Action',
      `Are you sure you want to ${actionText} this tutor?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Yes',
          onPress: async () => {
            try {
              setUpdatingId(item.id);

              // Send exact status expected by repository (active | suspended)
              const response = await updateSchoolTutorRequestStatus(
                item.id,
                dbStatus
              );

              console.log('UPDATE REQUEST ID:', item.id);
              console.log('UPDATE STATUS:', dbStatus);
              console.log('UPDATE RESPONSE:', response.data);

              Alert.alert(
                'Success',
                `Tutor status updated to ${dbStatus}.`
              );

              // Reload currently selected tab
              await loadRequests(false);
            } catch (error) {
              console.log('UPDATE ERROR STATUS:', error.response?.status);
              console.log('UPDATE ERROR DATA:', error.response?.data);
              console.log('UPDATE ERROR URL:', error.config?.url);

              Alert.alert(
                'Error',
                error.response?.data?.message ||
                  error.response?.data?.title ||
                  'Unable to update tutor status.'
              );
            } finally {
              setUpdatingId(null);
            }
          },
        },
      ]
    );
  }

  // ─── Render helpers ─────────────────────────────────────────────────────────
  function renderRequest({ item }) {
    const canActivate = item.status === 'pending' || item.status === 'suspended';
    const canSuspend = item.status === 'pending' || item.status === 'active';
    const badgeStyle = getStatusBadgeStyle(item.status);

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.tutorName}>{item.tutor}</Text>
            <Text style={styles.requestId}>Request ID: {item.id}</Text>
          </View>

          <View style={[styles.statusBadge, badgeStyle]}>
            <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Class</Text>
          <Text style={styles.detailValue}>
            {item.className || item.classId || 'N/A'}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Subject</Text>
          <Text style={styles.detailValue}>
            {item.subjectName || item.subjectId || 'N/A'}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Monthly Fee</Text>
          <Text style={styles.feeText}>
            Rs. {Number(item.feePerMonth || 0).toLocaleString()}
          </Text>
        </View>

        <View style={styles.divider} />

        {updatingId === item.id ? (
          <ActivityIndicator size="small" color="#2563EB" />
        ) : (
          <View style={styles.buttonRow}>
            {canActivate && (
              <TouchableOpacity
                style={styles.acceptButton}
                onPress={() => changeStatus(item, 'active')}
              >
                <Text style={styles.buttonText}>Active</Text>
              </TouchableOpacity>
            )}

            {canSuspend && (
              <TouchableOpacity
                style={styles.rejectButton}
                onPress={() => changeStatus(item, 'suspended')}
              >
                <Text style={styles.buttonText}>Suspend</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleGoBack}
          >
            <Text style={styles.backText}>{'<'} Back</Text>
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Tutor Requests</Text>

          <View style={{ width: 55 }} />
        </View>

        {/* Status tabs */}
        <View style={styles.tabContainer}>
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab.value}
              style={[styles.tab, activeTab === tab.value && styles.activeTab]}
              onPress={() => setActiveTab(tab.value)}
            >
              <Text
                style={[
                  styles.tabText,
                  activeTab === tab.value && styles.activeTabText,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Request list */}
        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#2563EB" />
            <Text style={styles.loadingText}>Loading tutor requests...</Text>
          </View>
        ) : (
          <FlatList
            data={requests}
            keyExtractor={(item, index) => String(firstDefined([item.id], index))}
            renderItem={renderRequest}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={['#2563EB']}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyTitle}>No {activeTab} requests</Text>
                <Text style={styles.emptyText}>
                  There are currently no tutor requests in this category.
                </Text>
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Same blue as the header so the status-bar area blends in
  safeArea: {
    flex: 1,
    backgroundColor: '#1E3A8A',
  },

  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },

  header: {
    backgroundColor: '#1E3A8A',
    paddingVertical: 18,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  backButton: {
    width: 55,
  },

  backText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },

  headerTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: 'bold',
  },

  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 12,
    marginTop: 15,
    borderRadius: 10,
    padding: 5,
    elevation: 2,
  },

  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
  },

  activeTab: {
    backgroundColor: '#1E3A8A',
  },

  tabText: {
    color: '#555555',
    fontSize: 13,
    fontWeight: '600',
  },

  activeTabText: {
    color: '#FFFFFF',
  },

  listContent: {
    padding: 12,
    paddingBottom: 30,
    flexGrow: 1,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
    elevation: 3,
  },

  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  tutorName: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#1F2937',
  },

  requestId: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },

  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },

  pendingBadge: {
    backgroundColor: '#FEF3C7',
  },

  acceptedBadge: {
    backgroundColor: '#DCFCE7',
  },

  rejectedBadge: {
    backgroundColor: '#FEE2E2',
  },

  statusText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#333333',
  },

  divider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginVertical: 13,
  },

  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 6,
  },

  detailLabel: {
    fontSize: 14,
    color: '#6B7280',
  },

  detailValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
  },

  feeText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#15803D',
  },

  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },

  acceptButton: {
    flex: 1,
    backgroundColor: '#16A34A',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },

  rejectButton: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },

  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  loadingText: {
    marginTop: 10,
    color: '#6B7280',
  },

  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#374151',
  },

  emptyText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 8,
  },
});