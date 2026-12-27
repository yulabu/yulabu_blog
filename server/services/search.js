// 文章搜索领域能力：三字段匹配条件、相关度打分、确定性排序与纯文本片段生成。
// 公开搜索、旧文章列表与后台文章列表的搜索都从这里取匹配规则，换全文检索时只改本文件。
const { Op } = require('sequelize');
const { Post, Image } = require('@models');
const { tagInclude } = require('@services/post');

const SNIPPET_MAX_CHARS = 100;
const SNIPPET_LEAD_CHARS = 30;
const ELLIPSIS = '…';

const KEYWORD_WEIGHTS = { title: 3, summary: 2, content: 1 };

// LIKE 模式转义：%、_、\ 按普通字符匹配（MySQL LIKE 默认转义符是反斜杠）
function escapeLikePattern(keyword) {
  return String(keyword).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

// 多关键词 AND：每个关键词都要在标题、摘要、正文之一命中
function buildKeywordCondition(keywords) {
  if (!Array.isArray(keywords) || keywords.length === 0) return {};
  const clauses = keywords.map((keyword) => {
    const pattern = `%${escapeLikePattern(keyword)}%`;
    return {
      [Op.or]: [
        { post_title: { [Op.like]: pattern } },
        { post_summary: { [Op.like]: pattern } },
        { post_content: { [Op.like]: pattern } }
      ]
    };
  });
  return { [Op.and]: clauses };
}

// 剥掉 Markdown 结构与 HTML 标签，得到可安全展示的纯文本
function stripMarkdownAndHtml(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw.replace(/\r\n?/g, '\n');

  // script / style 连内容一并移除，注释也清掉（避免残留可执行片段）
  text = text.replace(/<script\b[^>]*>[\s\S]*?(?:<\/script\s*>|$)/gi, ' ');
  text = text.replace(/<style\b[^>]*>[\s\S]*?(?:<\/style\s*>|$)/gi, ' ');
  text = text.replace(/<!--[\s\S]*?-->/g, ' ');

  // 围栏代码块：去围栏与语言名，保留其中文本；行内代码去反引号
  text = text.replace(/```[^\n]*\n?([\s\S]*?)```/g, '$1');
  text = text.replace(/```[^\n]*/g, ' ');
  text = text.replace(/`([^`\n]*)`/g, '$1');
  text = text.replace(/`/g, '');

  // 图片与链接：只保留可见文字，丢弃 URL
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  text = text.replace(/!\[([^\]]*)\]\[[^\]]*\]/g, '$1');
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');
  text = text.replace(/^[ \t]{0,3}\[[^\]]+\]:[ \t]*\S+.*$/gm, '');

  // 标题、引用、列表、分隔线
  text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]*/gm, '');
  text = text.replace(/^[ \t]{0,3}>[ \t]?/gm, '');
  text = text.replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/gm, '');
  text = text.replace(/^[ \t]{0,3}(?:[-*_][ \t]*){3,}$/gm, '');

  // 强调语法
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '$1');
  text = text.replace(/__([^_\n]+)__/g, '$1');
  text = text.replace(/~~([^~\n]+)~~/g, '$1');
  text = text.replace(/(^|[^\w*])\*([^*\n]+)\*(?=$|[^\w*])/g, '$1$2');
  text = text.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1$2');
  text = text.replace(/\*\*+/g, '');

  // 其余 HTML 标签（含同行的未闭合标签）剥成空格
  text = text.replace(/<\/?[a-zA-Z][^>\n]*(?:>|$)/gm, ' ');

  return text.replace(/\s+/g, ' ').trim();
}

// 与数据库 utf8mb4_unicode_ci 对齐的匹配归一化：NFD 去变音符号 + 小写；中文/英文不受影响
function normalizeForMatch(text) {
  return String(text == null ? '' : text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// 在原文中定位最早出现的关键词（按归一化口径匹配），返回原文下标；找不到返回 -1
function findFirstKeywordIndex(text, keywords) {
  let normalized = '';
  const indexMap = [];
  let offset = 0;
  for (const ch of text) {
    const norm = normalizeForMatch(ch);
    normalized += norm;
    for (let i = 0; i < norm.length; i++) indexMap.push(offset);
    offset += ch.length;
  }

  let best = -1;
  for (const keyword of keywords) {
    if (!keyword) continue;
    const needle = normalizeForMatch(keyword);
    if (!needle) continue;
    const index = normalized.indexOf(needle);
    if (index !== -1 && (best === -1 || index < best)) best = index;
  }
  return best === -1 ? -1 : indexMap[best];
}

function truncatePlainText(text, maxChars = SNIPPET_MAX_CHARS) {
  const chars = Array.from(text);
  if (chars.length <= maxChars) return text;
  return `${chars.slice(0, maxChars).join('')}${ELLIPSIS}`;
}

// 围绕第一个命中关键词截取约 100 字，前后不足时贴边并加省略号；无命中返回空串
function extractAroundKeywords(text, keywords) {
  if (!text || !keywords.length) return '';
  const hitIndex = findFirstKeywordIndex(text, keywords);
  if (hitIndex === -1) return '';

  const chars = Array.from(text);
  const hitCharIndex = Array.from(text.slice(0, hitIndex)).length;
  const total = chars.length;
  let start = Math.max(0, hitCharIndex - SNIPPET_LEAD_CHARS);
  let end = Math.min(total, start + SNIPPET_MAX_CHARS);
  if (end - start < SNIPPET_MAX_CHARS) {
    start = Math.max(0, end - SNIPPET_MAX_CHARS);
  }
  const body = chars.slice(start, end).join('').trim();
  if (!body) return '';
  return `${start > 0 ? ELLIPSIS : ''}${body}${end < total ? ELLIPSIS : ''}`;
}

// 生成约 100 字的纯文本片段：优先正文关键词附近，其次摘要关键词附近，最后摘要/正文开头
function buildSnippet({ content, summary, keywords }) {
  const cleanContent = stripMarkdownAndHtml(content);
  const cleanSummary = stripMarkdownAndHtml(summary);
  const terms = Array.isArray(keywords) ? keywords.filter(Boolean) : [];

  const contentHit = extractAroundKeywords(cleanContent, terms);
  if (contentHit) return contentHit;
  const summaryHit = extractAroundKeywords(cleanSummary, terms);
  if (summaryHit) return summaryHit;

  if (cleanSummary) return truncatePlainText(cleanSummary);
  if (cleanContent) return truncatePlainText(cleanContent);
  return '';
}

// 每个关键词在标题计 3、摘要计 2、正文计 1；同一关键词同一字段只计一次
function scorePost(post, keywords) {
  const fields = [
    { text: normalizeForMatch(post.post_title), weight: KEYWORD_WEIGHTS.title },
    { text: normalizeForMatch(post.post_summary), weight: KEYWORD_WEIGHTS.summary },
    { text: normalizeForMatch(post.post_content), weight: KEYWORD_WEIGHTS.content }
  ];
  let score = 0;
  for (const keyword of keywords) {
    const needle = normalizeForMatch(keyword);
    if (!needle) continue;
    for (const field of fields) {
      if (field.text.includes(needle)) score += field.weight;
    }
  }
  return score;
}

// 分数高的在前；同分按创建时间从新到旧，再按文章 id 从大到小
function compareRankedPosts(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  const timeDiff = new Date(b.post.createdAt).getTime() - new Date(a.post.createdAt).getTime();
  if (timeDiff !== 0) return timeDiff;
  return Number(b.post.post_id) - Number(a.post.post_id);
}

function postIncludes() {
  return [
    tagInclude(),
    { model: Image, as: 'coverImage', attributes: ['thumb_path'] }
  ];
}

// 公开搜索：只查已发布文章，服务层打分后分页，返回原始行 + 片段供 VO 组装
async function searchPublishedPosts({ keywords, page, limit, offset }) {
  const posts = await Post.findAll({
    where: {
      post_status: 'published',
      ...buildKeywordCondition(keywords)
    },
    include: postIncludes()
  });

  const ranked = posts
    .map((post) => ({ post, score: scorePost(post, keywords) }))
    .sort(compareRankedPosts);

  const total = ranked.length;
  const items = ranked.slice(offset, offset + limit).map(({ post }) => ({
    post,
    snippet: buildSnippet({ content: post.post_content, summary: post.post_summary, keywords })
  }));

  return {
    items,
    total,
    page,
    totalPages: Math.ceil(total / limit)
  };
}

module.exports = {
  buildKeywordCondition,
  searchPublishedPosts
};
