/** TZ §4.1d — no silent un-approve. Revoke is explicit (admin). */

const APPROVED_LOCKED_STAGE =
  'Тасдиқланган босқич сметасини ўзгартириш учун аввал тасдиқни бекор қилинг. Бекор қилинса омбор лимитлари ўчирилиши мумкин.';

const APPROVED_LOCKED_FLOOR =
  'Тасдиқланган қават сметасини ўзгартириш учун аввал тасдиқни бекор қилинг. Бекор қилинса омбор қават лимити ўчирилади.';

function wantsConfirmRevoke(body) {
  return Boolean(body && (body.confirmRevoke === true || body.confirmRevoke === 'true'));
}

function canRevokeApproval(user) {
  return user && ['admin', 'super_admin'].includes(user.role);
}

function isApprovedStatus(status) {
  return status === 'approved';
}

module.exports = {
  APPROVED_LOCKED_STAGE,
  APPROVED_LOCKED_FLOOR,
  wantsConfirmRevoke,
  canRevokeApproval,
  isApprovedStatus,
};
