
import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    TextInput,
    StatusBar,
    Alert,
    Platform,
    Image,
    Modal,
    FlatList,
} from 'react-native';

// â”€â”€â”€ Constants â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const CLASS_OPTIONS = [
    'Grade 1-A', 'Grade 1-B',
    'Grade 2-A', 'Grade 2-B',
    'Grade 3-A', 'Grade 3-B',
    'Grade 4-A', 'Grade 4-B',
    'Grade 5-A', 'Grade 5-B',
    'Grade 6-A', 'Grade 6-B',
    'Grade 7-A', 'Grade 7-B',
    'Grade 8-A', 'Grade 8-B',
    'Grade 9-A', 'Grade 9-B',
    'Grade 10-A', 'Grade 10-B',
];

const ROLE_TYPES = ['Class Teacher', 'Subject Teacher'];

// â”€â”€â”€ Reusable Field Label â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function FieldLabel({ label }) {
    return <Text style={styles.label}>{label}</Text>;
}

// â”€â”€â”€ Custom Text Input â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function FormInput({ icon, placeholder, value, onChangeText, keyboardType, autoCapitalize }) {
    return (
        <View style={styles.inputWrapper}>
            {icon ? <Text style={styles.inputIcon}>{icon}</Text> : null}
            <TextInput
                style={[styles.input, icon && styles.inputWithIcon]}
                placeholder={placeholder}
                placeholderTextColor="#AAAAAA"
                value={value}
                onChangeText={onChangeText}
                keyboardType={keyboardType || 'default'}
                autoCapitalize={autoCapitalize || 'sentences'}
            />
        </View>
    );
}

// â”€â”€â”€ Class Dropdown â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function ClassDropdown({ selected, onSelect }) {
    const [visible, setVisible] = useState(false);

    function openDropdown() {
        setVisible(true);
    }

    function closeDropdown() {
        setVisible(false);
    }

    function keyExtractor(item) {
        return item;
    }

    function renderClassItem({ item }) {
        return (
            <TouchableOpacity
                style={[
                    styles.dropdownItem,
                    selected === item && styles.dropdownItemActive,
                ]}
                onPress={function () {
                    onSelect(item);
                    setVisible(false);
                }}
            >
                <Text
                    style={[
                        styles.dropdownItemText,
                        selected === item && styles.dropdownItemTextActive,
                    ]}
                >
                    {item}
                </Text>
                {selected === item && (
                    <Text style={styles.dropdownCheck}>âœ“</Text>
                )}
            </TouchableOpacity>
        );
    }

    let triggerStyle = styles.dropdownPlaceholder;
    if (selected) {
        triggerStyle = styles.dropdownSelected;
    }

    return (
        <>
            <TouchableOpacity
                style={styles.dropdownTrigger}
                activeOpacity={0.8}
                onPress={openDropdown}
            >
                <Text style={triggerStyle}>
                    {selected || 'Select a class'}
                </Text>
                <Text style={styles.dropdownChevron}>âŒ„</Text>
            </TouchableOpacity>

            {/* Dropdown Modal */}
            <Modal
                visible={visible}
                transparent
                animationType="fade"
                onRequestClose={closeDropdown}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={closeDropdown}
                >
                    <View style={styles.dropdownModal}>
                        <Text style={styles.dropdownModalTitle}>Select a Class</Text>
                        <FlatList
                            data={CLASS_OPTIONS}
                            keyExtractor={keyExtractor}
                            showsVerticalScrollIndicator={false}
                            renderItem={renderClassItem}
                        />
                    </View>
                </TouchableOpacity>
            </Modal>
        </>
    );
}

// â”€â”€â”€ Role Toggle â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function RoleToggle({ selected, onSelect }) {
    function renderRoleButton(role) {
        const isActive = selected === role;
        return (
            <TouchableOpacity
                key={role}
                style={[styles.toggleBtn, isActive && styles.toggleBtnActive]}
                onPress={function () {
                    onSelect(role);
                }}
                activeOpacity={0.8}
            >
                <Text style={[styles.toggleText, isActive && styles.toggleTextActive]}>
                    {role}
                </Text>
            </TouchableOpacity>
        );
    }

    return (
        <View style={styles.toggleWrapper}>
            {ROLE_TYPES.map(renderRoleButton)}
        </View>
    );
}

// â”€â”€â”€ Avatar Picker â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function AvatarPicker({ photo, onPress }) {
    return (
        <TouchableOpacity style={styles.avatarWrapper} onPress={onPress} activeOpacity={0.8}>
            <View style={styles.avatarCircle}>
                {photo ? (
                    <Image source={{ uri: photo }} style={styles.avatarImage} />
                ) : (
                    <Text style={styles.avatarIcon}>ðŸ‘¤</Text>
                )}
                {/* Camera badge */}
                <View style={styles.cameraBadge}>
                    <Text style={styles.cameraIcon}>ðŸ“·</Text>
                </View>
            </View>
            <Text style={styles.avatarLabel}>Add Teacher Photo</Text>
        </TouchableOpacity>
    );
}

