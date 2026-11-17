import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    StyleSheet,
    Alert,
} from 'react-native';

import { addParent } from '../../services/api';

export default function ParentRegisterScreen({ navigation }) {
    const [pid, setPid] = useState('');
    const [pname, setPname] = useState('');
    const [email, setEmail] = useState('');
    const [phoneno, setPhoneno] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const validateForm = () => {
        if (pid.trim() === '') {
            Alert.alert('Error', 'Please enter Parent ID.');
            return false;
        }

        if (!/^\d+$/.test(pid.trim())) {
            Alert.alert('Error', 'Parent ID must contain numbers only.');
            return false;
        }

        if (pname.trim() === '') {
            Alert.alert('Error', 'Please enter your name.');
            return false;
        }

        if (email.trim() === '') {
            Alert.alert('Error', 'Please enter your email.');
            return false;
        }

        if (phoneno.trim() === '') {
            Alert.alert('Error', 'Please enter your phone number.');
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

    const handleRegister = async () => {
        if (!validateForm()) return;

        setLoading(true);

        try {
            // Match ParentDto exactly
            const parentData = {
                pid: pid.trim(),
                pname: pname.trim(),
                email: email.trim(),
                phoneno: phoneno.trim(),
                password: password,
            };

            console.log('SENDING PARENT:', parentData);

            await addParent(parentData);

            Alert.alert(
                'Success',
                'Parent registered successfully!',
                [
                    {
                        text: 'OK',
                        onPress: () => navigation?.goBack(),
                    },
                ]
            );

            setPid('');
            setPname('');
            setEmail('');
            setPhoneno('');
            setPassword('');

        } catch (error) {
            console.log('PARENT REGISTER ERROR:', error);
            console.log(
                'SERVER RESPONSE:',
                error.response?.data
            );

            const serverData = error.response?.data;

            let message = 'Could not register parent.';

            if (typeof serverData === 'string') {
                message = serverData;
            } else if (serverData?.message) {
                message = serverData.message;
            } else if (serverData?.errors) {
                message = Object.values(serverData.errors)
                    .flat()
                    .join('\n');
            } else if (error.message) {
                message = error.message;
            }

            Alert.alert('Registration Error', message);

        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={styles.container}>

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity
                    onPress={() => navigation?.goBack()}
                >
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>

                <Text style={styles.headerTitle}>
                    Parent Register
                </Text>

                <View style={{ width: 24 }} />
            </View>

            {/* Form */}
            <ScrollView
                contentContainerStyle={styles.form}
                keyboardShouldPersistTaps="handled"
            >
                <Text style={styles.sectionTitle}>
                    Parent Information
                </Text>

                {/* PID */}
                <Text style={styles.label}>
                    Parent ID
                </Text>

                <TextInput
                    style={styles.input}
                    placeholder="Enter Parent ID"
                    value={pid}
                    onChangeText={setPid}
                    keyboardType="number-pad"
                    autoCapitalize="none"
                />

                {/* Name */}
                <Text style={styles.label}>
                    Name
                </Text>

                <TextInput
                    style={styles.input}
                    placeholder="Enter your name"
                    value={pname}
                    onChangeText={setPname}
                    autoCapitalize="words"
                />

                {/* Email */}
                <Text style={styles.label}>
                    Email
                </Text>

                <TextInput
                    style={styles.input}
                    placeholder="Enter your email"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                />

                {/* Phone */}
                <Text style={styles.label}>
                    Phone Number
                </Text>

                <TextInput
                    style={styles.input}
                    placeholder="Enter phone number"
                    value={phoneno}
                    onChangeText={setPhoneno}
                    keyboardType="phone-pad"
                />

                {/* Password */}
                <Text style={styles.label}>
                    Password
                </Text>

                <TextInput
                    style={styles.input}
                    placeholder="Enter password"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                />
            </ScrollView>

            {/* Register Button */}
            <View style={styles.footer}>
                <TouchableOpacity
                    style={[
                        styles.registerBtn,
                        loading && { opacity: 0.6 },
                    ]}
                    onPress={handleRegister}
                    disabled={loading}
                >
                    <Text style={styles.registerBtnText}>
                        {loading
                            ? 'Registering...'
                            : 'Register'}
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
        paddingBottom: 30,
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

    footer: {
        backgroundColor: '#FFFFFF',
        padding: 16,
    },

    registerBtn: {
        backgroundColor: '#1976D2',
        borderRadius: 12,
        padding: 15,
        alignItems: 'center',
    },

    registerBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: 'bold',
    },
});
