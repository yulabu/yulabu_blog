/**
 * 全站导航树 —— **唯一出处**。
 *
 * 桌面导航、移动/刊头全屏目录、分组下拉都从这棵树渲染；新增/移动一个入口
 * 只改这里（+ 对应页面），不要再去 Navbar.vue 里加硬编码链接。
 *
 * 结构约定：
 *   · 叶子（NavItem）= 一个真实页面；
 *   · 分组（NavGroup）= 一个可展开入口：**trigger 只负责展开，不跳转**，真正的
 *     页面都在 `items` 里；`match` 是当前态判定用的路径前缀（详情页如 /post/*
 *     必须显式列进来，不要靠 startsWith 猜）；
 *   · `status: 'soon'` 的条目在面板/目录里渲染成不可点的「准备中」，
 *     适合先把入口占住、页面稍后补。
 *
 * 视觉约定（2026-11）：面板/目录的行只有 **图标 + 文字**，不再带描述/meta；
 * 需要额外信息时用页面自己表达，导航层保持干净。
 *
 * 当前分组：
 *   博客（独立叶子，/blog = 原首页内容；首页 / 为独立整屏封面，不走站内导航树）
 *   日常（eco）：记忆画廊 /diary、游戏记录 /games、看片记录 /anime、音乐电台 /radio
 *   文章（article）：归档 /archive、专栏 /columns
 *   关于（person）：关于我 /about、友链 /friends
 *
 * 明确不做：group 的「全部」入口 / `/daily` 汇总页 / 分组落地页 ——
 * 分组 trigger 点击只展开，不能跳转；只有叶子（含分组里的孩子）是链接。
 */

export type NavStatus = 'live' | 'soon'

export interface NavItem {
  key: string
  label: string
  href: string
  icon?: string
  status?: NavStatus
}

export interface NavGroup {
  key: string
  label: string
  en: string
  icon?: string
  match: readonly string[]
  items: readonly NavItem[]
}

export type NavNode = NavItem | NavGroup

export function isNavGroup(node: NavNode): node is NavGroup {
  return 'items' in node
}

/** 单个路径命中：完全相等，或落在它的子路径下（/columns 命中 /columns/1） */
export function isHrefActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** 节点当前态：叶子看自身；分组只看 match（分组没有自己的落地页） */
export function isNavNodeActive(node: NavNode, pathname: string): boolean {
  if (!isNavGroup(node)) return isHrefActive(node.href, pathname)
  return node.match.some((prefix) => isHrefActive(prefix, pathname))
}

export const NAV: readonly NavNode[] = [
  {
    key: 'blog',
    label: '博客',
    href: '/blog',
    icon: 'material-symbols:home-outline',
  },
  {
    key: 'daily',
    label: '日常',
    en: 'Daily',
    icon: 'material-symbols:eco',
    match: ['/diary', '/games', '/anime', '/radio'],
    items: [
      {
        key: 'diary',
        label: '记忆画廊',
        href: '/diary',
        icon: 'material-symbols:photo-library-outline',
      },
      {
        key: 'games',
        label: '游戏记录',
        href: '/games',
        icon: 'material-symbols:sports-esports',
      },
      {
        key: 'anime',
        label: '看片记录',
        href: '/anime',
        icon: 'material-symbols:tv',
      },
      {
        key: 'radio',
        label: '音乐电台',
        href: '/radio',
        icon: 'material-symbols:radio',
      },
    ],
  },
  {
    key: 'writing',
    label: '文章',
    en: 'Writing',
    icon: 'material-symbols:article-outline',
    match: ['/archive', '/columns', '/post'],
    items: [
      {
        key: 'archive',
        label: '归档',
        href: '/archive',
        icon: 'material-symbols:archive-outline',
      },
      {
        key: 'columns',
        label: '专栏',
        href: '/columns',
        icon: 'material-symbols:album',
      },
    ],
  },
  {
    key: 'about',
    label: '关于',
    en: 'About',
    icon: 'material-symbols:person-outline',
    match: ['/about', '/friends'],
    items: [
      {
        key: 'about',
        label: '关于我',
        href: '/about',
        icon: 'material-symbols:person-outline',
      },
      {
        key: 'friends',
        label: '友链',
        href: '/friends',
        icon: 'material-symbols:group-outline',
      },
    ],
  },
]