// â”€â”€â”€ Main Screen â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export default function AddNewTeacherScreen({ navigation }) {
    const [photo, setPhoto] = useState(null);
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [subject, setSubject] = useState('');
    const [roleType, setRoleType] = useState('Class Teacher');
    const [assignedClass, setAssignedClass] = useState('');
    const [loading, setLoading] = useState(false);

    function handleGoBack() {
        if (navigation) {
            navigation.goBack();
        }
    }

    function handlePhotoPress() {
        // Integrate react-native-image-picker or expo-image-picker here
        Alert.alert('Add Photo', 'Choose an option', [
            { text: 'Camera', onPress: function () { console.log('Open Camera'); } },
            { text: 'Gallery', onPress: function () { console.log('Open Gallery'); } },
            { text: 'Cancel', style: 'cancel' },
        ]);
    }

    function validateForm() {
        if (!fullName.trim()) {
            Alert.alert('Validation', 'Please enter the teacher\'s full name.');
            return false;
        }
        if (!email.trim() || !email.includes('@')) {
            Alert.alert('Validation', 'Please enter a valid email address.');
            return false;
        }
        if (!phone.trim()) {
            Alert.alert('Validation', 'Please enter a phone number.');
            return false;
        }
        if (!subject.trim()) {
            Alert.alert('Validation', 'Please enter a primary subject.');
            return false;
        }
        if (!assignedClass) {
            Alert.alert('Validation', 'Please select a class.');
            return false;
        }
        return true;
    }

    async function handleSave() {
        if (!validateForm()) {
            return;
        }
        setLoading(true);
        try {
            const teacherData = {
                photo: photo,
                fullName: fullName,
                email: email,
                phone: phone,
                subject: subject,
                roleType: roleType,
                assignedClass: assignedClass,
            };
            // TODO: Replace with your actual API call
            console.log('Saving teacher:', teacherData);
            await new Promise(function (res) {
                setTimeout(res, 1000);
            }); // simulate API
            Alert.alert('Success', 'Teacher profile saved successfully!', [
                { text: 'OK', onPress: handleGoBack },
            ]);
        } catch (error) {
            Alert.alert('Error', 'Failed to save teacher profile. Please try again.');
        } finally {
            setLoading(false);
        }
    }

    let saveButtonText = 'Save Teacher Profile';
    if (loading) {
        saveButtonText = 'Saving...';
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            {/* â”€â”€ Header â”€â”€ */}
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.backBtn}
                    onPress={handleGoBack}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Text style={styles.backArrow}>â†</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Add New Teacher</Text>
                <View style={styles.headerPlaceholder} />
            </View>

            {/* â”€â”€ Scrollable Form â”€â”€ */}
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* Avatar */}
                <AvatarPicker photo={photo} onPress={handlePhotoPress} />

                {/* Full Name */}
                <View style={styles.fieldGroup}>
                    <FieldLabel label="Full Name" />
                    <FormInput
                        placeholder="Enter teacher's full name"
                        value={fullName}
                        onChangeText={setFullName}
                    />
                </View>

                {/* Email Address */}
                <View style={styles.fieldGroup}>
                    <FieldLabel label="Email Address" />
                    <FormInput
                        icon="âœ‰"
                        placeholder="e.g. teacher@school.com"
                        value={email}
                        onChangeText={setEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                    />
                </View>

                {/* Phone Number */}
                <View style={styles.fieldGroup}>
                    <FieldLabel label="Phone Number" />
                    <FormInput
                        icon="ðŸ“ž"
                        placeholder="+1 (555) 000-0000"
                        value={phone}
                        onChangeText={setPhone}
                        keyboardType="phone-pad"
                    />
                </View>

                {/* Primary Subject */}
                <View style={styles.fieldGroup}>
                    <FieldLabel label="Primary Subject" />
                    <FormInput
                        placeholder="e.g. Mathematics"
                        value={subject}
                        onChangeText={setSubject}
                    />
                </View>

                {/* Role Type */}
                <View style={styles.fieldGroup}>
                    <FieldLabel label="Role Type" />
                    <RoleToggle selected={roleType} onSelect={setRoleType} />
                </View>

                {/* Assign Class */}
                <View style={styles.fieldGroup}>
                    <FieldLabel label="Assign Class" />
                    <ClassDropdown selected={assignedClass} onSelect={setAssignedClass} />
                </View>

                {/* Bottom spacing */}
                <View style={{ height: 24 }} />
            </ScrollView>

            {/* â”€â”€ Save Button â”€â”€ */}
            <View style={styles.footer}>
                <TouchableOpacity
                    style={[styles.saveBtn, loading && styles.saveBtnLoading]}
                    onPress={handleSave}
                    activeOpacity={0.85}
                    disabled={loading}
                >
                    <Text style={styles.saveBtnIcon}>ðŸ’¾</Text>
                    <Text style={styles.saveBtnText}>
                        {saveButtonText}
                    </Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

// â”€â”€â”€ Styles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#F4F6F9',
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
    backBtn: {
        width: 36,
    },
    backArrow: {
        fontSize: 22,
        color: '#1A1A1A',
    },
    headerTitle: {
        fontSize: 19,
        fontWeight: '700',
        color: '#1A1A1A',
        letterSpacing: 0.2,
    },
    headerPlaceholder: {
        width: 36,
    },

    // â”€â”€ Scroll
    scroll: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 18,
        paddingTop: 24,
    },

    // â”€â”€ Avatar
    avatarWrapper: {
        alignItems: 'center',
        marginBottom: 28,
    },
    avatarCircle: {
        width: 96,
        height: 96,
        borderRadius: 48,
        backgroundColor: '#EAF2FF',
        borderWidth: 2,
        borderColor: '#90CAF9',
        borderStyle: 'dashed',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
        overflow: 'visible',
    },
    avatarIcon: {
        fontSize: 42,
    },
    avatarImage: {
        width: 92,
        height: 92,
        borderRadius: 46,
    },
    cameraBadge: {
        position: 'absolute',
        bottom: 0,
        right: -4,
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#1976D2',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#FFFFFF',
    },
    cameraIcon: {
        fontSize: 14,
    },
    avatarLabel: {
        fontSize: 13,
        color: '#555555',
        fontWeight: '500',
    },

    // â”€â”€ Field Group
    fieldGroup: {
        marginBottom: 18,
    },
    label: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1A1A1A',
        marginBottom: 8,
        letterSpacing: 0.1,
    },

    // â”€â”€ Input
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F0F4F8',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E0E7EF',
        paddingHorizontal: 14,
        paddingVertical: Platform.OS === 'ios' ? 14 : 10,
    },
    inputIcon: {
        fontSize: 16,
        marginRight: 10,
        color: '#777777',
    },
    input: {
        flex: 1,
        fontSize: 14,
        color: '#1A1A1A',
        padding: 0,
    },
    inputWithIcon: {
        marginLeft: 0,
    },

    // â”€â”€ Role Toggle
    toggleWrapper: {
        flexDirection: 'row',
        backgroundColor: '#F0F4F8',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E0E7EF',
        overflow: 'hidden',
        padding: 4,
        gap: 4,
    },
    toggleBtn: {
        flex: 1,
        paddingVertical: 11,
        alignItems: 'center',
        borderRadius: 9,
    },
    toggleBtnActive: {
        backgroundColor: '#FFFFFF',
        elevation: 2,
        shadowColor: '#1976D2',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 4,
    },
    toggleText: {
        fontSize: 14,
        fontWeight: '500',
        color: '#888888',
    },
    toggleTextActive: {
        color: '#1976D2',
        fontWeight: '700',
    },

    // â”€â”€ Dropdown
    dropdownTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F0F4F8',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E0E7EF',
        paddingHorizontal: 14,
        paddingVertical: Platform.OS === 'ios' ? 15 : 13,
    },
    dropdownPlaceholder: {
        fontSize: 14,
        color: '#AAAAAA',
    },
    dropdownSelected: {
        fontSize: 14,
        color: '#1A1A1A',
        fontWeight: '600',
    },
    dropdownChevron: {
        fontSize: 18,
        color: '#777777',
    },

    // â”€â”€ Dropdown Modal
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.35)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    dropdownModal: {
        width: '100%',
        maxHeight: 380,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.18,
        shadowRadius: 16,
    },
    dropdownModalTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1A1A1A',
        marginBottom: 12,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F0F0F0',
    },
    dropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        paddingHorizontal: 8,
        borderRadius: 8,
    },
    dropdownItemActive: {
        backgroundColor: '#EAF2FF',
    },
    dropdownItemText: {
        fontSize: 14,
        color: '#444444',
    },
    dropdownItemTextActive: {
        color: '#1976D2',
        fontWeight: '700',
    },
    dropdownCheck: {
        fontSize: 14,
        color: '#1976D2',
        fontWeight: '700',
    },

    // â”€â”€ Footer Save Button
    footer: {
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 18,
        paddingTop: 14,
        paddingBottom: Platform.OS === 'ios' ? 28 : 16,
        borderTopWidth: 1,
        borderTopColor: '#EEEEEE',
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.07,
        shadowRadius: 6,
    },
    saveBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#1976D2',
        borderRadius: 14,
        paddingVertical: 16,
        gap: 8,
        elevation: 3,
        shadowColor: '#1976D2',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
    saveBtnLoading: {
        opacity: 0.7,
    },
    saveBtnIcon: {
        fontSize: 18,
    },
    saveBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
        letterSpacing: 0.3,
    },
});
