// 图片管理导入队列的纯逻辑：相对路径归一化、去重键、队列合并、拖拽目录递归收集与导入提示文案。
// 只做数据变换，不碰 Vue 状态、DOM 事件与网络。
import { describeSkippedImageFiles, partitionImageFiles, type ImageFileLike } from './imageFiles'

export interface ImportCandidate {
  file: File
  relativePath: string
}

export interface ImageQueueItem {
  id: string
  file: File
  name: string
  relativePath: string
  // 相对文件夹路径（不含文件名）；文件在顶层时为空字符串
  originalPath: string
  size: number
  lastModified: number
}

export interface AppendQueueResult {
  queue: ImageQueueItem[]
  added: ImageQueueItem[]
  rejected: File[]
  duplicates: number
}

export interface ImportQueueStats {
  added: number
  duplicates: number
  rejected: ImageFileLike[]
}

// 统一分隔符并去掉空段与 ./，供展示、去重与路径匹配使用
export function normalizeRelativePath(rawPath: string): string {
  return rawPath
    .replace(/\\/g, '/')
    .split('/')
    .filter((part) => part !== '' && part !== '.')
    .join('/')
}

// 相对文件路径去掉文件名部分：'album/day1/pic.png' → 'album/day1'，单文件 → ''
export function relativeFolderPath(relativePath: string): string {
  const normalized = normalizeRelativePath(relativePath)
  const slash = normalized.lastIndexOf('/')
  return slash === -1 ? '' : normalized.slice(0, slash)
}

// 去重键：相对路径 + 文件名 + 大小 + 最后修改时间
export function queueDedupeKey(
  relativePath: string,
  file: Pick<File, 'name' | 'size' | 'lastModified'>
): string {
  return [normalizeRelativePath(relativePath), file.name, String(file.size), String(file.lastModified)].join(
    '\u0000'
  )
}

export function createQueueItem(candidate: ImportCandidate): ImageQueueItem {
  const relativePath = normalizeRelativePath(candidate.relativePath || candidate.file.name)
  return {
    id: queueDedupeKey(relativePath, candidate.file),
    file: candidate.file,
    name: candidate.file.name,
    relativePath,
    originalPath: relativeFolderPath(relativePath),
    size: candidate.file.size,
    lastModified: candidate.file.lastModified
  }
}

// 文件夹选择 / 拖拽回退 / 单文件选择的统一候选构造：有 webkitRelativePath 时用它，否则只用文件名
export function createCandidateFromFile(file: File): ImportCandidate {
  return {
    file,
    relativePath: normalizeRelativePath(file.webkitRelativePath || file.name)
  }
}

// 把一批候选文件并入现有队列：非图片按共享规则过滤并返回；重复项不重复入队
export function appendToImageQueue(
  existing: ImageQueueItem[],
  candidates: ImportCandidate[]
): AppendQueueResult {
  const files = candidates.map((candidate) => candidate.file)
  const { accepted, rejected } = partitionImageFiles(files)
  const acceptedFiles = new Set<File>(accepted)
  const seen = new Set(existing.map((item) => item.id))
  const queue = existing.slice()
  const added: ImageQueueItem[] = []
  let duplicates = 0

  for (const candidate of candidates) {
    if (!acceptedFiles.has(candidate.file)) continue
    const item = createQueueItem(candidate)
    if (seen.has(item.id)) {
      duplicates += 1
      continue
    }
    seen.add(item.id)
    queue.push(item)
    added.push(item)
  }

  return { queue, added, rejected, duplicates }
}

// 分片上传中断后移除进度已报告完成的队列项，保留其余项供重试
export function removeUploadedItems(queue: ImageQueueItem[], uploaded: ImageQueueItem[]): ImageQueueItem[] {
  if (uploaded.length === 0) return queue
  const uploadedIds = new Set(uploaded.map((item) => item.id))
  return queue.filter((item) => !uploadedIds.has(item.id))
}

export interface LandedImageRecord {
  original_name?: string | null
  original_path?: string | null
}

export interface ReconcileQueueResult {
  queue: ImageQueueItem[]
  removed: ImageQueueItem[]
}

// 上传中途失败后按图片库最新记录对账：与已落库图片 original_name + original_path 完全相同的队列项移除，
// 避免失败分片里服务端已顺序落库的图片被重复上传；空路径（null / ''）等价，未落库项保留供重试
export function reconcileLandedQueueItems(
  queue: ImageQueueItem[],
  libraryImages: readonly LandedImageRecord[]
): ReconcileQueueResult {
  const landedKeys = new Set(
    libraryImages.map((image) => {
      const name = typeof image.original_name === 'string' ? image.original_name : ''
      const path = typeof image.original_path === 'string' ? image.original_path : ''
      return `${name}\u0000${path}`
    })
  )
  const removed: ImageQueueItem[] = []
  const kept: ImageQueueItem[] = []
  for (const item of queue) {
    const key = `${item.file.name}\u0000${item.originalPath}`
    if (landedKeys.has(key)) removed.push(item)
    else kept.push(item)
  }
  return { queue: kept, removed }
}

