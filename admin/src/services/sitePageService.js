import api from './api';

// Landing pages of the website (kind 'site-pages') and the texts of the emails
// (kind 'emails'): every admin can use these
export const getSitePagesApi = () => api.get('/admin/site-pages');
export const getEmailsApi = () => api.get('/admin/emails');
export const getSitePageApi = (kind, key) => api.get(`/admin/${kind}/${key}`);
export const updateSitePageApi = (kind, key, data) => api.put(`/admin/${kind}/${key}`, data);
export const getSitePageVersionApi = (kind, key, version) => api.get(`/admin/${kind}/${key}/versions/${version}`);
export const previewEmailApi = (key, section, content) => api.post(`/admin/emails/${key}/preview`, { section, content });
