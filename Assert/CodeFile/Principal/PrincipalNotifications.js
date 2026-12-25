import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sendPrincipalNotification, getAllTeachers, getAllParents } from '../../services/api';

const BLUE = '#2979FF';
const BLUE_LIGHT = '#E8F0FE';
const TEXT_DARK = '#1A2233';
const TEXT_MID = '#5A6478';
const BORDER = '#E0E4EA';
const WHITE = '#FFFFFF';

const TYPES = [
    {
        key: 'Finance',
        label: 'Fee reminder',
        icon: '💳',
        title: 'Fee payment reminder',
        message: 'Kindly submit your fees.',
    },
    {
        key: 'Announcement',
        label: 'General announcement',
        icon: '📣',
        title: 'School announcement',
        message: '',
    },
];

const RECIPIENTS = ['Parents', 'Teachers'];

const getPrincipalId = (params) => {
    const principal = params?.principal ?? params?.principalData ?? params?.user ?? params ?? {};
    return principal.pid ?? principal.Pid ?? principal.principalId ?? principal.id ?? null;
};

// Handles both axios responses ({ data: [...] }) and plain arrays
const toList = (res) => {
    const data = res?.data ?? res;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    return [];
};

export default function PrincipalNotificationsScreen({ navigation, route }) {
    const [type, setType] = useState(TYPES[0]);
    const [title, setTitle] = useState(TYPES[0].title);
    const [message, setMessage] = useState(TYPES[0].message);
    const [recipients, setRecipients] = useState(['Parents']);
    const [sending, setSending] = useState(false);
    const principalId = useMemo(() => getPrincipalId(route?.params), [route?.params]);

    const selectType = (nextType) => {
        setType(nextType);
        setTitle(nextType.title);
        setMessage(nextType.message);
        setRecipients(['Parents']);
    };

    const toggleRecipient = (recipient) => {
        setRecipients((current) => (
            current.includes(recipient)
                ? current.filter((item) => item !== recipient)
                : [...current, recipient]
        ));
    };

    const send = async () => {
        const cleanTitle = title.trim();
        const cleanMessage = message.trim();
        if (!cleanTitle || !cleanMessage) {
            Alert.alert('Missing details', 'Enter a title and message before sending.');
            return;
        }
        if (type.key === 'Announcement' && recipients.length === 0) {
            Alert.alert('Choose recipients', 'Select parents, teachers, or both.');
            return;
        }

        setSending(true);
        try {
            const recipientGroups = type.key === 'Finance' ? ['Parents'] : recipients;
            const sendToParents = recipientGroups.includes('Parents');
            const sendToTeachers = recipientGroups.includes('Teachers');

            // Fetch only the lists we need, in parallel
            const [parentsRes, teachersRes] = await Promise.all([
                sendToParents ? getAllParents() : Promise.resolve([]),
                sendToTeachers ? getAllTeachers() : Promise.resolve([]),
            ]);

            const parents = toList(parentsRes);
            const teachers = toList(teachersRes);

            const base = {
                notificationType: type.key, // "Finance" | "Announcement"
                title: cleanTitle,
                message: cleanMessage,
                isRead: false,
                principalId,
            };

            // Parents: recipientId = pid (as string)
            const parentItems = parents
                .filter((p) => p?.pid !== undefined && p?.pid !== null)
                .map((p) => ({
                    ...base,
                    allparents: true,
                    allteachers: false,
                    recipientRole: 'Parent',
                    recipientId: String(p.pid),
                }));

            // Teachers: recipientId = tid converted from int to string
            const teacherItems = teachers
                .filter((t) => t?.tid !== undefined && t?.tid !== null)
                .map((t) => ({
                    ...base,
                    allparents: false,
                    allteachers: true,
                    recipientRole: 'Teacher',
                    recipientId: String(t.tid),
                }));

            const payload = [...parentItems, ...teacherItems];

            if (payload.length === 0) {
                Alert.alert('No recipients found', 'There are no parents or teachers to notify.');
                return;
            }

            await sendPrincipalNotification(payload);

            const audience = recipientGroups.join(' and ').toLowerCase();
            Alert.alert(
                'Notification sent',
                `Your message was sent to ${payload.length} recipient(s) (${audience}).`,
                [{ text: 'OK', onPress: () => navigation.goBack() }]
            );
        } catch (error) {
            const detail = error?.response?.data?.message || error?.response?.data?.title;
            Alert.alert(
                'Could not send notification',
                detail || 'The notification service is unavailable. Check the server endpoint and try again.'
            );
        } finally {
            setSending(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe}>
            <StatusBar barStyle="dark-content" backgroundColor={WHITE} />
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
                    <Text style={styles.headerTitle}>Send notifications</Text>
                    <Text style={styles.headerSubtitle}>Send fee reminders or announcements</Text>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <Text style={styles.sectionLabel}>Notification type</Text>
                <View style={styles.typeRow}>
                    {TYPES.map((item) => {
                        const active = item.key === type.key;
                        return (
                            <TouchableOpacity
                                key={item.key}
                                accessibilityRole="button"
                                accessibilityState={{ selected: active }}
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

                <View style={styles.audienceCard}>
                    <Text style={styles.audienceIcon}>👥</Text>
                    <View style={styles.audienceCopy}>
                        <Text style={styles.audienceTitle}>
                            {type.key === 'Finance' ? 'All parents' : 'Choose recipients'}
                        </Text>
                        <Text style={styles.audienceSubtitle}>
                            {type.key === 'Finance'
                                ? 'Fee reminders are sent to every parent account.'
                                : 'Choose whether this announcement goes to parents, teachers, or both.'}
                        </Text>
                    </View>
                </View>

                {type.key === 'Announcement' ? (
                    <View style={styles.recipientRow}>
                        {RECIPIENTS.map((recipient) => {
                            const selected = recipients.includes(recipient);
                            return (
                                <TouchableOpacity
                                    key={recipient}
                                    accessibilityRole="checkbox"
                                    accessibilityState={{ checked: selected }}
                                    onPress={() => toggleRecipient(recipient)}
                                    style={[styles.recipientChip, selected && styles.recipientChipSelected]}
                                >
                                    <Text style={[styles.recipientChipText, selected && styles.recipientChipTextSelected]}>
                                        {selected ? '✓  ' : ''}{recipient}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                ) : null}

                <Text style={styles.fieldLabel}>Title</Text>
                <TextInput
                    value={title}
                    onChangeText={setTitle}
                    placeholder="Notification title"
                    placeholderTextColor="#9AA3B2"
                    maxLength={80}
                    style={styles.input}
                />

                <Text style={styles.fieldLabel}>Message</Text>
                <TextInput
                    value={message}
                    onChangeText={setMessage}
                    placeholder="Write your message"
                    placeholderTextColor="#9AA3B2"
                    multiline
                    maxLength={1000}
                    textAlignVertical="top"
                    style={[styles.input, styles.messageInput]}
                />
                <Text style={styles.counter}>{message.length}/1000</Text>

                <TouchableOpacity
                    onPress={send}
                    disabled={sending}
                    activeOpacity={0.85}
                    style={[styles.sendButton, sending && styles.sendButtonDisabled]}
                >
                    {sending ? (
                        <ActivityIndicator color={WHITE} />
                    ) : (
                        <Text style={styles.sendButtonText}>
                            {type.key === 'Finance'
                                ? 'Send fee reminder to all parents'
                                : `Send announcement to ${recipients.length ? recipients.join(' & ') : 'selected recipients'}`}
                        </Text>
                    )}
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#F5F7FA' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 18,
        paddingVertical: 14,
        backgroundColor: WHITE,
        borderBottomWidth: 1,
        borderBottomColor: BORDER,
    },
    backButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: BLUE_LIGHT,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    backText: { color: BLUE, fontSize: 32, lineHeight: 35, marginTop: -3 },
    headerCopy: { flex: 1 },
    headerTitle: { color: TEXT_DARK, fontSize: 18, fontWeight: '800' },
    headerSubtitle: { color: TEXT_MID, fontSize: 12, marginTop: 3 },
    content: { padding: 18, paddingBottom: 34 },
    sectionLabel: { color: TEXT_DARK, fontSize: 14, fontWeight: '800', marginBottom: 10 },
    typeRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
    typeCard: {
        flex: 1,
        minHeight: 96,
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: BORDER,
        backgroundColor: WHITE,
        justifyContent: 'center',
    },
    typeCardActive: { borderColor: BLUE, backgroundColor: BLUE_LIGHT },
    typeIcon: { fontSize: 22, marginBottom: 9 },
    typeLabel: { color: TEXT_MID, fontSize: 13, fontWeight: '700' },
    typeLabelActive: { color: BLUE },
    audienceCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: WHITE,
        borderRadius: 14,
        padding: 15,
        marginBottom: 22,
        borderWidth: 1,
        borderColor: BORDER,
    },
    audienceIcon: { fontSize: 22, marginRight: 12 },
    audienceCopy: { flex: 1 },
    audienceTitle: { color: TEXT_DARK, fontSize: 14, fontWeight: '800' },
    audienceSubtitle: { color: TEXT_MID, fontSize: 12, marginTop: 4, lineHeight: 17 },
    recipientRow: { flexDirection: 'row', gap: 10, marginTop: -10, marginBottom: 22 },
    recipientChip: {
        minWidth: 110,
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: BORDER,
        backgroundColor: WHITE,
        alignItems: 'center',
    },
    recipientChipSelected: { borderColor: BLUE, backgroundColor: BLUE_LIGHT },
    recipientChipText: { color: TEXT_MID, fontSize: 13, fontWeight: '700' },
    recipientChipTextSelected: { color: BLUE },
    fieldLabel: { color: TEXT_DARK, fontSize: 13, fontWeight: '700', marginBottom: 8 },
    input: {
        minHeight: 50,
        borderWidth: 1,
        borderColor: BORDER,
        borderRadius: 12,
        backgroundColor: WHITE,
        paddingHorizontal: 14,
        paddingVertical: 12,
        color: TEXT_DARK,
        fontSize: 14,
        marginBottom: 18,
    },
    messageInput: { minHeight: 150, marginBottom: 5 },
    counter: { alignSelf: 'flex-end', color: TEXT_MID, fontSize: 11, marginBottom: 24 },
    sendButton: {
        minHeight: 52,
        borderRadius: 14,
        backgroundColor: BLUE,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 3,
    },
    sendButtonDisabled: { opacity: 0.65 },
    sendButtonText: { color: WHITE, fontSize: 15, fontWeight: '800' },
});