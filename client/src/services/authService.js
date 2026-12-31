import api from './api';

export const loginApi = (email, password) =>
  api.post('/auth/login', { email, password });

export const validateEmailApi = (email) =>
  api.post('/auth/validate-email', { email });

export const sendOtpApi = (email) =>
  api.post('/auth/send-otp', { email });

export const verifyOtpApi = (email, otp) =>
  api.post('/auth/verify-otp', { email, otp });

// orgName (onboarding): the new organization is created in the same request
export const signupApi = (name, email, password, invitationToken, orgName, acceptTerms) =>
  api.post('/auth/signup', { name, email, password, invitationToken, orgName, acceptTerms });

export const getMeApi = () =>
  api.get('/auth/me');

// Ends the session on the server. The token is passed explicitly: the caller
// removes it from storage right after, before the request interceptor runs.
export const logoutApi = (token) =>
  api.post('/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } });

export const forgotPasswordApi = (email) =>
  api.post('/auth/forgot-password', { email });

export const resetPasswordApi = (token, password) =>
  api.post(`/auth/reset-password/${token}`, { password });

export const updateProfileApi = (data) =>
  api.patch('/auth/profile', data);

export const changePasswordApi = (currentPassword, newPassword) =>
  api.patch('/auth/change-password', { currentPassword, newPassword });

export const uploadAvatarApi = (formData) =>
  api.post('/auth/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

// The password confirms the deletion (a wrong one is a 400, not a 401)
export const deleteAccountApi = (password) =>
  api.delete('/auth/account', { data: { password } });

export const updateOrganizationApi = (formData) =>
  api.patch('/auth/organization', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const exportOrganizationApi = () =>
  api.get('/auth/organization/export', { responseType: 'blob' });

export const requestOrganizationDeletionApi = (password, confirmName) =>
  api.post('/auth/organization/delete', { password, confirmName });

export const cancelOrganizationDeletionApi = () =>
  api.post('/auth/organization/cancel-deletion');

export const getOrgActivityApi = (page = 1, limit = 30) =>
  api.get('/auth/organization/activity', { params: { page, limit } });
