const mongoose = require('mongoose');

const systemConfigSchema = new mongoose.Schema({
  _key: { type: String, default: 'global', unique: true },
  smsProvider: { type: String, enum: ['eskiz', 'textup'], default: 'eskiz' },
}, { timestamps: true });

systemConfigSchema.statics.getConfig = async function () {
  let cfg = await this.findOne({ _key: 'global' });
  if (!cfg) cfg = await this.create({ _key: 'global' });
  return cfg;
};

module.exports = mongoose.model('SystemConfig', systemConfigSchema);
