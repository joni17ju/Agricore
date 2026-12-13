import { api } from './apiClient.js';

export const listInstructorCourseAccess = () => api.get('/users/instructors/course-access');
export const setInstructorCourseAccess = (userId, canEditCourseContent) => api.patch(`/users/${userId}/course-access`, { canEditCourseContent });
export const getInstructorAccessCodeStatus = () => api.get('/users/instructor-access-code/status');
export const rotateInstructorAccessCode = () => api.post('/users/instructor-access-code', {});
