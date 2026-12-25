const express = require('express');
const router = express.Router();
const watchController = require('@controllers/watchController');

// 公开只读：B 站追番列表（内存缓存 + 失败回退旧缓存，不建表、无需登录）
router.get('/', watchController.getWatches);

module.exports = router;
