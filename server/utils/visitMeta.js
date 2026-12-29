// 访问元信息解析纯函数：User-Agent 分类与来源域名归一化。
// 作为 overview 聚合、list 过滤与 visitLogVO 的唯一出处，保证口径完全一致。

const DIRECT_REFERRER_KEY = '__direct__';
const DIRECT_REFERRER_LABEL = '直接访问 / 站内';

const INTERNAL_HOSTS = new Set([
  'yulabu.cn',
  'www.yulabu.cn',
  'blog.yulabu.cn',
  'admin.yulabu.cn',
  'localhost',
  '127.0.0.1',
  '[::1]',
  '::1'
]);

const BOT_RULES = [
  [/googlebot/i, 'Googlebot'],
  [/bingbot/i, 'Bingbot'],
  [/baiduspider/i, 'Baiduspider'],
  [/bytespider/i, 'Bytespider'],
  [/yandex(?:bot|images|metrika|mobilebot|accessibilitybot|renderresourcesbot)/i, 'YandexBot'],
  [/duckduckbot/i, 'DuckDuckBot'],
  [/applebot/i, 'Applebot'],
  [/sogou(?:[\s/]+(?:web|inst|pic|news|video))?[\s/]*spider/i, 'Sogou'],
  [/sogouspider/i, 'Sogou'],
  [/360spider/i, '360Spider'],
  [/gptbot/i, 'GPTBot'],
  [/claudebot/i, 'ClaudeBot'],
  [/uptimerobot/i, 'UptimeRobot'],
  [/headlesschrome/i, 'Headless Chrome'],
  [/curl\//i, 'curl'],
  [/python-requests/i, 'python-requests'],
  [/scrapy/i, 'Scrapy'],
  [/go-http-client/i, 'Go-http-client'],
  [/axios\//i, 'axios'],
  [/node-fetch/i, 'node-fetch']
];

const MOBILE_RE = /android|iphone|ipad|ipod|mobile|harmonyos|windows phone|webos|blackberry|opera mini|iemobile/i;

const BROWSER_RULES = [
  [/micromessenger/i, '微信内置'],
  [/\bqq\/|m?qqbrowser\//i, 'QQ 浏览器'],
  [/\bedg(?:e|a|ios)?\//i, 'Edge'],
  [/opera mini/i, 'Opera Mini'],
  [/\b(?:opr|opera)\//i, 'Opera'],
  [/\b(?:firefox|fxios)\//i, 'Firefox'],
  [/\b(?:chrome|crios)\//i, 'Chrome'],
  [/\bsafari\//i, 'Safari'],
  [/msie |trident\//i, 'IE']
];

function parseUserAgent(rawUa) {
  const ua = typeof rawUa === 'string' ? rawUa.trim() : '';
  if (!ua) {
    return { device: 'unknown', browser: '未知' };
  }

  for (const [pattern, label] of BOT_RULES) {
    if (pattern.test(ua)) {
      return { device: 'bot', browser: label };
    }
  }

  if (!/\bcubot\b/i.test(ua) && /(?:bot|spider|crawler)(?![a-z])/i.test(ua)) {
    return { device: 'bot', browser: '其他爬虫' };
  }

  const device = MOBILE_RE.test(ua) ? 'mobile' : 'desktop';

  for (const [pattern, label] of BROWSER_RULES) {
    if (pattern.test(ua)) {
      return { device, browser: label };
    }
  }

  return { device, browser: '其他浏览器' };
}

function normalizeReferrer(rawReferrer) {
  const raw = typeof rawReferrer === 'string' ? rawReferrer.trim() : '';
  if (!raw) {
    return { key: DIRECT_REFERRER_KEY, label: DIRECT_REFERRER_LABEL, isInternal: true };
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { key: DIRECT_REFERRER_KEY, label: DIRECT_REFERRER_LABEL, isInternal: true };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { key: DIRECT_REFERRER_KEY, label: DIRECT_REFERRER_LABEL, isInternal: true };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host || INTERNAL_HOSTS.has(host)) {
    return { key: DIRECT_REFERRER_KEY, label: DIRECT_REFERRER_LABEL, isInternal: true };
  }

  return { key: host, label: host, isInternal: false };
}

module.exports = {
  DIRECT_REFERRER_KEY,
  DIRECT_REFERRER_LABEL,
  INTERNAL_HOSTS,
  parseUserAgent,
  normalizeReferrer
};
