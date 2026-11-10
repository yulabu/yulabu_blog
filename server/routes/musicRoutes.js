const express = require('express');
const router = express.Router();
const musicController = require('@controllers/musicController');

// 公开读：前台播放器（默认队列 + 电台目录 + 单台详情 + 逐曲直链 + 歌词），无需登录。
// 直链与歌词只对「配置歌单」或「电台目录内歌单」的曲目放行（白名单守卫在
// services/music/index.js），别在这里加放行逻辑——守卫与歌单缓存同处一层才不会被绕过
router.get('/playlists', musicController.getPlaylists);
router.get('/catalog', musicController.getCatalog);
router.get('/playlists/:id', musicController.getPlaylist);
router.get('/tracks/:id/url', musicController.getTrackStream);
router.get('/tracks/:id/lyric', musicController.getTrackLyric);

module.exports = router;
