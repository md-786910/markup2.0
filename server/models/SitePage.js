const mongoose = require('mongoose');

// What an admin changed on a landing page. The defaults come with the code
// (content/siteContent.json); only the differences are stored, so a page nobody
// edited keeps following the code. `key` is the page's key there.
const sitePageSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  content: { type: mongoose.Schema.Types.Mixed, default: {} },
  seo: { type: mongoose.Schema.Types.Mixed, default: {} },
  phrase: { type: String, default: '' }, // what people should find the page with in search (admin only)
  version: { type: Number, default: 1 }, // goes up with every save (edit conflicts)
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser', default: null },
  updatedByName: { type: String, default: '' },
}, { timestamps: true, minimize: false });

module.exports = mongoose.model('SitePage', sitePageSchema);
