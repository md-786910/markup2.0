import api from './api';

// Blog management (/api/admin/blog): every admin can use these
export const getBlogStatsApi = () => api.get('/admin/blog/stats');

export const getBlogPostsApi = (params) => api.get('/admin/blog/posts', { params });
export const getBlogPostApi = (id) => api.get(`/admin/blog/posts/${id}`);
export const createBlogPostApi = (data) => api.post('/admin/blog/posts', data);
export const updateBlogPostApi = (id, data) => api.put(`/admin/blog/posts/${id}`, data);
export const setBlogPostStatusApi = (id, status, publishedAt) => api.patch(`/admin/blog/posts/${id}/status`, { status, ...(publishedAt !== undefined ? { publishedAt } : {}) });
export const deleteBlogPostApi = (id) => api.delete(`/admin/blog/posts/${id}`);

// kind: 'categories' | 'tags' | 'authors'
export const getBlogTermsApi = (kind) => api.get(`/admin/blog/${kind}`);
export const createBlogTermApi = (kind, data) => api.post(`/admin/blog/${kind}`, data);
export const updateBlogTermApi = (kind, id, data) => api.put(`/admin/blog/${kind}/${id}`, data);
export const deleteBlogTermApi = (kind, id, detach = false) => api.delete(`/admin/blog/${kind}/${id}`, { params: detach ? { detach: 'true' } : {} });

export const getBlogMediaApi = (params) => api.get('/admin/blog/media', { params });
export const uploadBlogMediaApi = (file, alt = '') => {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('alt', alt);
  return api.post('/admin/blog/media', fd);
};
export const updateBlogMediaApi = (id, alt) => api.patch(`/admin/blog/media/${id}`, { alt });
export const deleteBlogMediaApi = (id) => api.delete(`/admin/blog/media/${id}`);
