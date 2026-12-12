// 后台请求认证：验签后按 admin_id 查一次库，确认账号仍存在且令牌版本号一致。
// 删号（查不到行）与改密（版本号 +1）因此都能立即让旧令牌失效。
const jwt = require('jsonwebtoken');
const AppError = require('@errors/AppError');
const { secret: jwtSecret, algorithm: jwtAlgorithm } = require('@config/auth');
const { loadSessionAdmin } = require('@services/auth/session');

async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new AppError(401, '未登录，请先登录');
  }

  let payload;
  try {
    payload = jwt.verify(header.slice(7), jwtSecret, { algorithms: [jwtAlgorithm] });
  } catch (error) {
    throw new AppError(401, 'token 无效或已过期');
  }

  const admin = await loadSessionAdmin(payload.admin_id, payload.token_version);

  // 用户名与角色取库里的最新值，不信任令牌里的快照
  req.admin = {
    admin_id: admin.admin_id,
    admin_name: admin.admin_name,
    admin_role: admin.admin_role
  };

  next();
}

// 高敏操作守卫：必须在 requireAuth 之后挂载
function requireSuper(req, res, next) {
  if (req.admin?.admin_role !== 'super') {
    throw new AppError(403, '需要超级管理员权限');
  }
  next();
}

module.exports = requireAuth;
module.exports.requireSuper = requireSuper;
