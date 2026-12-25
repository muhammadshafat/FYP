
import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider } from "react-native-safe-area-context";

import Login from "./Assert/CodeFile/login";
import ParentDashboard from "./Assert/CodeFile/Parent/ParentDashboard";
import StudentDiary from "./Assert/CodeFile/Parent/StudentDiary";
import PrincipalDashboard from "./Assert/CodeFile/Principal/DashBoard";
import TeacherDashboard from "./Assert/CodeFile/Teacher/TeacherPannel";
import AddNewDiary from "./Assert/CodeFile/Teacher/AddNewDairy";
import TeacherDiaryView from "./Assert/CodeFile/Teacher/TeacherDairyVIew";
import AddNewTeacher from "./Assert/CodeFile/Principal/AddNewTeacher";
import AddNewStudent from "./Assert/CodeFile/Principal/AddNewStudent";
import AddNewParent from "./Assert/CodeFile/Principal/AddNewParent";
import AssignTeacher from "./Assert/CodeFile/Principal/AssignTeacher";
import ClassDetail from "./Assert/CodeFile/Principal/ClassDetail";
import ViewComplaint from "./Assert/CodeFile/Principal/ViewComplaint";
import ComplaintDetail from "./Assert/CodeFile/Principal/ComplaintDetail";
import CreateClass from "./Assert/CodeFile/Principal/CreateClass";
import entercomplaint from "./Assert/CodeFile/Parent/EnterComplaint";
import Viewcomplaint from "./Assert/CodeFile/Parent/ViewComplaint";
import AddNewTutor from "./Assert/CodeFile/Principal/AddNewTutor";
import TutorDashboard from "./Assert/CodeFile/Tutor/TutorDashboard";
import SelectTutor from "./Assert/CodeFile/Parent/SelectTutor";
import registerPrincipal from "./Assert/CodeFile/Principal/registerPrincipal";
import TutorRegister from "./Assert/CodeFile/Tutor/TutorRegistration";
import RequestToSchool from "./Assert/CodeFile/Tutor/RequestToSchool";
import TutorRequest from "./Assert/CodeFile/Principal/tutorAssignClass";
import TutorPool from "./Assert/CodeFile/Principal/TutorPool";
import parentRequest from "./Assert/CodeFile/Tutor/parentRequest";
import PrincipalNotifications from "./Assert/CodeFile/Principal/PrincipalNotifications";
import NotificationInbox from "./Assert/CodeFile/NotificationInbox";
import ManageClasses from "./Assert/CodeFile/Principal/ManageClasses";
import AddNewClass from "./Assert/CodeFile/Principal/AddNewClass";
import TeacherComplaints from "./Assert/CodeFile/Teacher/TeacherComplaints";

const Stack = createNativeStackNavigator();

const screens = [
  ["Login", Login],
  ["TutorRequest", TutorRequest],
  ["teacherdashboard", TeacherDashboard],
  ["registerprincipal", registerPrincipal],
  ["principaldashboard", PrincipalDashboard],
  ["parentdashboard", ParentDashboard],
  ["tutordashboard", TutorDashboard],
  ["TutorDashboard", TutorDashboard],
  ["RequestToSchool", RequestToSchool],
  ["studentdiary", StudentDiary],
  ["addnewdairy", AddNewDiary],
  ["teacherdiaryview", TeacherDiaryView],
  ["CreateTeacher", AddNewTeacher],
  ["AddNewStudent", AddNewStudent],
  ["AddNewParent", AddNewParent],
  ["AssignTeacher", AssignTeacher],
  ["classdetail", ClassDetail],
  ["viewcomplaint", ViewComplaint],
  ["complaintdetail", ComplaintDetail],
  ["createclass", CreateClass],
  ["entercomplaint", entercomplaint],
  ["Viewcomplaint", Viewcomplaint],
  ["AddNewTutor", AddNewTutor],
  ["SelectTutor", SelectTutor],
  ["TutorRegister", TutorRegister],
  ["TutorPool", TutorPool], 
  ["PrincipalNotifications", PrincipalNotifications],
  ["notificationinbox", NotificationInbox],
 ["parentRequest", parentRequest],
  ["ManageClasses", ManageClasses],
  ["AddNewClass", AddNewClass],
  ["TeacherComplaints", TeacherComplaints],

];

export default function LoginNavigation() {
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName="Login"
          screenOptions={{ headerShown: false }}
        >
          {screens.map(([name, component]) => (
            <Stack.Screen
              key={name}
              name={name}
              component={component}
            />
          ))}
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
