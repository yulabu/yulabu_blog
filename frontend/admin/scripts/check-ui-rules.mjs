// 后台 UI 规则检查（零依赖、不连库、不占端口）：拦住写死颜色、组件内字体、外链资源、运行时图标依赖与缺失的本地图标。
// 存量违规按「文件 → 规则 → 数量」记入 scripts/ui-rules-baseline.json，只许减少不许增加；
// --update-baseline 只用于收紧/减少既有基线（任何计数增加都会被拒绝），基线文件缺失时才允许首次生成。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = path.join(root, 'src')
const indexPath = path.join(root, 'index.html')
const baselinePath = path.join(root, 'scripts/ui-rules-baseline.json')

// 唯一允许写颜色字面量与 font-family 的文件（设计令牌 + 全局基础样式）
const TOKEN_FILE = 'src/main.css'
const SOURCE_EXTS = new Set(['.vue', '.ts', '.js', '.css'])

const RULE_INFO = {
  'hardcoded-color': {
    label: '写死颜色',
    fix: '改用 src/main.css 的颜色令牌（var(--color-*)、var(--bg-*) 或 rgba(var(--color-*-rgb), alpha)）；图表等无法令牌化的语义色同样不得新增，基线只减不增',
  },
  'font-family': {
    label: '组件内字面量字体声明',
    fix: '删除字面量字体栈与 font 简写声明，全局字体由 src/main.css 的 --font-sans 提供；等宽文本只能用 font-family: var(--font-mono)（仅接受 var(--font-*) 令牌）',
  },
  'external-resource': {
    label: '外链字体/脚本/样式资源',
    fix: '移除外部资源 URL，改用本地资源或设计令牌；后台源码与 index.html 不允许外链资源',
  },
  'iconify-runtime': {
    label: '运行时图标依赖/请求',
    fix: "改用本地组件 @/components/common/AppIcon.vue；新增图标更新 scripts/build-icons.mjs 清单后运行 npm run icons，禁止 @iconify/vue（含 package.json 依赖）与 iconify.design",
  },
  'icon-missing': {
    label: '本地图标子集中缺少源码引用的图标',
    fix: '在 scripts/build-icons.mjs 的 ICONS 清单登记该图标名后运行 npm run icons，或修正源码里的图标名',
  },
}

// CSS 具名颜色（不含 transparent / currentColor 这类语义值）
const NAMED_COLORS = new Set((
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood ' +
  'cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray ' +
  'darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen ' +
  'darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue ' +
  'firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew ' +
  'hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan ' +
  'lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray ' +
  'lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid ' +
  'mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream ' +
  'mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen ' +
  'paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown ' +
  'royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow ' +
  'springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
).split(/\s+/))

// 允许颜色值的 CSS 属性（含 shorthand 与自定义属性）
function isColorProp(prop) {
  const p = prop.toLowerCase()
  if (p.startsWith('--')) return /(?:color|bg|background|border|shadow|fill|stroke)/.test(p)
  return (
    p === 'color' ||
    p === 'fill' ||
    p === 'stroke' ||
    p === 'caret-color' ||
    p === 'accent-color' ||
    p === 'scrollbar-color' ||
    p === 'box-shadow' ||
    p === 'text-shadow' ||
    p.startsWith('border') ||
    p.startsWith('background') ||
    p.startsWith('outline') ||
    p.startsWith('text-decoration') ||
    p.startsWith('column-rule') ||
    p.startsWith('-webkit-text-stroke') ||
    p.startsWith('-webkit-text-fill')
  )
}

function walk(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (entry.isFile() && SOURCE_EXTS.has(path.extname(entry.name))) out.push(full)
  }
  return out
}

function lineStarts(text) {
  const starts = [0]
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\n') starts.push(i + 1)
  }
  return starts
}

function lineOf(starts, index) {
  let lo = 0
  let hi = starts.length - 1
  let ans = 0
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (starts[mid] <= index) {
      ans = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return ans + 1
}

// 以下三个剥离函数都保持字符串长度与换行位置不变，匹配下标可直接换算原文件行号
function stripCssComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
}

function stripHtmlComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
}

