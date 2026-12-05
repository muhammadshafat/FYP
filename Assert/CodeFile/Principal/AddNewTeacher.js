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

// ─── Validation helpers ─────────────────────────────────────────────────

// Set to false if you need to accept single-word names (mononyms).
const REQUIRE_FIRST_AND_LAST = true;

// Column limits from the database: email varchar(100), phoneno varchar(15).
// "+" counts as one character, so a stored phone has at most 14 digits.
const MAX_EMAIL_LENGTH = 100;
const MAX_PHONE_DIGITS = 14;

/* Trims and collapses repeated whitespace: "  Ali   Ahmed " -> "Ali Ahmed". */
const normalizeName = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');

/*
 * Full name rules (script-independent, so Arabic, Urdu, Chinese, Cyrillic,
 * accented Latin etc. all work):
 *  - 2 to 100 characters after normalising spaces
 *  - letters from any script, plus space, hyphen, apostrophe (' or ’) and period
 *  - no digits and no symbols such as @ # $ % & * ( ) _ + = / \ , ; : ! ? < > [ ] { } | ~ `
 *  - no token starting with punctuation, and no doubled punctuation
 *  - at least two name parts (first + last) when REQUIRE_FIRST_AND_LAST is true
 * Returns an error string, or '' when valid.
 */
