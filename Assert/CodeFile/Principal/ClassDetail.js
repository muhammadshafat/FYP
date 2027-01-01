import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    Alert,
    Platform,
} from 'react-native';

// â”€â”€â”€ Mock Complaint Data â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const DEFAULT_COMPLAINT = {
    id: '2',
    submittedOn: 'Oct 11, 2023',
    parentName: 'MUHAMMAD ALI',
    teacherName: 'MIS ALISHA',
    class: 'GRADE 7-A',
    subject: 'Mathematics',
    title: 'Unprofessional Conduct - Class Delay',
    description: [
        'Several parents have noticed a lack of punctuality in starting morning sessions. Today the class started 20 minutes late without any prior notice or explanation.',
        "This is becoming a recurring pattern that affects the students' learning schedule. We request the administration to look into this matter urgently as it disrupts the overall academic flow of the morning periods.",
    ],
    status: 'URGENT',
};

// â”€â”€â”€ Complaint Detail Screen â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export default function ComplaintDetailScreen({ route, navigation }) {
    // Accept complaint from navigation params or use mock data
    const complaint = route?.params?.complaint || DEFAULT_COMPLAINT;
    const [resolved, setResolved] = useState(complaint.status === 'RESOLVED');

    function handleGoBack() {
        if (navigation) {
            navigation.goBack();
        }
    }

    function handleMarkResolved() {
        Alert.alert(
            'Mark as Resolved',
            'Are you sure you want to mark this complaint as resolved?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Confirm',
                    style: 'default',
                    onPress: function () {
                        setResolved(true);
                        // TODO: call your API here
                    },
                },
            ]
        );
    }

    function handleDelete() {
        Alert.alert(
            'Delete Complaint',
            'Are you sure you want to delete this complaint? This action cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: function () {
                        // TODO: call delete API then navigate back
                        handleGoBack();
                    },
                },
            ]
        );
    }

    function handleMoreOptions() {
        Alert.alert('Options', 'More options coming soon.');
    }

    function renderParagraph(para, idx) {
        return (
            <Text
                key={idx}
                style={[styles.paragraph, idx > 0 && styles.paragraphSpacing]}
            >
                {para}
            </Text>
        );
    }

    let resolveButtonText = 'Mark as Resolved';
    if (resolved) {
        resolveButtonText = 'âœ“ Marked as Resolved';
    }

    let resolveButtonOpacity = 0.8;
    if (resolved) {
        resolveButtonOpacity = 1;
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            {/* â”€â”€ Header â”€â”€ */}
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.headerBtn}
                    onPress={handleGoBack}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                    <Text style={styles.backArrow}>â†</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Complaint Details</Text>
                <TouchableOpacity
                    style={styles.headerBtn}
                    onPress={handleMoreOptions}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                    <Text style={styles.moreIcon}>â‹®</Text>
                </TouchableOpacity>
            </View>

            {/* â”€â”€ Scrollable Body â”€â”€ */}
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* Submitted On Banner */}
                <View style={styles.submittedCard}>
                    <Text style={styles.submittedLabel}>SUBMITTED ON</Text>
                    <Text style={styles.submittedDate}>{complaint.submittedOn}</Text>
                </View>

                {/* Inquiry Info Card */}
                <View style={styles.card}>
                    {/* Section Title */}
                    <View style={styles.sectionTitleRow}>
                        <Text style={styles.infoIcon}>â„¹</Text>
                        <Text style={styles.sectionTitle}>Inquiry Info</Text>
                    </View>

                    {/* Row 1: Parent & Teacher */}
                    <View style={styles.infoGrid}>
                        <View style={styles.infoCol}>
                            <Text style={styles.infoLabel}>PARENT NAME</Text>
                            <Text style={styles.infoValue}>{complaint.parentName}</Text>
                        </View>
                        <View style={styles.infoCol}>
                            <Text style={styles.infoLabel}>TEACHER NAME</Text>
                            <Text style={styles.infoValue}>{complaint.teacherName}</Text>
                        </View>
                    </View>

                    <View style={styles.divider} />

                    {/* Row 2: Class & Subject */}
                    <View style={styles.infoGrid}>
                        <View style={styles.infoCol}>
                            <Text style={styles.infoLabel}>CLASS</Text>
                            <Text style={[styles.infoValue, styles.classText]}>
                                {complaint.class}
                            </Text>
                        </View>
                        <View style={styles.infoCol}>
                            <Text style={styles.infoLabel}>SUBJECT</Text>
                            <Text style={[styles.infoValue, styles.subjectText]}>
                                {complaint.subject}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Detailed Description Section Title */}
                <View style={styles.descTitleRow}>
                    <Text style={styles.descIcon}>ðŸ“„</Text>
                    <Text style={styles.descSectionTitle}>Detailed Description</Text>
                </View>

                {/* Description Card */}
                <View style={styles.card}>
                    <Text style={styles.complaintTitle}>{complaint.title}</Text>
                    {complaint.description.map(renderParagraph)}
                </View>

                {/* Spacer for bottom action bar */}
                <View style={{ height: 100 }} />
            </ScrollView>

            {/* â”€â”€ Bottom Action Bar â”€â”€ */}
            <View style={styles.actionBar}>
                {/* Delete Button */}
                <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={handleDelete}
                    activeOpacity={0.75}
                >
                    <Text style={styles.deleteIcon}>ðŸ—‘</Text>
                </TouchableOpacity>

                {/* Mark as Resolved Button */}
                <TouchableOpacity
                    style={[styles.resolveBtn, resolved && styles.resolveBtnDone]}
                    onPress={resolved ? undefined : handleMarkResolved}
                    activeOpacity={resolveButtonOpacity}
                >
                    <Text style={styles.resolveBtnText}>
                        {resolveButtonText}
                    </Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

