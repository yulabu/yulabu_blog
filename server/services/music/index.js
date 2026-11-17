// 音乐歌单域：缓存、电台目录、白名单守卫与降级策略
//（数据源在 ./netease，出参组装在 vo/music.vo.js）。
//
// 这个文件回答四个问题：
//   ① 默认播放队列什么时候去问网易云（缓存 TTL）
//   ② 电台目录有哪些台、谁可以取单台详情（目录缓存 + 成员校验）
//   ③ 谁可以要求解析直链（白名单守卫）
//   ④ 上游不可用时怎么退化（旧数据继续用 / 503，前端再退到本地曲目）
//
// 缓存全在进程内存里（唯一的持久化是登录态续期结果，见下）；数据本身是可再生的外部内容，
// 重启后第一个访客多等一次取数即可，不值得为它引入生产库变更与一套失效逻辑。
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { playlistIds, regionIp, userId, cookie: configCookie } = require('@config/music');
const {
  fetchLyric,
  fetchPlaylist,
  fetchTrackUrl,
  fetchUserPlaylists,
  getCookie,
  refreshLogin,
  setCookie
} = require('./netease');
const { infoLine, warnTagLine } = require('@utils/log');
const AppError = require('@errors/AppError');

// 内部实现常量（外部定不了 → 不进 config/，判据见 AGENTS.md「config/ 的职责边界」）
//
// 歌单内容的新鲜度：60s。改前是 10 分钟 + SWR（先给旧数据、后台再刷），实测站长改了歌单页面
// 要等两轮才认（过期点那一次请求发的仍是旧列表）。现在**过期就阻塞着取回来**，最坏滞后 1 分钟；
// 代价只是触发刷新的那个访客多等约 0.5s（播放器本来就显示转圈），取不到时退回旧数据
const PLAYLIST_TTL_MS = 60 * 1000;
// 电台目录的缓存与歌单同频：站长改歌单名/封面后一分钟内可见
const CATALOG_TTL_MS = 60 * 1000;
const VIP_TTL_MS = 10 * 60 * 1000;
// 直链缓存留的余量：网易云的 expi 是「从现在起 20 分钟」，贴着边界用容易在播到一半时失效
const URL_SAFETY_MARGIN_MS = 60 * 1000;
// cookie 失效告警的最小间隔：VIP 曲目会连续失败（还有 10 分钟负缓存），一小时最多提示一次
const COOKIE_WARN_INTERVAL_MS = 60 * 60 * 1000;
// 歌词缓存 24h：歌词基本不变，纯音乐的空结果也缓存，避免每切一次都打上游
const LYRIC_TTL_MS = 24 * 60 * 60 * 1000;
// 登录态续期周期：MUSIC_U 官方 Max-Age 是 15 天，7 天续一次留足余量（协议细节见 ./netease）。
// 续期结果写 server/.netease-cookie.json（600，已 gitignore），不写回 .env——那是运维手工文件。
const COOKIE_REFRESH_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
const COOKIE_STORE_PATH = path.join(__dirname, '..', '..', '.netease-cookie.json');

const playlistCache = new Map();    // 歌单 id → { data, trackIds: Set, at }
const playlistInflight = new Map(); // 歌单 id → 进行中的刷新（单飞：并发请求共享同一趟上游取数）
const urlCache = new Map();         // 曲目 id → { url, br, level, type, expiresAt }
const vipCache = new Map();         // 曲目 id → { reason, at }，只缓存「与地区无关」的不可播结论
const lyricCache = new Map();       // 曲目 id → { data: { lrc }, at }
const catalogCache = { data: null, at: 0 }; // 电台目录 { data, at }
let catalogInflight = null;                 // 目录进行中的取数（单飞）
let cookieWarnAt = 0;                       // 上次「cookie 可能失效」告警的时间
let cookieRefreshedAt = 0;                  // 上次成功续期的时间（0 = 尚未续期）

