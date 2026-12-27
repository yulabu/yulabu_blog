// 公开搜索路由（挂载在 app.js 的 publicLimiter 之下）。
// GET /api/search 交给搜索控制器处理。
const express = require('express');
const router = express.Router();
const searchController = require('@controllers/searchController');

router.get('/', searchController.searchPosts);

module.exports = router;
