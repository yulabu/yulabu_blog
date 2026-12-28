// 图片文件格式判断（各上传入口共用）：扩展名白名单 + 存在 MIME 时校验为图片类型。
// 非图片在前端直接跳过并给出数量/类型提示，不发送上传请求。

export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const
export const IMAGE_FORMAT_HINT = 'jpg/jpeg/png/webp'
export const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'

export interface ImageFileLike {
  name: string
  type?: string
}

export function getImageFileExtension(name: string): string {
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return ''
  return name.slice(dot + 1).toLowerCase()
}

export function isAllowedImageFile(file: ImageFileLike): boolean {
  const ext = getImageFileExtension(file.name)
  if (!(IMAGE_EXTENSIONS as readonly string[]).includes(ext)) return false
  const mime = (file.type || '').trim().toLowerCase()
  return !mime || mime.startsWith('image/')
}

export function partitionImageFiles<T extends ImageFileLike>(
  files: T[]
): { accepted: T[]; rejected: T[] } {
  const accepted: T[] = []
  const rejected: T[] = []
  for (const file of files) {
    if (isAllowedImageFile(file)) accepted.push(file)
    else rejected.push(file)
  }
  return { accepted, rejected }
}

// 被忽略文件的类型标签：扩展名不在白名单显示后缀，扩展名合规但 MIME 非图片时显示 MIME
export function imageFileTypeLabel(file: ImageFileLike): string {
  const ext = getImageFileExtension(file.name)
  const extAllowed = IMAGE_EXTENSIONS.includes(ext as (typeof IMAGE_EXTENSIONS)[number])
  if (extAllowed) return (file.type || '未知类型').toLowerCase()
  return ext ? `.${ext}` : '无扩展名'
}

export function describeSkippedImageFiles(files: ImageFileLike[]): string {
  const types = [...new Set(files.map(imageFileTypeLabel))]
  const detail = types.length ? `（${types.join('、')}）` : ''
  return `已忽略 ${files.length} 个不支持的文件${detail}，仅支持 ${IMAGE_FORMAT_HINT} 图片`
}