function cookieSeed(cookie) {
  return crypto.createHash('sha256').update(String(cookie || '')).digest('hex');
}

// 启动时恢复上次续期的 cookie。文件里记着写入时的 .env 初值指纹（seed）：
// 指纹不一致说明运维换了 NETEASE_COOKIE，以新配置为准（否则手动更新会被旧文件压住）。
function restoreCookie() {
  try {
    const data = JSON.parse(fs.readFileSync(COOKIE_STORE_PATH, 'utf8'));
    if (!data || typeof data.cookie !== 'string' || !data.cookie) return;
    if (data.seed !== cookieSeed(configCookie)) return;
    setCookie(data.cookie);
    cookieRefreshedAt = Number(data.refreshedAt) || 0;
  } catch {
    // 文件不存在/损坏都正常：继续用 .env 的值
  }
}

function persistCookie(cookie) {
  const payload = JSON.stringify({ seed: cookieSeed(configCookie), cookie, refreshedAt: Date.now() });
  const tmp = `${COOKIE_STORE_PATH}.tmp`;
  try {
    fs.writeFileSync(tmp, payload, { mode: 0o600 });
    fs.renameSync(tmp, COOKIE_STORE_PATH);
  } catch (err) {
    console.warn(warnTagLine('music', `登录态续期结果写入失败（重启后会退回 .env 的值）：${err.message}`));
    try {
      fs.unlinkSync(tmp);
    } catch {
      // 临时文件可能没建出来，忽略
    }
  }
}

restoreCookie();

function storePlaylist(id, data) {
  const entry = {
    data,
    // 白名单守卫用的是这张 id 集合，随歌单数据一起换
    trackIds: new Set(data.tracks.map((track) => track.id)),
    at: Date.now()
  };
  playlistCache.set(id, entry);
  return entry;
}

// 刷新歌单（单飞）：同一时刻只向网易云发一次，并发请求共享同一个 promise。
// 失败**不抛**——退回调用方手上的旧数据 + 记一行 warn：歌单是可再生的外部内容，
// 上游抖动不该让播放器变砖（与降级策略一致）
function refreshPlaylist(id, stale) {
  const inflight = playlistInflight.get(id);
  if (inflight) return inflight;

  const task = fetchPlaylist(id)
    .then((data) => storePlaylist(id, data).data)
    .catch((err) => {
      console.warn(warnTagLine('music', `歌单 ${id} 刷新失败，继续用旧数据：${err.message}`));
      return stale.data;
    })
    .finally(() => playlistInflight.delete(id));

  playlistInflight.set(id, task);
  return task;
}

async function loadPlaylist(id) {
  const cached = playlistCache.get(id);
  if (!cached) {
    // 冷启动（进程刚起来 / 刚加歌单）：本次请求同步等一次取数（实测约 1s）
    return storePlaylist(id, await fetchPlaylist(id)).data;
  }
  if (Date.now() - cached.at <= PLAYLIST_TTL_MS) return cached.data;
  return refreshPlaylist(id, cached);
}

// 全部**配置的**歌单（含曲目）。未配置时返回空数组（不是错误）：前端据此退化为本地默认曲目。
// 单个歌单失败不拖垮其它歌单；**一个都取不到且没有任何缓存**才 503
async function getPlaylists() {
  if (!playlistIds.length) return [];

  const result = [];
  for (const id of playlistIds) {
    try {
      result.push(await loadPlaylist(id));
    } catch (err) {
      console.warn(warnTagLine('music', `歌单 ${id} 取数失败：${err.message}`));
    }
  }
  if (!result.length) throw new AppError(503, '音乐歌单暂时不可用，请稍后再试');
  return result;
}

// ============ 电台目录 ============

// 目录的归属用户：配了 NETEASE_USER_ID 直接用；没配就从默认歌单的 creator 推导
//（个人博客通常只配 NETEASE_PLAYLIST_IDS，服务器因此不需要为电台多配一项）
async function resolveOwnerId() {
  if (userId) return userId;
  if (!playlistIds.length) return 0;
  const first = await loadPlaylist(playlistIds[0]);
  return first.ownerId || 0;
}