// â”€â”€â”€ Styles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#F2F4F7',
    },

    // â”€â”€ Header
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#EEEEEE',
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.07,
        shadowRadius: 4,
    },
    headerBtn: {
        width: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    backArrow: {
        fontSize: 22,
        color: '#333333',
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#1A1A1A',
        letterSpacing: 0.2,
    },
    moreIcon: {
        fontSize: 22,
        color: '#333333',
        fontWeight: '700',
    },

    // â”€â”€ Scroll
    scroll: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        gap: 14,
    },

    // â”€â”€ Submitted Card
    submittedCard: {
        backgroundColor: '#FFF0EE',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderLeftWidth: 4,
        borderLeftColor: '#FFCDD2',
    },
    submittedLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#B0BEC5',
        letterSpacing: 1,
        marginBottom: 4,
    },
    submittedDate: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1A1A1A',
    },

    // â”€â”€ Generic Card
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 16,
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.07,
        shadowRadius: 6,
    },

    // â”€â”€ Section Title
    sectionTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    infoIcon: {
        fontSize: 18,
        color: '#1976D2',
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1A1A1A',
    },

    // â”€â”€ Info Grid
    infoGrid: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 12,
    },
    infoCol: {
        flex: 1,
    },
    infoLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#9E9E9E',
        letterSpacing: 0.8,
        marginBottom: 4,
    },
    infoValue: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1A1A1A',
        letterSpacing: 0.1,
    },
    classText: {
        color: '#E53935',
    },
    subjectText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1A1A1A',
    },

    divider: {
        height: 1,
        backgroundColor: '#F0F0F0',
        marginBottom: 12,
    },

    // â”€â”€ Description Section
    descTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 2,
    },
    descIcon: {
        fontSize: 18,
    },
    descSectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1A1A1A',
    },

    // â”€â”€ Description Card
    complaintTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: '#1A1A1A',
        lineHeight: 24,
        marginBottom: 12,
    },
    paragraph: {
        fontSize: 14,
        color: '#444444',
        lineHeight: 22,
    },
    paragraphSpacing: {
        marginTop: 12,
    },

    // â”€â”€ Bottom Action Bar
    actionBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 20,
        paddingTop: 14,
        paddingBottom: Platform.OS === 'ios' ? 28 : 16,
        borderTopWidth: 1,
        borderTopColor: '#EEEEEE',
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
    },
    deleteBtn: {
        width: 50,
        height: 50,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#FFCDD2',
        backgroundColor: '#FFF5F5',
        alignItems: 'center',
        justifyContent: 'center',
    },
    deleteIcon: {
        fontSize: 20,
    },
    resolveBtn: {
        flex: 1,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#1976D2',
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 3,
        shadowColor: '#1976D2',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
    resolveBtnDone: {
        backgroundColor: '#43A047',
        shadowColor: '#43A047',
    },
    resolveBtnText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FFFFFF',
        letterSpacing: 0.3,
    },
});
