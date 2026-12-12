// 会话有效性校验：令牌里的账号必须仍然存在，且令牌版本号与库中一致。
// 删号 → 查不到行；改密 → 版本号已 +1；两种情况都拒绝，旧令牌立即失效。
const AppError = require('@errors/AppError');
const { Admin } = require('@models');

async function loadSessionAdmin(adminId, tokenVersion) {
  if (!Number.isSafeInteger(adminId) || adminId <= 0) {
    throw new AppError(401, '登录状态已失效，请重新登录');
  }

  const admin = await Admin.findByPk(adminId, {
    attributes: ['admin_id', 'admin_name', 'admin_role', 'token_version']
  });

  if (!admin || admin.token_version !== tokenVersion) {
    throw new AppError(401, '登录状态已失效，请重新登录');
  }

  return admin;
}

module.exports = { loadSessionAdmin };
