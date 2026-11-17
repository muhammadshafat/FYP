import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getEntities, updateEntity, deleteEntity } from '../../services/api';

// ─── Configuration ──────────────────────────────────────────────────────
// path        = API controller name (api/<path>)
// idField     = primary key field returned by the API
// titleField  = field shown as the main title on each row
// fields      = fields the principal can edit in "Update"
// Change these names if your API returns different field names.
const ENTITIES = [
  {
    key: 'teacher',
    label: 'Teacher',
    path: 'Teacher',
    idField: 'tid',
    titleField: 'tname',
    fields: [
      { key: 'tname', label: 'Name' },
      { key: 'email', label: 'Email', keyboard: 'email-address' },
    ],
  },
  {
    key: 'parent',
    label: 'Parent',
    path: 'Parent',
    idField: 'pid',
    titleField: 'pname',
    fields: [
      { key: 'pname', label: 'Name' },
      { key: 'email', label: 'Email', keyboard: 'email-address' },
    ],
  },
  {
    key: 'student',
    label: 'Student',
    path: 'Student',
    idField: 'sid',
    titleField: 'sname',
    fields: [{ key: 'sname', label: 'Name' }],
  },
  {
    key: 'classes',
    label: 'Classes',
    path: 'Class',
    idField: 'cid',
    titleField: 'cname',
    fields: [
      { key: 'cname', label: 'Class Name' },
      { key: 'section', label: 'Section' },
    ],
  },
];

const MODES = [
  { key: 'view', label: 'View' },
  { key: 'update', label: 'Update' },
  { key: 'delete', label: 'Delete' },
];

// Reads a field whether the API returns camelCase or PascalCase
const pickKey = (obj, key) => {
  if (!obj) return key;
  if (key in obj) return key;
  const pascal = key.charAt(0).toUpperCase() + key.slice(1);
  return pascal in obj ? pascal : key;
};

const getVal = (obj, key) => {
  const value = obj?.[pickKey(obj, key)];
  return value == null ? '' : String(value);
};

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message ||
  (typeof error?.response?.data === 'string' ? error.response.data : null) ||
  `${fallback} (${error?.message})`;

const BackButton = ({ navigation }) => (
  <TouchableOpacity
    style={styles.backButton}
    activeOpacity={0.7}
    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    onPress={() => {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('principaldashboard');
      }
    }}
  >
    <Text style={styles.backButtonText}>← Back to Dashboard</Text>
  </TouchableOpacity>
);

