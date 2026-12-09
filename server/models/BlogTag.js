const mongoose = require('mongoose');

const blogTagSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  slug: { type: String, required: true, unique: true, maxlength: 60 },
  description: { type: String, default: '', trim: true, maxlength: 300 },
}, { timestamps: true });

module.exports = mongoose.model('BlogTag', blogTagSchema);
