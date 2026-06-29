const mongoose = require('mongoose');

const hrmDepartmentSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name: { type: String, required: true },
  code: { type: String },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmDepartment', default: null },
  managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmEmployee', default: null },
  description: { type: String },
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('HrmDepartment', hrmDepartmentSchema);