function catalogItem(playlist) {
  return {
    id: playlist.id,
    name: playlist.name,
    cover: playlist.cover,
    trackCount: playlist.trackCount,
    updatedAt: playlist.updatedAt,
    isDefault: playlistIds.includes(playlist.id)
  };
}

// 目录只收「用户自建、公开、有曲目」的台；收藏的他人歌单不上台。
// 配置的默认台必须出现在目录里（它可能是私有的，或不在用户的公开列表里），
// 否则电台页会没有「默认台」这个入口。
async function buildCatalog() {
  const ownerId = await resolveOwnerId();
  if (!ownerId) return [];

  const items = await fetchUserPlaylists(ownerId);
  const byId = new Map();
  for (const item of items) {
    if (item.ownerId !== ownerId) continue;
    if (item.privacy !== 0 || item.trackCount <= 0) continue;
    byId.set(item.id, {
      id: item.id,
      name: item.name,
      cover: item.cover,
      trackCount: item.trackCount,
      updatedAt: item.updatedAt,
      isDefault: playlistIds.includes(item.id)
    });
  }

  // 配置的默认台兜底（只在公开目录里找不到时才额外取一次详情）
  //
  // 默认台是「目录只收自建公开」的**唯一例外**：配置了就得上目录。
  // 但它的详情取不到时只跳过这一台，不能把其它已公开的台一起打成 503
  //（与 getPlaylists「单个歌单失败不拖垮其它」的约定保持一致）。
  for (const id of playlistIds) {
    if (byId.has(id)) continue;
    try {
      byId.set(id, catalogItem(await loadPlaylist(id)));
    } catch (err) {
      console.warn(warnTagLine('music', `默认台 ${id} 详情取数失败，目录暂不含它：${err.message}`));
    }
  }

  // 排序：默认台按配置顺序置顶，其余按最近更新降序（确定性，构建期与客户端一致）
  const defaultOrder = new Map(playlistIds.map((id, index) => [id, index]));
  return [...byId.values()].sort((a, b) => {
    const aOrder = a.isDefault ? defaultOrder.get(a.id) : Number.POSITIVE_INFINITY;
    const bOrder = b.isDefault ? defaultOrder.get(b.id) : Number.POSITIVE_INFINITY;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}

function storeCatalog(data) {
  catalogCache.data = data;
  catalogCache.at = Date.now();
  return data;
}

// 后台静默刷新目录（不阻塞调用方）。失败保留旧目录，只记一行 warn
function startCatalogRefresh() {
  if (catalogInflight) return catalogInflight;
  const task = buildCatalog()
    .then((data) => storeCatalog(data))
    .catch((err) => {
      console.warn(warnTagLine('music', `电台目录刷新失败，继续用旧目录：${err.message}`));
      return catalogCache.data;
    })
    .finally(() => {
      catalogInflight = null;
    });
  catalogInflight = task;
  return task;
}

/**
 * 电台目录。
 * allowStale=true：有旧目录就直接给（即使过期），只踢一次后台刷新
 *   —— 直链守卫/单台详情只关心「这个 id 属不属于目录」，不该在音频路径上被
 *   目录的上游取数卡住（P3 实修）。
 * allowStale=false（默认，/catalog 端点用）：过期就阻塞着取回来，取不到退回旧目录。
 */
async function getCatalog({ allowStale = false } = {}) {
  // 既没配歌单也没配 UID：音乐功能整体关闭，目录为空（不是错误）
  if (!playlistIds.length && !userId) return [];

  const cached = catalogCache.data;
  if (!cached) {
    // 连旧目录都没有：唯一的阻塞路径。失败就是本域的 503
    if (catalogInflight) return catalogInflight;
    const task = buildCatalog()
      .then((data) => storeCatalog(data))
      .catch((err) => {
        console.warn(warnTagLine('music', `电台目录取数失败：${err.message}`));
        throw new AppError(503, '音乐电台暂时不可用，请稍后再试');
      })
      .finally(() => {
        catalogInflight = null;
      });
    catalogInflight = task;
    return task;
  }

  if (Date.now() - catalogCache.at <= CATALOG_TTL_MS) return cached;

  if (allowStale) {
    void startCatalogRefresh();
    return cached;
  }

  // 过期就阻塞着取一次；取不到退回旧目录（电台页仍可用，只是稍旧）
  return startCatalogRefresh();
}

// 单台详情（含曲目）：**只放行目录里的台**。没有这道校验，/playlists/:id 会变成
// 任意公开歌单的详情代理；曲目白名单也会因此被绕过。
//
// 目录用 allowStale：新加的台最多晚 60s 进守卫，换来的是一条不受目录刷新阻塞的音频路径。
// 详情冷取失败按本域契约回 503（与 getPlaylists 一致），不要落成普通 Error → 500。
async function getPlaylistById(id) {
  const catalog = await getCatalog({ allowStale: true });
  if (!catalog.some((item) => item.id === id)) throw new AppError(404, '歌单不在电台目录中');
  try {
    return await loadPlaylist(id);
  } catch (err) {
    console.warn(warnTagLine('music', `歌单 ${id} 详情取数失败：${err.message}`));
    throw new AppError(503, '歌单暂时不可用，请稍后再试');
  }
}

// X-Real-IP 的取值：网易云按它判地区，本服务器在境外，所以默认转发访客真实 IP
// （大陆访客天然通过；这是网易云自己 App 上报客户端 IP 的字段，属于如实转达）。
// 回环/私网地址一律不发——对网易云没有意义，只会白得一个 404（本机 curl 调试即此情形）。
// realIp 是显式指定（scripts/music.js 排查用），regionIp 是配置里的固定值（可选旋钮）。
const PRIVATE_IP_RE = /^(?:10\.|127\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/;

function realIpFor({ clientIp, realIp } = {}) {
  if (realIp) return realIp;
  if (regionIp) return regionIp;
  const ip = String(clientIp || '').replace(/^::ffff:/, '');
  if (!ip || ip === '::1' || ip === 'localhost' || PRIVATE_IP_RE.test(ip)) return '';
  return ip;
}

// 默认台的白名单：只认**配置的**歌单（不是缓存里出现过的任何歌单）。
// 电台里切到别的台时，前端会带 ?playlist=<id> 走下面 getPlaylistById 的分支。
function isMemberOfConfiguredPlaylist(trackId) {
  for (const id of playlistIds) {
    const entry = playlistCache.get(id);
    if (entry && entry.trackIds.has(trackId)) return true;
  }
  return false;
}

// 配了 cookie 还解析不出 VIP 曲目，最常见的原因就是 cookie 过期 / 被踢下线。
// 只在配置了 cookie 时提示，且一小时最多一行（VIP 曲目会连续失败，避免刷日志）。
// 个别曲目可能本身需要单独购买，这条提示只表示「值得去检查 cookie」。
function warnCookieMaybeExpired(trackId) {
  if (!getCookie()) return;
  const now = Date.now();
  if (now - cookieWarnAt < COOKIE_WARN_INTERVAL_MS) return;
  cookieWarnAt = now;
  console.warn(warnTagLine('music', `VIP 曲目 ${trackId} 解析失败，NETEASE_COOKIE 可能已失效；请重新登录网易云更新后重启后端`));
}

/**
 * VIP 登录态自动续期。由 jobs/musicCookie.js 每 24h 调一次；距上次成功超过 7 天才真正请求。
 * force=true 供排障/验证用。
 *
 * 返回 true = 无需续期或续期成功；false = 续期失败（已记日志，不影响播放其它曲目）。
 * 没配 cookie 是正常配置（只播免费曲目），同样返回 true，不算任务失败。
 */
async function refreshMusicCookie({ force = false } = {}) {
  if (!getCookie()) return true;
  if (!force && Date.now() - cookieRefreshedAt < COOKIE_REFRESH_INTERVAL_MS) return true;

  try {
    const cookie = await refreshLogin();
    cookieRefreshedAt = Date.now();
    persistCookie(cookie);
    // 负缓存里可能还压着续期前的「vip」结论；续期成功后清掉，不用等 10 分钟自然过期
    vipCache.clear();
    console.log(infoLine('music', 'NETEASE_COOKIE 已自动续期'));
    return true;
  } catch (err) {
    console.warn(warnTagLine('music', `NETEASE_COOKIE 自动续期失败：${err.message}`));
    return false;
  }
}

// 曲目作用域守卫：直链与歌词共用。
// playlistId 由前端在「当前台不是默认台」时带上：
//   · 不带：只放行配置歌单里的曲目（默认队列）
//   · 带上：只放行该目录歌单里的曲目（切台后的队列）
// 两种都守住「不能拿接口刷任意曲目」，不做成公开代理
async function assertTrackInScope(trackId, playlistId) {
  if (playlistId) {
    const playlist = await getPlaylistById(playlistId);
    if (!playlist.tracks.some((track) => track.id === trackId)) {
      throw new AppError(404, '曲目不在该歌单中');
    }
    return;
  }

  // 歌单是白名单的来源，必须先就位（未配置时返回空数组，那就谁都不放行）
  await getPlaylists();
  if (!isMemberOfConfiguredPlaylist(trackId)) throw new AppError(404, '曲目不在歌单中');
}

// 解析单曲直链（带缓存）。返回值直接就是 vo/music.vo.js 的输入：
//   { playable: true, url, expiresAt, br, level, type } | { playable: false, reason }
async function getTrackStream(trackId, options = {}) {
  const { playlistId } = options;
  await assertTrackInScope(trackId, playlistId);

  const cached = urlCache.get(trackId);
  if (cached && cached.expiresAt - URL_SAFETY_MARGIN_MS > Date.now()) return cached;

  const negative = vipCache.get(trackId);
  if (negative && Date.now() - negative.at < VIP_TTL_MS) {
    return { playable: false, reason: negative.reason };
  }

  const stream = await fetchTrackUrl(trackId, { realIp: realIpFor(options) });
  if (stream.playable) {
    urlCache.set(trackId, stream);
  } else if (stream.reason === 'vip') {
    // 只缓存「与地区无关」的不可播结论（需要 VIP 是账号级的）。地区型/未知失败不缓存——
    // 否则一个海外访客的首访会把大陆访客的解析结果污染成「不可播」，且 10 分钟内无法自愈
    vipCache.set(trackId, { reason: stream.reason, at: Date.now() });
    warnCookieMaybeExpired(trackId);
  }
  return stream;
}

// 单曲歌词（原始 LRC）。和直链共用作用域守卫；缓存 24h（纯音乐的空结果也缓存）。
// 上游失败回 503，前端显示占位，不影响播放——歌词是装饰，不是播放链路的一部分。
async function getTrackLyric(trackId, options = {}) {
  await assertTrackInScope(trackId, options.playlistId);

  const cached = lyricCache.get(trackId);
  if (cached && Date.now() - cached.at <= LYRIC_TTL_MS) return cached.data;

  try {
    const data = await fetchLyric(trackId);
    lyricCache.set(trackId, { data, at: Date.now() });
    return data;
  } catch (err) {
    console.warn(warnTagLine('music', `曲目 ${trackId} 歌词取数失败：${err.message}`));
    throw new AppError(503, '歌词暂时不可用');
  }
}

module.exports = { getCatalog, getPlaylistById, getPlaylists, getTrackLyric, getTrackStream, refreshMusicCookie };
