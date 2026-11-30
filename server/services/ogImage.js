// 出站抓取的 SSRF 守卫：目标必须是公网，且每一跳都重新解析、校验、钉地址。
// 抓取目标来自管理员填的友链 URL，但「管理员可控」不等于可以任打内网——本机跑着
// Nginx/SSR/MariaDB，云上还有元数据地址。连接只使用校验过的地址；URL 里仍保留域名，
// Host 和 TLS SNI 不受影响。
const { warnTagLine, infoLine } = require('@utils/log');
const dns = require('node:dns').promises;
const http = require('node:http');
const https = require('node:https');
const zlib = require('node:zlib');
const ipaddr = require('ipaddr.js');

const TIMEOUT_MS = 8000;
// 响应体积上限（按解压后的字节算）：OG 元信息都在 <head> 里，超了说明不是页面或
// 有人在喂大文件/压缩炸弹
const MAX_BODY_BYTES = 512 * 1024;
// 重定向最多跟几跳（每跳都要重新做 DNS + 私网校验 + 钉地址）
const MAX_REDIRECTS = 3;

// 非公网地址段（ipaddr.js 的 range()）。rfc6052（NAT64）、6to4、teredo 能把 IPv4
// 内网地址嵌进 IPv6；deprecatedSiteLocal 与下面的 fec0::/10 显式判定相互兜底。
const BLOCKED_RANGES = new Set([
  'unspecified', 'broadcast', 'multicast', 'linkLocal',
  'loopback', 'private', 'reserved', 'carrierGradeNat', 'uniqueLocal',
  'rfc6052', '6to4', 'teredo', 'deprecatedSiteLocal'
]);

// ::/96（IPv4 兼容）、64:ff9b:1::/48（本地 NAT64）、fec0::/10（废弃 site-local）
// 在 ipaddr 里都判成 unicast；没有公网用途，显式拦掉。
const IPV4_COMPATIBLE = ipaddr.parse('::');
const NAT64_LOCAL = ipaddr.parse('64:ff9b:1::');
const DEPRECATED_SITE_LOCAL = ipaddr.parse('fec0::');

// 单地址判定；解析不了的一律当不安全
function isBlockedAddress(ip) {
  try {
    let addr = ipaddr.parse(ip);
    if (addr.kind() === 'ipv6' && addr.isIPv4MappedAddress()) {
      addr = addr.toIPv4Address();
    }
    if (addr.kind() === 'ipv6') {
      if (addr.match(IPV4_COMPATIBLE, 96)) return true;
      if (addr.match(NAT64_LOCAL, 48)) return true;
      if (addr.match(DEPRECATED_SITE_LOCAL, 10)) return true;
    }
    return BLOCKED_RANGES.has(addr.range());
  } catch {
    return true;
  }
}

// 解析全部地址，任一非公网就拒绝；返回选中的地址（优先 IPv4），后续连接只用它。
// 优先 IPv4 是因为服务器没有 IPv6 出口时钉 IPv6 会直接连不上；IPv6-only 站点仍回退到 IPv6。
async function resolvePublicAddress(url) {
  const host = url.hostname.replace(/^\[|\]$/g, '');   // IPv6 字面量带方括号
  let addresses;
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw new Error(`域名解析失败：${host}`);
  }
  if (!addresses.length) throw new Error(`域名解析失败：${host}`);

  const blocked = addresses.find(a => isBlockedAddress(a.address));
  if (blocked) {
    throw new Error(`目标解析到非公网地址（${blocked.address}），已拒绝`);
  }

  const chosen = addresses.find(a => a.family === 4) || addresses[0];
  return { address: chosen.address, family: chosen.family };
}

// 用 http/https.request 的 lookup 把校验过的地址钉死。URL 里仍是域名，Host、TLS SNI
// 和证书校验不受影响；agent:false 让每次请求新建连接，避免复用按旧解析结果建立的 socket。
function requestPinned(url, { address, family, signal, headers }) {
  const mod = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = mod.request(url, {
      agent: false,
      signal,
      headers,
      lookup: (_hostname, options, callback) => {
        // Node 的 autoSelectFamily 可能以 all: true 调用 lookup，两种形状都要兼容
        if (options && options.all) {
          callback(null, [{ address, family }]);
          return;
        }
        callback(null, address, family);
      }
    }, resolve);
    req.on('error', reject);
    req.end();
  });
}

