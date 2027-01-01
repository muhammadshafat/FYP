
import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider } from "react-native-safe-area-context";

// Import all app screens (pages)
import Login from './Assert/CodeFile/login';
import ParentDashboard from './Assert/CodeFile/Parent/ParentDashboard';
import StudentDiary from './Assert/CodeFile/Parent/StudentDiary';
import PrincipalDashboard from './Assert/CodeFile/Principal/DashBoard';
import TeacherDashboard from './Assert/CodeFile/Teacher/TeacherPannel';
import AddNewDiary from './Assert/CodeFile/Teacher/AddNewDairy';
import TeacherDiaryView from './Assert/CodeFile/Teacher/TeacherDairyVIew';
import AddNewTeacher from './Assert/CodeFile/Principal/AddNewTeacher';
import AddNewStudent from './Assert/CodeFile/Principal/AddNewStudent';
import AddNewParent from './Assert/CodeFile/Principal/AddNewParent';
import AssignTeacher from './Assert/CodeFile/Principal/AssignTeacher';
import ClassDetail from './Assert/CodeFile/Principal/ClassDetail';
import ViewComplaint from './Assert/CodeFile/Principal/ViewComplaint';
import ComplaintDetail from './Assert/CodeFile/Principal/ComplaintDetail';
import CreateClass from './Assert/CodeFile/Principal/CreateClass';
import entercomplaint from './Assert/CodeFile/Parent/EnterComplaint';
import Viewcomplaint from './Assert/CodeFile/Parent/ViewComplaint';
import AddNewTutor from './Assert/CodeFile/Principal/AddNewTutor';
import TutorDashboard from './Assert/CodeFile/Tutor/TutorDashboard';
import SelectTutor from './Assert/CodeFile/Parent/SelectTutor';
import registerPrincipal from './Assert/CodeFile/Principal/registerPrincipal';
import TutorRegister from './Assert/CodeFile/Tutor/TutorRegistration';
import RequestToSchool from './Assert/CodeFile/Tutor/RequestToSchool';
import TutorRequest from './Assert/CodeFile/Principal/tutorAssignClass';
import TutorPool from './Assert/CodeFile/Principal/TutorPool';
import parentRequest from './Assert/CodeFile/Tutor/parentRequest';
import PrincipalNotifications from './Assert/CodeFile/Principal/PrincipalNotifications';
import NotificationInbox from './Assert/CodeFile/NotificationInbox';
import ManageClasses from './Assert/CodeFile/Principal/ManageClasses';
import AddNewClass from './Assert/CodeFile/Principal/AddNewClass';
import TeacherComplaints from './Assert/CodeFile/Teacher/TeacherComplaints';

const Stack = createNativeStackNavigator();

// Main navigation component that registers every screen in the app
export default function LoginNavigation() {
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName="Login"
          screenOptions={{ headerShown: false }}
        >
          {/* Auth and Registration */}
          <Stack.Screen name="Login" component={Login} />
          <Stack.Screen name="registerprincipal" component={registerPrincipal} />
          <Stack.Screen name="TutorRegister" component={TutorRegister} />

          {/* Dashboards */}
          <Stack.Screen name="principaldashboard" component={PrincipalDashboard} />
          <Stack.Screen name="teacherdashboard" component={TeacherDashboard} />
          <Stack.Screen name="parentdashboard" component={ParentDashboard} />
          <Stack.Screen name="tutordashboard" component={TutorDashboard} />
          <Stack.Screen name="TutorDashboard" component={TutorDashboard} />

          {/* Principal Screens */}
          <Stack.Screen name="TutorRequest" component={TutorRequest} />
          <Stack.Screen name="CreateTeacher" component={AddNewTeacher} />
          <Stack.Screen name="AddNewStudent" component={AddNewStudent} />
          <Stack.Screen name="AddNewParent" component={AddNewParent} />
          <Stack.Screen name="AssignTeacher" component={AssignTeacher} />
          <Stack.Screen name="classdetail" component={ClassDetail} />
          <Stack.Screen name="viewcomplaint" component={ViewComplaint} />
          <Stack.Screen name="complaintdetail" component={ComplaintDetail} />
          <Stack.Screen name="createclass" component={CreateClass} />
          <Stack.Screen name="AddNewTutor" component={AddNewTutor} />
          <Stack.Screen name="TutorPool" component={TutorPool} />
          <Stack.Screen name="PrincipalNotifications" component={PrincipalNotifications} />
          <Stack.Screen name="ManageClasses" component={ManageClasses} />
          <Stack.Screen name="AddNewClass" component={AddNewClass} />

          {/* Teacher Screens */}
          <Stack.Screen name="addnewdairy" component={AddNewDiary} />
          <Stack.Screen name="teacherdiaryview" component={TeacherDiaryView} />
          <Stack.Screen name="TeacherComplaints" component={TeacherComplaints} />

          {/* Parent Screens */}
          <Stack.Screen name="studentdiary" component={StudentDiary} />
          <Stack.Screen name="entercomplaint" component={entercomplaint} />
          <Stack.Screen name="Viewcomplaint" component={Viewcomplaint} />
          <Stack.Screen name="SelectTutor" component={SelectTutor} />

          {/* Tutor Screens */}
          <Stack.Screen name="RequestToSchool" component={RequestToSchool} />
          <Stack.Screen name="parentRequest" component={parentRequest} />

          {/* Shared Screens */}
          <Stack.Screen name="notificationinbox" component={NotificationInbox} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
