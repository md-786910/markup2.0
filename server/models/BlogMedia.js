const mongoose = require('mongoose');

// Images uploaded for the blog (featured images, images in posts, category
// images, author photos). The file lives in the normal upload storage
// (utils/fileStorage.js); this keeps its metadata so the library can list it
// and refuse to delete an image a post still uses.
const blogMediaSchema = new mongoose.Schema({
  path: { type: String, required: true, unique: true }, // "uploads/<uuid>.<ext>"
  originalName: { type: String, default: '', maxlength: 200 },
  mimetype: { type: String, required: true },
  size: { type: Number, required: true },
  width: { type: Number, default: null },
  height: { type: Number, default: null },
  alt: { type: String, default: '', trim: true, maxlength: 200 },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser', default: null },
}, { timestamps: true });

blogMediaSchema.index({ createdAt: -1 });

module.exports = mongoose.model('BlogMedia', blogMediaSchema);
