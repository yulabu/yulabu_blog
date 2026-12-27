// 多标签迁移：创建 post_tag 表并把旧的 post_category_id 回填进关联表（幂等，可重复执行）
require('../bootstrap');
const { QueryTypes } = require('sequelize');
const { sequelize, PostTag } = require('@models');

async function countRows(sql) {
  const rows = await sequelize.query(sql, { type: QueryTypes.SELECT });
  return Number(rows[0]?.n || 0);
}

// 幂等回填：sync-schema（启动时）与独立 CLI 共用这一个实现
async function backfillPostTags() {
  // 新表可能尚不存在（先跑脚本再重启服务）；已存在则只补齐缺失索引/外键
  await PostTag.sync();

  const postsWithCategory = await countRows(
    `SELECT COUNT(*) AS n FROM post WHERE post_category_id IS NOT NULL`
  );
  const before = await countRows(`SELECT COUNT(*) AS n FROM post_tag`);

  // 只回填指向真实标签的分类；INSERT IGNORE 让重复执行安全
  const [result] = await sequelize.query(`
    INSERT IGNORE INTO post_tag (post_id, tag_id, created_at, updated_at)
    SELECT p.post_id, p.post_category_id, NOW(), NOW()
    FROM post p
    JOIN Tag t ON t.tag_id = p.post_category_id
    WHERE p.post_category_id IS NOT NULL
  `);
  const inserted = Number(result?.affectedRows || 0);

  const after = await countRows(`SELECT COUNT(*) AS n FROM post_tag`);
  const missing = await countRows(`
    SELECT COUNT(*) AS n
    FROM post p
    LEFT JOIN post_tag pt ON pt.post_id = p.post_id
    WHERE p.post_category_id IS NOT NULL AND pt.post_id IS NULL
  `);

  return { postsWithCategory, before, after, inserted, missing };
}

if (require.main === module) {
  (async () => {
    await sequelize.authenticate();
    const r = await backfillPostTags();
    console.log(
      `[backfill-post-tags] 旧分类文章 ${r.postsWithCategory} 篇；关联行 ${r.before} → ${r.after}（新增 ${r.inserted}）；仍缺 ${r.missing}`
    );
    await sequelize.close();
    if (r.missing > 0) process.exitCode = 1;
  })().catch((err) => {
    console.error(`[backfill-post-tags] 失败: ${err.message}\n${err.stack || ''}`);
    process.exit(1);
  });
}

module.exports = { backfillPostTags };
