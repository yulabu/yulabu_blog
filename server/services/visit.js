// 访问统计域的服务层：记录 / 列表 / 统计 / 清空。
//
// 判据②：record 一次请求写两张表（visit_log + post.view_count），必须原子——
// 改前是两次独立写，任一步失败会留下「有访问无计数」或「有计数无访问」的偏差。
const { Op, fn, col } = require('sequelize');
const { sequelize, VisitLog, Post, DailyStat } = require('@models');
const { beijingDateStr, shiftDateStr, beijingDayStart } = require('@utils/date');
const { parseUserAgent, normalizeReferrer } = require('@utils/visitMeta');
const { escapeLikePattern } = require('@utils/searchKeywords');

// 访问明细保留天数唯一出处（jobs/visitGc.js 直接复用）
const RETENTION_DAYS = 90;

// 记录一次访问：写明细 + 文章页 PV+1，同一事务
async function record({ postId, ip, userAgent, referrer, pagePath }) {
  await sequelize.transaction(async (t) => {
    await VisitLog.create({
      post_id: postId,
      ip_address: ip,
      user_agent: userAgent,
      referrer,
      page_path: pagePath
    }, { transaction: t });

    if (postId) {
      await Post.increment('view_count', { where: { post_id: postId }, transaction: t });
    }
  });
}

// 明细列表（分页 + 时间窗 + ip / 文章 / 关键词 / 来源 / 仅文章 / 排除爬虫）
// startOffsetDays 由 listVisitsDTO 给出（null / undefined = 不加时间条件，即 all）。
// 启用 excludeBot 或 referrer 时改在内存里用同一套 parseUserAgent / normalizeReferrer 过滤并分页，
// 保证 overview 计数、list total 与表格行口径 100% 一致。
async function list({ limit, offset, startOffsetDays, ip, post_id, q, referrer, onlyPost, excludeBot }) {
  const where = {};
  if (startOffsetDays !== null && startOffsetDays !== undefined) {
    where.created_at = { [Op.gte]: beijingDayStart(shiftDateStr(beijingDateStr(), startOffsetDays)) };
  }
  if (ip) where.ip_address = { [Op.like]: `%${escapeLikePattern(ip)}%` };
  if (post_id) {
    where.post_id = post_id;
  } else if (onlyPost) {
    where.post_id = { [Op.ne]: null };
  }
  if (q) {
    const pattern = `%${escapeLikePattern(q)}%`;
    where[Op.or] = [
      { ip_address: { [Op.like]: pattern } },
      { page_path: { [Op.like]: pattern } },
      { referrer: { [Op.like]: pattern } }
    ];
  }

  const include = { model: Post, as: 'Post', attributes: ['post_id', 'post_title'] };
  const order = [['created_at', 'DESC'], ['visit_id', 'DESC']];

  if (!excludeBot && !referrer) {
    const { rows, count } = await VisitLog.findAndCountAll({
      where,
      include,
      order,
      limit,
      offset
    });
    return { rows, total: count };
  }

  const candidateRows = await VisitLog.findAll({
    where,
    attributes: ['visit_id', 'user_agent', 'referrer'],
    order,
    raw: true
  });
  const matchedIds = [];
  for (const row of candidateRows) {
    if (excludeBot && parseUserAgent(row.user_agent).device === 'bot') {
      continue;
    }
    if (referrer && normalizeReferrer(row.referrer).key !== referrer) {
      continue;
    }
    matchedIds.push(row.visit_id);
  }

  const total = matchedIds.length;
  const pageIds = matchedIds.slice(offset, offset + limit);
  if (pageIds.length === 0) {
    return { rows: [], total };
  }

  const pageRows = await VisitLog.findAll({
    where: { visit_id: { [Op.in]: pageIds } },
    include
  });
  const rowById = new Map(pageRows.map((row) => [row.visit_id, row]));
  const rows = pageIds.map((id) => rowById.get(id)).filter(Boolean);

  return { rows, total };
}

// 统计概览：今日读原始日志（实时、永远在保留期内），
// 历史总量 = 早于北京今日的已归档 daily_stat 之和 + 今日实时，杜绝重复计入或倒挂。
async function stats() {
  const todayStr = beijingDateStr();
  const todayStart = beijingDayStart(todayStr);

  const [todayPV, todayUVResult, histPVRaw, histUVRaw, archivedToday] = await Promise.all([
    VisitLog.count({
      where: { created_at: { [Op.gte]: todayStart } }
    }),
    VisitLog.findAll({
      attributes: [[fn('COUNT', fn('DISTINCT', col('ip_address'))), 'uv']],
      where: { created_at: { [Op.gte]: todayStart } },
      plain: true
    }),
    DailyStat.sum('pv', { where: { stat_date: { [Op.lt]: todayStr } } }),
    DailyStat.sum('uv', { where: { stat_date: { [Op.lt]: todayStr } } }),
    DailyStat.findByPk(todayStr, {
      attributes: ['pv', 'uv'],
      raw: true
    })
  ]);
  const todayUV = todayUVResult ? Number(todayUVResult.get('uv')) : 0;

  // totalUV 是各日去重 UV 之和：长期访客会被逐日重复计入（口径偏大但永不缩水）
  const histPV = Number(histPVRaw) || 0;
  const histUV = Number(histUVRaw) || 0;
  const archivedTodayPV = archivedToday ? Number(archivedToday.pv) || 0 : 0;
  const archivedTodayUV = archivedToday ? Number(archivedToday.uv) || 0 : 0;

  return {
    todayPV,
    todayUV,
    // 今日实时值与当日已归档 daily_stat 取较大者：clear() 后总量不跌破已归档行，正常流量下也不滞后于实时
    totalPV: histPV + Math.max(todayPV, archivedTodayPV),
    totalUV: histUV + Math.max(todayUV, archivedTodayUV)
  };
}

