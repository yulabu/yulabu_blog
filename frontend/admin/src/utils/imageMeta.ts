// 图片管理页的展示与查询纯函数：原文件名兜底、Markdown alt、大小/宽高格式化、引用归属与列表查询参数。
// 只做数据变换，不碰 I/O、路由或 Vue 状态。
import type { AdminImage, AdminImageFilterType } from '@/types/api'

export interface ImageFilterTab {
  label: string
  value: '' | AdminImageFilterType
}

// 与后端 GET /admin/images 的 type 白名单保持一致（不传 = 全部）
export const IMAGE_FILTER_TABS: ImageFilterTab[] = [
  { label: '全部', value: '' },
  { label: '文章正文', value: 'post_content' },
  { label: '封面', value: 'cover' },
  { label: '日记', value: 'diary' },
  { label: '未引用', value: 'other' }
]

// 把地址栏的 type 归一化为合法筛选值；未知或非法值一律按「全部」处理
export function parseImageFilterType(value: unknown): '' | AdminImageFilterType {
  if (typeof value !== 'string' || !value) return ''
  const matched = IMAGE_FILTER_TABS.find((tab) => tab.value && tab.value === value)
  return matched ? matched.value : ''
}

export type ImageReferenceTone = 'content' | 'cover' | 'diary' | 'unbound'

export interface ImageReferenceDisplay {
  label: string
  title: string
  link: string | null
  linkLabel: string
  tone: ImageReferenceTone
}

type ImageNameFields = Pick<AdminImage, 'id' | 'original_name'>

// 老图片没有原文件名，统一显示「历史图片 #id」
export function imageDisplayName(image: ImageNameFields): string {
  const name = image.original_name?.trim()
  return name || `历史图片 #${image.id}`
}

export function stripFileExtension(name: string): string {
  const trimmed = name.trim()
  const dot = trimmed.lastIndexOf('.')
  if (dot <= 0) return trimmed
  return trimmed.slice(0, dot)
}

export function sanitizeMarkdownAlt(text: string): string {
  return text
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/\s+/g, ' ')
    .trim()
}

export function imageAltText(image: ImageNameFields): string {
  const raw = image.original_name?.trim()
  const base = raw ? stripFileExtension(raw) : `历史图片 #${image.id}`
  return sanitizeMarkdownAlt(base)
}

export function buildImageMarkdown(image: ImageNameFields & Pick<AdminImage, 'url'>): string {
  return `![${imageAltText(image)}](${image.url})`
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function formatImageDimensions(
  width: number | null | undefined,
  height: number | null | undefined
): string {
  if (!width || !height) return '—'
  return `${width} × ${height}`
}

// 引用归属：文章正文/文章封面按 reference_title 是否有值区分（refs.js 中
// 文章封面带 post_title，专栏封面与日记的 reference_title 恒为 null）+ reference_id 指向对应编辑页
export function imageReferenceDisplay(
  image: Pick<AdminImage, 'reference_type' | 'reference_id' | 'reference_title'>
): ImageReferenceDisplay {
  const type = image.reference_type
  const id = image.reference_id

  if (type === 'post_content' && id != null) {
    return {
      label: '文章正文',
      title: image.reference_title || `文章 #${id}`,
      link: `/admin/posts/${id}/edit`,
      linkLabel: '编辑文章',
      tone: 'content'
    }
  }

  if (type === 'cover' && id != null) {
    if (image.reference_title) {
      return {
        label: '封面',
        title: image.reference_title,
        link: `/admin/posts/${id}/edit`,
        linkLabel: '编辑文章',
        tone: 'cover'
      }
    }
    return {
      label: '专栏封面',
      title: `专栏 #${id}`,
      link: `/admin/columns/${id}/edit`,
      linkLabel: '编辑专栏',
      tone: 'cover'
    }
  }

  if (type === 'diary' && id != null) {
    return {
      label: '日记',
      title: `日记 #${id}`,
      link: `/admin/diaries/${id}/edit`,
      linkLabel: '编辑日记',
      tone: 'diary'
    }
  }

  return { label: '未引用', title: '', link: null, linkLabel: '', tone: 'unbound' }
}

export function isImageUnreferenced(
  image: Pick<AdminImage, 'bound' | 'reference_id'>
): boolean {
  return !image.bound && image.reference_id == null
}

export interface ImageListParamsInput {
  page: number
  limit: number
  type: '' | AdminImageFilterType
  q: string
}

export interface ImageListParams {
  page: number
  limit: number
  type?: AdminImageFilterType
  q?: string
}

export function buildImageListParams(input: ImageListParamsInput): ImageListParams {
  const params: ImageListParams = { page: input.page, limit: input.limit }
  if (input.type) params.type = input.type
  const keyword = input.q.trim()
  if (keyword) params.q = keyword
  return params
}
