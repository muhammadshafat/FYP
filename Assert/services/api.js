import axios from 'axios';

// Change the host if you test on a device:
//   iOS Simulator    -> http://localhost:5294/api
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
export const getNoteRemarks = (did) =>
  API.get(`/UpdateDiary/notes/${did}/remarks`);
export const addNoteRemark = (did, data) =>
  API.post(`/UpdateDiary/notes/${did}/remarks`, data);
export const updateTeacherNoteStatus = (did, status) =>
  API.put(`/UpdateDiary/notes/${did}/status`, { status });
export const resendTeacherNotes = (data) =>
  API.post('/UpdateDiary/notes/resend', data);

// 🔹 GET all classes (for the dropdown)
export const getAllClasses = () => API.get('/Class');

// 🔹 Student APIs
export const getAllStudents = () => API.get('/Student');
export const addStudent = (data) => API.post('/Student', data);
export const updateStudent = (data) => API.put('/Student', data);
export const deleteStudent = (id) => API.delete(`/Student/${id}`);

// 🔹 GET all teachers (for Assign Teacher dropdown)
export const getAllTeachers = () => API.get('/Teacher');

// 🔹 GET subjects available for a class (for Assign Teacher dropdown)
export const getSubjectsByClass = (cid) => API.get(`/Subject/class/${cid}`);

// 🔹 POST assign a teacher to teach a subject in a class
export const assignTeacher = (data) => API.post('/Teaches', data);
export const getTeachesDetails = () => API.get('/Teaches/details');
export const overwriteSubjectTeacher = (data) =>
  API.put('/Teaches/assign-overwrite', data);
export const deleteTeaches = (id) => API.delete(`/Teaches/${id}`);

export const addTeacher = (data) => API.post('/Teacher', data);
export const updateTeacher = (data) => API.put('/Teacher', data);
export const deleteTeacher = (id) => API.delete(`/Teacher/${id}`);

export const addclass = (data) => API.post('/Class', data);
export const getBaseClasses = (schoolId) =>
  schoolId ? API.get(`/Class/classes/school/${schoolId}`) : API.get('/Class/classes');
export const addBaseClass = (data) => API.post('/Class/classes', data);
export const updateBaseClass = (cid, data) => API.put(`/Class/classes/${cid}`, data);
export const deleteBaseClass = (cid) => API.delete(`/Class/classes/${cid}`);
export const getSubjectsByBaseClass = (cid) => API.get(`/Class/classes/${cid}/subjects`);

export const getClassSections = (schoolId) =>
  schoolId ? API.get(`/Class/sections?schoolId=${schoolId}`) : API.get('/Class/sections');
export const getSectionsByClass = (cid) => API.get(`/Class/${cid}/sections`);
export const addClassSection = (cid, section) =>
  API.post(`/Class/${cid}/sections`, { section });
export const updateClassSection = (csid, section) =>
  API.put(`/Class/sections/${csid}`, { section });
export const deleteClassSection = (csid) => API.delete(`/Class/sections/${csid}`);

export const updateClass = (data) => API.put('/Class', data);
export const updateClassTeacher = (cid, tid) =>
  API.put(`/Class/update-teacher/${cid}/${tid}`);
export const updateClassTeachers = (items) =>
  API.put('/Class/update-teachers', items);

export const getAllSubjects = () => API.get('/Subject');
export const updateSubject = (data) => API.put('/Subject', data);

export const addParent = (data) => API.post('/Parent', data);
export const getAllParents = () => API.get('/Parent');
export const updateParent = (data) => API.put('/Parent', data);
export const deleteParent = (id) =>
  API.delete(`/Parent/${encodeURIComponent(String(id))}`);

export const addtutor = (data) => API.post('/Tutor', data);
export const addTeacherAsTutor = (tid) => API.post(`/Tutor/from-teacher/${tid}`);
export const updateTutor = (id, data) => API.put(`/Tutor/${id}`, data);
export const deleteTutor = (id) => API.delete(`/Tutor/${id}`);

