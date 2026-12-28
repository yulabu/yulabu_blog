// 图片匹配（services 层）：把正文里的本地图片路径按原始文件名与相对路径映射到 image 表记录。
// 只读查询、不改任何记录；归一化、扩展名降级、路径消歧与三态分组规则都集中在这里。
const { Op } = require('sequelize')
const { Image } = require('@models')

const MATCH_ATTRIBUTES = [
  'image_id',
  'storage_path',
  'thumb_path',
  'original_name',
  'original_path',
  'width',
  'height'
]

// 安全 URL 解码：裸 % 或残缺口令不抛错。整体解码失败时，先把不构成 %XX 的 % 转义后重试
function safeDecode(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    try {
      return decodeURIComponent(value.replace(/%(?![0-9A-Fa-f]{2})/g, '%25'))
    } catch {
      return value
    }
  }
}

// 路径归一化：URL 解码 → 反斜杠转正斜杠 → 丢弃空段与 ./ 段（顺带去掉前导 / 与重复 /）
function normalizePath(value) {
  const decoded = safeDecode(String(value ?? ''))
  return decoded
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment && segment !== '.')
    .join('/')
}

function basenameOf(normalizedPath) {
  const slash = normalizedPath.lastIndexOf('/')
  return slash >= 0 ? normalizedPath.slice(slash + 1) : normalizedPath
}

function dirnameOf(normalizedPath) {
  const slash = normalizedPath.lastIndexOf('/')
  return slash >= 0 ? normalizedPath.slice(0, slash) : ''
}

// 去掉最后一个扩展名；无扩展名或只有前导点（.hidden）时保持原样
function stemOf(basename) {
  const dot = basename.lastIndexOf('.')
  return dot > 0 ? basename.slice(0, dot) : basename
}

// 同名多候选的路径消歧：完整相对路径相等 / 互为 / 边界后缀（允许 / 边界）
function boundarySuffix(longer, shorter) {
  if (!longer || !shorter) return false
  return longer === shorter || longer.endsWith('/' + shorter)
}

// 同名多候选的路径消歧：
// - 候选无目录（original_path 空）：只匹配也无目录且完整路径相等的请求，避免 pic.png 吃掉 a/pic.png
// - 候选有目录：请求无目录直接不匹配；请求有目录再按完整路径相等 / 互为 / 边界后缀 / 目录边界一致消歧
function candidatePathMatches(request, candidate) {
  if (!candidate.dir) {
    return !request.dir && request.full === candidate.full
  }
  if (!request.dir) return false
  if (boundarySuffix(request.full, candidate.full) || boundarySuffix(candidate.full, request.full)) {
    return true
  }
  if (request.dir === candidate.dir) return true
  return boundarySuffix(request.dir, candidate.dir) || boundarySuffix(candidate.dir, request.dir)
}

// 候选完整相对路径：original_path ? original_path + '/' + original_name : original_name（同样归一化）
function buildCandidate(row) {
  const rawName = typeof row.original_name === 'string' ? row.original_name.trim() : ''
  if (!rawName) return null
  const rawPath = typeof row.original_path === 'string' ? row.original_path.trim() : ''
  const full = normalizePath(rawPath ? `${rawPath}/${rawName}` : rawName).toLowerCase()
  const base = basenameOf(full)
  if (!base) return null
  return {
    row,
    full,
    base,
    stem: stemOf(base),
    dir: dirnameOf(full)
  }
}

function groupBy(candidates, keyOf) {
  const map = new Map()
  for (const candidate of candidates) {
    const key = keyOf(candidate)
    if (!key) continue
    const list = map.get(key)
    if (list) list.push(candidate)
    else map.set(key, [candidate])
  }
  return map
}

// 匹配入参路径数组，返回 { matched, unmatched, conflicts }（三组元素都带原始输入下标 index）。
// 每个输入逐项独立处理，重复路径也会逐项各出一份结果；不修改任何数据。
async function matchImagesByPaths(paths) {
  const result = { matched: [], unmatched: [], conflicts: [] }
  if (!Array.isArray(paths) || paths.length === 0) return result

  const rows = await Image.findAll({
    where: {
      [Op.and]: [
        { original_name: { [Op.ne]: null } },
        { original_name: { [Op.ne]: '' } }
      ]
    },
    attributes: MATCH_ATTRIBUTES,
    order: [['image_id', 'ASC']]
  })

  const candidates = rows.map(buildCandidate).filter(Boolean)
  candidates.sort((a, b) => Number(a.row.image_id) - Number(b.row.image_id))
  const byFullName = groupBy(candidates, (candidate) => candidate.base)
  const byStem = groupBy(candidates, (candidate) => candidate.stem)

  paths.forEach((rawPath, index) => {
    const normalized = normalizePath(rawPath).toLowerCase()
    const base = basenameOf(normalized)
    const stem = stemOf(base)

    let matchedCandidates = base ? byFullName.get(base) || [] : []
    if (matchedCandidates.length === 0 && stem) {
      matchedCandidates = byStem.get(stem) || []
    }

    if (matchedCandidates.length === 0) {
      result.unmatched.push({ index, path: rawPath })
      return
    }
    if (matchedCandidates.length === 1) {
      result.matched.push({ index, image: matchedCandidates[0].row })
      return
    }

    const request = { full: normalized, dir: dirnameOf(normalized) }
    const narrowed = matchedCandidates.filter((candidate) => candidatePathMatches(request, candidate))
    if (narrowed.length === 1) {
      result.matched.push({ index, image: narrowed[0].row })
      return
    }

    // 消歧后剩 0 或多张都算冲突，候选按 image_id 升序完整列出，绝不自动取第一张
    result.conflicts.push({
      index,
      path: rawPath,
      candidates: matchedCandidates.map((candidate) => candidate.row)
    })
  })

  return result
}

module.exports = { matchImagesByPaths }
