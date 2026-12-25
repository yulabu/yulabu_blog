// 全项目唯一认识 B 站追番接口的模块：请求、请求头、可选 Cookie、分页与字段归一。
const { warnTagLine } = require('@utils/log');

const API_URL = 'https://api.bilibili.com/x/space/bangumi/follow/list';
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PAGE_SIZE = 20;
const MAX_PAGES = 50;
const PAGE_DELAY_MS = 150;
const TIMEOUT_MS = 10000;

// follow_status：1 想看 / 2 在看 / 3 看过（其他值忽略）
const STATUS_MAP = {
  1: 'wish',
  2: 'doing',
  3: 'done'
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toHttps(raw) {
  const url = String(raw || '').trim();
  if (!url) return null;
  if (url.startsWith('http://')) return `https://${url.slice(7)}`;
  if (url.startsWith('//')) return `https:${url}`;
  return url;
}

// B 站 progress 文案示例："看到第5话 03:12" / "已看完" / "尚未观看" / ""
// 仅在能明确解析出正整数集数时返回，其余一律 null（前端据此隐藏进度条）
function parseProgress(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const match = text.match(/第\s*(\d+)\s*[话集期]/);
  if (!match) return null;
  const ep = Number(match[1]);
  return Number.isSafeInteger(ep) && ep > 0 ? ep : null;
}

function normalizeBangumi(item) {
  if (!item || !item.season_id) return null;
  const status = STATUS_MAP[item.follow_status] || 'wish';
  const totalRaw = Number(item.total_count);
  const totalEps = Number.isSafeInteger(totalRaw) && totalRaw > 0 ? totalRaw : null;
  const progressRaw = parseProgress(item.progress);
  const progress =
    progressRaw !== null ? progressRaw : status === 'done' && totalEps ? totalEps : null;
  const scoreRaw = item.rating && Number(item.rating.score);
  const score = Number.isFinite(scoreRaw) && scoreRaw > 0 ? Number(scoreRaw.toFixed(1)) : null;
  const indexShow =
    item.new_ep && typeof item.new_ep.index_show === 'string'
      ? item.new_ep.index_show.trim() || null
      : null;
  const styles = Array.isArray(item.styles)
    ? item.styles.filter((s) => typeof s === 'string' && s.trim()).slice(0, 6)
    : [];
  const synopsis = String(item.evaluate || item.summary || '').trim() || null;
  const rawUrl = String(item.short_url || item.url || '').trim();
  const externalUrl = rawUrl ? toHttps(rawUrl) : `https://www.bilibili.com/bangumi/play/ss${item.season_id}`;

  return {
    id: String(item.season_id),
    title: String(item.title || '').trim() || '未命名番剧',
    cover: toHttps(item.cover),
    typeName: String(item.season_type_name || '').trim() || '番剧',
    status,
    totalEps,
    progress,
    progressText: String(item.progress || '').trim() || null,
    isFinish: Boolean(item.is_finish),
    indexShow,
    score,
    synopsis,
    styles,
    badge: String(item.badge || '').trim() || null,
    externalUrl
  };
}

async function fetchPage(uid, sessdata, pn) {
  const params = new URLSearchParams({
    vmid: String(uid),
    type: '1',
    follow_status: '0',
    pn: String(pn),
    ps: String(PAGE_SIZE)
  });
  const headers = {
    'User-Agent': UA,
    Referer: `https://space.bilibili.com/${uid}/`,
    Accept: 'application/json'
  };
  if (sessdata) {
    headers.Cookie = `SESSDATA=${sessdata}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}?${params.toString()}`, {
      headers,
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const payload = await res.json();
    if (!payload || payload.code !== 0) {
      const code = payload ? payload.code : 'unknown';
      const msg = payload && payload.message ? payload.message : '上游返回异常';
      throw new Error(`B站接口异常 code=${code} message=${msg}`);
    }
    return payload.data || {};
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAllBangumi({ uid, sessdata }) {
  const items = [];
  let total = 0;

  for (let pn = 1; pn <= MAX_PAGES; pn += 1) {
    const data = await fetchPage(uid, sessdata, pn);
    const list = Array.isArray(data.list) ? data.list : [];
    if (pn === 1) {
      total = Number(data.total) || list.length;
    }
    for (const raw of list) {
      const norm = normalizeBangumi(raw);
      if (norm) items.push(norm);
    }
    if (list.length < PAGE_SIZE || items.length >= total) {
      break;
    }
    if (pn === MAX_PAGES) {
      console.warn(warnTagLine('watch', `追番页数达到上限 ${MAX_PAGES}，后续条目已截断`));
      break;
    }
    await sleep(PAGE_DELAY_MS);
  }

  // 按 season_id 去重（翻页期间追番状态变动可能引起跨页重复）
  const seen = new Set();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

module.exports = { fetchAllBangumi };