const ManageScreen = ({ navigation }) => {
  const [entityKey, setEntityKey] = useState(null); // teacher | parent | student | classes
  const [mode, setMode] = useState(null); // view | update | delete

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  // Update form
  const [editing, setEditing] = useState(null); // the item being edited
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const entity = ENTITIES.find((e) => e.key === entityKey) || null;

  const loadItems = useCallback(
    async (showLoader = true) => {
      if (!entity) return;

      try {
        if (showLoader) setLoading(true);

        const response = await getEntities(entity.path);
        setItems(Array.isArray(response.data) ? response.data : []);
      } catch (error) {
        console.error(`Loading ${entity.path}:`, error);
        setItems([]);
        Alert.alert('Error', getErrorMessage(error, `Could not load ${entity.label}`));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [entity]
  );

  // Load the list when an entity button AND a mode button are chosen
  useEffect(() => {
    if (entity && mode) {
      loadItems();
    }
  }, [entity, mode, loadItems]);

  const selectEntity = (key) => {
    if (key === entityKey) return;
    setEntityKey(key);
    setMode(null); // show the three buttons again, nothing selected
    setItems([]);
  };

  // ── Update ──────────────────────────────────────────
  const openEdit = (item) => {
    const values = {};
    entity.fields.forEach((f) => {
      values[f.key] = getVal(item, f.key);
    });
    setForm(values);
    setEditing(item);
  };

  const saveEdit = async () => {
    const id = getVal(editing, entity.idField);

    if (!id) {
      Alert.alert('Error', `This ${entity.label} has no id. Check the API response.`);
      return;
    }

    // Send the original record with the edited fields replaced
    const payload = { ...editing };
    entity.fields.forEach((f) => {
      payload[pickKey(editing, f.key)] = form[f.key]?.trim();
    });

    try {
      setSaving(true);
      await updateEntity(entity.path, id, payload);

      setEditing(null);
      Alert.alert('Success', `${entity.label} updated successfully.`);
      await loadItems(false);
    } catch (error) {
      console.error('Updating:', error);
      Alert.alert('Error', getErrorMessage(error, `Could not update ${entity.label}`));
    } finally {
      setSaving(false);
    }
  };

  // ── Delete ──────────────────────────────────────────
  const confirmDelete = (item) => {
    const id = getVal(item, entity.idField);
    const title = getVal(item, entity.titleField) || `#${id}`;

    Alert.alert(
      `Delete ${entity.label}`,
      `Are you sure you want to delete ${title}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusyId(id);
              await deleteEntity(entity.path, id);
              Alert.alert('Deleted', `${entity.label} deleted successfully.`);
              await loadItems(false);
            } catch (error) {
              console.error('Deleting:', error);
              Alert.alert('Error', getErrorMessage(error, `Could not delete ${entity.label}`));
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  // ── Row ─────────────────────────────────────────────
  const renderItem = ({ item }) => {
    const id = getVal(item, entity.idField);
    const title = getVal(item, entity.titleField) || `${entity.label} #${id}`;
    const details = entity.fields
      .filter((f) => f.key !== entity.titleField)
      .map((f) => getVal(item, f.key))
      .filter(Boolean)
      .join('  •  ');
    const isBusy = busyId === id;

    return (
      <View style={styles.card}>
        <View style={styles.cardInfo}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text style={styles.cardId}>ID: {id}</Text>
          {details ? <Text style={styles.cardDetails}>{details}</Text> : null}
        </View>

        {mode === 'update' && (
          <TouchableOpacity
            style={[styles.rowButton, styles.updateColor]}
            onPress={() => openEdit(item)}
          >
            <Text style={styles.rowButtonText}>Edit</Text>
          </TouchableOpacity>
        )}

        {mode === 'delete' && (
          <TouchableOpacity
            style={[styles.rowButton, styles.deleteColor]}
            disabled={isBusy}
            onPress={() => confirmDelete(item)}
          >
            {isBusy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.rowButtonText}>Delete</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <BackButton navigation={navigation} />

      <Text style={styles.title}>Manage</Text>
      <Text style={styles.subtitle}>Choose what you want to manage.</Text>

      {/* Header: four entity buttons */}
      <View style={styles.tabs}>
        {ENTITIES.map((e) => {
          const selected = entityKey === e.key;
          return (
            <TouchableOpacity
              key={e.key}
              style={[styles.tabButton, selected && styles.tabButtonActive]}
              activeOpacity={0.8}
              onPress={() => selectEntity(e.key)}
            >
              <Text style={[styles.tabText, selected && styles.tabTextActive]}>
                {e.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Three action buttons appear after an entity is chosen */}
      {entity && (
        <View style={styles.modes}>
          {MODES.map((m) => {
            const selected = mode === m.key;
            return (
              <TouchableOpacity
                key={m.key}
                style={[
                  styles.modeButton,
                  selected && m.key === 'view' && styles.viewColor,
                  selected && m.key === 'update' && styles.updateColor,
                  selected && m.key === 'delete' && styles.deleteColor,
                ]}
                activeOpacity={0.8}
                onPress={() => setMode(m.key)}
              >
                <Text style={[styles.modeText, selected && styles.modeTextActive]}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Content */}
      {!entity ? (
        <Text style={styles.hintText}>
          Select Teacher, Parent, Student or Classes above.
        </Text>
      ) : !mode ? (
        <Text style={styles.hintText}>
          Choose View, Update or Delete for {entity.label}.
        </Text>
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.loadingText}>Loading {entity.label}...</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item, index) =>
            `${getVal(item, entity.idField) || 'row'}-${index}`
          }
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadItems(false);
              }}
            />
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>No {entity.label.toLowerCase()} found.</Text>
          }
        />
      )}

      {/* Update form */}
      <Modal
        visible={!!editing}
        animationType="slide"
        transparent
        onRequestClose={() => setEditing(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Update {entity?.label}
              {editing ? `  (ID: ${getVal(editing, entity.idField)})` : ''}
            </Text>

            <ScrollView keyboardShouldPersistTaps="handled">
              {entity?.fields.map((f) => (
                <View key={f.key} style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{f.label}</Text>
                  <TextInput
                    style={styles.input}
                    value={form[f.key] ?? ''}
                    onChangeText={(text) => setForm((prev) => ({ ...prev, [f.key]: text }))}
                    keyboardType={f.keyboard || 'default'}
                    autoCapitalize={f.keyboard === 'email-address' ? 'none' : 'words'}
                    placeholder={f.label}
                    placeholderTextColor="#9CA3AF"
                  />
                </View>
              ))}
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setEditing(null)}
                disabled={saving}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, styles.saveButton]}
                onPress={saveEdit}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveText}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: { marginTop: 10, color: '#555' },
  hintText: {
    textAlign: 'center',
    marginTop: 40,
    color: '#6B7280',
    fontSize: 15,
    paddingHorizontal: 20,
  },

  backButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#2563EB',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginBottom: 16,
  },
  backButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: 'bold' },

  title: { fontSize: 25, fontWeight: 'bold', color: '#111827' },
  subtitle: { fontSize: 14, color: '#6B7280', marginTop: 5, marginBottom: 14 },

  // Entity buttons
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 10,
    padding: 4,
    marginBottom: 12,
    gap: 6,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabButtonActive: { backgroundColor: '#2563EB' },
  tabText: { fontSize: 13, fontWeight: '700', color: '#4B5563' },
  tabTextActive: { color: '#FFFFFF' },

  // Action buttons
  modes: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  modeButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  modeText: { fontSize: 14, fontWeight: '700', color: '#374151' },
  modeTextActive: { color: '#FFFFFF' },
  viewColor: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  updateColor: { backgroundColor: '#D97706', borderColor: '#D97706' },
  deleteColor: { backgroundColor: '#DC2626', borderColor: '#DC2626' },

  // List
  list: { paddingBottom: 24 },
  card: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    marginBottom: 12,
    elevation: 2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardInfo: { flex: 1, paddingRight: 10 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: '#111827' },
  cardId: { fontSize: 12, color: '#6B7280', marginTop: 3 },
  cardDetails: { fontSize: 13, color: '#4B5563', marginTop: 4 },
  rowButton: {
    minWidth: 76,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  rowButtonText: { color: '#FFFFFF', fontWeight: 'bold' },
  emptyText: {
    textAlign: 'center',
    marginTop: 40,
    color: '#6B7280',
    fontSize: 16,
  },

  // Update modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '80%',
  },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#111827', marginBottom: 14 },
  fieldGroup: { marginBottom: 14 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#111827',
    backgroundColor: '#F9FAFB',
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  modalButton: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelButton: { backgroundColor: '#E5E7EB' },
  cancelText: { color: '#374151', fontWeight: 'bold' },
  saveButton: { backgroundColor: '#2563EB' },
  saveText: { color: '#FFFFFF', fontWeight: 'bold' },
});

export default ManageScreen;