function stripJsComments(src) {
  let out = ''
  let i = 0
  let state = 'code'
  let quote = ''
  while (i < src.length) {
    const ch = src[i]
    const next = src[i + 1]
    if (state === 'line') {
      if (ch === '\n') {
        state = 'code'
        out += ch
      } else {
        out += ' '
      }
      i += 1
      continue
    }
    if (state === 'block') {
      if (ch === '*' && next === '/') {
        state = 'code'
        out += '  '
        i += 2
        continue
      }
      out += ch === '\n' ? '\n' : ' '
      i += 1
      continue
    }
    if (state === 'string') {
      out += ch
      if (ch === '\\' && i + 1 < src.length) {
        out += src[i + 1]
        i += 2
        continue
      }
      if (ch === quote) state = 'code'
      i += 1
      continue
    }
    if (ch === '/' && next === '/') {
      state = 'line'
      out += '  '
      i += 2
      continue
    }
    if (ch === '/' && next === '*') {
      state = 'block'
      out += '  '
      i += 2
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      state = 'string'
      quote = ch
      out += ch
      i += 1
      continue
    }
    out += ch
    i += 1
  }
  return out
}

function prepare(rel, raw) {
  const isVue = rel.endsWith('.vue')
  const isCss = rel.endsWith('.css')
  const isHtml = rel.endsWith('.html')
  const isJs = rel.endsWith('.ts') || rel.endsWith('.js')
  let clean = raw
  if (isCss) {
    clean = stripCssComments(raw)
  } else if (isVue) {
    clean = raw.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, open, css, close) => `${open}${stripCssComments(css)}${close}`)
    clean = clean.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, open, js, close) => `${open}${stripJsComments(js)}${close}`)
    clean = stripHtmlComments(clean)
  } else if (isHtml) {
    clean = stripHtmlComments(raw)
  } else if (isJs) {
    clean = stripJsComments(raw)
  }
  return { clean }
}

// 收集样式块（带原文件起始偏移，剥离注释后长度不变）
function collectStyleBlocks(rel, clean) {
  if (rel.endsWith('.css')) return [{ text: clean, start: 0 }]
  if (!rel.endsWith('.vue') && !rel.endsWith('.html')) return []
  const blocks = []
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi
  for (const m of clean.matchAll(re)) {
    const contentStart = m.index + m[0].indexOf('>') + 1
    blocks.push({ text: stripCssComments(m[1]), start: contentStart })
  }
  return blocks
}

function scrubCssValue(value) {
  return value
    .replace(/url\([^)]*\)/gi, ' ')
    .replace(/["'][^"']*["']/g, ' ')
    .replace(/--[\w-]+/g, ' ')
}

function snippetAt(text, index) {
  const lineEnd = text.indexOf('\n', index)
  const end = lineEnd === -1 ? text.length : lineEnd
  return text.slice(index, Math.min(end, index + 120)).trim()
}

function loadIconCollections() {
  const iconsPath = path.join(root, 'src/assets/icons.json')
  try {
    return JSON.parse(fs.readFileSync(iconsPath, 'utf8'))
  } catch (err) {
    console.error(`[check-ui] 本地图标子集读取失败（src/assets/icons.json）：${err.message}`)
    process.exit(2)
  }
}

// 与 AppIcon.vue 的解析规则一致：沿别名链向上找最多 8 层，必须落到有 body 的图标
function resolveLocalIcon(collections, prefix, name) {
  const collection = collections[prefix]
  if (!collection) return false
  let key = name
  for (let depth = 0; depth < 8; depth += 1) {
    const icon = collection.icons && collection.icons[key]
    if (icon && icon.body) return true
    const parent = collection.aliases && collection.aliases[key] && collection.aliases[key].parent
    if (!parent) return false
    key = parent
  }
  return false
}

