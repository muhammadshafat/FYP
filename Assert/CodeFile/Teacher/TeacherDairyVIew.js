
import React, { useEffect, useState } from 'react';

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

import { getTeacherDiaries } from '../../services/api';

const TeacherDiaryView = ({ navigation, route }) => {

  const teacher = route?.params?.teacher;

  const tid = Number(teacher?.tid);
  const tname = teacher?.tname || 'Teacher';

  const [diaries, setDiaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('Diaries');

  // GO BACK TO TEACHER PANEL
  const handleGoBack = () => {
    navigation.navigate('teacherdashboard', {
      teacher: teacher,
    });
  };

  // FETCH TEACHER DIARIES
  const fetchDiaries = async (isRefresh = false) => {

    if (!tid || Number.isNaN(tid)) {
      setLoading(false);
      Alert.alert('Error', 'Teacher ID is missing. Please login again.');
      return;
    }

    try {

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const res = await getTeacherDiaries(tid);
      const responseData = res?.data;

      setDiaries(
        Array.isArray(responseData)
          ? responseData
          : Array.isArray(responseData?.data)
            ? responseData.data
            : []
      );

    } catch (err) {

      console.log(
        'Teacher Diaries Error:',
        err?.response?.data || err.message
      );

      Alert.alert(
        'Error',
        err?.response?.data?.message ||
        err?.response?.data?.title ||
        'Failed to load teacher diaries.'
      );

    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDiaries();
  }, [tid]);

  // FORMAT TIME
  const formatTime = (date) => {

    if (!date) return '';

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return '';
    }

    return parsedDate.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // FORMAT CLASS AND SECTION
  const getClassSection = (item) => {

    const className = item.cname || 'Class';
    const section = item.section;

    return section
      ? `${className} (${section})`
      : className;
  };

  // RENDER DIARY CARD
  const renderDiary = ({ item }) => (

    <View style={styles.card}>

      <View style={styles.accent} />

      <View style={styles.cardBody}>

        <View style={styles.rowBetween}>

          <View style={styles.tagRow}>

            {/* CLASS + SECTION */}
            <Text style={styles.tagBlue}>
              {getClassSection(item)}
            </Text>

            {/* SUBJECT */}
            <Text style={styles.tagGrey}>
              {item.sname || 'Subject'}
            </Text>

          </View>

          <Text style={styles.time}>
            {formatTime(item.ddate)}
          </Text>

        </View>

        {/* DESCRIPTION */}
        <Text style={styles.desc}>
          {item.description || 'No description'}
        </Text>

        {/* CATEGORY */}
        <Text style={styles.category}>
          {item.category || 'Diary'}
        </Text>

      </View>

    </View>
  );

  return (

    <SafeAreaView style={styles.container}>

      {/* HEADER */}
      <View style={styles.header}>

        <TouchableOpacity
          style={styles.backButton}
          onPress={handleGoBack}
          activeOpacity={0.7}
        >
          <Text style={styles.backText}>
            ← Back
          </Text>
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          📖 {tname}'s Diaries
        </Text>

      </View>

      {/* CONTENT */}
      <View style={styles.content}>

        <Text style={styles.sectionTitle}>
          ALL DIARIES
        </Text>

        {loading ? (

          <ActivityIndicator
            size="large"
            color="#1976D2"
            style={{ marginTop: 30 }}
          />

        ) : (

          <FlatList
            data={diaries}
            keyExtractor={(item, index) =>
              String(item.did ?? index)
            }
            renderItem={renderDiary}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => fetchDiaries(true)}
              />
            }
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                No diaries found.
              </Text>
            }
            showsVerticalScrollIndicator={false}
          />

        )}

      </View>

      {/* BOTTOM NAVIGATION */}
      <View style={styles.bottomNav}>

        {['Home', 'Diaries', 'Students', 'Profile'].map((tab) => (

          <TouchableOpacity
            key={tab}
            onPress={() => {

              setActiveTab(tab);

              if (tab === 'Home') {
                handleGoBack();
              }

            }}
          >

            <Text
              style={[
                styles.navText,
                activeTab === tab && styles.active,
              ]}
            >
              {tab}
            </Text>

          </TouchableOpacity>

        ))}

      </View>

    </SafeAreaView>
  );
};

export default TeacherDiaryView;


// STYLES
const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#f0f4f8',
  },

  header: {
    padding: 16,
    backgroundColor: '#fff',
  },

  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 7,
    paddingHorizontal: 12,
    backgroundColor: '#e3f2fd',
    borderRadius: 8,
    marginBottom: 12,
  },

  backText: {
    color: '#1976D2',
    fontSize: 14,
    fontWeight: 'bold',
  },

  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#222',
  },

  content: {
    flex: 1,
    padding: 16,
  },

  sectionTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },

  card: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 10,
    overflow: 'hidden',
    elevation: 2,
  },

  accent: {
    width: 4,
    backgroundColor: '#1976D2',
  },

  cardBody: {
    flex: 1,
    padding: 12,
  },

  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },

  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },

  tagBlue: {
    backgroundColor: '#dbeafe',
    color: '#1565c0',
    padding: 6,
    borderRadius: 10,
    fontSize: 11,
    fontWeight: 'bold',
    overflow: 'hidden',
  },

  tagGrey: {
    backgroundColor: '#eee',
    color: '#444',
    padding: 6,
    borderRadius: 10,
    fontSize: 11,
    overflow: 'hidden',
  },

  time: {
    fontSize: 10,
    color: '#888',
  },

  desc: {
    marginVertical: 8,
    fontSize: 14,
    color: '#333',
  },

  category: {
    color: '#1976D2',
    fontSize: 12,
    fontWeight: 'bold',
  },

  emptyText: {
    textAlign: 'center',
    marginTop: 30,
    color: '#888',
  },

  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 15,
    backgroundColor: '#fff',
  },

  navText: {
    color: '#aaa',
    fontSize: 13,
  },

  active: {
    color: '#1976D2',
    fontWeight: 'bold',
  },

});
