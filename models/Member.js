const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  period: { type: Number, required: true },
  baseAmount: { type: Number, required: true },
  compoundAmount: { type: Number, required: true },
  totalAmount: { type: Number, required: true },
  dueDate: { type: Date },
  paid: { type: Boolean, default: false },
  paidAt: { type: Date }
});

const memberSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  chitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chit', required: true },

  name: { type: String, required: true },
  mobile: { type: String, required: true },

  payments: { type: [paymentSchema], default: [] },

  status: { type: String, enum: ['active', 'cancelled'], default: 'active' }

}, { timestamps: true });

memberSchema.index({ ownerId: 1 });
memberSchema.index({ chitId: 1 });

module.exports = mongoose.model('Member', memberSchema);
