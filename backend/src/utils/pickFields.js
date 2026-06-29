/**
 * Pick only allowed keys from a request body (prevents mass-assignment).
 */
function pickAllowedFields(body, allowed) {
  if (!body || typeof body !== 'object') return {};
  const out = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      out[key] = body[key];
    }
  }
  return out;
}

const CLIENT_UPDATE_FIELDS = [
  'firstName', 'lastName', 'middleName', 'phone', 'phone2', 'email', 'address',
  'passportNumber', 'passportIssued', 'birthDate', 'type', 'companyName', 'inn',
  'source', 'status', 'kanbanOrder', 'assignedTo', 'tags', 'notes', 'pinfl',
  'documents', 'activities', 'budget', 'company',
];

const TENANT_PROFILE_FIELDS = [
  'name', 'logo', 'address', 'phone', 'email', 'website', 'industry', 'settings', 'notes',
];

module.exports = {
  pickAllowedFields,
  CLIENT_UPDATE_FIELDS,
  TENANT_PROFILE_FIELDS,
};