function scan() {
  const entries = walk(srcDir).map((p) => path.relative(root, p).split(path.sep).join('/'))
  entries.push('index.html')
  entries.sort()
  const iconCollections = loadIconCollections()

  const buckets = new Map()

  for (const rel of entries) {
    const full = path.join(root, rel)
    if (!fs.existsSync(full)) continue
    const raw = fs.readFileSync(full, 'utf8')
    const { clean } = prepare(rel, raw)
    const starts = lineStarts(raw)

    const add = (rule, index, sampleText) => {
      const key = `${rel}\u0000${rule}`
      if (!buckets.has(key)) buckets.set(key, { file: rel, rule, occurrences: [] })
      buckets.get(key).occurrences.push({
        line: lineOf(starts, index),
        snippet: (sampleText ?? snippetAt(clean, index)).slice(0, 120),
      })
    }

    if (rel !== TOKEN_FILE) {
      // 1) 十六进制与 rgb/rgba/hsl/hsla 字面量（rgba(var(--x), a) 属于令牌派生，不算写死）
      for (const m of clean.matchAll(/(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g)) {
        add('hardcoded-color', m.index)
      }
      for (const m of clean.matchAll(/\b(?:rgba?|hsla?)\s*\(/gi)) {
        const after = clean.slice(m.index + m[0].length)
        if (/^\s*(?:var|calc|from\s+var)\s*\(/i.test(after)) continue
        add('hardcoded-color', m.index)
      }

      // 2) CSS 声明里的具名颜色（style 块 + 内联 style 属性）
      const styleBlocks = collectStyleBlocks(rel, clean)
      for (const block of styleBlocks) {
        for (const m of block.text.matchAll(/([-\w]+)\s*:\s*([^;{}]+)/g)) {
          const [, prop, value] = m
          if (prop.toLowerCase() === 'font') {
            add('font-family', block.start + m.index)
          }
          if (!isColorProp(prop)) continue
          const scrubbed = scrubCssValue(value)
          for (const w of scrubbed.matchAll(/[a-zA-Z]+/g)) {
            if (NAMED_COLORS.has(w[0].toLowerCase())) {
              add('hardcoded-color', block.start + m.index, snippetAt(clean, block.start + m.index))
            }
          }
        }
      }
      for (const m of clean.matchAll(/(?<![:\w-])style\s*=\s*"([^"]*)"/gi)) {
        const value = stripCssComments(m[1])
        const valueStart = m.index + m[0].indexOf('"') + 1
        for (const d of value.matchAll(/([-\w]+)\s*:\s*([^;{}]+)/g)) {
          const [, prop, val] = d
          if (prop.toLowerCase() === 'font') {
            add('font-family', valueStart + d.index)
          }
          if (!isColorProp(prop)) continue
          const scrubbed = scrubCssValue(val)
          for (const w of scrubbed.matchAll(/[a-zA-Z]+/g)) {
            if (NAMED_COLORS.has(w[0].toLowerCase())) {
              add('hardcoded-color', valueStart + d.index, snippetAt(clean, m.index))
            }
          }
        }
      }
      for (const m of clean.matchAll(/(?<![:\w-])style\s*=\s*'([^']*)'/gi)) {
        const value = stripCssComments(m[1])
        const valueStart = m.index + m[0].indexOf("'") + 1
        for (const d of value.matchAll(/([-\w]+)\s*:\s*([^;{}]+)/g)) {
          const [, prop, val] = d
          if (prop.toLowerCase() === 'font') {
            add('font-family', valueStart + d.index)
          }
          if (!isColorProp(prop)) continue
          const scrubbed = scrubCssValue(val)
          for (const w of scrubbed.matchAll(/[a-zA-Z]+/g)) {
            if (NAMED_COLORS.has(w[0].toLowerCase())) {
              add('hardcoded-color', valueStart + d.index, snippetAt(clean, m.index))
            }
          }
        }
      }

      // 3) JS / 模板表达式里的颜色配置值（如 { color: 'white' } / border: '1px solid white'）
      const jsColorRe = /\b(?:color|[a-zA-Z]+Color|background|border|fill|stroke|shadow)\s*:\s*(['"])([^'"]*)\1/g
      for (const m of clean.matchAll(jsColorRe)) {
        const scrubbed = scrubCssValue(m[2])
        for (const w of scrubbed.matchAll(/[a-zA-Z]+/g)) {
          if (NAMED_COLORS.has(w[0].toLowerCase())) {
            add('hardcoded-color', m.index, snippetAt(clean, m.index))
          }
        }
      }

      // 4) 组件内 font-family：只允许 var(--font-*) 令牌（main.css 本身在文件白名单内）
      for (const m of clean.matchAll(/font-family\s*:\s*([^;{}]*)/gi)) {
        const value = m[1]
          .replace(/["']?\s*$/, '')
          .replace(/\s*!important\s*$/i, '')
          .trim()
        if (/^var\(\s*--font-[\w-]+\s*\)$/i.test(value)) continue
        add('font-family', m.index)
      }
    }

    // 5) 外链字体/脚本/样式资源：CSS url() / @import / HTML link·script / 动态 src·href 赋值
    for (const m of clean.matchAll(/\burl\(\s*['"]?\s*(?:https?:)?\/\//gi)) {
      add('external-resource', m.index)
    }
    for (const m of clean.matchAll(/@import\s+['"]\s*(?:https?:)?\/\//gi)) {
      add('external-resource', m.index)
    }
    for (const m of clean.matchAll(/<(?:link|script)\b[^>]*>/gi)) {
      const tag = m[0]
      const externalAttr = tag.match(/\b(?:href|src)\s*=\s*(['"])\s*(?:https?:)?\/\//i)
      if (externalAttr) add('external-resource', m.index + (externalAttr.index ?? 0))
    }
    for (const m of clean.matchAll(/\.(?:src|href)\s*=\s*(['"])\s*(?:https?:)?\/\//gi)) {
      add('external-resource', m.index)
    }

    // 6) 运行时图标请求与 @iconify/vue 依赖
    for (const m of clean.matchAll(/@iconify\/vue/g)) {
      add('iconify-runtime', m.index)
    }
    for (const m of clean.matchAll(/iconify\.design/gi)) {
      add('iconify-runtime', m.index)
    }

    // 7) 字面量图标名必须能在本地图标子集中解析到（src/assets/icons.json 本身不参与扫描）
    if (rel !== 'src/assets/icons.json') {
      for (const m of clean.matchAll(/\bmaterial-symbols:([a-z0-9][a-z0-9-]*)\b/g)) {
        if (!resolveLocalIcon(iconCollections, 'material-symbols', m[1])) {
          add('icon-missing', m.index)
        }
      }
    }
  }

  // 8) package.json 的 dependencies / devDependencies 不允许再包含 @iconify/vue
  const pkgPath = path.join(root, 'package.json')
  if (fs.existsSync(pkgPath)) {
    const raw = fs.readFileSync(pkgPath, 'utf8')
    let pkg = null
    try {
      pkg = JSON.parse(raw)
    } catch {
      pkg = null
    }
    const deps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) }
    if ('@iconify/vue' in deps) {
      const marker = raw.includes('"@iconify/vue"') ? '"@iconify/vue"' : "'@iconify/vue'"
      const index = Math.max(0, raw.indexOf(marker))
      const key = 'package.json\u0000iconify-runtime'
      if (!buckets.has(key)) buckets.set(key, { file: 'package.json', rule: 'iconify-runtime', occurrences: [] })
      buckets.get(key).occurrences.push({
        line: lineOf(lineStarts(raw), index),
        snippet: snippetAt(raw, index),
      })
    }
  }

  // 汇总成「文件 → 规则 → 数量」并保留明细
  const current = {}
  const details = {}
  for (const bucket of buckets.values()) {
    const count = bucket.occurrences.length
    if (!current[bucket.file]) current[bucket.file] = {}
    current[bucket.file][bucket.rule] = count
    details[`${bucket.file}\u0000${bucket.rule}`] = bucket.occurrences
  }
  // 稳定排序
  const sorted = {}
  for (const file of Object.keys(current).sort()) {
    const rules = {}
    for (const rule of Object.keys(current[file]).sort()) {
      if (current[file][rule] > 0) rules[rule] = current[file][rule]
    }
    if (Object.keys(rules).length) sorted[file] = rules
  }
  return { current: sorted, details }
}

function loadBaseline() {
  if (!fs.existsSync(baselinePath)) return {}
  const parsed = JSON.parse(fs.readFileSync(baselinePath, 'utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('基线文件格式不对：应为「文件 → 规则 → 数量」的 JSON 对象')
  }
  return parsed
}

function writeBaseline(current) {
  fs.mkdirSync(path.dirname(baselinePath), { recursive: true })
  fs.writeFileSync(baselinePath, JSON.stringify(current, null, 2) + '\n')
}

function summarize(current) {
  let files = 0
  let total = 0
  for (const rules of Object.values(current)) {
    files += 1
    for (const count of Object.values(rules)) total += count
  }
  return { files, total }
}

// 找出当前计数超过基线的项（基线里没有的文件/规则按 0 计）
function collectIncreases(baseline, current, details) {
  const increases = []
  for (const [file, rules] of Object.entries(current)) {
    for (const [rule, count] of Object.entries(rules)) {
      const allowed = typeof baseline[file]?.[rule] === 'number' ? baseline[file][rule] : 0
      if (count > allowed) {
        increases.push({
          file,
          rule,
          count,
          allowed,
          occurrences: details[`${file}\u0000${rule}`] || [],
        })
      }
    }
  }
  return increases
}

function printViolations(items, heading) {
  console.error(`\n✗ ${heading}（${items.length} 项）\n`)
  for (const item of items) {
    const info = RULE_INFO[item.rule] || { label: item.rule, fix: '按后台视觉规则修改' }
    console.error(`  ${item.file} · ${info.label}（${item.rule}）：当前 ${item.count} 处，基线 ${item.allowed} 处，新增 ${item.count - item.allowed} 处`)
    for (const occ of item.occurrences.slice(0, 8)) {
      console.error(`    第 ${occ.line} 行：${occ.snippet}`)
    }
    if (item.occurrences.length > 8) {
      console.error(`    …… 其余 ${item.occurrences.length - 8} 处略`)
    }
    console.error(`    修复：${info.fix}`)
    console.error('')
  }
}

function main() {
  const args = process.argv.slice(2)
  const unknown = args.filter((a) => a !== '--update-baseline')
  if (unknown.length) {
    console.error(`[check-ui] 未知参数：${unknown.join(' ')}`)
    console.error('用法：node scripts/check-ui-rules.mjs [--update-baseline]')
    process.exit(2)
  }
  const updateBaseline = args.includes('--update-baseline')

  const { current, details } = scan()

  if (updateBaseline) {
    const baselineExists = fs.existsSync(baselinePath)
    if (baselineExists) {
      let existing
      try {
        existing = loadBaseline()
      } catch (err) {
        console.error(`[check-ui] 基线文件读取失败：${err.message}`)
        process.exit(1)
      }
      // 基线只允许收紧/减少：任何文件或规则计数增加都拒绝写入
      const increases = collectIncreases(existing, current, details)
      if (increases.length) {
        printViolations(increases, '拒绝更新基线：基线只允许收紧/减少，不能写入新增违规')
        console.error('请先修掉上面的新增违规，再运行 npm run check:ui -- --update-baseline 收紧基线。')
        process.exit(1)
      }
    }
    writeBaseline(current)
    const { files, total } = summarize(current)
    console.log(`[check-ui] ${baselineExists ? '已更新基线' : '已生成基线'} ${path.relative(root, baselinePath)}：${files} 个文件，${total} 处存量违规`)
    process.exit(0)
  }

  let baseline
  try {
    baseline = loadBaseline()
  } catch (err) {
    console.error(`[check-ui] 基线文件读取失败：${err.message}`)
    process.exit(1)
  }

  const exceeded = collectIncreases(baseline, current, details)
  let baselineTotal = 0
  for (const rules of Object.values(baseline)) {
    for (const count of Object.values(rules)) {
      if (typeof count === 'number') baselineTotal += count
    }
  }

  if (exceeded.length) {
    printViolations(exceeded, 'UI 规则检查未通过：超出基线（新增违规）')
    console.error('基线只许减少不许增加；修掉上面的新增违规后重跑 npm run check:ui。')
    console.error('--update-baseline 只允许在修掉违规后收紧基线，不会把新增违规写入基线。')
    process.exit(1)
  }

  const { files, total } = summarize(current)
  let reduced = 0
  for (const [file, rules] of Object.entries(baseline)) {
    for (const [rule, count] of Object.entries(rules)) {
      const now = current[file]?.[rule] ?? 0
      if (typeof count === 'number' && now < count) reduced += count - now
    }
  }
  console.log(`✓ UI 规则检查通过：${files} 个文件共 ${total} 处存量违规均在基线内（基线 ${baselineTotal} 处）`)
  if (reduced > 0) {
    console.log(`  有 ${reduced} 处已低于基线，可运行 npm run check:ui -- --update-baseline 收紧基线`)
  }
}

main()
