const router = require('express').Router();
const mongoose = require('mongoose');
const multer = require('multer');
const blog = require('../controllers/blogAdmin.controller');
const { createUploadStorage } = require('../utils/fileStorage');
const { TYPES } = require('../utils/blog/images');

// Mounted by admin.routes.js under /api/admin/blog, after adminAuth(): every
// admin (superadmin and support) manages the blog.

const notFoundUnlessId = (req, res, next, id) => (mongoose.isValidObjectId(id) ? next() : res.status(404).json({ message: 'Not found' }));
for (const name of ['postId', 'termId', 'mediaId']) router.param(name, notFoundUnlessId);

// Blog images: JPEG, PNG, WebP up to 5 MB in the normal upload storage. The
// extension comes from the mimetype; the controller then checks the bytes.
const imageUpload = multer({
  storage: createUploadStorage({ subdir: '', extensionFor: (mimetype) => TYPES[mimetype] }),
  fileFilter: (req, file, cb) => cb(null, Object.prototype.hasOwnProperty.call(TYPES, file.mimetype)),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

router.get('/stats', blog.getStats);
router.get('/slug', blog.slugPreview);

router.get('/posts', blog.listPosts);
router.post('/posts', blog.createPost);
router.get('/posts/:postId', blog.getPost);
router.put('/posts/:postId', blog.updatePost);
router.patch('/posts/:postId/status', blog.setPostStatus);
router.delete('/posts/:postId', blog.deletePost);

for (const [path, h] of [['categories', blog.categories], ['tags', blog.tags], ['authors', blog.authors]]) {
  router.get(`/${path}`, h.list);
  router.post(`/${path}`, h.create);
  router.put(`/${path}/:termId`, h.update);
  router.delete(`/${path}/:termId`, h.remove);
}

router.get('/media', blog.listMedia);
router.post('/media', imageUpload.single('file'), blog.uploadMedia);
router.patch('/media/:mediaId', blog.updateMedia);
router.delete('/media/:mediaId', blog.deleteMedia);

module.exports = router;
