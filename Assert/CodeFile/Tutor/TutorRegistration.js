import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { addtutor } from '../../services/api';

export default function TutorRegisterScreen({ navigation }) {
  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  function handleGoBack() {
    navigation.goBack();
  }

  function toggleShowPassword() {
    setShowPassword(!showPassword);
  }

  let passwordToggleText = 'Show';
  if (showPassword) {
    passwordToggleText = 'Hide';
  }

  async function handleRegister() {
    if (!name.trim() || !phoneNumber.trim() || !email.trim() || !password) {
      Alert.alert('Validation Error', 'Please fill in all fields.');
      return;
    }

    const phonePattern = /^\+?[0-9]{10,15}$/;
    if (!phonePattern.test(phoneNumber.trim())) {
      Alert.alert(
        'Invalid Phone Number',
        'Please enter a valid phone number (10 to 15 digits).'
      );
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(email.trim())) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      Alert.alert(
        'Weak Password',
        'Password must contain at least 6 characters.'
      );
      return;
    }

    const payload = {
      name: name.trim(),
      phoneNumber: phoneNumber.trim(),
      email: email.trim().toLowerCase(),
      password: password,
    };

    try {
      setLoading(true);

      await addtutor(payload);

      Alert.alert('Success', 'Tutor account created successfully.', [
        { text: 'OK', onPress: handleGoBack },
      ]);
    } catch (error) {
      console.log('Status:', error?.response?.status);
      console.log(
        'Server says:',
        JSON.stringify(error?.response?.data, null, 2)
      );

      // Build the clearest error message returned by the server
      const data = error?.response?.data;
      let message = '';
      if (data && data.message) {
        message = data.message;
      } else if (data && data.errors) {
        message = Object.values(data.errors).flat().join('\n');
      } else if (typeof data === 'string') {
        message = data;
      }

      if (!message) {
        if (error.message) {
          message = error.message;
        } else {
          message = 'Please try again.';
        }
      }

      Alert.alert('Registration Failed', message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#E8F4FD" />

      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleGoBack}
        >
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <View style={styles.logoCircle}>
          <Text style={styles.logoEmoji}>📚</Text>
        </View>

        <Text style={styles.title}>Tutor Registration</Text>
        <Text style={styles.subtitle}>Create your tutor account</Text>

        {/* Name */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Tutor Name</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your full name"
            placeholderTextColor="#8AA0B5"
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            returnKeyType="next"
          />
        </View>

        {/* Phone */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your phone number"
            placeholderTextColor="#8AA0B5"
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            keyboardType="phone-pad"
            returnKeyType="next"
          />
        </View>

        {/* Email */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Email Address</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your email"
            placeholderTextColor="#8AA0B5"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
          />
        </View>

        {/* Password */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Create a password"
              placeholderTextColor="#8AA0B5"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              returnKeyType="done"
            />
            <TouchableOpacity onPress={toggleShowPassword}>
              <Text style={styles.showPasswordText}>
                {passwordToggleText}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Register Button */}
        <TouchableOpacity
          style={[styles.registerButton, loading && styles.disabledButton]}
          onPress={handleRegister}
          disabled={loading}
          activeOpacity={0.8}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.registerButtonText}>Register Tutor</Text>
          )}
        </TouchableOpacity>

        {/* Login Link */}
        <TouchableOpacity
          style={styles.loginLink}
          onPress={handleGoBack}
        >
          <Text style={styles.loginText}>
            Already have an account? <Text style={styles.loginBold}>Login</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const BLUE = '#3B82C4';
const DARK = '#1C2D3E';
const GREY = '#7E9BB5';
const BORDER = '#D5E6F3';

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#E8F4FD',
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 35,
  },
  backButton: {
    alignSelf: 'flex-start',
    marginBottom: 20,
    paddingVertical: 8,
  },
  backText: {
    color: BLUE,
    fontSize: 15,
    fontWeight: '600',
  },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#2E6FAD',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 18,
    elevation: 5,
  },
  logoEmoji: {
    fontSize: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: DARK,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13,
    color: GREY,
    textAlign: 'center',
    marginBottom: 30,
  },
  fieldGroup: {
    marginBottom: 18,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: DARK,
    marginBottom: 8,
  },
  input: {
    height: 52,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: BORDER,
    paddingHorizontal: 15,
    fontSize: 14,
    color: DARK,
  },
  passwordContainer: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: BORDER,
    paddingHorizontal: 15,
  },
  passwordInput: {
    flex: 1,
    fontSize: 14,
    color: DARK,
  },
  showPasswordText: {
    color: BLUE,
    fontWeight: '600',
    paddingLeft: 10,
  },
  registerButton: {
    height: 54,
    backgroundColor: BLUE,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    elevation: 4,
  },
  disabledButton: {
    opacity: 0.7,
  },
  registerButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  loginLink: {
    alignItems: 'center',
    marginTop: 22,
  },
  loginText: {
    color: GREY,
    fontSize: 13,
  },
  loginBold: {
    color: BLUE,
    fontWeight: '700',
  },
});