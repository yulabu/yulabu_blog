// 图片库列表查询（service 层）：引用类型筛选 + 原文件名关键词搜索 + 分页，返回模型行与总数。
// 控制器只取 DTO、调用本函数并组装 imageVO；引用信息由 attachReferences 注入。
const { Op, fn, col, where: sqlWhere } = require('sequelize')
const { Image } = require('@models')
const { findReferencedImageIds, attachReferences } = require('@services/image/refs')
// 伪类型 'other'（无引用/孤儿）的名字出处在 utils/imageRefTypes.js
const { ORPHAN_TYPE } = require('@utils/imageRefTypes')
// LIKE 模式转义的唯一实现在 utils/searchKeywords.js
const { escapeLikePattern } = require('@utils/searchKeywords')

async function listImages({ type = null, q = null, limit, offset }) {
  const conditions = []

  if (type && type !== ORPHAN_TYPE) {
    const ids = await findReferencedImageIds(type)
    if (ids.length === 0) return { rows: [], count: 0 }
    conditions.push({ image_id: { [Op.in]: ids } })
  } else if (type === ORPHAN_TYPE) {
    const ids = await findReferencedImageIds(ORPHAN_TYPE)
    if (ids.length > 0) conditions.push({ image_id: { [Op.notIn]: ids } })
  }

  if (q) {
    // 大小写不敏感：两侧统一转小写，不依赖数据库排序规则是否大小写敏感
    conditions.push(
      sqlWhere(fn('LOWER', col('original_name')), { [Op.like]: `%${escapeLikePattern(q.toLowerCase())}%` })
    )
  }

  const { rows, count } = await Image.findAndCountAll({
    where: conditions.length ? { [Op.and]: conditions } : {},
    order: [['created_at', 'DESC']],
    limit,
    offset
  })

  await attachReferences(rows)
  return { rows, count }
}

module.exports = { listImages }
