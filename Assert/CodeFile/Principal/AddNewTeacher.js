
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
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { getAllClasses, addTeacher } from '../../services/api';

export default function AddNewTeacherScreen(props) {
    const navigation = props.navigation ?? useNavigation();

    const [tname, setTname] = useState('');
    const [email, setEmail] = useState('');
    const [phoneno, setPhoneno] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    // Class dropdown states
    const [classes, setClasses] = useState([]);
    const [selectedClass, setSelectedClass] = useState(null);
    const [showClassList, setShowClassList] = useState(false);
    const [loadingClasses, setLoadingClasses] = useState(true);

    useEffect(() => {
        loadClasses();
    }, []);

    // Load and sort classes
    const loadClasses = async () => {
        setLoadingClasses(true);

        try {
            const response = await getAllClasses();

            const list = response.data
                .map((c) => ({
                    id: Number(c.cid),
                    name: c.cname,
                    section: c.section,
                }))
                .sort((a, b) => {
                    const gradeA = parseInt(
                        a.name.match(/\d+/)?.[0] || 0
                    );

                    const gradeB = parseInt(
                        b.name.match(/\d+/)?.[0] || 0
                    );

                    if (gradeA !== gradeB) {
                        return gradeA - gradeB;
                    }

                    return String(a.section).localeCompare(
                        String(b.section)
                    );
                });

            setClasses(list);

        } catch (error) {
            Alert.alert(
                'Error',
                'Could not load classes: ' + error.message
            );
        } finally {
            setLoadingClasses(false);
        }
    };

    // Email validation
    const isValidEmail = (value) => {
        const text = value.trim();

        if (!text.includes('@')) return false;

        const afterAt = text.split('@')[1];

        if (!afterAt.includes('.')) return false;

        return true;
    };

    // Form validation
    const validateForm = () => {
        if (tname.trim() === '') {
            Alert.alert('Error', "Please enter the teacher's name.");
            return false;
        }

        if (!isValidEmail(email)) {
            Alert.alert('Error', 'Please enter a valid email address.');
            return false;
        }

        if (password.length < 6) {
            Alert.alert(
                'Error',
                'Password must be at least 6 characters.'
            );
            return false;
        }

        return true;
    };

    const handleGoBack = () => {
        if (navigation?.canGoBack?.()) {
            navigation.goBack();
        }
    };

    // Save teacher
    const handleSave = async () => {
        if (!validateForm()) return;

        setLoading(true);

        try {
            await addTeacher({
                tname: tname.trim(),
                email: email.trim().toLowerCase(),
                phoneno: phoneno.trim() === ''
                    ? null
                    : phoneno.trim(),
                password: password,
                cid: selectedClass ? selectedClass.id : null,
            });

            Alert.alert(
                'Success',
                'Teacher saved successfully!',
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
                    : serverData?.message || error.message;

            Alert.alert(
                'Error',
                message || 'Could not save teacher.'
            );

        } finally {
            setLoading(false);
        }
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
                    Add New Teacher
                </Text>

                <View style={{ width: 24 }} />
            </View>

            {/* Form */}
            <ScrollView
                contentContainerStyle={styles.form}
                keyboardShouldPersistTaps="handled"
            >
                <Text style={styles.sectionTitle}>
                    Teacher Information
                </Text>

                <Text style={styles.label}>Full Name</Text>

                <TextInput
                    style={styles.input}
                    placeholder="Enter teacher's full name"
                    value={tname}
                    onChangeText={setTname}
                />

                <Text style={styles.label}>Email</Text>

                <TextInput
                    style={styles.input}
                    placeholder="e.g. teacher@school.com"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                />

                <Text style={styles.label}>
                    Phone Number (optional)
                </Text>

                <TextInput
                    style={styles.input}
                    placeholder="+1 (555) 000-0000"
                    value={phoneno}
                    onChangeText={setPhoneno}
                    keyboardType="phone-pad"
                />

                <Text style={styles.label}>Password</Text>

                <TextInput
                    style={styles.input}
                    placeholder="Enter password"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    autoCapitalize="none"
                />

                {/* Assign Class Dropdown */}
                <Text style={styles.label}>
                    Assign Class (optional)
                </Text>

                <TouchableOpacity
                    style={styles.dropdown}
                    onPress={() => setShowClassList(true)}
                    disabled={loadingClasses}
                >
                    <Text
                        style={
                            selectedClass
                                ? styles.dropdownText
                                : styles.dropdownPlaceholder
                        }
                    >
                        {loadingClasses
                            ? 'Loading classes...'
                            : selectedClass
                                ? `${selectedClass.name} (${selectedClass.section})`
                                : 'Select a class'}
                    </Text>

                    <Text style={styles.dropdownArrow}>
                        ▼
                    </Text>
                </TouchableOpacity>

            </ScrollView>

            {/* Class List Modal */}
            <Modal
                visible={showClassList}
                transparent
                animationType="fade"
                onRequestClose={() => setShowClassList(false)}
            >
                <TouchableOpacity
                    style={styles.modalBackground}
                    activeOpacity={1}
                    onPress={() => setShowClassList(false)}
                >
                    <View
                        style={styles.modalBox}
                        onStartShouldSetResponder={() => true}
                    >
                        <Text style={styles.modalTitle}>
                            Select a Class
                        </Text>

                        <FlatList
                            data={classes}
                            keyExtractor={(item) => String(item.id)}
                            ListEmptyComponent={
                                <Text style={styles.emptyText}>
                                    No classes found.
                                </Text>
                            }
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={[
                                        styles.classItem,
                                        selectedClass?.id === item.id &&
                                            styles.classItemSelected,
                                    ]}
                                    onPress={() => {
                                        setSelectedClass(item);
                                        setShowClassList(false);
                                    }}
                                >
                                    <Text style={styles.classItemText}>
                                        {item.name} ({item.section})
                                    </Text>
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* Save Button */}
            <View style={styles.footer}>
                <TouchableOpacity
                    style={[
                        styles.saveBtn,
                        loading && { opacity: 0.6 },
                    ]}
                    onPress={handleSave}
                    disabled={loading}
                >
                    <Text style={styles.saveBtnText}>
                        {loading
                            ? 'Saving...'
                            : 'Save Teacher Profile'}
                    </Text>
                </TouchableOpacity>
            </View>

        </SafeAreaView>
    );
}

