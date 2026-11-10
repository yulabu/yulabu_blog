const { playlistIdDTO, trackScopeDTO } = require('@dto/music.dto');
const { catalogVO, lyricVO, playlistsVO, playlistVO, trackStreamVO } = require('@vo/music.vo');
// 取数与缓存都在 service：网易云是不可控的外部依赖，「怎么缓存、失败怎么降级」属领域能力
const { getCatalog, getPlaylistById, getPlaylists, getTrackLyric, getTrackStream } = require('@services/music');

// 默认播放队列（含全部曲目）：首页/刊头播放器与其它页的迷你条从这里取。
// 契约不变；电台页切台后才走 /playlists/:id
exports.getPlaylists = async (req, res) => {
  res.json(playlistsVO(await getPlaylists()));
};

// 电台目录（不带曲目）：20 个自建公开台 + 配置的默认台
exports.getCatalog = async (req, res) => {
  res.json(catalogVO(await getCatalog()));
};

// 单台详情（含曲目）：只放行目录里的台，成员校验在 service
exports.getPlaylist = async (req, res) => {
  const id = playlistIdDTO(req.params);

  res.json(playlistVO(await getPlaylistById(id)));
};

// 逐曲直链。X-Real-IP 要转发访客真实 IP：本服务器在境外，网易云按解析请求的 IP 判地区，
// 不转发的话版权曲目对所有人都是「不可播」（详见 services/music/netease.js 顶部说明）。
// ?playlist= 只在当前台不是默认台时由电台页带上，白名单据此校验曲目归属
exports.getTrackStream = async (req, res) => {
  const { trackId, playlistId } = trackScopeDTO(req.params, req.query);

  res.json(trackStreamVO(await getTrackStream(trackId, { clientIp: req.ip, playlistId })));
};

// 歌词：与直链共用白名单；歌词是公开元数据，不需要转发 X-Real-IP
exports.getTrackLyric = async (req, res) => {
  const { trackId, playlistId } = trackScopeDTO(req.params, req.query);

  res.json(lyricVO(await getTrackLyric(trackId, { playlistId })));
};
