import axios from 'axios';

// Change the host if you test on a device:
//   Android emulator -> http://10.0.2.2:5294/api
//   Real phone       -> http://YOUR_PC_IP:5294/api
const API = axios.create({
  baseURL: 'http://localhost:5294/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// 🔹 Login APIs
export const loginPrincipal = (data) => API.post('/auth/principal-login', data);
export const loginTeacher = (data) => API.post('/auth/teacher-login', data);
export const loginParent = (data) => API.post('/auth/parent-login', data);
export const loginTutor = (data) => API.post('/auth/tutor-login', data);


// 🔹 GET teacher classes
export const getTeacherClasses = (tid) =>
  API.get(`/UpdateDiary/teacher-classes/${tid}`);

// 🔹 GET teacher subjects
export const getTeacherSubjects = (tid, cid) =>
  API.get(`/UpdateDiary/teacher-subjects/${tid}/${cid}`);

export const addDiary = (data) =>
  API.post('/UpdateDiary', data);

export const getTeacherDiaries = (tid) =>
  API.get(`/UpdateDiary/view-diary/${tid}`);

export const getParentChildren = (pid) =>
  API.get(`/Parent/parent-children/${pid}`);

export const getStudentDiary = (sid, category) => {
  return API.get(
    `/UpdateDiary/parent-view-diary/${sid}/${category}`
  );
};
export const getClassStudents = (cid) => {
  return API.get(`/Student/class/${cid}`);
};

export const addNoteDiary = (data) => {
  return API.post('/UpdateDiary/add-note', data);
};
// 🔹 GET all classes (for the dropdown)
export const getAllClasses = () => API.get('/Class');

// 🔹 GET all students
export const getAllStudents = () => API.get('/Student');

// 🔹 POST add new student
export const addStudent = (data) => API.post('/Student', data);

// 🔹 GET all teachers (for Assign Teacher dropdown)
export const getAllTeachers = () => API.get('/Teacher');

// 🔹 GET subjects available for a class (for Assign Teacher dropdown)
export const getSubjectsByClass = (cid) => API.get(`/Subject/class/${cid}`);

// 🔹 POST assign a teacher to teach a subject in a class
export const assignTeacher = (data) => API.post('/Teaches', data);

export const addTeacher=(data)=>API.post('/Teacher',data);

export const addParent=(data)=>API.post('/Parent',data);

export const addtutor=(data)=>API.post('/Tutor',data);

// 🔹 Tutor & Request APIs
export const getAllTutors = () => API.get('/Tutor');
export const getTutorsByClass = (cid) => API.get(`/Tutor/by-class/${cid}`);

export const sendTutorRequest = (data) => API.post('/TutorRequest', data);
export const getTutorRequests = (tuid) => API.get(`/TutorRequest/tutor/${tuid}`);

export const getParentTutorRequests = (pid) => API.get(`/TutorRequest/parent/${pid}`);

export const updateSchoolTutorRequestStatus = (id, status) =>
  API.post(`/Tutor_school_request/school/status/${id}/${status}`);

export const getTutorRequestSchools = () => API.get('/principal');

export const getTutorRequestClasses = (schoolId) =>
  API.get(`Class/school/${schoolId}`);
export const getTutorRequestSubjects = (classId) =>
 API.get(`/Subject/Class/${classId}`);
export const submitTutorCourseRequest = (data) =>
  API.post('/Tutor_school_request', data);

export const getTutorCourseRequests = () => API.get('/TutorCourseRequest');

export const getTutorCourseRequest = (requestId) =>
  API.get(`/TutorCourseRequest/${requestId}`);

export const getTutorCourseRequestsByTutor = (tutorId) =>
  API.get(`/TutorCourseRequest/tutor/${tutorId}`);

export const updateTutorCourseRequest = (requestId, data) =>
  API.put(`/TutorCourseRequest/${requestId}`, data);

export const deleteTutorCourseRequest = (requestId) =>
  API.delete(`/TutorCourseRequest/${requestId}`);

export const getTeachersByClass = (id) => API.get(`/Teaches/class/${id}`);

export const GetsubjectByteacher = (cid,tid) => API.get(`/teaches/subject/${cid}/${tid}`);

export const  registerPrincipal =(data) => API.post('/Principal', data);

export const getSchoolTutorRequests = (schoolId, status) =>
  API.get(`/Tutor_school_request/school/${schoolId}/${status}`);
 
export const getEntities = (path) => API.get(`/${path}`);
 
export const updateEntity = (path, id, data) => API.put(`/${path}/${id}`, data);
 
export const deleteEntity = (path, id) => API.delete(`/${path}/${id}`);

export const parentgetTutorsByClass = (cid, sid) =>
  API.get(`/Tutor_school_request/tutor-requests/${cid}/${sid}`);


export const bookedschedules = (tuid) =>
  API.get(`/Parent_tutor_request/booked-schedules/${tuid}`);

export const parentsendTutorRequest = (data) => API.post('/Parent_tutor_request', data);

export const getParentRequests = (tuid) =>
  API.get(`/Parent_tutor_request/${tuid}`);

export const updateTutorRequestStatus = (id, status) =>
API.put(`/Parent_tutor_request/update-status/${id}/${status}`);

export const getTutorStudents = (tuid) =>
  API.get(`/UpdateDiary/tutor-view-diary/${tuid}`);

export const getStudentDiarybyTutor = (tuid) =>
  API.get(`/UpdateDiary/tutor-view-diary/${tuid}`);

export const principalsubmitTutorCourse= (data) =>
  API.post('/Tutor_school_request', data);

export const submitTutorCourse = (data) =>
  API.post('/Tutor_school_request/create-by-principal', data);


// 🔹 Upload voice note (returns { voiceNote, voiceUrl })
export const uploadVoice = (uri) => {
    const formData = new FormData();

    formData.append('audio', {
        uri,
        name: `voice_${Date.now()}.m4a`,   // must end in .m4a (backend check)
        type: 'audio/m4a',
    });

    return API.post('/Diary/upload-voice', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        transformRequest: (data) => data,   // stops axios mangling FormData in RN
        timeout: 60000,
    });
};

export default API;