// 丢弃响应体：重定向、非 2xx、非 HTML、未知压缩编码都走这里。
// 先挂 error 空监听，避免 destroy 后 socket 报错变成未处理的 error 事件。
function discard(response) {
  response.on('error', () => {});
  response.destroy();
}

// 流式读 body 并限制体积：达到上限就停止、交回已读部分（meta 都在 <head> 里，够解析）。
// 上限按解压后的字节算（防压缩炸弹），截断时同时销毁上游响应。
async function readStreamLimited(stream, response, limit) {
  const chunks = [];
  let total = 0;
  let truncated = false;
  for await (const chunk of stream) {
    chunks.push(chunk);
    total += chunk.length;
    if (total >= limit) {
      truncated = true;
      stream.destroy();
      if (stream !== response) response.destroy();
      break;
    }
  }
  return { html: Buffer.concat(chunks).subarray(0, limit).toString('utf8'), truncated };
}

// 按 content-encoding 解压；不认识的编码直接拒绝，避免把压缩字节当 HTML 解析
function decodeBody(response) {
  const encoding = String(response.headers['content-encoding'] || '').trim().toLowerCase();
  if (!encoding || encoding === 'identity') return response;
  if (encoding.includes(',')) {
    discard(response);
    throw new Error(`响应使用了多重压缩编码（${encoding}）`);
  }
  if (encoding === 'gzip' || encoding === 'x-gzip') return response.pipe(zlib.createGunzip());
  if (encoding === 'deflate') return response.pipe(zlib.createUnzip());
  if (encoding === 'br') return response.pipe(zlib.createBrotliDecompress());
  discard(response);
  throw new Error(`响应使用了不支持的压缩编码（${encoding}）`);
}

// 逐跳抓取：每跳都重新「解析 → 校验 → 钉住」；redirect 手动跟，最多 MAX_REDIRECTS 跳。
async function fetchPage(startUrl, signal) {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const pinned = await resolvePublicAddress(current);

    const response = await requestPinned(current, {
      address: pinned.address,
      family: pinned.family,
      signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BlogFriendLinkBot/1.0)',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Encoding': 'gzip, deflate, br'
      }
    });

    const status = response.statusCode || 0;
    if (status >= 300 && status < 400) {
      const location = response.headers.location;
      // 重定向体不需要，直接断开，避免被大 body 拖住
      discard(response);
      if (!location) throw new Error(`重定向缺少 Location（HTTP ${status}）`);
      let next;
      try {
        next = new URL(location, current);
      } catch {
        throw new Error(`重定向地址非法：${location}`);
      }
      if (next.protocol !== 'http:' && next.protocol !== 'https:') {
        throw new Error(`重定向到非 http(s) 协议：${next.protocol}`);
      }
      current = next;
      continue;
    }

    if (status < 200 || status >= 300) {
      discard(response);
      throw new Error(`目标返回 HTTP ${status}`);
    }

    const contentType = String(response.headers['content-type'] || '');
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      discard(response);
      throw new Error(`响应不是 HTML（content-type: ${contentType || '未提供'}）`);
    }

    try {
      const body = decodeBody(response);
      const { html, truncated } = await readStreamLimited(body, response, MAX_BODY_BYTES);
      return { html, finalUrl: current.href, truncated };
    } catch (err) {
      discard(response);
      throw err;
    }
  }
  throw new Error(`重定向超过 ${MAX_REDIRECTS} 跳`);
}

// 失败时的空结果。带 ok/reason 是为了与「页面确实没有图」区分：
//   ok=false → 抓取失败，reason 是人话原因（与 pm2 的 [warn] 日志同源）；
//   ok=true, image=null → 页面真的没有 og:image（正常结果）。
// favicon 固定为 null，让结果形状与 extractMeta 一致。
function emptyMeta(reason) {
  return { ok: false, reason, title: null, description: null, image: null, favicon: null };
}

function normalizeImageUrl(imageUrl, pageUrl) {
  try {
    return new URL(imageUrl, pageUrl).href;
  } catch {
    return null;
  }
}

