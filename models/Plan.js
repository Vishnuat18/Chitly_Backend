const mongoose = require('mongoose');

const planSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true } // Diwali, Pongal
}, { timestamps: true });

planSchema.index({ ownerId: 1 });

module.exports = mongoose.model('Plan', planSchema);
