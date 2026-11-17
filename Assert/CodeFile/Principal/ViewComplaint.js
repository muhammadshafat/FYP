import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
    StatusBar,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

// 🔹 APIs (make sure path is correct in your project)
import { getPrincipalComplaints } from '../services/api';

// 🔹 Components (make sure these exist)

export default function ComplaintsScreen({ navigation }) {
    const [complaints, setComplaints] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('complaints');

    useEffect(() => {
        fetchComplaints();
    }, []);

    const fetchComplaints = async () => {
        try {
            setLoading(true);
            const res = await getPrincipalComplaints();
            setComplaints(res?.data || []);
        } catch (error) {
            console.log(error);
        } finally {
            setLoading(false);
        }
    };

    const handleViewDetails = (item) => {
        console.log(item);
    };

    const handleApplyFilter = (date) => {
        console.log(date);
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <StatusBar barStyle="dark-content" backgroundColor="#fff" />

            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation?.goBack()}>
                    <Text style={styles.back}>←</Text>
                </TouchableOpacity>

                <Text style={styles.headerTitle}>Complaints</Text>
            </View>

            {loading ? (
                <View style={styles.loader}>
                    <ActivityIndicator size="large" color="#1976D2" />
                    <Text>Loading complaints...</Text>
                </View>
            ) : (
                <ScrollView style={styles.scroll}>
                    <FilterPanel onApply={handleApplyFilter} />

                    {complaints.map((item) => (
                        <ComplaintCard
                            key={item.id}
                            item={item}
                            onPress={handleViewDetails}
                        />
                    ))}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

// ─── STYLES ─────────────────────────────
const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#F4F6F9' },

    loader: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },

    header: {
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
    },

    back: { fontSize: 22, marginRight: 10 },
    headerTitle: { fontSize: 18, fontWeight: '700' },

    scroll: { padding: 12 },

    card: {
        backgroundColor: '#fff',
        padding: 14,
        borderRadius: 12,
        marginBottom: 12,
    },

    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },

    cardTitle: { fontSize: 15, fontWeight: '700', flex: 1 },

    badge: {
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 20,
        borderWidth: 1,
    },

    badgeText: { fontSize: 10, fontWeight: '700' },

    cardMeta: { fontSize: 12, marginVertical: 6, color: 'red' },

    cardRow: { flexDirection: 'row', marginVertical: 8 },

    cardCol: { flex: 1 },

    label: { fontSize: 11, color: '#777' },

    value: { fontSize: 13, fontWeight: '600' },

    preview: { fontSize: 12, color: '#555' },

    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 8,
    },

    dateText: { fontSize: 11, color: '#aaa' },

    viewDetails: { color: '#1976D2', fontWeight: '700' },

    filterPanel: {
        backgroundColor: '#fff',
        padding: 12,
        borderRadius: 10,
        marginBottom: 10,
    },

    filterTitle: { fontWeight: '700', marginBottom: 8 },

    dateInput: {
        borderWidth: 1,
        borderColor: '#ddd',
        padding: 8,
        borderRadius: 8,
        marginBottom: 10,
    },

    applyBtn: {
        backgroundColor: '#1976D2',
        padding: 10,
        borderRadius: 8,
        alignItems: 'center',
    },

    applyBtnText: { color: '#fff', fontWeight: '700' },
});