// 只读多维概览：统一时间窗 KPI、趋势折线（补 0 + 今日实时覆写）、热门文章/来源/设备浏览器分布
async function overview({ dateRange, startOffsetDays, trendDays, excludeBot }) {
  const todayStr = beijingDateStr();
  const { todayPV, todayUV, totalPV, totalUV } = await stats();

  const where = {};
  if (startOffsetDays !== null && startOffsetDays !== undefined) {
    where.created_at = { [Op.gte]: beijingDayStart(shiftDateStr(todayStr, startOffsetDays)) };
  }

  const rows = await VisitLog.findAll({
    where,
    attributes: ['post_id', 'ip_address', 'user_agent', 'referrer'],
    raw: true
  });

  let periodPV = 0;
  const periodIpSet = new Set();
  const devices = { desktop: 0, mobile: 0, bot: 0, unknown: 0 };
  const postMap = new Map();
  const refMap = new Map();
  const browserMap = new Map();

  for (const row of rows) {
    const ua = parseUserAgent(row.user_agent);
    if (excludeBot && ua.device === 'bot') continue;

    const ref = normalizeReferrer(row.referrer);
    periodPV += 1;
    if (row.ip_address) periodIpSet.add(row.ip_address);

    if (devices[ua.device] !== undefined) {
      devices[ua.device] += 1;
    } else {
      devices.unknown += 1;
    }

    if (row.post_id != null) {
      let entry = postMap.get(row.post_id);
      if (!entry) {
        entry = {
          postId: row.post_id,
          pv: 0,
          ips: new Set()
        };
        postMap.set(row.post_id, entry);
      }
      entry.pv += 1;
      if (row.ip_address) entry.ips.add(row.ip_address);
    }

    let refEntry = refMap.get(ref.key);
    if (!refEntry) {
      refEntry = { key: ref.key, label: ref.label, isInternal: ref.isInternal, pv: 0 };
      refMap.set(ref.key, refEntry);
    }
    refEntry.pv += 1;

    const browserKey = `${ua.device}::${ua.browser}`;
    let browserEntry = browserMap.get(browserKey);
    if (!browserEntry) {
      browserEntry = { name: ua.browser, device: ua.device, pv: 0 };
      browserMap.set(browserKey, browserEntry);
    }
    browserEntry.pv += 1;
  }

  const topPostEntries = [...postMap.values()]
    .sort((a, b) => b.pv - a.pv || b.ips.size - a.ips.size)
    .slice(0, 8);
  const topIds = topPostEntries.map((entry) => entry.postId);
  const postTitleMap = new Map();
  if (topIds.length > 0) {
    const postRows = await Post.findAll({
      where: { post_id: { [Op.in]: topIds } },
      attributes: ['post_id', 'post_title'],
      raw: true
    });
    for (const post of postRows) {
      const title = typeof post.post_title === 'string' ? post.post_title.trim() : '';
      if (title) {
        postTitleMap.set(post.post_id, post.post_title);
      }
    }
  }
  const topPosts = topPostEntries.map(({ postId, pv, ips }) => ({
    postId,
    title: postTitleMap.get(postId) || `文章 #${postId}`,
    pv,
    uv: ips.size
  }));

  const topReferrers = [...refMap.values()]
    .sort((a, b) => b.pv - a.pv || a.key.localeCompare(b.key))
    .slice(0, 8);

  const topBrowsers = [...browserMap.values()]
    .sort((a, b) => b.pv - a.pv || a.name.localeCompare(b.name))
    .slice(0, 6);

  const trendStartStr = shiftDateStr(todayStr, -(trendDays - 1));
  const dailyRows = await DailyStat.findAll({
    attributes: ['stat_date', 'pv', 'uv'],
    where: { stat_date: { [Op.gte]: trendStartStr, [Op.lt]: todayStr } },
    raw: true
  });
  const dailyMap = new Map(
    dailyRows.map((r) => [
      String(r.stat_date).slice(0, 10),
      { pv: Number(r.pv) || 0, uv: Number(r.uv) || 0 }
    ])
  );

  const trend = [];
  for (let d = trendStartStr; d <= todayStr; d = shiftDateStr(d, 1)) {
    if (d === todayStr) {
      trend.push({ date: d, pv: todayPV, uv: todayUV });
    } else {
      const hit = dailyMap.get(d);
      trend.push({ date: d, pv: hit ? hit.pv : 0, uv: hit ? hit.uv : 0 });
    }
  }

  return {
    dateRange,
    excludeBot,
    periodPV,
    periodUV: periodIpSet.size,
    todayPV,
    todayUV,
    totalPV,
    totalUV,
    trendDays,
    trend,
    topPosts,
    topReferrers,
    devices,
    topBrowsers,
    retentionDays: RETENTION_DAYS
  };
}

// 清空明细；daily_stat 已归档的每日统计与总量不受影响（要重置历史统计须手工清 daily_stat）
async function clear() {
  const count = await VisitLog.count();
  await VisitLog.destroy({ where: {} });
  return count;
}

module.exports = { RETENTION_DAYS, record, list, stats, overview, clear };
