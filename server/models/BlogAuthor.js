const mongoose = require('mongoose');

// Byline shown on blog posts. Kept apart from AdminUser: the admin team is who
// edits the blog, an author is who the public sees (and may not be an admin).
const blogAuthorSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true, unique: true, maxlength: 80 },
  role: { type: String, default: '', trim: true, maxlength: 80 },
  bio: { type: String, default: '', trim: true, maxlength: 600 },
  photo: { type: String, default: null }, // stored path "uploads/<uuid>.<ext>"
}, { timestamps: true });

module.exports = mongoose.model('BlogAuthor', blogAuthorSchema);
