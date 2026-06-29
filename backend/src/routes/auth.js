const express = require('express');
const router = express.Router();
const { register, login, refresh, getMe, sendSmsOtp, verifySmsOtp } = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.post('/refresh', refresh);
router.get('/me', authenticate, getMe);
router.post('/send-sms', sendSmsOtp);
router.post('/verify-sms', verifySmsOtp);

module.exports = router;
