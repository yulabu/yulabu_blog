// 批量图片上传的分片与表单构造：按张数与字节切分，并把与文件一一对应的相对文件夹路径放进每个分片。
// 纯逻辑工具，不碰网络与 Vue 状态。

export const UPLOAD_CHUNK_MAX_FILES = 10
export const UPLOAD_CHUNK_MAX_BYTES = 8 * 1024 * 1024

export interface ImageUploadChunk {
  files: File[]
  // 仅当调用方传入 originalPaths 时存在，长度与 files 一致
  originalPaths?: string[]
}

// 按张数与字节双条件切分；单个超大文件独占一片（继续切开会破坏文件）。
// originalPaths 传入时必须与 files 等长，按文件顺序切片随分片携带。
export function planImageUploadChunks(files: File[], originalPaths?: string[]): ImageUploadChunk[] {
  if (originalPaths !== undefined && originalPaths.length !== files.length) {
    throw new Error('图片相对路径数量与上传文件数量不一致')
  }

  const chunks: ImageUploadChunk[] = []
  let currentFiles: File[] = []
  let currentPaths: string[] | undefined = originalPaths ? [] : undefined
  let bytes = 0

  const pushCurrent = () => {
    if (currentFiles.length === 0) return
    const chunk: ImageUploadChunk = { files: currentFiles }
    if (currentPaths !== undefined) chunk.originalPaths = currentPaths
    chunks.push(chunk)
    currentFiles = []
    currentPaths = originalPaths ? [] : undefined
    bytes = 0
  }

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i]
    if (!file) continue
    if (
      currentFiles.length > 0 &&
      (currentFiles.length >= UPLOAD_CHUNK_MAX_FILES || bytes + file.size > UPLOAD_CHUNK_MAX_BYTES)
    ) {
      pushCurrent()
    }
    currentFiles.push(file)
    if (currentPaths !== undefined) currentPaths.push(originalPaths?.[i] ?? '')
    bytes += file.size
  }
  pushCurrent()

  return chunks
}

// 请求体只有文件本身与可选的相对文件夹路径数组（original_paths 为 JSON 字符串数组）；
// 未传 originalPaths 时不发该字段，保持既有上传请求体不变。
export function buildImageUploadFormData(chunk: ImageUploadChunk): FormData {
  const formData = new FormData()
  for (const file of chunk.files) {
    formData.append('images', file)
  }
  if (chunk.originalPaths !== undefined) {
    formData.append('original_paths', JSON.stringify(chunk.originalPaths))
  }
  return formData
}
