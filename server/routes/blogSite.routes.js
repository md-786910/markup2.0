const router = require('express').Router();
const site = require('../controllers/blogSite.controller');

// HTML blog pages for the website (/blog/* via nginx, mounted at /api/blog-site)
router.get('/', site.index);
router.get('/sitemap.xml', site.sitemap);
router.get('/category/:slug', site.category);
router.get('/tag/:slug', site.tag);
router.get('/:slug', site.post);
router.use(site.notFound);

module.exports = router;
