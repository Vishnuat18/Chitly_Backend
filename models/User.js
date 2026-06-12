const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String }, // Optional for Google users
  name: { type: String, required: true },
  role: { type: String, default: 'owner' }, // every user is chit owner

  // Google OAuth fields
  googleId: { type: String, unique: true, sparse: true },
  authProvider: { type: String, enum: ['local', 'google'], default: 'local' },

  // Profile Fields
  companyName: { type: String },
  mobile: { type: String },
  country: { type: String },
  state: { type: String },
  city: { type: String },
  profileComplete: { type: Boolean, default: false },
  profileImage: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
