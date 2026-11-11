export type ImageRefSyntax = 'markdown' | 'wiki' | 'html'

export interface ImageRef {
  // 原文片段，用于按位置整段替换
  full: string
  // 引用里写的图片路径（未解码，匹配时才归一化）
  rawPath: string
  alt: string
  title: string
  start: number
  end: number
  // 三种写法：标准 Markdown / Obsidian 式双链 ![[...]] / HTML <img>
  syntax: ImageRefSyntax
}

// 带协议（http:、data: 等）或协议相对（//host）的都不是本地图
const EXTERNAL_PATH_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i
// ![alt](path)、![alt](<带空格的路径>)、![alt](path "title")
const MARKDOWN_IMAGE_RE =
  /!\[([^\]]*)\]\(\s*(?:<([^>\n]*)>|([^)\s]+))(?:\s+(?:"([^"]*)"|'([^']*)'))?\s*\)/g
// ![[path]]、![[path|alt]]、![[path|300]]、![[path|300x200]]
const WIKI_IMAGE_RE = /!\[\[([^\]\n]*)\]\]/g
const HTML_IMG_RE = /<img\b[^>]*>/gi
// 双链竖线后面是纯数字 / 宽x高时按尺寸处理，不当 alt
const WIKI_SIZE_RE = /^\d+(?:x\d+)?$/i

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    // 文件名里有裸 % 时 decodeURIComponent 会抛错，原样参与匹配即可
    return value
  }
}

function normalizePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '')
}

function isExternalPath(path: string): boolean {
  const trimmed = path.trim()
  return !trimmed || EXTERNAL_PATH_RE.test(trimmed)
}

function readHtmlAttr(tag: string, name: string): string {
  // 前面必须是空白，否则 data-src / srcset 这类属性会被误当成 src
  const re = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    'i'
  )
  const match = tag.match(re)
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').trim()
}

// 提取 Markdown 文档中所有指向本地图片的引用（三种写法按位置合并）
export function extractLocalImageRefs(markdown: string): ImageRef[] {
  const refs: ImageRef[] = []
  let match: RegExpExecArray | null

  MARKDOWN_IMAGE_RE.lastIndex = 0
  while ((match = MARKDOWN_IMAGE_RE.exec(markdown)) !== null) {
    const full = match[0]
    const alt = match[1] || ''
    // 尖括号形式（允许空格）优先，其次才是普通路径
    const rawPath = (match[2] ?? match[3] ?? '').trim()
    if (isExternalPath(rawPath)) continue
    const start = match.index ?? 0
    refs.push({
      full,
      rawPath,
      alt,
      title: match[4] ?? match[5] ?? '',
      start,
      end: start + full.length,
      syntax: 'markdown'
    })
  }

  WIKI_IMAGE_RE.lastIndex = 0
  while ((match = WIKI_IMAGE_RE.exec(markdown)) !== null) {
    const full = match[0]
    const inner = match[1] || ''
    const pipeIndex = inner.indexOf('|')
    const rawPath = (
      pipeIndex >= 0 ? inner.slice(0, pipeIndex) : inner
    ).trim()
    const alias = pipeIndex >= 0 ? inner.slice(pipeIndex + 1).trim() : ''
    if (isExternalPath(rawPath)) continue
    const start = match.index ?? 0
    refs.push({
      full,
      rawPath,
      alt: WIKI_SIZE_RE.test(alias) ? '' : alias,
      title: '',
      start,
      end: start + full.length,
      syntax: 'wiki'
    })
  }

  HTML_IMG_RE.lastIndex = 0
  while ((match = HTML_IMG_RE.exec(markdown)) !== null) {
    const full = match[0]
    const rawPath = readHtmlAttr(full, 'src')
    if (isExternalPath(rawPath)) continue
    const start = match.index ?? 0
    refs.push({
      full,
      rawPath,
      alt: readHtmlAttr(full, 'alt'),
      title: '',
      start,
      end: start + full.length,
      syntax: 'html'
    })
  }

  return refs.sort((a, b) => a.start - b.start)
}

export function matchImagesByFilename(
  refs: ImageRef[],
  files: FileList | File[]
) {
  const list = Array.from(files).filter((f) =>
    /\.(jpe?g|png|webp)$/i.test(f.name)
  )

  // 按文件名建索引（大小写不敏感：导出里 .JPG 与正文 .jpg 可能不一致）
  const byName: Record<string, File[]> = {}
  for (const f of list) {
    const key = f.name.toLowerCase()
    const arr = byName[key] ?? []
    arr.push(f)
    byName[key] = arr
  }

  const matched: Array<{ ref: ImageRef; file: File }> = []
  const unmatched: ImageRef[] = []
  const conflicted: ImageRef[] = []

  for (const ref of refs) {
    const decoded = normalizePath(safeDecode(ref.rawPath))
    const basename = decoded.split('/').pop() || decoded
    const candidates = byName[basename.toLowerCase()] ?? []

    if (candidates.length === 0) {
      unmatched.push(ref)
      continue
    }

    if (candidates.length === 1) {
      matched.push({ ref, file: candidates[0]! })
      continue
    }

    // 同名多份时用相对路径后缀区分（加 / 保证按目录边界匹配）
    const found = candidates.find((f) => {
      const p = normalizePath(f.webkitRelativePath || f.name)
      return p === decoded || p.endsWith('/' + decoded)
    })

    if (found) {
      matched.push({ ref, file: found })
    } else {
      conflicted.push(ref)
    }
  }

  return { matched, unmatched, conflicted }
}

function formatTitle(title: string): string {
  if (!title) return ''
  return title.includes('"') ? ` '${title}'` : ` "${title}"`
}

function renderImageToken(ref: ImageRef, url: string): string {
  const alt = ref.alt
    .replace(/[\r\n]+/g, ' ')
    .replace(/]/g, '\\]')
    .trim()
  return `![${alt}](${url}${formatTitle(ref.title)})`
}

export function buildMarkdownWithImageUrls(
  markdown: string,
  replacements: Array<{ ref: ImageRef; url: string }>
): string {
  const sorted = [...replacements].sort((a, b) => b.ref.start - a.ref.start)
  let result = markdown

  for (const { ref, url } of sorted) {
    // 双链 / HTML 必须整段改写成标准图片语法：只换路径会留下 ![[/uploads/...]]
    // 这种编辑器渲染不了的残骸
    const newFull = renderImageToken(ref, url)
    result = result.slice(0, ref.start) + newFull + result.slice(ref.end)
  }

  return result
}
