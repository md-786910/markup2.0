const mongoose = require('mongoose');

// Every saved version of a landing page (same shape as SitePage), so an earlier
// one can be brought back. The controller keeps the latest 30 of each page.
const sitePageRevisionSchema = new mongoose.Schema({
  key: { type: String, required: true },
  version: { type: Number, required: true },
  content: { type: mongoose.Schema.Types.Mixed, default: {} },
  seo: { type: mongoose.Schema.Types.Mixed, default: {} },
  adminName: { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false }, minimize: false });

sitePageRevisionSchema.index({ key: 1, version: -1 });

module.exports = mongoose.model('SitePageRevision', sitePageRevisionSchema);
