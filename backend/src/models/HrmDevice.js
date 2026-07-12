const mongoose = require('mongoose');

// A registered attendance terminal / kiosk (e.g. a Face ID scanner at an entrance).
// The device authenticates with its `token` (x-device-token header) instead of a
// user login, so it can post check-in/out events for that tenant.
const hrmDeviceSchema = new mongoose.Schema({
  tenantId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  name:       { type: String, required: true },        // "Bosh kirish", "Ombor eshigi"
  location:   { type: String, default: '' },
  token:      { type: String, required: true, unique: true, index: true },
  active:     { type: Boolean, default: true },
  lastSeenAt: { type: Date, default: null },
  createdBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('HrmDevice', hrmDeviceSchema);
