import type { APIRoute } from 'astro'
import { getArchive } from '@/api/post'
import { getColumns } from '@/api/column'
import { apiSoft } from '@/api/client'

// 随新文章/新专栏实时更新，无需重新构建
export const prerender = false

const STATIC_PATHS = [
  { path: '/', priority: '1.0', changefreq: 'weekly' },
  { path: '/blog', priority: '0.9', changefreq: 'daily' },
  { path: '/archive', priority: '0.7', changefreq: 'weekly' },
  { path: '/columns', priority: '0.8', changefreq: 'weekly' },
  { path: '/diary', priority: '0.7', changefreq: 'weekly' },
  { path: '/anime', priority: '0.6', changefreq: 'weekly' },
  { path: '/radio', priority: '0.5', changefreq: 'monthly' },
  { path: '/friends', priority: '0.5', changefreq: 'monthly' },
  { path: '/about', priority: '0.5', changefreq: 'monthly' },
]

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function toLastmod(raw?: string | null): string | null {
  if (!raw) return null
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString().slice(0, 10)
}

export const GET: APIRoute = async ({ site }) => {
  const origin = (site ?? new URL('https://blog.yulabu.cn')).origin
  const [archiveRes, columnsRes] = await Promise.all([
    apiSoft(getArchive()),
    apiSoft(getColumns()),
  ])

  const urls: string[] = []
  const pushUrl = (
    path: string,
    opts: { lastmod?: string | null; priority?: string; changefreq?: string } = {}
  ) => {
    const loc = escapeXml(new URL(path, origin).href)
    const parts = [`<loc>${loc}</loc>`]
    if (opts.lastmod) parts.push(`<lastmod>${opts.lastmod}</lastmod>`)
    if (opts.changefreq) parts.push(`<changefreq>${opts.changefreq}</changefreq>`)
    if (opts.priority) parts.push(`<priority>${opts.priority}</priority>`)
    urls.push(`  <url>${parts.join('')}</url>`)
  }

  for (const item of STATIC_PATHS) {
    pushUrl(item.path, { priority: item.priority, changefreq: item.changefreq })
  }

  const seenPosts = new Set<number>()
  for (const year of archiveRes?.archives ?? []) {
    for (const month of year.months ?? []) {
      for (const post of month.posts ?? []) {
        if (!post?.id || seenPosts.has(post.id)) continue
        seenPosts.add(post.id)
        pushUrl(`/post/${post.id}`, {
          lastmod: toLastmod(post.updatedAt || post.createdAt),
          priority: '0.8',
          changefreq: 'monthly',
        })
      }
    }
  }

  for (const col of columnsRes ?? []) {
    if (!col?.id) continue
    pushUrl(`/columns/${col.id}`, {
      lastmod: toLastmod(col.updated_at || col.created_at),
      priority: '0.7',
      changefreq: 'weekly',
    })
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n')

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
    },
  })
}
