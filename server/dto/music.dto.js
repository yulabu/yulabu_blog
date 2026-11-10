const { parseId } = require('./common.dto');

// 歌单 id（网易云 playlist id，正整数）。校验走全站唯一的 parseId，只做形状校验、不查库
function playlistIdDTO(params) {
  return parseId(params, '歌单');
}

// 曲目作用域的两个入参：:id 是曲目 id，?playlist= 是可选的电台上台 id。
// 直链与歌词两个接口共用；controller 把整个 params/query 交给这里，
// 不在控制器里直读 req.query.playlist（护栏断言⑧：controller 入参必须经 DTO）。
function trackScopeDTO(params, query) {
  const trackId = parseId(params, '曲目');
  const raw = query ? query.playlist : undefined;
  const playlistId =
    raw === undefined || raw === null || raw === '' ? null : parseId(query, '歌单', 'playlist');
  return { trackId, playlistId };
}

module.exports = { playlistIdDTO, trackScopeDTO };
