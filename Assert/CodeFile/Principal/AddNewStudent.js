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

    // Change the path to where your axios file is (the one with `API = axios.create(...)`)
    import { getAllClasses, addStudent } from '../../services/api';
import PrincipalDashboardScreen from './DashBoard';

    export default function AddNewStudentScreen({ navigation }) {
        // One state for each input box
        const [studentName, setStudentName] = useState('');
        const [studentPassword, setStudentPassword] = useState('');
        const [cnic, setCnic] = useState('');
        const [loading, setLoading] = useState(false);

        // Class dropdown states
        const [classes, setClasses] = useState([]);           // list from database
        const [selectedClass, setSelectedClass] = useState(null); // { id, name }
        const [showClassList, setShowClassList] = useState(false); // open/close list
        const [loadingClasses, setLoadingClasses] = useState(true);

        // Load all classes from the database when the screen opens
        useEffect(() => {
            loadClasses();
        }, []);

        const loadClasses = async () => {
            setLoadingClasses(true);
            try {
                const response = await getAllClasses();

                // Convert each class to { id, name } (works with common backend field names)
                const list = response.data.map((c) => ({
                    id: c.id ?? c.classId ?? c.cid,
                    name: c.name ?? c.className ?? c.cname,
                }));
                setClasses(list);
            } catch (error) {
                Alert.alert('Error', 'Could not load classes. ' + error.message);
            }
            setLoadingClasses(false);
        };

        // Check all fields. Returns true if everything is fine.
        const validateForm = () => {
            if (studentName.trim() === '') {
                Alert.alert('Error', "Please enter the student's name.");
                return false;
            }
            if (studentPassword.length < 6) {
                Alert.alert('Error', 'Student password must be at least 6 characters.');
                return false;
            }
            if (cnic.length !== 13) {
                Alert.alert('Error', 'CNIC must be 13 digits.');
                return false;
            }
            if (selectedClass === null) {
                Alert.alert('Error', 'Please select a class.');
                return false;
            }
            return true;
        };

        // Runs when the Save button is pressed
        const handleSave = async () => {
            if (!validateForm()) return;

            setLoading(true);
            try {
                await addStudent({
                    sname: studentName.trim(),
    password: studentPassword,
    pid: cnic,                 // CNIC is stored in the pid column
    cid: selectedClass.id,// primary key of the selected class
                });

                Alert.alert('Success', 'Student saved successfully!', [
                    { text: 'OK', onPress: () => navigation?.goBack() },
                ]);
            } catch (error) {
                const serverData = error.response?.data;
                const message = typeof serverData === 'string' ? serverData : serverData?.message;
                Alert.alert('Error', message || error.message || 'Could not save student.');
            }
            setLoading(false);
        };

        return (
            <View style={styles.container}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation?.goBack(PrincipalDashboardScreen)}>
                        <Text style={styles.backArrow}>←</Text>
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Add New Student</Text>
                    <View style={{ width: 24 }} />
                </View>

                {/* Form */}
                <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
                    <Text style={styles.sectionTitle}>Student Information</Text>

                    <Text style={styles.label}>Student Name</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter student's name"
                        value={studentName}
                        onChangeText={setStudentName}
                    />

                    <Text style={styles.label}>Student Password</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Enter student password"
                        value={studentPassword}
                        onChangeText={setStudentPassword}
                        secureTextEntry
                        autoCapitalize="none"
                    />

                    <Text style={styles.label}>CNIC</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="13 digits, without dashes"
                        value={cnic}
                        onChangeText={setCnic}
                        keyboardType="number-pad"
                        maxLength={13}
                    />

                    <Text style={styles.label}>Class</Text>
                    <TouchableOpacity
                        style={styles.dropdown}
                        onPress={() => setShowClassList(true)}
                        disabled={loadingClasses}
                    >
                        <Text style={selectedClass ? styles.dropdownText : styles.dropdownPlaceholder}>
                            {loadingClasses
                                ? 'Loading classes...'
                                : selectedClass
                                ? selectedClass.name
                                : 'Select a class'}
                        </Text>
                        <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>
                </ScrollView>

                {/* Class list popup */}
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
                        <View style={styles.modalBox}>
                            <Text style={styles.modalTitle}>Select a Class</Text>
                            <FlatList
                                data={classes}
                                keyExtractor={(item) => String(item.id)}
                                ListEmptyComponent={
                                    <Text style={styles.emptyText}>No classes found.</Text>
                                }
                                renderItem={({ item }) => (
                                    <TouchableOpacity
                                        style={[
                                            styles.classItem,
                                            selectedClass?.id === item.id && styles.classItemSelected,
                                        ]}
                                        onPress={() => {
                                            setSelectedClass(item);
                                            setShowClassList(false);
                                        }}
                                    >
                                        <Text style={styles.classItemText}>{item.name}</Text>
                                    </TouchableOpacity>
                                )}
                            />
                        </View>
                    </TouchableOpacity>
                </Modal>

                {/* Save button */}
                <View style={styles.footer}>
                    <TouchableOpacity
                        style={[styles.saveBtn, loading && { opacity: 0.6 }]}
                        onPress={handleSave}
                        disabled={loading}
                    >
                        <Text style={styles.saveBtnText}>
                            {loading ? 'Saving...' : 'Save Student'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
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
            paddingTop: 40,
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