const { parseUserAgent, normalizeReferrer } = require('@utils/visitMeta');

function visitLogVO(visit) {
  const post = visit.Post || visit.post || null;
  const { device, browser } = parseUserAgent(visit.user_agent);
  const {
    key: referrerKey,
    label: referrerLabel,
    isInternal: isInternalReferrer
  } = normalizeReferrer(visit.referrer);
  return {
    id: visit.visit_id,
    postId: visit.post_id,
    postTitle: post ? post.post_title : null,
    ip: visit.ip_address,
    userAgent: visit.user_agent || null,
    device,
    browser,
    referrer: visit.referrer || null,
    referrerKey,
    referrerLabel,
    isInternalReferrer,
    path: visit.page_path,
    createdAt: visit.createdAt
  };
}

function visitLogsVO(visits) {
  return visits.map(visitLogVO);
}

function visitStatsVO({ todayPV, todayUV, totalPV, totalUV }) {
  return { todayPV, todayUV, totalPV, totalUV };
}

function visitOverviewVO({
  dateRange,
  excludeBot,
  periodPV,
  periodUV,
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
  retentionDays
}) {
  return {
    dateRange,
    excludeBot,
    periodPV,
    periodUV,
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
    retentionDays
  };
}

module.exports = { visitLogVO, visitLogsVO, visitStatsVO, visitOverviewVO };