// 基础 HTML 实体解码（标题/描述常用）
function decodeEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function extractMeta(html, pageUrl) {
  // og:image / og:image:url（两种属性顺序）→ 背景图
  const ogMatch = html.match(
    /<meta[^>]+(?:property|name)=["'](?:og:image|og:image:url)["'][^>]*content=["']([^"']+)["']/i
  ) || html.match(
    /<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|og:image:url)["']/i
  );

  // og:image:secure_url
  const secureMatch = html.match(
    /<meta[^>]+(?:property|name)=["']og:image:secure_url["'][^>]*content=["']([^"']+)["']/i
  ) || html.match(
    /<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']og:image:secure_url["']/i
  );

  // favicon → 头像：apple-touch-icon（通常 180px）优先于 shortcut icon（16px 观感差）
  const iconMatch = html.match(
    /<link[^>]+rel=["']apple-touch-icon["'][^>]*href=["']([^"']+)["']/i
  ) || html.match(
    /<link[^>]+href=["']([^"']+)["'][^>]*rel=["']apple-touch-icon["']/i
  ) || html.match(
    /<link[^>]+rel=["'](?:shortcut )?icon["'][^>]*href=["']([^"']+)["']/i
  ) || html.match(
    /<link[^>]+href=["']([^"']+)["'][^>]*rel=["'](?:shortcut )?icon["']/i
  );

  let image = null;
  if (ogMatch) {
    image = normalizeImageUrl(ogMatch[1], pageUrl);
  } else if (secureMatch) {
    image = normalizeImageUrl(secureMatch[1], pageUrl);
  }

  let favicon = null;
  if (iconMatch) {
    const iconUrl = normalizeImageUrl(iconMatch[1], pageUrl);
    if (iconUrl && !iconUrl.startsWith('data:')) {
      favicon = iconUrl;
    }
  }

  const titleMatch = html.match(
    /<meta[^>]+(?:property|name)=["']og:title["'][^>]*content=["']([^"']+)["']/i
  ) || html.match(
    /<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']og:title["']/i
  );

  const descMatch = html.match(
    /<meta[^>]+(?:property|name)=["']og:description["'][^>]*content=["']([^"']+)["']/i
  ) || html.match(
    /<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']og:description["']/i
  );

  return {
    title: titleMatch ? decodeEntities(titleMatch[1]).trim() : null,
    description: descMatch ? decodeEntities(descMatch[1]).trim() : null,
    image,
    favicon
  };
}

// 抓取页面 OG 元信息；ok/reason 的语义见 emptyMeta。
async function fetchOgMeta(targetUrl) {
  let startUrl;
  try {
    startUrl = new URL(targetUrl);
  } catch {
    const reason = `目标不是合法 URL：${targetUrl}`;
    console.warn(warnTagLine('og-image', reason));
    return emptyMeta(reason);
  }
  if (startUrl.protocol !== 'http:' && startUrl.protocol !== 'https:') {
    const reason = `只支持 http(s) 目标，收到 ${startUrl.protocol}`;
    console.warn(warnTagLine('og-image', reason));
    return emptyMeta(reason);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const { html, finalUrl, truncated } = await fetchPage(startUrl, controller.signal);
    if (truncated) {
      // 只是提示：meta 都在 <head>，截断后照常解析（大首页不该因此抓不到图）
      console.log(infoLine('og-image', `响应超过 ${Math.round(MAX_BODY_BYTES / 1024)}KB，已按已读部分解析：${finalUrl}`));
    }
    // base 用**最终跳**的 URL：初始 URL 经过 302 之后往往不是页面真实地址，相对 og:image 会解析错
    return { ok: true, reason: null, ...extractMeta(html, finalUrl) };
  } catch (err) {
    // 抓图失败必须留痕：失败与「页面确实没有图」要能区分，后台排查看 pm2 --err。
    // 超时优先看 signal：abort 后流可能抛 AbortError，也可能抛 ECONNRESET，都算超时。
    const reason = controller.signal.aborted || err.name === 'AbortError'
      ? `请求超时（${TIMEOUT_MS}ms）`
      : `${err.name || 'Error'}: ${err.message}`;
    console.warn(warnTagLine('og-image', `抓取失败 ${startUrl.href} :: ${reason}`));
    return emptyMeta(reason);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { fetchOgMeta, isBlockedAddress, requestPinned };
