const mongoose = require('mongoose');

const historySchema = new mongoose.Schema({
  date: { type: Date, required: true },
  type: { type: String, enum: ['hire', 'promotion', 'transfer', 'salary_change', 'termination', 'other'], default: 'other' },
  fromPosition: { type: String },
  toPosition: { type: String },
  fromDepartment: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmDepartment' },
  toDepartment: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmDepartment' },
  fromSalary: { type: Number },
  toSalary: { type: Number },
  note: { type: String },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { _id: true });

const fileSchema = new mongoose.Schema({
  name: { type: String, required: true },
  url: { type: String, required: true },
  mimeType: { type: String },
  size: { type: Number, default: 0 },
  category: {
    type: String,
    enum: ['photo', 'passport', 'contract', 'diploma', 'certificate', 'resume', 'other'],
    default: 'other',
  },
  uploadedAt: { type: Date, default: Date.now },
}, { _id: true });

const hrmEmployeeSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },

  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  middleName: { type: String },
  birthDate: { type: Date },
  gender: { type: String, enum: ['male', 'female', 'other'] },
  phone: { type: String },
  phoneSecondary: { type: String },
  email: { type: String },
  address: { type: String },
  passportNumber: { type: String },
  passportIssued: { type: String },
  pinfl: { type: String },
  photo: { type: String },
  employeeFiles: [fileSchema],

  employeeCode: { type: String },
  departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'HrmDepartment' },
  position: { type: String },
  contractType: { type: String, enum: ['full_time', 'part_time', 'contract', 'intern'], default: 'full_time' },
  hireDate: { type: Date },
  terminationDate: { type: Date },
  status: { type: String, enum: ['active', 'on_leave', 'terminated', 'probation'], default: 'active' },

  baseSalary: { type: Number, default: 0 },
  currency: { type: String, default: 'UZS' },

  salaryType: { type: String, enum: ['fixed', 'percent', 'mixed'], default: 'fixed' },

  commissionPercent: { type: Number, default: 0 },

  kpiPlan: { type: Number, default: 0 },
  kpiType: { type: String, enum: ['sales', 'activity'], default: 'sales' },

  bonusAt70: { type: Number, default: 0 },
  bonusAt100: { type: Number, default: 0 },

  bonusTiers: [{
    _id: false,
    minPercent:  { type: Number, required: true },
    bonusAmount: { type: Number, required: true },
  }],

  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

  // Face ID enrollment (recognition/matching happens on the scanner device;
  // the server just stores the reference embedding + photo).
  faceDescriptor: { type: [Number], default: undefined }, // e.g. 128-d face embedding
  faceEnrolledAt: { type: Date, default: null },

  history: [historySchema],

  emergencyContact: {
    name: { type: String },
    phone: { type: String },
    relation: { type: String },
  },
  notes: { type: String },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

hrmEmployeeSchema.index({ tenantId: 1, employeeCode: 1 }, { sparse: true });

module.exports = mongoose.model('HrmEmployee', hrmEmployeeSchema);