// 🔹 Tutor & Request APIs
export const getAllTutors = () => API.get('/Tutor');
export const getTutorsByClass = (cid) => API.get(`/Tutor/by-class/${cid}`);
export const getTutorFlexibleHours = (tuid) =>
  API.get(`/Tutor/${tuid}/flexible-hours`);
export const saveTutorFlexibleHours = (tuid, slots) =>
  API.put(`/Tutor/${tuid}/flexible-hours`, { slots });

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
export const GetsubjectByteacher = (cid, tid) => API.get(`/teaches/subject/${cid}/${tid}`);

export const registerPrincipal = (data) => API.post('/Principal', data);

export const getSchoolTutorRequests = (schoolId, status) =>
  API.get(`/Tutor_school_request/school/${schoolId}/${status}`);
export const getTutorSchoolRequestsByTutor = (tutorId) =>
  API.get(`/Tutor_school_request/tutor/${tutorId}`);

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

export const deleteParentRequest = (id) =>
  API.delete(`/Parent_tutor_request/${id}`);

export const getTutorStudents = (tuid) =>
  API.get(`/Tutor/${tuid}/students`);

export const removeTutorStudent = (tuid, sid) =>
  API.delete(`/Tutor/${tuid}/students/${sid}`);

export const getStudentDiarybyTutor = (tuid) =>
  API.get(`/UpdateDiary/tutor-view-diary/${tuid}`);

export const principalsubmitTutorCourse = (data) =>
  API.post('/Tutor_school_request', data);

export const submitTutorCourse = (data) =>
  API.post('/Tutor_school_request/create-by-principal', data);

// Principal sends fee reminder or targeted announcement
export const sendPrincipalNotification = (data) =>
  API.post('/Notification/multiple', data);

export const sendTargetedNotification = (data) =>
  API.post('/Notification/targeted', data);

export function getPrincipalNotificationBatches(principalId) {
  if (principalId) {
    return API.get('/Notification/batches?principalId=' + encodeURIComponent(String(principalId)));
  }
  return API.get('/Notification/batches');
}

export const updateNotificationRecipientStatus = (recordId, status, remarks) =>
  API.put(`/Notification/records/${recordId}/status`, { status, remarks });

export function recallNotificationBatch(batchId, payload) {
  return API.post('/Notification/batches/' + batchId + '/recall', payload || {});
}

export function getRecipientNotifications(recipientRole, recipientId) {
  const role = encodeURIComponent(String(recipientRole).trim().toLowerCase());
  const id = encodeURIComponent(String(recipientId).trim());
  return API.get('/Notification/recipient/' + role + '/' + id);
}

export function markNotificationRead(notificationId) {
  return API.put('/Notification/mark-read/' + encodeURIComponent(String(notificationId)));
}

// 🔹 Complaints APIs
export const getComplaintClassContext = (csid) =>
  API.get(`/Complaints/class-context/${csid}`);
export const submitComplaint = (data) =>
  API.post('/Complaints', data);

export function getParentComplaints(pid, sid) {
  const parentId = encodeURIComponent(String(pid));
  if (sid) {
    return API.get('/Complaints/parent/' + parentId + '?sid=' + encodeURIComponent(String(sid)));
  }
  return API.get('/Complaints/parent/' + parentId);
}

export function getPrincipalComplaints(status) {
  if (status && status !== 'All') {
    return API.get('/Complaints/principalcomplaint?status=' + encodeURIComponent(status));
  }
  return API.get('/Complaints/principalcomplaint');
}

export function getTeacherComplaints(tid, status) {
  if (status && status !== 'All') {
    return API.get('/Complaints/teachercomplaint/' + tid + '?status=' + encodeURIComponent(status));
  }
  return API.get('/Complaints/teachercomplaint/' + tid);
}
export const updateComplaintStatus = (cid, status, response) =>
  API.put(`/Complaints/${cid}/status`, { status, response });
