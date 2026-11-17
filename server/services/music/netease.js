// 网易云适配器 —— **全项目唯一认识网易云的地方**：协议、cookie、X-Real-IP、字段名都锁在这个文件。
// 接口变更、地区策略调整、或改走自建 NeteaseCloudMusicApi 实例（NETEASE_API_BASE），都只改这里，
// 上层（services/music/index.js）只认下面这几个函数与它们的返回形状。
//
// 协议事实（2026-10-08 实测，证据见 .zcode/plans/plan-music-playlist.md）：
//   · 公开歌单元数据匿名可读：GET /api/v6/playlist/detail?id=<id>&n=1000&s=8（n 上限 1000 首）
//   · 某用户的公开歌单目录：GET /api/user/playlist?uid=<uid>&limit=1000&offset=0
//     （2026-11 实测：匿名可读，返回 23 个公开歌单；creator/privacy/trackCount 都在列表里，
//     不需要逐个取详情。电台目录只认 creator.userId === uid 且 privacy === 0）
//   · 播放直链：POST /api/song/enhance/player/url，表单 ids=[<id>]&br=<码率>
//   · 直链带 20 分钟时效（响应 expi=1200），返回 http:// 形式，**必须升级成 https**
//     —— 本站是 HTTPS，http 的音频/封面会被浏览器按混合内容规则静默拦掉（实测 https 可用）
//   · 地区校验只看 X-Real-IP 头且只认大陆 IP（本服务器在境外，裸请求对版权曲目一律 404）；
//     该头是网易云自己 App 用来上报客户端真实 IP 的字段，取值策略在 services/music/index.js
//   · VIP / 版权受限曲目的 url 为 null —— **是正常状态不是故障**，必须显式区分（见 unplayableReason）
//
// 刻意不做的两件事：
//   · 不代理音频：直链 CDN 支持 Range、无 Referer 校验、还带 CORS 头，访客浏览器直连即可
//     （服务器在境外，代理等于让每个字节跨洋绕我们一圈）
//   · 不下载封面：图片同样直连 CDN，只把地址升级成 https 并索要需要的尺寸
//     （播放器 300px；电台卡片与背景共用 500px，卡片只显示 260px，模糊背景不放大原图）
const crypto = require('crypto');
const { apiBase, cookie: initialCookie } = require('@config/music');
const { warnTagLine } = require('@utils/log');

// cookie 是**运行期可变状态**：services/music/index.js 的自动续期任务会换掉它。
// 初值来自 .env（config/music.js），续期后的值由上层持久化（见 services/music/index.js）。
let currentCookie = initialCookie;
function getCookie() {
  return currentCookie;
}
function setCookie(cookie) {
  currentCookie = String(cookie || '');
}

const TIMEOUT_MS = 8000;
// 响应体积上限：1000 首歌单的原始响应约 500KB；2MB 是「要么不是歌单，要么有人在喂大文件」的界线
const MAX_BODY_BYTES = 2 * 1024 * 1024;
// 音质档：320k mp3（exhigh）。免费曲目未登录即可拿到（实测），想要无损改这里（需 SVIP 账号 + cookie）
const BITRATE = 320000;
// 网易云歌单接口的曲目上限（超过就只回前 1000 首；trackCount 会大于实际返回数）
const MAX_TRACKS = 1000;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// 请求头：appver 是网易云认的客户端版本（实测裸请求也通，带上更接近官方客户端）；
// cookie 配了才拼（值形如 `MUSIC_U=xxx; __csrf=yyy`，见 config/env.js）
function baseHeaders() {
  const jar = ['appver=8.9.70'];
  if (currentCookie) jar.push(currentCookie);
  return {
    'User-Agent': UA,
    Referer: 'https://music.163.com/',
    Cookie: jar.join('; ')
  };
}

// 读 body 并限制体积（不把未知大小的响应整块读进内存；与 services/ogImage.js 同一手法）
async function readJsonLimited(res) {
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      throw new Error(`响应超过 ${Math.round(MAX_BODY_BYTES / 1024)}KB`);
    }
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('响应不是合法 JSON');
  }
}

