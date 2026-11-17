// VIP 登录态续期（2026-11 加）
//
// MUSIC_U 过期后 VIP / 版权曲目全部变「不可播」（reason=vip），而它只有 15 天有效期。
// 周期判断与持久化都在 services/music/index.js（7 天一次）；本任务只负责每天叫一次，
// 让重启后也能及时续期。续期失败不影响播放器其它功能，下一轮自动重试。
const { refreshMusicCookie } = require('@services/music');
const { errTagLine } = require('@utils/log');

async function runMusicCookie() {
  try {
    return await refreshMusicCookie();
  } catch (err) {
    // 契约规定 run() 不抛；refreshMusicCookie 自己已吞异常，这里只兜底真跳出来的情况
    console.error(`${errTagLine('music-cookie', '失败')}\n${err.stack || ''}`);
    return false;
  }
}

module.exports = { runMusicCookie };
