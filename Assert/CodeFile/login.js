import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  loginParent,
  loginPrincipal,
  loginTeacher,
  loginTutor,
} from '../services/api';

const ROLES = [
  {
    id: 'teacher',
    label: 'Teacher',
    description: 'Classes & diary',
    icon: '👩‍🏫',
  },
  {
    id: 'parent',
    label: 'Parent',
    description: 'Track your child',
    icon: '👨‍👧',
  },
  {
    id: 'principal',
    label: 'Principal',
    description: 'School admin',
    icon: '🎓',
  },
  {
    id: 'Tutor',
    label: 'Tutor',
    description: 'Student tutoring',
    icon: '🧑‍🏫',
  },
];

const BLUE = '#2979FF';
const BLUE_DARK = '#1D5FD6';
const BLUE_LIGHT = '#EEF4FF';
const BG = '#F2F6FC';
const WHITE = '#FFFFFF';
const DARK_TEXT = '#152238';
const MUTED_TEXT = '#64748B';
const BORDER = '#DCE5F2';

export default function LoginScreen({ navigation }) {
  const [selectedRole, setSelectedRole] = useState('teacher');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [usernameFocused, setUsernameFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [loading, setLoading] = useState(false);

  const scrollViewRef = useRef(null);
  const passwordInputRef = useRef(null);

  // Wait briefly for the keyboard, then scroll down to the form
  function scrollToForm() {
    setTimeout(function () {
      if (scrollViewRef.current) {
        scrollViewRef.current.scrollToEnd({ animated: true });
      }
    }, 120);
  }

  async function handleLogin() {
    if (loading) {
      return;
    }

    if (!username.trim()) {
      Alert.alert('Missing Username', 'Please enter your username or email.');
      return;
    }

    if (!password.trim()) {
      Alert.alert('Missing Password', 'Please enter your password.');
      return;
    }

    const data = {
      emailOrName: username.trim(),
      password: password,
    };

    try {
      setLoading(true);
      let response;
      let userData;
      let dashboard;
      let paramName;

      // Call the login API matching the selected role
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

      if (userData && dashboard) {
        const params = {};
        params[paramName] = userData;
        navigation.replace(dashboard, params);
      } else {
        Alert.alert('Login Failed', 'Invalid login or user data not found.');
      }
    } catch (error) {
      const responseData = error?.response?.data;
      let serverMsg = '';
      if (responseData && responseData.message) {
        serverMsg = responseData.message;
      } else if (typeof responseData === 'string') {
        serverMsg = responseData;
      }

      let errorMessage = 'Please check your credentials and connection.';
      if (serverMsg) {
        errorMessage = serverMsg;
      }

      Alert.alert('Login Failed', errorMessage);
    } finally {
      setLoading(false);
    }
  }

  function handleRegister() {
    if (selectedRole === 'principal') {
      navigation.navigate('registerprincipal');
    } else if (selectedRole === 'Tutor') {
      navigation.navigate('TutorRegister');
    }
  }

  function handleForgotPassword() {
    Alert.alert('Forgot Password', 'Please contact your school administrator.');
  }

  function handleUsernameFocus() {
    setUsernameFocused(true);
    scrollToForm();
  }

  function handleUsernameBlur() {
    setUsernameFocused(false);
  }

  function focusPasswordInput() {
    if (passwordInputRef.current) {
      passwordInputRef.current.focus();
    }
  }

  function handlePasswordFocus() {
    setPasswordFocused(true);
    scrollToForm();
  }

  function handlePasswordBlur() {
    setPasswordFocused(false);
  }

  function toggleShowPassword() {
    setShowPassword(function (prev) {
      return !prev;
    });
  }

  const canRegister = selectedRole === 'principal' || selectedRole === 'Tutor';
  let registerRoleLabel = 'Tutor';
  if (selectedRole === 'principal') {
    registerRoleLabel = 'Principal';
  }
  let passwordToggleText = 'Show';
  if (showPassword) {
    passwordToggleText = 'Hide';
  }
  let keyboardBehavior = 'height';
  if (Platform.OS === 'ios') {
    keyboardBehavior = 'padding';
  }

  // Render one role card inside the 2x2 role selector grid
  function renderRoleCard(role) {
    const isSelected = selectedRole === role.id;
    return (
      <TouchableOpacity
        key={role.id}
        style={[
          styles.roleCard,
          isSelected && styles.roleCardActive,
        ]}
        onPress={function () {
          setSelectedRole(role.id);
        }}
        activeOpacity={0.8}
      >
        <View
          style={[
            styles.roleIconBox,
            isSelected && styles.roleIconBoxActive,
          ]}
        >
          <Text style={styles.roleEmoji}>{role.icon}</Text>
        </View>
        <Text
          style={[
            styles.roleLabel,
            isSelected && styles.roleLabelActive,
          ]}
        >
          {role.label}
        </Text>
        <Text style={styles.roleDesc} numberOfLines={1}>
          {role.description}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={BG} />

      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={keyboardBehavior}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header / Branding */}
          <View style={styles.headerBlock}>
            <View style={styles.logoCircle}>
              <Text style={styles.logoEmoji}>🏫</Text>
            </View>
            <Text style={styles.title}>Online School Diary</Text>
            <Text style={styles.subtitle}>Sign in to continue to your account</Text>
          </View>

          {/* 2x2 Role Selector Grid */}
          <View style={styles.rolesSection}>
            <Text style={styles.sectionLabel}>Select Role</Text>
            <View style={styles.rolesGrid}>
              {ROLES.map(renderRoleCard)}
            </View>
          </View>

          {/* Form Card */}
          <View style={styles.formCard}>
            {/* Username */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Username or Email</Text>
              <View
                style={[
                  styles.inputRow,
                  usernameFocused && styles.inputRowFocused,
                ]}
              >
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter username or email"
                  placeholderTextColor="#94A3B8"
                  value={username}
                  onChangeText={setUsername}
                  onFocus={handleUsernameFocus}
                  onBlur={handleUsernameBlur}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={focusPasswordInput}
                  blurOnSubmit={false}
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
                  ref={passwordInputRef}
                  style={styles.textInput}
                  placeholder="Enter password"
                  placeholderTextColor="#94A3B8"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  onFocus={handlePasswordFocus}
                  onBlur={handlePasswordBlur}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                />
                <TouchableOpacity
                  onPress={toggleShowPassword}
                  style={styles.eyeBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.eyeText}>
                    {passwordToggleText}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Login Button */}
            <TouchableOpacity
              style={[styles.loginBtn, loading && styles.loginBtnDisabled]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={WHITE} />
              ) : (
                <Text style={styles.loginBtnText}>Login</Text>
              )}
            </TouchableOpacity>

            {/* Forgot Password */}
            <TouchableOpacity
              style={styles.forgotBtn}
              onPress={handleForgotPassword}
            >
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>
          </View>

          {/* Register Button: Principal and Tutor Only */}
          {canRegister ? (
            <TouchableOpacity
              style={styles.registerBtn}
              onPress={handleRegister}
              activeOpacity={0.85}
            >
              <Text style={styles.registerBtnText}>
                Create {registerRoleLabel} Account
              </Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: BG,
  },

  keyboardView: {
    flex: 1,
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
  },

  headerBlock: {
    alignItems: 'center',
    marginBottom: 18,
  },

  logoCircle: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    ...Platform.select({
      ios: {
        shadowColor: BLUE,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.28,
        shadowRadius: 10,
      },
      android: {
        elevation: 6,
      },
    }),
  },

  logoEmoji: {
    fontSize: 30,
  },

  title: {
    fontSize: 23,
    fontWeight: '800',
    color: DARK_TEXT,
    textAlign: 'center',
    letterSpacing: -0.3,
  },

  subtitle: {
    fontSize: 13.5,
    color: MUTED_TEXT,
    textAlign: 'center',
    marginTop: 4,
  },

  rolesSection: {
    marginBottom: 16,
  },

  sectionLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: MUTED_TEXT,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
    marginLeft: 2,
  },

  rolesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },

  roleCard: {
    width: '48.5%',
    backgroundColor: WHITE,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: BORDER,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
      },
      android: {
        elevation: 2,
      },
    }),
  },

  roleCardActive: {
    borderColor: BLUE,
    backgroundColor: BLUE_LIGHT,
  },

  roleIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },

  roleIconBoxActive: {
    backgroundColor: WHITE,
  },

  roleEmoji: {
    fontSize: 20,
  },

  roleLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: DARK_TEXT,
  },

  roleLabelActive: {
    color: BLUE_DARK,
  },

  roleDesc: {
    fontSize: 11.5,
    color: MUTED_TEXT,
    marginTop: 2,
  },

  formCard: {
    backgroundColor: WHITE,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: BORDER,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
      },
      android: {
        elevation: 3,
      },
    }),
  },

  fieldGroup: {
    marginBottom: 12,
  },

  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: DARK_TEXT,
    marginBottom: 6,
  },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: BORDER,
    paddingHorizontal: 14,
    height: 48,
  },

  inputRowFocused: {
    borderColor: BLUE,
    backgroundColor: WHITE,
  },

  textInput: {
    flex: 1,
    fontSize: 15,
    color: DARK_TEXT,
    paddingVertical: 0,
  },

  eyeBtn: {
    paddingLeft: 10,
  },

  eyeText: {
    fontSize: 13,
    fontWeight: '700',
    color: BLUE,
  },

  loginBtn: {
    width: '100%',
    height: 50,
    backgroundColor: BLUE,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    ...Platform.select({
      ios: {
        shadowColor: BLUE,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },

  loginBtnDisabled: {
    opacity: 0.7,
  },

  loginBtnText: {
    color: WHITE,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  forgotBtn: {
    alignSelf: 'center',
    marginTop: 12,
  },

  forgotText: {
    fontSize: 13,
    color: BLUE,
    fontWeight: '600',
  },

  registerBtn: {
    width: '100%',
    height: 48,
    backgroundColor: WHITE,
    borderWidth: 1.5,
    borderColor: BLUE,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },

  registerBtnText: {
    color: BLUE,
    fontSize: 14.5,
    fontWeight: '700',
  },
});