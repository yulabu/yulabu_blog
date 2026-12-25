// B 站追番配置——config/ 的「运维经 env 定」半边（env.js 原始值 → 可用值）。
// 内部 TTL / 分页上限 / 超时等实现常量随代码走，放在 services/watch/ 顶部。
const env = require('@config/env');

function parseUid(raw) {
  const s = String(raw || '').trim();
  return /^\d+$/.test(s) ? s : '';
}

const uid = parseUid(env.watch.uid);

module.exports = {
  uid,
  sessdata: String(env.watch.sessdata || '').trim(),
  enabled: Boolean(uid)
};
