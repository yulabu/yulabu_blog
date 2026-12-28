const AppError = require('@errors/AppError')
const { Image } = require('@models')
// 上传落库 + 批量编排 + 临时文件清理的归属见该文件头注
const { createImagesFromUpload, discardTempFiles } = require('@services/image/upload')
// 列表查询（引用类型筛选 + 原文件名搜索 + 分页）在 services/image/list.js（判据①）
const { listImages } = require('@services/image/list')
// 引用判定（反查引用位置）的唯一出处在 services/image/refs.js
const { attachReferences } = require('@services/image/refs')
// 删图（引用守卫 + 先事务删行再删文件）在 services/image/remove.js（判据①：守卫与删行同事务）
const { deleteUnreferencedImages } = require('@services/image/remove')
// 正文图片路径匹配（只读查询 + 归一化/消歧规则）在 services/image/match.js
const { matchImagesByPaths } = require('@services/image/match')
const { imageListDTO, imageUploadDTO, imageMatchDTO, imageIdDTO, imageIdsDTO } = require('@dto/image.dto')
const { imageVO, imageMatchVO, uploadedImageVO } = require('@vo/image.vo')

// 批量上传图片：编排（总量校验 / 顺序落库 / 临时文件收尾 / 失败回删）都在 services/image/upload.js（判据②）。
// 这里只做「有没有文件」的请求级检查、入参校验（DTO）→ 调 service → 用唯一形状出处 uploadedImageVO 组装响应
const uploadBatch = async (req, res) => {
  const files = req.files
  if (!files || files.length === 0) {
    throw new AppError(400, '没有上传文件')
  }

  let originalPaths
  try {
    ({ originalPaths } = imageUploadDTO(req.body, files.length))
  } catch (err) {
    // 落盘发生在 multer 阶段：入参不合法时也要把本次临时文件清掉，不留残渣
    await discardTempFiles(files)
    throw err
  }

  const images = await createImagesFromUpload(files, originalPaths)
  res.json({ images: images.map(uploadedImageVO) })
}

// 图片库列表：分页 + 引用类型筛选（other = 无引用孤儿）+ 原文件名关键词搜索
const getImages = async (req, res) => {
  const { page, limit, offset, type, q } = imageListDTO(req.query)
  const { rows, count } = await listImages({ type, q, limit, offset })

  res.json({
    images: rows.map(imageVO),
    total: count,
    page,
    totalPages: Math.ceil(count / limit)
  })
}

// 正文图片路径匹配：只读元数据，按原始输入下标分 matched / unmatched / conflicts 三组返回
const matchImages = async (req, res) => {
  const { paths } = imageMatchDTO(req.body)
  const { matched, unmatched, conflicts } = await matchImagesByPaths(paths)

  res.json({
    matched: matched.map(({ index, image }) => ({ index, image: imageMatchVO(image) })),
    unmatched,
    conflicts: conflicts.map(({ index, path, candidates }) => ({
      index,
      path,
      candidates: candidates.map(imageMatchVO)
    }))
  })
}

// 单张图片详情
const getImageById = async (req, res) => {
  const id = imageIdDTO(req.params)
  const image = await Image.findByPk(id)
  if (!image) throw new AppError(404, '图片不存在')

  await attachReferences([image])
  res.json(imageVO(image))
}

// 删除单张图片（仅无引用可删，被引用拒绝）——守卫与「先删行后删文件」在 service
const deleteImage = async (req, res) => {
  const id = imageIdDTO(req.params)
  await deleteUnreferencedImages([id])
  res.json({ id, message: '已删除' })
}

// 批量删除（任一被引用则整体拒绝）
const deleteImagesBatch = async (req, res) => {
  const ids = imageIdsDTO(req.body)
  const count = await deleteUnreferencedImages(ids)
  res.json({ count, message: `已删除 ${count} 张图片` })
}

module.exports = { uploadBatch, getImages, getImageById, matchImages, deleteImage, deleteImagesBatch }