export const deleteComplaint = (cid) =>
  API.delete(`/Complaints/${cid}`);

// Helper to make sure local file URIs have the proper "file://" prefix
function normalizeLocalFileUri(rawUri) {
  let fileUri = String(rawUri || '').trim().replace(/^file:\/{4,}/i, 'file:///');
  if (fileUri.startsWith('/')) {
    fileUri = 'file://' + fileUri;
  }
  return fileUri;
}

// Helper to parse a fetch() response and throw a clear error if upload failed
async function parseUploadResponse(response) {
  const rawText = await response.text();
  let parsed = null;
  try {
    if (rawText) {
      parsed = JSON.parse(rawText);
    }
  } catch (e) {
    parsed = rawText;
  }

  if (!response.ok) {
    let errorMessage = 'Upload failed (' + response.status + ')';
    if (parsed && parsed.message) {
      errorMessage = parsed.message;
    } else if (typeof parsed === 'string' && parsed) {
      errorMessage = parsed;
    }
    const err = new Error(errorMessage);
    err.response = { status: response.status, data: parsed };
    throw err;
  }

  return { data: parsed };
}

// 🔹 Upload voice note using native fetch() so React Native sets the multipart boundary properly
export async function uploadVoice(uri) {
  const fileUri = normalizeLocalFileUri(uri);

  let ext = 'm4a';
  const extMatch = fileUri.match(/\.(m4a|mp4|aac)(?:$|\?)/i);
  if (extMatch) {
    ext = extMatch[1].toLowerCase();
  }

  let mimeType = 'audio/mp4';
  if (ext === 'aac') {
    mimeType = 'audio/aac';
  }

  const formData = new FormData();
  formData.append('audio', {
    uri: fileUri,
    name: 'voice_' + Date.now() + '.' + ext,
    type: mimeType,
  });

  const baseUrl = String(API.defaults.baseURL || '').replace(/\/+$/, '');
  const response = await fetch(baseUrl + '/Diary/upload-voice', {
    method: 'POST',
    body: formData,
    headers: {
      Accept: 'application/json',
    },
  });

  return parseUploadResponse(response);
}

// 🔹 Build full image URL from a stored relative path (e.g. uploads/students/abc.jpg)
export function getStudentImageUrl(picturePath) {
  if (!picturePath) {
    return null;
  }
  const value = String(picturePath).trim();
  if (!value) {
    return null;
  }
  if (/^(https?:|file:|content:|data:)/i.test(value)) {
    return value;
  }
  const host = String(API.defaults.baseURL || '')
    .replace(/\/api\/?$/i, '')
    .replace(/\/$/, '');
  return host + '/' + value.replace(/^\/+/, '');
}

// 🔹 Upload student picture using native fetch() for reliable multipart form upload
export async function uploadStudentPicture(asset) {
  let rawUri = null;
  if (typeof asset === 'string') {
    rawUri = asset;
  } else if (asset && asset.uri) {
    rawUri = asset.uri;
  }

  if (!rawUri) {
    throw new Error('Please select a picture first.');
  }

  const fileUri = normalizeLocalFileUri(rawUri);

  let fileName = 'student_' + Date.now() + '.jpg';
  if (typeof asset === 'object' && asset && asset.fileName) {
    fileName = asset.fileName;
  }

  let mimeType = 'image/jpeg';
  if (typeof asset === 'object' && asset && asset.type) {
    mimeType = asset.type;
  } else if (fileName.toLowerCase().endsWith('.png')) {
    mimeType = 'image/png';
  }

  const formData = new FormData();
  formData.append('image', {
    uri: fileUri,
    name: fileName,
    type: mimeType,
  });

  const baseUrl = String(API.defaults.baseURL || '').replace(/\/+$/, '');
  const response = await fetch(baseUrl + '/Student/upload-picture', {
    method: 'POST',
    body: formData,
    headers: {
      Accept: 'application/json',
    },
  });

  return parseUploadResponse(response);
}

export default API;
