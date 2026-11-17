import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    StyleSheet,
    Alert,
    Modal,
    FlatList,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { addtutor, getAllClasses } from '../../services/api';

export default function AddNewTutorScreen(props) {
    const navigation = props.navigation ?? useNavigation();

    // Tutor information
    const [tname, setTname] = useState('');
    const [email, setEmail] = useState('');
    const [phoneno, setPhoneno] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    // Class information
    const [classes, setClasses] = useState([]);

    // Store ONLY selected class IDs
    const [selectedClassIds, setSelectedClassIds] = useState([]);

    const [showClassList, setShowClassList] = useState(false);
    const [loadingClasses, setLoadingClasses] = useState(true);

    useEffect(() => {
        loadClasses();
    }, []);

    // Load classes from API
    const loadClasses = async () => {
        setLoadingClasses(true);

        try {
            const response = await getAllClasses();

            const data = Array.isArray(response.data)
                ? response.data
                : [];

            const list = data
                .map((item) => ({
                    id: item.id ?? item.classId ?? item.cid,
                    name: item.name ?? item.className ?? item.cname,
                }))
                .filter(
                    (item) =>
                        item.id != null && item.name != null
                );

            setClasses(list);
        } catch (error) {
            Alert.alert(
                'Error',
                error.response?.data?.message ||
                    'Could not load classes. Please try again.'
            );
        } finally {
            setLoadingClasses(false);
        }
    };

    // Select or deselect a class ID
    const toggleClassSelection = (classId) => {
        setSelectedClassIds((previous) => {
            const alreadySelected = previous.some(
                (id) => String(id) === String(classId)
            );

            if (alreadySelected) {
                return previous.filter(
                    (id) => String(id) !== String(classId)
                );
            }

            return [...previous, classId];
        });
    };

    // Display names for the selected IDs
    const getSelectedClassNames = () => {
        return classes
            .filter((item) =>
                selectedClassIds.some(
                    (id) => String(id) === String(item.id)
                )
            )
            .map((item) => item.name)
            .join(', ');
    };

    // Email validation
    const isValidEmail = (value) => {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
    };

    // Validate form
    const validateForm = () => {
        if (!tname.trim()) {
            Alert.alert(
                'Validation Error',
                "Please enter the tutor's name."
            );
            return false;
        }

        if (!isValidEmail(email)) {
            Alert.alert(
                'Validation Error',
                'Please enter a valid email address.'
            );
            return false;
        }

        if (password.length < 6) {
            Alert.alert(
                'Validation Error',
                'Password must be at least 6 characters.'
            );
            return false;
        }

        if (selectedClassIds.length === 0) {
            Alert.alert(
                'Validation Error',
                'Please select at least one class.'
            );
            return false;
        }

        return true;
    };

    // Go back
    const handleGoBack = () => {
        if (navigation.canGoBack()) {
            navigation.goBack();
        }
    };

    // Save tutor
    const handleSave = async () => {
        if (loading || !validateForm()) {
            return;
        }

        setLoading(true);

        try {
            const payload = {
    name: tname.trim(),
    phoneNumber: phoneno.trim(),            // "" when empty, never null
    email: email.trim().toLowerCase(),
    password: password,
    cid: selectedClassIds.map(Number),      // int[] of class ids
};

console.log('Tutor payload:', payload);

await addtutor(payload);

            Alert.alert(
                'Success',
                'Tutor saved successfully!',
                [
                    {
                        text: 'OK',
                        onPress: handleGoBack,
                    },
                ]
            );
        } catch (error) {
            const serverData = error.response?.data;

            const message =
                typeof serverData === 'string'
                    ? serverData
                    : serverData?.message ||
                      error.message ||
                      'Could not save tutor. Please try again.';

            Alert.alert('Error', message);
        } finally {
            setLoading(false);
        }
    };

    // Render each class
    const renderClass = ({ item }) => {
        const isSelected = selectedClassIds.some(
            (id) => String(id) === String(item.id)
        );

        return (
            <TouchableOpacity
                style={[
                    styles.classItem,
                    isSelected && styles.classItemSelected,
                ]}
                onPress={() => toggleClassSelection(item.id)}
                activeOpacity={0.7}
            >
                <Text style={styles.classItemText}>
                    {item.name}
                </Text>

                <Text style={styles.checkboxText}>
                    {isSelected ? '☑' : '☐'}
                </Text>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView
            style={styles.container}
            edges={['top', 'bottom']}
        >
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity
                    onPress={handleGoBack}
                    hitSlop={{
                        top: 10,
                        bottom: 10,
                        left: 10,
                        right: 10,
                    }}
                >
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>

                <Text style={styles.headerTitle}>
                    Add New Tutor
                </Text>

                <View style={{ width: 24 }} />
            </View>

            {/* Form */}
            <ScrollView
                contentContainerStyle={styles.form}
                keyboardShouldPersistTaps="handled"
            >
                <Text style={styles.sectionTitle}>
                    Tutor Information
                </Text>

                {/* Full name */}
                <Text style={styles.label}>Full Name</Text>
                <TextInput
                    style={styles.input}
                    placeholder="Enter tutor's full name"
                    value={tname}
                    onChangeText={setTname}
                    autoCapitalize="words"
                />

                {/* Phone number */}
                <Text style={styles.label}>
                    Phone Number (optional)
                </Text>
                <TextInput
                    style={styles.input}
                    placeholder="Enter phone number"
                    value={phoneno}
                    onChangeText={setPhoneno}
                    keyboardType="phone-pad"
                    maxLength={11}
                />

                {/* Email */}
                <Text style={styles.label}>Email</Text>
                <TextInput
                    style={styles.input}
                    placeholder="teacher@school.com"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                />

                {/* Password */}
                <Text style={styles.label}>Password</Text>
                <TextInput
                    style={styles.input}
                    placeholder="Enter password (minimum 6 characters)"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    autoCapitalize="none"
                />

                {/* Multiple class dropdown */}
                <Text style={styles.label}>Select Classes</Text>

                <TouchableOpacity
                    style={styles.dropdown}
                    onPress={() => setShowClassList(true)}
                    activeOpacity={0.7}
                >
                    <Text
                        style={
                            selectedClassIds.length > 0
                                ? styles.dropdownText
                                : styles.dropdownPlaceholder
                        }
                    >
                        {selectedClassIds.length > 0
                            ? getSelectedClassNames()
                            : 'Select one or more classes'}
                    </Text>

                    <Text style={styles.dropdownArrow}>
                        ▼
                    </Text>
                </TouchableOpacity>

                {/* Selected class count and clear button */}
                {selectedClassIds.length > 0 && (
                    <View style={styles.selectionActions}>
                        <Text style={styles.selectedCount}>
                            {selectedClassIds.length} class(es) selected
                        </Text>

                        <TouchableOpacity
                            onPress={() => setSelectedClassIds([])}
                        >
                            <Text style={styles.clearClassText}>
                                Clear all
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* Optional preview of selected IDs */}
                {selectedClassIds.length > 0 && (
                    <Text style={styles.selectedIdsText}>
                        Selected IDs: {selectedClassIds.join(', ')}
                    </Text>
                )}

                {/* Save button */}
                <TouchableOpacity
                    style={[
                        styles.saveBtn,
                        loading && styles.disabledButton,
                    ]}
                    onPress={handleSave}
                    disabled={loading}
                    activeOpacity={0.8}
                >
                    {loading ? (
                        <ActivityIndicator color="#FFFFFF" />
                    ) : (
                        <Text style={styles.saveBtnText}>
                            Save Tutor
                        </Text>
                    )}
                </TouchableOpacity>
            </ScrollView>

            {/* Multiple class selection modal */}
            <Modal
                visible={showClassList}
                transparent
                animationType="fade"
                onRequestClose={() => setShowClassList(false)}
            >
                <View style={styles.modalBackground}>
                    <View style={styles.modalBox}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>
                                Select Classes
                            </Text>

                            <TouchableOpacity
                                onPress={() => setShowClassList(false)}
                                hitSlop={{
                                    top: 10,
                                    bottom: 10,
                                    left: 10,
                                    right: 10,
                                }}
                            >
                                <Text style={styles.closeButton}>
                                    ✕
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.modalSubtitle}>
                            Tap a class to select or deselect it.
                        </Text>

                        {loadingClasses ? (
                            <ActivityIndicator
                                size="large"
                                color="#1976D2"
                                style={styles.loader}
                            />
                        ) : classes.length === 0 ? (
                            <Text style={styles.emptyText}>
                                No classes found.
                            </Text>
                        ) : (
                            <FlatList
                                data={classes}
                                keyExtractor={(item) =>
                                    String(item.id)
                                }
                                renderItem={renderClass}
                                keyboardShouldPersistTaps="handled"
                                showsVerticalScrollIndicator
                            />
                        )}

                        <TouchableOpacity
                            style={styles.doneButton}
                            onPress={() => setShowClassList(false)}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.doneButtonText}>
                                Done ({selectedClassIds.length} selected)
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F4F6F9',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FFFFFF',
        padding: 16,
        elevation: 2,
    },
    backArrow: {
        fontSize: 26,
        color: '#1976D2',
    },
    headerTitle: {
        fontSize: 19,
        fontWeight: 'bold',
        color: '#222222',
    },
    form: {
        padding: 18,
        paddingBottom: 30,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: 'bold',
        color: '#1976D2',
        marginTop: 8,
        marginBottom: 18,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#333333',
        marginBottom: 7,
    },
    input: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DDDDDD',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 12,
        fontSize: 14,
        marginBottom: 17,
        color: '#222222',
    },
    dropdown: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DDDDDD',
        borderRadius: 10,
        padding: 14,
        marginBottom: 10,
    },
    dropdownText: {
        flex: 1,
        fontSize: 14,
        color: '#222222',
        marginRight: 10,
    },
    dropdownPlaceholder: {
        flex: 1,
        fontSize: 14,
        color: '#999999',
        marginRight: 10,
    },
    dropdownArrow: {
        fontSize: 12,
        color: '#777777',
    },
    selectionActions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    selectedCount: {
        fontSize: 12,
        color: '#1976D2',
    },
    clearClassText: {
        color: '#D32F2F',
        fontSize: 13,
        fontWeight: '500',
    },
    selectedIdsText: {
        color: '#666666',
        fontSize: 12,
        marginBottom: 15,
    },
    modalBackground: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'center',
        padding: 24,
    },
    modalBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 16,
        maxHeight: '80%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    modalTitle: {
        fontSize: 17,
        fontWeight: 'bold',
        color: '#222222',
    },
    modalSubtitle: {
        fontSize: 13,
        color: '#777777',
        marginBottom: 12,
    },
    closeButton: {
        fontSize: 20,
        color: '#777777',
        paddingHorizontal: 5,
    },
    classItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 13,
        borderRadius: 8,
        marginBottom: 4,
        borderWidth: 1,
        borderColor: '#EEEEEE',
    },
    classItemSelected: {
        backgroundColor: '#E3F0FF',
        borderColor: '#1976D2',
    },
    classItemText: {
        flex: 1,
        fontSize: 14,
        color: '#222222',
    },
    checkboxText: {
        fontSize: 22,
        color: '#1976D2',
        marginLeft: 12,
    },
    emptyText: {
        textAlign: 'center',
        color: '#999999',
        padding: 18,
    },
    loader: {
        padding: 24,
    },
    doneButton: {
        backgroundColor: '#1976D2',
        borderRadius: 10,
        padding: 13,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 14,
    },
    doneButtonText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: 'bold',
    },
    saveBtn: {
        backgroundColor: '#1976D2',
        borderRadius: 12,
        padding: 15,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 10,
        minHeight: 50,
    },
    disabledButton: {
        opacity: 0.7,
    },
    saveBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: 'bold',
    },
});