// 音乐歌单的出参形状（唯一出处）。

// 曲目：刻意只透出前端要用的字段。网易云的单首曲目有 50+ 字段，全量下发既喂大响应，
// 又把它的内部枚举泄漏成我们的契约。
// fee 是例外（前端据此提示「这首可能需要 VIP」），但**它不是能不能播的判据**——
// 一律以 tracks/:id/url 的实际解析结果 playable 为准（实测 fee=8 的曲目未登录也能正常播放）。
function trackVO(track) {
  return {
    id: track.id,
    name: track.name,
    artists: track.artists,
    album: track.album,
    durationMs: track.durationMs,
    trackNo: track.trackNo,
    fee: track.fee
  };
}

function playlistVO(playlist) {
  return {
    id: playlist.id,
    name: playlist.name,
    cover: playlist.cover,
    trackCount: playlist.trackCount,
    updatedAt: playlist.updatedAt,
    tracks: playlist.tracks.map(trackVO)
  };
}

// playlists 是**数组**（当前来自 NETEASE_PLAYLIST_IDS，通常 1 个）：默认播放队列的队列来源，
// 多配几个歌单不用改契约
function playlistsVO(playlists) {
  return { playlists: playlists.map(playlistVO) };
}

// 电台目录项：**不带曲目**。列表只负责展示与切台，曲目在 /playlists/:id 按需取
//（20 个台的曲目一次全下发会把首屏喂成几 MB，而绝大多数访问只会点一个台）
function stationVO(item) {
  return {
    id: item.id,
    name: item.name,
    cover: item.cover,
    trackCount: item.trackCount,
    updatedAt: item.updatedAt,
    // 配置的默认台（blog）：前端据此把它标成「默认」，并知道首屏队列的来源
    isDefault: item.isDefault
  };
}

function catalogVO(items) {
  return { playlists: items.map(stationVO) };
}

// 歌词：只透出原始 LRC。时间轴解析、元数据行过滤、当前行计算都在前端
//（展示逻辑不进后端；VO 只负责把上游形状收成一个稳定契约）
function lyricVO(lyric) {
  return { lrc: lyric.lrc };
}

// 直链：可播 → 地址 + 过期时刻（epoch ms）；不可播 → playable:false + 原因（200，不是错误——
// 「这首歌当前听不了」是正常状态，前端要据此标注并跳下一首）
function trackStreamVO(stream) {
  if (!stream.playable) return { playable: false, reason: stream.reason };
  return {
    playable: true,
    url: stream.url,
    expiresAt: stream.expiresAt,
    br: stream.br,
    level: stream.level,
    type: stream.type
  };
}

module.exports = { catalogVO, lyricVO, playlistVO, playlistsVO, trackStreamVO };
