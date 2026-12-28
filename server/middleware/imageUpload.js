// 图片上传中间件：按扩展名白名单过滤后磁盘流式落盘，避免 memoryStorage 的内存峰值问题
// 非法后缀在写临时目录前就拒绝，解码层仍会校验真实图片格式
const multer = require('multer')
const path = require('path')
const fs = require('fs')
const AppError = require('@errors/AppError')
const { TMP_DIR, UPLOAD_MAX_FILE_SIZE, UPLOAD_MAX_FILES } = require('@config/image')

// 上传扩展名白名单（大小写不敏感）：与前端共享判断保持同一组格式
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp'])
const UNSUPPORTED_EXT_MESSAGE = '只支持上传 jpg/jpeg/png/webp 图片'

const storage = multer.diskStorage({
  // 临时落盘目录按需创建：只有真的有文件落盘才建，模块加载本身不产生副作用（处理完成后
  // 由 controller 清理，GC 兜底过期清理）。multer 文档写明：destination 传函数时由调用方
  // 负责建目录；传字符串它会在 diskStorage() 构造时自己 mkdirSync ——那正是本模块的 require 期，
  // 等于把副作用挪进 multer 而没解决。目录已存在时 mkdirSync(recursive) 只是一次 syscall，
  // 刻意不缓存"已建好"状态：留着自愈能力（有人手工删了 .tmp，下次上传自动重建）
  destination: (req, file, cb) => {
    try {
      fs.mkdirSync(TMP_DIR, { recursive: true })
      cb(null, TMP_DIR)
    } catch (err) {
      cb(err) // 交 multer → next(err) → errorHandler（5xx + 记日志）
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).slice(0, 10)
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`)
  }
})

// defParamCharset: 'utf8' —— 浏览器按 UTF-8 发送文件名，multer 默认 latin1 会把中文文件名解成乱码
const upload = multer({
  storage,
  defParamCharset: 'utf8',
  limits: {
    // 底层 busboy 在文件字节数「等于」上限时就判超限，+1 才能让恰好 25MB 的文件通过
    // （前端预检是 file.size > 25MB 才拦，两边语义对齐为「不超过 25MB」）
    fileSize: UPLOAD_MAX_FILE_SIZE + 1,
    files: UPLOAD_MAX_FILES
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(1)
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new AppError(400, UNSUPPORTED_EXT_MESSAGE))
      return
    }
    cb(null, true)
  }
})

module.exports = upload
