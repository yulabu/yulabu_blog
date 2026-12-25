// B 站追番服务：内存缓存 + 请求单飞 + 失败回退旧缓存（stale-while-error）。
// 零建表、零后台：追番数据完全由 B 站驱动，前台只读本地 /api/watch。
const watchConfig = require('@config/watch');
const { fetchAllBangumi } = require('@services/watch/bili');
const { infoLine, warnTagLine } = require('@utils/log');

const CACHE_TTL_MS = 30 * 60 * 1000;
const ERROR_RETRY_MS = 2 * 60 * 1000;

let cache = null; // { items: [], fetchedAt: number }
let lastFailedAt = 0;
let inflight = null;

function computeStats(items) {
  const stats = { all: items.length, doing: 0, done: 0, wish: 0 };
  for (const item of items) {
    if (item.status === 'doing') stats.doing += 1;
    else if (item.status === 'done') stats.done += 1;
    else if (item.status === 'wish') stats.wish += 1;
  }
  return stats;
}

async function loadAllBangumi() {
  if (!watchConfig.enabled) {
    return { items: [], fetchedAt: null };
  }

  const now = Date.now();
  if (cache && now - cache.fetchedAt < CACHE_TTL_MS) {
    return cache;
  }
  // 刚失败过且在退避窗口内：有旧缓存直接先返回旧缓存，避免连打上游
  if (cache && lastFailedAt && now - lastFailedAt < ERROR_RETRY_MS) {
    return cache;
  }

  if (!inflight) {
    inflight = (async () => {
      try {
        const items = await fetchAllBangumi({
          uid: watchConfig.uid,
          sessdata: watchConfig.sessdata
        });
        cache = { items, fetchedAt: Date.now() };
        lastFailedAt = 0;
        console.log(infoLine('watch', `同步 B 站追番成功，共 ${items.length} 部`));
        return cache;
      } catch (err) {
        lastFailedAt = Date.now();
        console.warn(warnTagLine('watch', `拉取 B 站追番失败: ${err.message}`));
        if (cache) return cache;
        return { items: [], fetchedAt: null, failed: true };
      } finally {
        inflight = null;
      }
    })();
  }

  return inflight;
}

async function listWatches({ status = 'all', page = 1, pageSize = 24, offset = 0 }) {
  if (!watchConfig.enabled) {
    return {
      enabled: false,
      items: [],
      total: 0,
      page,
      pageSize,
      stats: { all: 0, doing: 0, done: 0, wish: 0 },
      fetchedAt: null
    };
  }

  const data = await loadAllBangumi();
  const allItems = data.items || [];
  const stats = computeStats(allItems);
  const filtered = status === 'all' ? allItems : allItems.filter((item) => item.status === status);
  const items = filtered.slice(offset, offset + pageSize);

  return {
    enabled: true,
    items,
    total: filtered.length,
    page,
    pageSize,
    stats,
    fetchedAt: data.fetchedAt || null
  };
}

module.exports = { listWatches };
