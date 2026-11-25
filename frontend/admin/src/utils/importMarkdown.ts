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

// 代码遮罩：1 = 在代码里。导入器是正则扫描，不认语法——代码示例里的
// <img> / ![]() 会被误当成图片引用并改写。这里先遮掉围栏代码块（``` / ~~~）、
// 行内代码和 HTML 注释，后续所有图片匹配都跳过遮罩内的位置。
// 缩进代码块（4 空格）不处理：嵌套列表里的图片也常有 4 空格缩进，遮掉反而会漏导。
function buildCodeMask(markdown: string): Uint8Array {
  const mask = new Uint8Array(markdown.length)
  let fenceChar = ''
  let fenceLength = 0
  let lineStart = 0

  while (lineStart < markdown.length) {
    const newline = markdown.indexOf('\n', lineStart)
    const lineEnd = newline === -1 ? markdown.length : newline + 1
    const line = markdown.slice(lineStart, lineEnd)
    const fence = line.match(/^ {0,3}(`{3,}|~{3,})/)

    if (fence) {
      const marker = fence[1] ?? ''
      const rest = line.slice((fence[0] ?? '').length).trim()
      if (!fenceChar) {
        fenceChar = marker[0] ?? ''
        fenceLength = marker.length
        mask.fill(1, lineStart, lineEnd)
      } else if (
        marker[0] === fenceChar &&
        marker.length >= fenceLength &&
        rest === ''
      ) {
        // 关闭围栏：同一字符、不短于开启围栏、且后面只有空白
        mask.fill(1, lineStart, lineEnd)
        fenceChar = ''
        fenceLength = 0
      } else {
        // 代码块内部的另一种围栏 / 更短的同类围栏仍是代码内容
        mask.fill(1, lineStart, lineEnd)
      }
    } else if (fenceChar) {
      mask.fill(1, lineStart, lineEnd)
    }

    if (newline === -1) break
    lineStart = lineEnd
  }

  // 行内代码（`...` / ``...``）：限制在同一行，避免一个孤立反引号吞掉后文
  const inlineCode = /(`+)([^`\n]*?)\1/g
  let span: RegExpExecArray | null
  while ((span = inlineCode.exec(markdown)) !== null) {
    mask.fill(1, span.index, span.index + span[0].length)
  }

  // HTML 注释：里面的 <img> 是注释文字，不是要渲染的图片
  const htmlComment = /<!--[\s\S]*?-->/g
  while ((span = htmlComment.exec(markdown)) !== null) {
    mask.fill(1, span.index, span.index + span[0].length)
  }

  return mask
}

// 提取 Markdown 文档中所有指向本地图片的引用（三种写法按位置合并）
export function extractLocalImageRefs(markdown: string): ImageRef[] {
  const refs: ImageRef[] = []
  const codeMask = buildCodeMask(markdown)
  let match: RegExpExecArray | null

  MARKDOWN_IMAGE_RE.lastIndex = 0
  while ((match = MARKDOWN_IMAGE_RE.exec(markdown)) !== null) {
    const full = match[0]
    const alt = match[1] || ''
    // 尖括号形式（允许空格）优先，其次才是普通路径
    const rawPath = (match[2] ?? match[3] ?? '').trim()
    if (isExternalPath(rawPath)) continue
    const start = match.index ?? 0
    if (codeMask[start]) continue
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
    if (codeMask[start]) continue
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
    if (codeMask[start]) continue
    refs.push({
      full,
      rawPath,
      alt: readHtmlAttr(full, 'alt'),
      title: readHtmlAttr(full, 'title'),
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
  // 标题里的换行会截断 Markdown 语法；两种引号都可能出现在网页 title 里，
  // 选中哪种引号就把同种引号转义，避免提前闭合。
  const clean = title.replace(/[\r\n]+/g, ' ')
  if (clean.includes('"')) {
    return ` '${clean.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
  }
  return ` "${clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

// 外链可能带空格、括号或尖括号：用 Markdown 的尖括号目标形式，
// 否则 `)` 会提前结束图片语法，`<`/`>` 也会被当成 HTML 边界。
function formatImageUrl(url: string): string {
  if (!/[\s()<>]/.test(url)) return url
  return `<${url.replace(/[<>\r\n]/g, (ch) => encodeURIComponent(ch))}>`
}

function renderImageToken(ref: Pick<ImageRef, 'alt' | 'title'>, url: string): string {
  const alt = ref.alt
    .replace(/[\r\n]+/g, ' ')
    .replace(/]/g, '\\]')
    .trim()
  return `![${alt}](${formatImageUrl(url)}${formatTitle(ref.title)})`
}

// 外链 HTML <img> 转标准 Markdown：只处理 http(s) 和协议相对 //；
// data:image / javascript: / file: 等保持原样（渲染侧已关 HTML，会按文本显示）。
// 站内相对路径不在这里转：交给 extractLocalImageRefs + 上传替换流程。
export function convertExternalHtmlImages(markdown: string): string {
  const codeMask = buildCodeMask(markdown)
  const replacements: Array<{ start: number; end: number; text: string }> = []
  let match: RegExpExecArray | null

  HTML_IMG_RE.lastIndex = 0
  while ((match = HTML_IMG_RE.exec(markdown)) !== null) {
    const full = match[0] ?? ''
    const start = match.index ?? 0
    if (codeMask[start]) continue

    const src = readHtmlAttr(full, 'src')
    if (!/^(?:https?:\/\/|\/\/)/i.test(src)) continue

    replacements.push({
      start,
      end: start + full.length,
      text: renderImageToken(
        { alt: readHtmlAttr(full, 'alt'), title: readHtmlAttr(full, 'title') },
        src
      )
    })
  }

  let result = markdown
  // 从后往前替换，避免前面的改动让后面的位置失效
  for (const item of replacements.sort((a, b) => b.start - a.start)) {
    result = result.slice(0, item.start) + item.text + result.slice(item.end)
  }
  return result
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