// 发一次请求并解析 JSON。失败一律抛 Error（带人话原因）——由调用方决定降级与日志口径：
// 没有缓存可用时转成 503，有旧缓存就用旧的（见 services/music/index.js）
async function request(path, { method = 'GET', body, headers } = {}) {
  let res;
  try {
    res = await fetch(`${apiBase}${path}`, {
      method,
      headers: { ...baseHeaders(), ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}), ...headers },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (err) {
    const timeout = err.name === 'TimeoutError' || err.name === 'AbortError';
    throw new Error(timeout ? `请求超时（${TIMEOUT_MS}ms）` : `请求失败：${err.message}`);
  }
  if (!res.ok) throw new Error(`上游返回 HTTP ${res.status}`);
  return readJsonLimited(res);
}

// http → https（音频与封面都要过这一道，否则被混合内容规则拦掉）
function httpsUrl(url) {
  if (!url) return null;
  return String(url).replace(/^http:\/\//, 'https://');
}

// 封面：升级 https 并索要尺寸。播放器与将来的音像店都只展示几百像素，原图动辄上百 KB，
// 让访客为了 64px 的封面下原图不值（CDN 支持 ?param=WxH，已有 query 的不动）。
// 默认 300px 给曲目专辑封面；电台目录/卡片用 500px（卡片显示 260px，背景做模糊，不放大原图）
function coverUrl(picUrl, size = 300) {
  const url = httpsUrl(picUrl);
  if (!url) return null;
  return url.includes('?') ? url : `${url}?param=${size}y${size}`;
}

// 网易云的曲目 → 我们的领域形状（它的字段名到此为止，别泄漏到上层）
//
// 两套字段都要认（2026-11 实修）：`/api/v6/playlist/detail` 的曲目用 `ar` / `al` / `dt`，
// 而补齐 >10 首时用的 `/api/song/detail` 是**老格式** `artists` / `album` / `duration`
// （album.picUrl 是封面）。只认 ar/al/dt 会让第 11 首之后的封面变成 null，
// 前端 `track.album.cover || defaultCoverMeta` 就退化成默认图（实踩）。
function toTrack(raw) {
  const artists = raw.ar || raw.artists || [];
  const album = raw.al || raw.album || {};
  return {
    id: raw.id,
    name: raw.name,
    artists: artists.map((artist) => artist.name),
    album: {
      id: album.id ?? null,
      name: album.name ?? null,
      cover: coverUrl(album.picUrl)
    },
    durationMs: raw.dt || raw.duration || 0,
    trackNo: raw.no || 0,
    // 0 = 免费；1 = VIP；8 = 低音质免费档 —— 只透传原值，播放能力一律以实际解析结果为准
    // （实测 fee=8 在未登录时也能拿到 320k，前端不要拿它当「不能播」的判据）
    fee: raw.fee ?? 0
  };
}

// 取歌单（含全部曲目）。匿名即可读公开歌单；私有歌单要靠 cookie 配的 MUSIC_U
//
// 2026-11 实测坑：`/api/v6/playlist/detail` 的 `playlist.tracks` **只回前 10 首**
//（\里里/ 的 trackCount=75，tracks 只有 10），`n` 参数不再能拿全；`playlist.trackIds`
// 才是全量 id。缺的用 `/api/song/detail?ids=[...]` 按 id 补齐，并**按 trackIds 重排**
//（song/detail 不保证返回顺序）。trackIds 同时给保留顺序与去重。
const SONG_DETAIL_CHUNK = 500;

async function fetchSongsByIds(ids) {
  const songs = [];
  for (let offset = 0; offset < ids.length; offset += SONG_DETAIL_CHUNK) {
    const chunk = ids.slice(offset, offset + SONG_DETAIL_CHUNK);
    const data = await request(`/api/song/detail?ids=[${chunk.join(',')}]`);
    if (data && Array.isArray(data.songs)) songs.push(...data.songs);
  }
  return songs;
}

async function fetchPlaylist(playlistId) {
  const data = await request(`/api/v6/playlist/detail?id=${playlistId}&n=${MAX_TRACKS}&s=8`);
  const playlist = data && data.playlist;
  if (!playlist) throw new Error(`歌单不可读（code=${data && data.code}）`);

  const trackIds = (playlist.trackIds || []).map((item) => item.id).slice(0, MAX_TRACKS);
  let rawTracks = playlist.tracks || [];
  if (trackIds.length > rawTracks.length) {
    const songs = await fetchSongsByIds(trackIds);
    const byId = new Map(songs.map((song) => [song.id, song]));
    rawTracks = trackIds.map((id) => byId.get(id)).filter(Boolean);
  }

  const tracks = rawTracks.map(toTrack);
  if (playlist.trackCount > MAX_TRACKS) {
    // 只提示不报错：前 1000 首照常可用
    console.warn(warnTagLine('music', `歌单 ${playlistId} 共 ${playlist.trackCount} 首，超过单次上限 ${MAX_TRACKS}，本次只取到前 ${MAX_TRACKS} 首`));
  }
  return {
    id: playlist.id,
    name: playlist.name,
    // 电台卡片与背景共用这一张；卡片只显示 260px，背景做模糊，500px 足够
    cover: coverUrl(playlist.coverImgUrl, 500),
    trackCount: playlist.trackCount || tracks.length,
    updatedAt: playlist.trackUpdateTime || playlist.updateTime || null,
    // 电台目录的 UID 兜底（services/music/index.js 在未配 NETEASE_USER_ID 时用它推导）
    ownerId: playlist.creator?.userId ?? null,
    tracks
  };
}

// 某用户创建/收藏的公开歌单目录（不含曲目）。匿名可读，一个请求拿全，不逐台取详情。
// 返回领域形状；「只认自建、公开、有曲目」的过滤在 services/music/index.js 做，
// 这里仍不认识「电台」这个概念（适配器的边界：只搬字段，不决定业务语义）。
// 单页上限 1000，个人账号远达不到；若以后超了，按响应里的 data.more 翻页（不提前加复杂度）。
const USER_PLAYLIST_LIMIT = 1000;
async function fetchUserPlaylists(uid) {
  const data = await request(`/api/user/playlist?uid=${uid}&limit=${USER_PLAYLIST_LIMIT}&offset=0`);
  const list = data && Array.isArray(data.playlist) ? data.playlist : [];
  return list.map((item) => ({
    id: item.id,
    name: item.name,
    cover: coverUrl(item.coverImgUrl, 500),
    trackCount: item.trackCount || 0,
    updatedAt: item.trackUpdateTime || item.updateTime || null,
    ownerId: item.creator?.userId ?? null,
    privacy: item.privacy ?? 0
  }));
}

// 歌词：公开元数据，匿名可读（VIP 曲目也一样）。只取主歌词原文；
// 时间轴解析、作词/作曲等元数据行过滤、当前行计算都留给前端——
// 这里是适配器，不决定歌词怎么排版。
async function fetchLyric(trackId) {
  const data = await request(`/api/song/lyric?id=${trackId}&lv=-1&kv=-1&tv=-1`);
  if (!data || data.code !== 200) throw new Error(`歌词接口返回 code=${data && data.code}`);
  return { lrc: data.lrc?.lyric || '' };
}

// 不可播的原因归类：
//   vip     —— 需要 VIP / 未登录（-110），**与地区无关**，可缓存
//   region  —— 地区或版权限制（404 / cannotListenReason），换一个大陆访客就能播，**不可缓存**
//   unknown —— 其余（下架等），保守起见也不缓存
function unplayableReason(item) {
  if (item.code === -110) return 'vip';
  if (item.code === 404 || item.freeTrialPrivilege?.cannotListenReason != null) return 'region';
  return 'unknown';
}

// 解析单曲直链。返回判别联合：
//   { playable: true,  url, br, level, type, expiresAt }  expiresAt 是 epoch ms（前端与缓存都按它算过期）
//   { playable: false, reason }                          曲目本身不可播（正常状态，不是错误）
// 网络/协议层面的失败照旧抛 Error，由调用方决定降级
async function fetchTrackUrl(trackId, { realIp } = {}) {
  const data = await request('/api/song/enhance/player/url', {
    method: 'POST',
    body: `ids=[${trackId}]&br=${BITRATE}`,
    headers: realIp ? { 'X-Real-IP': realIp } : {}
  });
  const item = data && Array.isArray(data.data) ? data.data[0] : null;
  if (!item) throw new Error(`响应缺少曲目数据（code=${data && data.code}）`);

  if (!item.url) return { playable: false, reason: unplayableReason(item) };

  const expiSeconds = Number(item.expi) || 1200;
  return {
    playable: true,
    url: httpsUrl(item.url),
    br: item.br,
    level: item.level,
    type: item.type,
    expiresAt: Date.now() + expiSeconds * 1000
  };
}

// 登录态续期（2026-11 加）
//
// MUSIC_U 的官方 Max-Age 是 15 天（登录响应实测），过期后 VIP / 版权曲目全部变成
// `reason=vip`（-110）。refresh 接口能让服务端换发一张新的 MUSIC_U（实测换发值的
// Max-Age 约 68 年，__csrf 也会一起续 15 天），所以每 7 天滚一次即可长期免手动。
//
// 只走 **eapi**（客户端加密：AES-128-ECB + MD5 签名）：
// weapi 的 `/weapi/login/token/refresh` 虽然返回 code 200，但 bizCode=400 且不下发
// MUSIC_U（2026-11 实测），不能用来续期。
const EAPI_DOMAIN = 'https://interfacepc.music.163.com';
const EAPI_KEY = 'e82ckenh8dichen8';
const EAPI_UA = 'NeteaseMusic 9.0.90/5038 (iPhone; iOS 16.2; zh_CN)';
// 固定的客户端身份：refresh 只关心「是不是同一台已登录设备」，这些值取 iPhone 客户端的常见组合
const EAPI_DEVICE = { os: 'iPhone OS', osver: '16.2', appver: '9.0.90', channel: 'distribution' };

function parseCookieString(str) {
  const map = new Map();
  for (const part of String(str || '').split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    map.set(part.slice(0, index).trim(), part.slice(index + 1).trim());
  }
  return map;
}

function cookieMapToString(map) {
  return [...map.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
}

function eapiParams(uri, object) {
  const text = JSON.stringify(object);
  const digest = crypto.createHash('md5').update(`nobody${uri}use${text}md5forencrypt`).digest('hex');
  const data = `${uri}-36cd479b6b5-${text}-36cd479b6b5-${digest}`;
  const cipher = crypto.createCipheriv('aes-128-ecb', Buffer.from(EAPI_KEY), null);
  return Buffer.concat([cipher.update(data, 'utf8'), cipher.final()]).toString('hex').toUpperCase();
}

// 把 Set-Cookie 合并进现有 cookie：只覆盖响应里出现的键；`Max-Age=0` 的空值表示删除。
// refresh 响应里 MUSIC_A_T / MUSIC_R_T 会重复出现多次，按顺序覆盖即可（值相同）。
function mergeSetCookies(jar, setCookies) {
  const next = new Map(jar);
  for (const raw of setCookies) {
    const [pair] = raw.split(';');
    const index = pair.indexOf('=');
    if (index <= 0) continue;
    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    if (!name) continue;
    if (!value && /Max-Age=0/i.test(raw)) next.delete(name);
    else next.set(name, value);
  }
  return next;
}

// 用当前 cookie 换发新 cookie。成功返回新 cookie 串并更新模块内状态；
// 失败抛 Error（cookie 已失效、上游异常等），由 services/music/index.js 记 warn 并维持旧值。
async function refreshLogin() {
  if (!currentCookie) throw new Error('未配置 NETEASE_COOKIE');
  const jar = parseCookieString(currentCookie);
  const musicU = jar.get('MUSIC_U');
  if (!musicU) throw new Error('NETEASE_COOKIE 缺少 MUSIC_U');

  const header = {
    osver: EAPI_DEVICE.osver,
    // 稳定的设备指纹：cookie 里有 deviceId 就用它，否则从 .env 初值派生。
    // 不能拿当前 MUSIC_U 派生——续期会换 MUSIC_U，设备指纹跟着变，等于每次都是「新设备」。
    deviceId: jar.get('deviceId') || crypto.createHash('md5').update(initialCookie || musicU).digest('hex'),
    os: EAPI_DEVICE.os,
    appver: EAPI_DEVICE.appver,
    versioncode: '140',
    mobilename: '',
    buildver: String(Date.now()).slice(0, 10),
    resolution: '1920x1080',
    __csrf: jar.get('__csrf') || '',
    channel: EAPI_DEVICE.channel,
    requestId: `${Date.now()}_${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`,
    MUSIC_U: musicU,
    NMTID: jar.get('NMTID') || ''
  };
  const cookieHeader = Object.entries(header)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('; ');

  let res;
  try {
    res = await fetch(`${EAPI_DOMAIN}/eapi/login/token/refresh`, {
      method: 'POST',
      headers: {
        'User-Agent': EAPI_UA,
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookieHeader
      },
      body: new URLSearchParams({ params: eapiParams('/api/login/token/refresh', { header }) }).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (err) {
    const timeout = err.name === 'TimeoutError' || err.name === 'AbortError';
    throw new Error(timeout ? `刷新请求超时（${TIMEOUT_MS}ms）` : `刷新请求失败：${err.message}`);
  }
  if (!res.ok) throw new Error(`刷新接口返回 HTTP ${res.status}`);

  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const data = await readJsonLimited(res);
  if (data.code !== 200 || (data.bizCode != null && String(data.bizCode) !== '200')) {
    throw new Error(`刷新接口返回 code=${data.code} bizCode=${data.bizCode}`);
  }
  // 只有响应真的下发了 MUSIC_U 才算续期成功；否则不能拿旧值假装成功（7 天后照样过期）
  if (!setCookies.some((raw) => raw.startsWith('MUSIC_U='))) {
    throw new Error('刷新接口未下发新的 MUSIC_U');
  }

  currentCookie = cookieMapToString(mergeSetCookies(jar, setCookies));
  return currentCookie;
}

module.exports = {
  fetchLyric,
  fetchPlaylist,
  fetchTrackUrl,
  fetchUserPlaylists,
  getCookie,
  httpsUrl,
  refreshLogin,
  setCookie,
  MAX_TRACKS
};
