const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    required: true,
    select: false,
  },
  role: {
    type: String,
    enum: ['superadmin', 'owner', 'admin', 'member', 'guest'],
    default: 'member',
  },
  organization: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    default: null,
  },
  avatar: {
    type: String,
    default: null,
  },
  sessionToken: {
    type: String,
    default: null,
  },
  lastSeen: {
    type: Date,
    default: null,
  },
  lastLoginIp: {
    type: String,
    default: null,
  },
  lastLoginLocation: {
    city: { type: String, default: null },
    region: { type: String, default: null },
    country: { type: String, default: null },
  },
  // When they agreed to the Terms and Privacy policy (sign-up checkbox); null
  // for accounts from before the checkbox
  termsAcceptedAt: {
    type: Date,
    default: null,
  },
  signupIp: {
    type: String,
    default: null,
  },
  signupLocation: {
    city: { type: String, default: null },
    region: { type: String, default: null },
    country: { type: String, default: null },
  },
  resetPasswordToken: {
    type: String,
    select: false,
  },
  resetPasswordExpires: {
    type: Date,
    select: false,
  },
  // false = unsubscribed from all collaboration notification emails
  emailNotificationsEnabled: {
    type: Boolean,
    default: true,
  },
  mutedProjectEmails: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    default: [],
  }],
}, { timestamps: true });

userSchema.pre('save', async function () {
  if (!this.isModified('passwordHash')) return;
  this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
});

userSchema.methods.comparePassword = async function (candidate) {
  return bcrypt.compare(candidate, this.passwordHash);
};

userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.sessionToken;
  return obj;
};

// Member/guest counts and org listings filter by organization
userSchema.index({ organization: 1, role: 1 });
// Password reset looks the user up by the hashed token (auth.controller resetPassword)
userSchema.index({ resetPasswordToken: 1 }, { sparse: true });

module.exports = mongoose.model('User', userSchema);
