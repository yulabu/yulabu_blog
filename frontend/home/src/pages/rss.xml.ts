import type { APIRoute } from 'astro'
import { getPosts } from '@/api/post'
import { apiSoft } from '@/api/client'

// 随新文章实时更新，无需重新构建
export const prerender = false

const SITE_TITLE = '鱼辣不的博客'
const SITE_DESC = '纳西妲世界第一可爱'
const FEED_LIMIT = 20

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function toRfc822(raw?: string | null): string | null {
  if (!raw) return null
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return null
  return date.toUTCString()
}

export const GET: APIRoute = async ({ site }) => {
  const origin = (site ?? new URL('https://blog.yulabu.cn')).origin
  const feedUrl = new URL('/rss.xml', origin).href
  const res = await apiSoft(getPosts(1, FEED_LIMIT))
  const posts = res?.posts ?? []

  const lastBuildDate =
    toRfc822(posts[0]?.updatedAt || posts[0]?.createdAt) || new Date().toUTCString()

  const items = posts.map((post) => {
    const link = new URL(`/post/${post.id}`, origin).href
    const pubDate = toRfc822(post.createdAt)
    const parts = [
      `      <title>${escapeXml(post.title)}</title>`,
      `      <link>${escapeXml(link)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
      `      <description>${escapeXml(post.summary || post.title)}</description>`,
    ]
    if (pubDate) parts.push(`      <pubDate>${pubDate}</pubDate>`)
    const tagNames = (post.tags?.length ? post.tags : post.category ? [post.category] : [])
      .map((tag) => tag.name)
      .filter(Boolean)
    for (const name of tagNames) parts.push(`      <category>${escapeXml(name)}</category>`)
    return `    <item>\n${parts.join('\n')}\n    </item>`
  })

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(SITE_TITLE)}</title>`,
    `    <link>${escapeXml(origin)}/</link>`,
    `    <description>${escapeXml(SITE_DESC)}</description>`,
    '    <language>zh-CN</language>',
    `    <lastBuildDate>${lastBuildDate}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n')

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
    },
  })
}
