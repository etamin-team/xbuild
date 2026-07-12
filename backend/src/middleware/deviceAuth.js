const HrmDevice = require('../models/HrmDevice');

// Authenticates an attendance terminal / Face ID kiosk via its device token
// (sent in the `x-device-token` header). Resolves the tenant from the token so
// the scanner can post check-in/out events without a user login.
const deviceAuth = async (req, res, next) => {
  try {
    const token = req.headers['x-device-token'];
    if (!token) {
      return res.status(401).json({ success: false, message: 'No device token provided' });
    }
    const device = await HrmDevice.findOne({ token, active: true });
    if (!device) {
      return res.status(401).json({ success: false, message: 'Invalid or inactive device' });
    }
    req.device = device;
    req.tenantId = device.tenantId;
    // Best-effort heartbeat; never blocks the request.
    HrmDevice.updateOne({ _id: device._id }, { lastSeenAt: new Date() }).catch(() => {});
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Device authentication failed' });
  }
};

module.exports = { deviceAuth };
