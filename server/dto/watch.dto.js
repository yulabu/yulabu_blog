const { paginateBySize } = require('./common.dto');

const ALLOWED_STATUS = new Set(['all', 'doing', 'done', 'wish']);

function listWatchDTO(query) {
  const { page, pageSize, offset } = paginateBySize(query || {}, 24);
  const rawStatus = query && typeof query.status === 'string' ? query.status.trim() : 'all';
  const status = ALLOWED_STATUS.has(rawStatus) ? rawStatus : 'all';
  return { status, page, pageSize, offset };
}

module.exports = { listWatchDTO };
