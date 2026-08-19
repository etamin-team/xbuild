const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const permissionSchema = new mongoose.Schema({
  resource: String,
  actions: [{ type: String, enum: ['view', 'create', 'edit', 'delete', 'export'] }]
}, { _id: false });

const userSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  firstName: { type: String, required: true, trim: true },
  lastName: { type: String, required: true, trim: true },
  phone: { type: String },
  avatar: { type: String },
  role: {
    type: String,
    enum: ['super_admin', 'admin', 'supervisor', 'foreman', 'storekeeper', 'supplier_head', 'sales_manager', 'viewer', 'accountant', 'usta', 'quality_inspector', 'naryadchik'],
    required: true
  },
  customPermissions: [permissionSchema],
  assignedProjects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }],
  assignedBlocks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }],
  assignedWarehouses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' }],
  isActive: { type: Boolean, default: true },
  lastLogin: { type: Date },
  refreshTokens: [{ token: String, createdAt: Date, expiresAt: Date }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  passwordResetToken: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  defaultCommissionRate: { type: Number, default: 0 }
}, { timestamps: true });

userSchema.index({ tenantId: 1, email: 1 }, { unique: true });
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

userSchema.methods.comparePassword = async function(password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.pre('save', async function() {
  if (this.isModified('passwordHash')) {
    this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
  }
});

userSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.refreshTokens;
  delete obj.passwordResetToken;
  delete obj.passwordResetExpires;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