const getNameError = (value) => {
    const name = normalizeName(value);

    if (name === '') return "Please enter the teacher's full name.";
    if (name.length < 2) return 'Name is too short.';
    if (name.length > 100) return 'Name must be 100 characters or fewer.';

    if (/\d/.test(name)) return 'Name cannot contain numbers.';
    if (/[_!@#$%^&*()+=\[\]{}<>?\/\\|~`:;,"]/.test(name)) {
        return "Name can only contain letters, spaces, hyphens (-), apostrophes (') and periods (.).";
    }

    // Tokens must not start with punctuation, and punctuation must not repeat.
    if (/(^|\s)[-'’.]/.test(name)) return 'Each part of the name must start with a letter.';
    if (/[-'’]{2,}|\.{2,}|[-'’][ .]|[ ][-'’]/.test(name)) {
        return 'Name has misplaced punctuation.';
    }
    if (/[-'’]$/.test(name)) return 'Name cannot end with a hyphen or apostrophe.';

    if (REQUIRE_FIRST_AND_LAST && name.split(' ').length < 2) {
        return 'Please enter both first and last name.';
    }

    return '';
};

/*
 * Converts what the user typed into E.164 (+<country code><number>).
 * Strips spaces, dashes, dots and parentheses, and turns a leading 00 into +.
 * Returns '' for an empty value.
 */
const normalizePhone = (value) => {
    let text = String(value ?? '').trim();
    if (text === '') return '';
    text = text.replace(/[\s\-().]/g, '');
    if (text.startsWith('00')) text = '+' + text.slice(2);
    return text;
};

/*
 * Phone rules (ITU-T E.164), optional field:
 *  - must include the country code, starting with +   e.g. +923001234567
 *  - only digits after the +, first digit 1-9 (country codes never start with 0)
 *  - 8 to 14 digits in total (the database column holds 15 characters including the +)
 * Returns an error string, or '' when valid or empty.
 */
const getPhoneError = (value) => {
    const phone = normalizePhone(value);
    if (phone === '') return '';

    if (!phone.startsWith('+')) {
        return 'Include the country code, e.g. +92 300 1234567.';
    }
    if (!/^\+\d+$/.test(phone)) {
        return 'Phone number can only contain digits after the + sign.';
    }
    if (!/^\+[1-9]/.test(phone)) {
        return 'Country code cannot start with 0.';
    }
    const digits = phone.length - 1;
    if (digits < 8) return 'Phone number is too short.';
    if (digits > MAX_PHONE_DIGITS) {
        return `Phone number is too long (maximum ${MAX_PHONE_DIGITS} digits).`;
    }

    return '';
};

/* Email: local@domain.tld, no spaces, max 100 chars (database limit). */
const getEmailError = (value) => {
    const text = String(value ?? '').trim();
    if (text === '') return 'Please enter an email address.';
    if (text.length > MAX_EMAIL_LENGTH) {
        return `Email is too long (maximum ${MAX_EMAIL_LENGTH} characters).`;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) {
        return 'Please enter a valid email address.';
    }
    return '';
};

const getPasswordError = (value) => {
    if (String(value ?? '').length < 6) return 'Password must be at least 6 characters.';
    return '';
};

/*
 * Turns a failed save into a message an end user can understand.
 * Handles duplicate email / phone (MySQL unique keys), bad input, offline and
 * server errors, and never shows raw database or stack-trace text.
 * Returns { field, message }, where field is 'email', 'phoneno' or null.
 */
const getSaveErrorInfo = (error) => {
    // No response at all: network down, server unreachable, timeout
    if (!error?.response) {
        return {
            field: null,
            message: 'Could not reach the server. Please check your internet connection and try again.',
        };
    }

    const status = error.response.status;
    const data = error.response.data;

    // Collect every piece of text the server may have sent back
    const raw = [
        typeof data === 'string' ? data : '',
        data?.message,
        data?.Message,
        data?.error,
        data?.detail,
        data?.title,
        data?.innerException,
        data?.exception,
        data?.errors ? JSON.stringify(data.errors) : '',
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

    const looksDuplicate =
        status === 409 ||
        raw.includes('duplicate') ||
        raw.includes('already exist') ||
        raw.includes('already registered') ||
        raw.includes('already in use') ||
        raw.includes('unique') ||
        raw.includes('1062');

    if (looksDuplicate) {
        const mentionsEmail = raw.includes('email');
        const mentionsPhone = raw.includes('phoneno') || raw.includes('phone');

        if (mentionsEmail && !mentionsPhone) {
            return {
                field: 'email',
                message: 'This email address is already registered to another teacher. Please use a different email.',
            };
        }
        if (mentionsPhone && !mentionsEmail) {
            return {
                field: 'phoneno',
                message: 'This phone number is already registered to another teacher. Please use a different number.',
            };
        }
        return {
            field: null,
            message: 'A teacher with this email address or phone number already exists. Please check both and try again.',
        };
    }

    if (status === 400 || status === 422) {
        // A short plain-text reply from the API is usually a readable validation message
        if (typeof data === 'string' && data.length > 0 && data.length < 150) {
            return { field: null, message: data };
        }
        return { field: null, message: 'Some of the details are not valid. Please check the form and try again.' };
    }

    if (status === 401 || status === 403) {
        return { field: null, message: 'You do not have permission to add teachers.' };
    }

    return {
        field: null,
        message: 'Something went wrong while saving. Please try again in a moment.',
    };
};

// ─── Screen ─────────────────────────────────────────────────────────────

export default function AddNewTeacherScreen(props) {
    const navigation = props.navigation ?? useNavigation();

    const [tname, setTname] = useState('');
    const [email, setEmail] = useState('');
    const [phoneno, setPhoneno] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    // Inline errors, shown after a field loses focus or after a failed save
    const [errors, setErrors] = useState({ tname: '', email: '', phoneno: '', password: '' });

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
                    const gradeA = parseInt(a.name.match(/\d+/)?.[0] || 0);
                    const gradeB = parseInt(b.name.match(/\d+/)?.[0] || 0);

                    if (gradeA !== gradeB) {
                        return gradeA - gradeB;
                    }

                    return String(a.section).localeCompare(String(b.section));
                });

            setClasses(list);
        } catch (error) {
            Alert.alert('Error', 'Could not load classes: ' + error.message);
        } finally {
            setLoadingClasses(false);
        }
    };

    const setFieldError = (field, message) =>
        setErrors((prev) => ({ ...prev, [field]: message }));

    // Clear a field's error as soon as the user edits it again
    const handleChange = (field, setter) => (text) => {
        setter(text);
        if (errors[field]) setFieldError(field, '');
    };

    // Validate every field, show all errors, return true when the form is valid
    const validateForm = () => {
        const next = {
            tname: getNameError(tname),
            email: getEmailError(email),
            phoneno: getPhoneError(phoneno),
            password: getPasswordError(password),
        };
        setErrors(next);

        const firstError = Object.values(next).find(Boolean);
        if (firstError) {
            Alert.alert('Please check the form', firstError);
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
            const phone = normalizePhone(phoneno);

            await addTeacher({
                tname: normalizeName(tname),
                email: email.trim().toLowerCase(),
                phoneno: phone === '' ? null : phone, // sent in E.164, e.g. +923001234567
                password: password,
                cid: selectedClass ? selectedClass.id : null,
            });

            Alert.alert('Success', 'Teacher saved successfully!', [
                {
                    text: 'OK',
                    onPress: handleGoBack,
                },
            ]);
        } catch (error) {
            console.log('Save teacher error:', error?.response?.data || error.message);

            const { field, message } = getSaveErrorInfo(error);

            // Highlight the field that clashed so the user knows what to change
            if (field) setFieldError(field, message);

            Alert.alert(
                field === 'email'
                    ? 'Email already in use'
                    : field === 'phoneno'
                        ? 'Phone number already in use'
                        : 'Could not save teacher',
                message
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity
                    onPress={handleGoBack}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>

                <Text style={styles.headerTitle}>Add New Teacher</Text>

                <View style={{ width: 24 }} />
            </View>

            {/* Form */}
            <ScrollView
                contentContainerStyle={styles.form}
                keyboardShouldPersistTaps="handled"
            >
                <Text style={styles.sectionTitle}>Teacher Information</Text>

                <Text style={styles.label}>Full Name</Text>

                <TextInput
                    style={[styles.input, errors.tname && styles.inputError]}
                    placeholder="e.g. Ali Ahmed"
                    value={tname}
                    onChangeText={handleChange('tname', setTname)}
                    onBlur={() => setFieldError('tname', getNameError(tname))}
                    autoCapitalize="words"
                    autoCorrect={false}
                    maxLength={100}
                />
                {errors.tname ? <Text style={styles.errorText}>{errors.tname}</Text> : null}

                <Text style={styles.label}>Email</Text>

                <TextInput
                    style={[styles.input, errors.email && styles.inputError]}
                    placeholder="e.g. teacher@school.com"
                    value={email}
                    onChangeText={handleChange('email', setEmail)}
                    onBlur={() => setFieldError('email', getEmailError(email))}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={MAX_EMAIL_LENGTH}
                />
                {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

                <Text style={styles.label}>Phone Number (optional)</Text>

                <TextInput
                    style={[styles.input, errors.phoneno && styles.inputError]}
                    placeholder="+92 300 1234567"
                    value={phoneno}
                    onChangeText={handleChange('phoneno', setPhoneno)}
                    onBlur={() => setFieldError('phoneno', getPhoneError(phoneno))}
                    keyboardType="phone-pad"
                    maxLength={22}
                />
                {errors.phoneno ? (
                    <Text style={styles.errorText}>{errors.phoneno}</Text>
                ) : (
                    <Text style={styles.hintText}>
                        International format with country code, e.g. +92 300 1234567
                    </Text>
                )}

                <Text style={styles.label}>Password</Text>

                <TextInput
                    style={[styles.input, errors.password && styles.inputError]}
                    placeholder="Enter password"
                    value={password}
                    onChangeText={handleChange('password', setPassword)}
                    onBlur={() => setFieldError('password', getPasswordError(password))}
                    secureTextEntry
                    autoCapitalize="none"
                />
                {errors.password ? (
                    <Text style={styles.errorText}>{errors.password}</Text>
                ) : null}

                {/* Assign Class Dropdown */}
                <Text style={styles.label}>Assign Class (optional)</Text>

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

                    <Text style={styles.dropdownArrow}>▼</Text>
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
                    style={[styles.saveBtn, loading && { opacity: 0.6 }]}
                    onPress={handleSave}
                    disabled={loading}
                >
                    <Text style={styles.saveBtnText}>
                        {loading ? 'Saving...' : 'Save Teacher Profile'}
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

    inputError: {
        borderColor: '#DC2626',
        marginBottom: 4,
    },

    errorText: {
        color: '#DC2626',
        fontSize: 12,
        marginBottom: 14,
    },

    hintText: {
        color: '#777777',
        fontSize: 12,
        marginTop: -10,
        marginBottom: 14,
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