const PromoCode = require('../models/PromoCode');
const { createPromoCodesRouter } = require('../services/promo-codes/createPromoCodesRouter');

module.exports = createPromoCodesRouter(PromoCode);
