const SalesPromoCode = require('../models/sales-department/SalesPromoCode');
const { createPromoCodesRouter } = require('../services/promo-codes/createPromoCodesRouter');

module.exports = createPromoCodesRouter(SalesPromoCode);
