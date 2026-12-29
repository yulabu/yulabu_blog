export interface Category {
  id: number
  name: string
}

export interface Post {
  id: number
  title: string
  content?: string
  summary: string | null
  author: string
  category: Category | null
  tags: Category[]
  column: ColumnRef | null
  cover: string | null
  status: 'published' | 'trash' | 'draft'
  createdAt: string
  updatedAt: string
}

export interface ColumnRef {
  id: number
  name: string
}

export interface PaginatedPosts {
  posts: Post[]
  total: number
  page: number
  totalPages: number
}

export interface PostForm {
  title: string
  content: string
  summary: string
  author: string
  tagIds: number[]
  cover: string | null
}

export interface Tag {
  id: number
  name: string
  count: number
}

export interface Admin {
  id: number
  name: string
  avatar: string | null
  role: 'admin' | 'super'
  created_at: string
  updated_at: string
}

export interface AdminForm {
  name: string
  avatar?: string
  password?: string
  oldPassword?: string
  newPassword?: string
}

export interface LoginForm {
  admin_name: string
  admin_password: string
}

export interface LoginResult {
  token: string
  admin: Admin
}

export interface DashboardStats {
  todayCount: number
  totalCount: number
  publishedCount: number
  trashCount: number
  recentPosts: Post[]
}

export interface DashboardChartData {
  postsByDate: { date: string; count: number }[]
  visitsByDate: { date: string; pv: number; uv: number }[]
  tagsDistribution: { name: string; value: number }[]
}

export interface PaginatedAdmins {
  admins: Admin[]
  total: number
  page: number
  totalPages: number
}

export interface MessageResponse {
  message: string
}

export interface IdResponse {
  id: number
  message: string
}

export interface UploadedImage {
  image_id: number
  url: string
  thumb_url: string
}

export interface UploadResult {
  images: UploadedImage[]
}

// 图片库（GET /api/admin/images）：引用类型来自服务端 utils/imageRefTypes.js，
// VO 字段见 server/vo/image.vo.js
export type AdminImageReferenceType = 'post_content' | 'cover' | 'diary'
export type AdminImageFilterType = AdminImageReferenceType | 'other'

export interface AdminImage {
  id: number
  url: string
  thumb_url: string | null
  original_name: string | null
  original_path: string | null
  file_size: number | null
  width: number | null
  height: number | null
  reference_type: AdminImageReferenceType | null
  reference_id: number | null
  reference_title: string | null
  bound: boolean
  created_at: string
}

export interface PaginatedImages {
  images: AdminImage[]
  total: number
  page: number
  totalPages: number
}

export interface ImageDeleteResult {
  id: number
  message: string
}

export interface BatchDeleteImagesResult {
  count: number
  message: string
}

// 图片匹配（POST /api/admin/images/match）：三组结果都带输入下标 index
export interface ImageMatchCandidate {
  id: number
  url: string
  thumb_url: string | null
  original_name: string | null
  original_path: string | null
  width: number | null
  height: number | null
}

export interface ImageMatchResponse {
  matched: Array<{ index: number; image: ImageMatchCandidate }>
  unmatched: Array<{ index: number; path: string }>
  conflicts: Array<{ index: number; path: string; candidates: ImageMatchCandidate[] }>
}

export interface FriendLink {
  id: number
  name: string
  url: string
  avatar: string | null
  preview_image: string | null
  description: string | null
  sort_order: number
  status: 'show' | 'hide'
  created_at: string
  updated_at: string
}

export interface ColumnItem {
  id: number
  name: string
  desc: string | null
  cover: string | null
  sort_order: number
  status: 'show' | 'hide'
  post_count: number
  created_at: string
  updated_at: string
}

export interface ColumnPostItem {
  id: number
  title: string
  summary: string | null
  category: Category | null
  tags: Category[]
  createdAt: string
  sort: number
}

export interface ColumnCandidate {
  id: number
  title: string
  category: Category | null
  tags: Category[]
}

export interface ColumnPostsData {
  column: ColumnItem
  posts: ColumnPostItem[]
  candidates: ColumnCandidate[]
}

export type VisitDeviceType = 'desktop' | 'mobile' | 'bot' | 'unknown'
export type VisitDateRange = 'today' | '7days' | '30days' | 'all'

export interface VisitLog {
  id: number
  postId: number | null
  postTitle: string | null
  ip: string
  userAgent: string | null
  device: VisitDeviceType
  browser: string
  referrer: string | null
  referrerKey: string
  referrerLabel: string
  isInternalReferrer: boolean
  path: string
  createdAt: string
}

export interface PaginatedVisitLogs {
  visits: VisitLog[]
  total: number
  page: number
  totalPages: number
}

export interface VisitStats {
  todayPV: number
  todayUV: number
  totalPV: number
  totalUV: number
}

export interface VisitTrendPoint {
  date: string
  pv: number
  uv: number
}

export interface VisitTopPost {
  postId: number
  title: string
  pv: number
  uv: number
}

export interface VisitTopReferrer {
  key: string
  label: string
  isInternal: boolean
  pv: number
}

export interface VisitDeviceCounts {
  desktop: number
  mobile: number
  bot: number
  unknown: number
}

export interface VisitTopBrowser {
  name: string
  device: VisitDeviceType
  pv: number
}

export interface VisitOverview {
  dateRange: VisitDateRange
  excludeBot: boolean
  periodPV: number
  periodUV: number
  todayPV: number
  todayUV: number
  totalPV: number
  totalUV: number
  trendDays: number
  trend: VisitTrendPoint[]
  topPosts: VisitTopPost[]
  topReferrers: VisitTopReferrer[]
  devices: VisitDeviceCounts
  topBrowsers: VisitTopBrowser[]
  retentionDays: number
}

export interface BackupInfo {
  filename: string
  size: number
  createdAt: string
}

export interface UploadsMirrorStats {
  fileCount: number
  totalSize: number
  syncedAt: string | null
}

export interface BackupListResponse {
  backups: BackupInfo[]
  uploads: UploadsMirrorStats
}

// 站点设置（setting 表）：键与默认值见 server/config/settings.js
export interface SiteSettings {
  comments_enabled: boolean
}

// 日记（单图契约：images 最多 1 张，images[0] 即封面；coverThumb 是 400px 缩略图）
export interface Diary {
  id: number
  content: string
  images: string[]
  created_at: string
  updated_at: string
  coverThumb: string | null
}

export interface PaginatedDiaries {
  diaries: Diary[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}
