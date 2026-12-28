import http from '@/utils/http'
import { buildImageListParams } from '@/utils/imageMeta'
import { buildImageUploadFormData, planImageUploadChunks } from '@/utils/imageUpload'
import type {
  AdminImage,
  AdminImageFilterType,
  BatchDeleteImagesResult,
  ImageDeleteResult,
  ImageMatchResponse,
  PaginatedImages,
  UploadResult
} from '@/types/api'

// 单张图片大小上限，与后端 server/config/env.js 的 UPLOAD_MAX_SIZE（默认 25MB）保持一致
export const MAX_IMAGE_SIZE = 25 * 1024 * 1024

// 上传是大文件长请求，http.ts 默认 15s 会掐断批量上传（同 api/backup.ts 的处理）
const UPLOAD_TIMEOUT_MS = 120000

export interface UploadOptions {
  files: File[]
  // 与 files 一一对应的相对文件夹路径（空文件夹传空字符串）；不传时不发 original_paths 字段
  originalPaths?: string[]
  // 仅在需要分成多片时回调（单片上传不打扰）
  onProgress?: (uploaded: number, total: number) => void
}

// 分片串行上传：每片单独一个请求，按提交顺序拼接结果（后端也是按提交顺序返回的），
// 调用方拿到的 images 顺序与原 files 一一对应
export async function uploadImages(options: UploadOptions): Promise<UploadResult> {
  const { files, originalPaths, onProgress } = options
  const chunks = planImageUploadChunks(files, originalPaths)
  const reportProgress = chunks.length > 1 ? onProgress : undefined

  const images: UploadResult['images'] = []
  let uploaded = 0

  for (const chunk of chunks) {
    const result = await http.post<UploadResult>('/images/upload', buildImageUploadFormData(chunk), {
      timeout: UPLOAD_TIMEOUT_MS
    })
    images.push(...result.images)
    uploaded += chunk.files.length
    reportProgress?.(uploaded, files.length)
  }

  return { images }
}

// ========== 后台图片库 ==========

export function getAdminImages(
  page = 1,
  limit = 12,
  type: '' | AdminImageFilterType = '',
  q = ''
) {
  return http.get<PaginatedImages>('/admin/images', {
    params: buildImageListParams({ page, limit, type, q })
  })
}

export function getAdminImage(id: number) {
  return http.get<AdminImage>(`/admin/images/${id}`)
}

export function deleteAdminImage(id: number) {
  return http.delete<ImageDeleteResult>(`/admin/images/${id}`)
}

// DELETE 的请求体走 axios 配置的 data 字段（http.delete 第二参是 config）
export function deleteAdminImagesBatch(ids: number[]) {
  return http.delete<BatchDeleteImagesResult>('/admin/images/batch', { data: { ids } })
}

// ========== 图片匹配 ==========

export function matchImages(paths: string[]) {
  return http.post<ImageMatchResponse>('/admin/images/match', { paths })
}
