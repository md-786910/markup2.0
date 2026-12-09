const mongoose = require('mongoose');

const blogCategorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true, unique: true, maxlength: 80 },
  description: { type: String, default: '', trim: true, maxlength: 500 },
  image: { type: String, default: null }, // stored path "uploads/<uuid>.<ext>"
  seoTitle: { type: String, default: '', trim: true, maxlength: 70 },
  seoDescription: { type: String, default: '', trim: true, maxlength: 170 },
}, { timestamps: true });

module.exports = mongoose.model('BlogCategory', blogCategorySchema);