// Styles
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
    },

    backArrow: {
        fontSize: 24,
    },

    headerTitle: {
        fontSize: 19,
        fontWeight: 'bold',
    },

    form: {
        padding: 18,
    },

    sectionTitle: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#1976D2',
        marginTop: 8,
        marginBottom: 12,
    },

    label: {
        fontSize: 14,
        fontWeight: 'bold',
        marginBottom: 6,
    },

    input: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DDDDDD',
        borderRadius: 10,
        padding: 12,
        fontSize: 14,
        marginBottom: 16,
    },

    dropdown: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DDDDDD',
        borderRadius: 10,
        padding: 12,
        marginBottom: 16,
    },

    dropdownText: {
        fontSize: 14,
        color: '#000000',
    },

    dropdownPlaceholder: {
        fontSize: 14,
        color: '#999999',
    },

    dropdownArrow: {
        fontSize: 12,
        color: '#777777',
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
        maxHeight: 400,
    },

    modalTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 10,
    },

    classItem: {
        padding: 12,
        borderRadius: 8,
    },

    classItemSelected: {
        backgroundColor: '#E3F0FF',
    },

    classItemText: {
        fontSize: 14,
        color: '#000000',
    },

    emptyText: {
        textAlign: 'center',
        color: '#999999',
        padding: 12,
    },

    footer: {
        backgroundColor: '#FFFFFF',
        padding: 16,
    },

    saveBtn: {
        backgroundColor: '#1976D2',
        borderRadius: 12,
        padding: 15,
        alignItems: 'center',
    },

    saveBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: 'bold',
    },
});
