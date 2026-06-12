const mongoose = require('mongoose');

const chitSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  planId: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan', required: true },

  chitName: { type: String, required: true },
  frequency: { type: String, enum: ['week', 'month'], required: true },
  totalPeriods: { type: Number, required: true },

  startAmount: { type: Number, required: true },
  compoundAmount: { type: Number, required: true },

  startDate: { type: Date },
  schedule: { type: [Date], default: [] }
}, { timestamps: true });

chitSchema.index({ ownerId: 1 });
chitSchema.index({ planId: 1 });

module.exports = mongoose.model('Chit', chitSchema);
