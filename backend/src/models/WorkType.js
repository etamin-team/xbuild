const mongoose = require('mongoose');

const workTypeSchema = new mongoose.Schema({
  tenantId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name:      { type: String, required: true, trim: true },
  groupName: { type: String, required: true, trim: true },
  zone:      { type: String, enum: ['ichki', 'tashqi', 'koridor'], default: 'ichki' },
  unit:      { type: String, default: 'м²', trim: true },
  sortOrder: { type: Number, default: 0 },
  isActive:  { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

workTypeSchema.index({ tenantId: 1, name: 1, groupName: 1, zone: 1 }, { unique: true });

module.exports = mongoose.model('WorkType', workTypeSchema);