// 导入区的累计提示文案：已添加 N 张，忽略 M 个不支持的文件（类型列表），必要时补充重复数
export function buildImportNoticeText(stats: ImportQueueStats): string {
  if (stats.added === 0 && stats.rejected.length === 0 && stats.duplicates === 0) return ''
  const parts = [`已添加 ${stats.added} 张`]
  if (stats.rejected.length > 0) parts.push(describeSkippedImageFiles(stats.rejected))
  if (stats.duplicates > 0) parts.push(`跳过重复文件 ${stats.duplicates} 个`)
  return parts.join('，')
}

// ========== 拖拽目录递归收集 ==========

export interface DroppedDirectoryReader {
  readEntries: (success: (entries: DroppedEntry[]) => void, error?: (error: unknown) => void) => void
}

export interface DroppedEntry {
  name: string
  isFile: boolean
  isDirectory: boolean
  file?: (success: (file: File) => void, error?: (error: unknown) => void) => void
  createReader?: () => DroppedDirectoryReader
}

export interface DropItemLike {
  kind?: string
  webkitGetAsEntry?: () => unknown
}

export interface DropDataTransferLike {
  items?: ArrayLike<DropItemLike>
  files?: ArrayLike<File>
}

function readDirectoryBatch(reader: DroppedDirectoryReader): Promise<DroppedEntry[]> {
  return new Promise((resolve, reject) => {
    try {
      reader.readEntries(
        (entries) => resolve(Array.isArray(entries) ? entries : []),
        (error) => reject(error)
      )
    } catch (error) {
      reject(error)
    }
  })
}

// 目录 reader 每次只返回一批（Chrome 最多 100 条），必须循环读到空数组才算读完
async function readAllDirectoryEntries(reader: DroppedDirectoryReader): Promise<DroppedEntry[]> {
  const all: DroppedEntry[] = []
  while (true) {
    const batch = await readDirectoryBatch(reader)
    if (batch.length === 0) break
    all.push(...batch)
  }
  return all
}

function readFileFromEntry(entry: DroppedEntry): Promise<File | null> {
  return new Promise((resolve) => {
    if (typeof entry.file !== 'function') {
      resolve(null)
      return
    }
    try {
      entry.file(
        (file) => resolve(file ?? null),
        () => resolve(null)
      )
    } catch {
      resolve(null)
    }
  })
}

// 递归展开拖拽得到的条目：目录按「顶文件夹名/子路径/文件名」拼相对路径，读取失败跳过
export async function collectFilesFromEntries(
  entries: DroppedEntry[],
  basePath = ''
): Promise<ImportCandidate[]> {
  const results: ImportCandidate[] = []
  for (const entry of entries) {
    const currentPath = basePath ? `${basePath}/${entry.name}` : entry.name
    if (entry.isDirectory) {
      if (typeof entry.createReader !== 'function') continue
      let children: DroppedEntry[]
      try {
        children = await readAllDirectoryEntries(entry.createReader())
      } catch {
        continue
      }
      const nested = await collectFilesFromEntries(children, currentPath)
      results.push(...nested)
    } else if (entry.isFile) {
      const file = await readFileFromEntry(entry)
      if (file) {
        results.push({ file, relativePath: normalizeRelativePath(currentPath || file.name) })
      }
    }
  }
  return results
}

// 拖拽入口：优先用 DataTransferItem.webkitGetAsEntry() 递归；无 entry / 仅单文件时回退 dataTransfer.files
export async function collectDropCandidates(dataTransfer: DropDataTransferLike): Promise<ImportCandidate[]> {
  const entries: DroppedEntry[] = []
  if (dataTransfer.items) {
    for (const item of Array.from(dataTransfer.items)) {
      if (item.kind && item.kind !== 'file') continue
      if (typeof item.webkitGetAsEntry !== 'function') continue
      try {
        const entry = item.webkitGetAsEntry()
        if (entry) entries.push(entry as DroppedEntry)
      } catch {
        // 单个条目读取失败跳过
      }
    }
  }

  const fallbackFiles = dataTransfer.files ? Array.from(dataTransfer.files) : []
  let triedEntries = false

  if (entries.some((entry) => entry.isDirectory)) {
    triedEntries = true
    const collected = await collectFilesFromEntries(entries)
    if (collected.length > 0) return collected
  }

  if (fallbackFiles.length > 0) return fallbackFiles.map((file) => createCandidateFromFile(file))
  if (entries.length > 0 && !triedEntries) return collectFilesFromEntries(entries)
  return []
}
