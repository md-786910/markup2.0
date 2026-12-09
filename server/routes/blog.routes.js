const router = require('express').Router();
const blog = require('../controllers/blogPublic.controller');

// Public blog API for the website: published posts only (/api/blog)
router.get('/posts', blog.listPosts);
router.get('/posts/:slug', blog.getPost);
router.get('/categories', blog.listCategories);
router.get('/tags', blog.listTags);

module.exports = router;
