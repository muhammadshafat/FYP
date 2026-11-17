import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  StatusBar,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  loginTeacher,
  loginParent,
  loginPrincipal,
  loginTutor,
} from '../services/api';

const ROLES = [
  {
    id: 'teacher',
    label: 'Teacher',
    description: 'Manage classes\nand students',
    icon: '📘',
  },
  {
    id: 'parent',
    label: 'Parent',
    description: "Track child's\nperformance",
    icon: '👨‍👧',
  },
  {
    id: 'principal',
    label: 'Principal',
    description: 'School-wide\nadministration',
    icon: '🎓',
  },
  {
    id: 'Tutor',
    label: 'Tutor',
    description: 'Helping students\nimprove student performance',
    icon: '📘',
  },
];

export default function LoginScreen({ navigation }) {
  const [selectedRole, setSelectedRole] = useState('teacher');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [usernameFocused, setUsernameFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);

  const handleLogin = async () => {
    if (!username.trim()) {
      alert('Please enter your username.');
      return;
    }

    if (!password.trim()) {
      alert('Please enter your password.');
      return;
    }

    const data = {
      emailOrName: username.trim(),
      password,
    };

    try {
      let response;
      let userData;
      let dashboard;
      let paramName;

      if (selectedRole === 'teacher') {
        response = await loginTeacher(data);
        userData = response?.data?.data || response?.data;
        dashboard = 'teacherdashboard';
        paramName = 'teacher';
      } else if (selectedRole === 'Tutor') {
        response = await loginTutor(data);
        userData = response?.data?.data || response?.data;
        dashboard = 'tutordashboard';
        paramName = 'tutor';
      } else if (selectedRole === 'parent') {
        response = await loginParent(data);
        userData = response?.data?.data || response?.data;
        dashboard = 'parentdashboard';
        paramName = 'parent';
      } else if (selectedRole === 'principal') {
        response = await loginPrincipal(data);
        userData = response?.data?.data || response?.data;
        dashboard = 'principaldashboard';
        paramName = 'principal';
      }

      if (response?.status === 200 && userData) {
        navigation.replace(dashboard, {
          [paramName]: userData,
        });
      } else if (userData && dashboard) {
        navigation.replace(dashboard, {
          [paramName]: userData,
        });
      } else {
        alert('Invalid login or user data not found.');
      }
    } catch (error) {
      console.log(
        'Login error:',
        error?.response?.data || error.message
      );
      alert('Login failed. Please check your credentials.');
    }
  };

  const handleRegister = () => {
    if (selectedRole === 'principal') {
      navigation.navigate('registerprincipal');
    } else if (selectedRole === 'Tutor') {
      navigation.navigate('TutorRegister');
    }
  };

  const handleForgotPassword = () => {
    alert('Forgot password flow coming soon!');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#E8F4FD"
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.logoWrapper}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoEmoji}>🏫</Text>
          </View>
        </View>

        <Text style={styles.title}>
          Welcome to Online School{' \n'}Diary
        </Text>

        <Text style={styles.subtitle}>
          Select your role to continue
        </Text>

        {/* Role Selection */}
        <View style={styles.rolesContainer}>
          {ROLES.map((role) => {
            const isSelected = selectedRole === role.id;

            return (
              <TouchableOpacity
                key={role.id}
                style={[
                  styles.roleCard,
                  isSelected && styles.roleCardActive,
                ]}
                onPress={() => setSelectedRole(role.id)}
                activeOpacity={0.8}
              >
                <View style={styles.roleIconBox}>
                  <Text style={styles.roleEmoji}>
                    {role.icon}
                  </Text>
                </View>

                <View style={styles.roleTextBox}>
                  <Text
                    style={[
                      styles.roleLabel,
                      isSelected && styles.roleLabelActive,
                    ]}
                  >
                    {role.label}
                  </Text>

                  <Text style={styles.roleDesc}>
                    {role.description}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Username */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Username</Text>

          <View
            style={[
              styles.inputRow,
              usernameFocused && styles.inputRowFocused,
            ]}
          >
            <TextInput
              style={styles.textInput}
              placeholder="Your username"
              placeholderTextColor="#7E9BB5"
              value={username}
              onChangeText={setUsername}
              onFocus={() => setUsernameFocused(true)}
              onBlur={() => setUsernameFocused(false)}
              autoCapitalize="none"
            />
          </View>
        </View>

        {/* Password */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Password</Text>

          <View
            style={[
              styles.inputRow,
              passwordFocused && styles.inputRowFocused,
            ]}
          >
            <TextInput
              style={styles.textInput}
              placeholder="Enter password"
              placeholderTextColor="#7E9BB5"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              onFocus={() => setPasswordFocused(true)}
              onBlur={() => setPasswordFocused(false)}
            />

            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
            >
              <Text>
                {showPassword ? '🙈' : '👁️'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Login Button: Always Visible */}
        <TouchableOpacity
          style={styles.loginBtn}
          onPress={handleLogin}
          activeOpacity={0.8}
        >
          <Text style={styles.loginBtnText}>Login</Text>
        </TouchableOpacity>

        {/* Register Button: Principal and Tutor Only */}
        {(selectedRole === 'principal' ||
          selectedRole === 'Tutor') && (
          <TouchableOpacity
            style={styles.registerBtn}
            onPress={handleRegister}
            activeOpacity={0.8}
          >
            <Text style={styles.registerBtnText}>
              Register
            </Text>
          </TouchableOpacity>
        )}

        {/* Forgot Password */}
        <TouchableOpacity
          style={styles.forgotBtn}
          onPress={handleForgotPassword}
        >
          <Text style={styles.forgotText}>
            Forgot Password?
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const BLUE = '#3B82C4';
const LIGHT_BG = '#E8F4FD';
const WHITE = '#FFFFFF';
const DARK_TEXT = '#1C2D3E';
const GREY_TEXT = '#7E9BB5';
const BORDER = '#D5E6F3';

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: LIGHT_BG,
  },

  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: 36,
    paddingBottom: 40,
  },

  logoWrapper: {
    marginBottom: 18,
  },

  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#2E6FAD',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#2E6FAD',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.35,
        shadowRadius: 10,
      },
      android: {
        elevation: 8,
      },
    }),
  },

  logoEmoji: {
    fontSize: 30,
  },

  title: {
    fontSize: 22,
    fontWeight: '700',
    color: DARK_TEXT,
    textAlign: 'center',
    lineHeight: 30,
    marginBottom: 6,
  },

  subtitle: {
    fontSize: 13,
    color: GREY_TEXT,
    textAlign: 'center',
    marginBottom: 22,
  },

  rolesContainer: {
    width: '100%',
    marginBottom: 22,
    gap: 10,
  },

  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WHITE,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: BORDER,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.07,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },

  roleCardActive: {
    borderColor: BLUE,
    backgroundColor: '#F0F8FF',
  },

  roleIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#EAF4FB',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  roleEmoji: {
    fontSize: 18,
  },

  roleTextBox: {
    flex: 1,
  },

  roleLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: DARK_TEXT,
    marginBottom: 2,
  },

  roleLabelActive: {
    color: BLUE,
  },

  roleDesc: {
    fontSize: 11,
    color: GREY_TEXT,
    lineHeight: 15,
  },

  fieldGroup: {
    width: '100%',
    marginBottom: 14,
  },

  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: DARK_TEXT,
    marginBottom: 7,
  },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WHITE,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: BORDER,
    paddingHorizontal: 14,
    height: 50,
  },

  inputRowFocused: {
    borderColor: BLUE,
  },

  textInput: {
    flex: 1,
    fontSize: 14,
    color: DARK_TEXT,
    paddingVertical: 0,
  },

  loginBtn: {
    width: '100%',
    height: 52,
    backgroundColor: BLUE,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 4,
    ...Platform.select({
      ios: {
        shadowColor: BLUE,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.4,
        shadowRadius: 10,
      },
      android: {
        elevation: 7,
      },
    }),
  },

  loginBtnText: {
    color: WHITE,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.6,
  },

  registerBtn: {
    width: '100%',
    height: 52,
    backgroundColor: WHITE,
    borderWidth: 1.5,
    borderColor: BLUE,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },

  registerBtnText: {
    color: BLUE,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.6,
  },

  forgotBtn: {
    marginTop: 14,
  },

  forgotText: {
    fontSize: 13,
    color: BLUE,
    fontWeight: '500',
    textDecorationLine: 'underline',
  },
});