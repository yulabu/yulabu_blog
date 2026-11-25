// md-editor-v3 全局配置（后台）：关闭原始 HTML + 关闭 mermaid 渲染。
// 文章正文是管理员可写的 Markdown，这两个开关是 XSS 防线，不要删除。
// 前台在 frontend/home/src/utils/mdEditorSetup.ts 做同样的事（只关 HTML；
// mermaid/katex/echarts 已由 MdPreview 的 no-* props 关闭）。
import { config } from 'md-editor-v3'

config({
  // markdown-it 不再把正文里的 <script> / <img onerror> / <iframe> 当 HTML 解析。
  // 代码块、任务列表、Markdown 图片、表格由插件/渲染器生成，不受影响。
  markdownItConfig: (md) => {
    md.set({ html: false })
  },
  // mermaid 会生成 SVG，是独立于原始 HTML 的另一条渲染面；后台不再渲染。
  // 工具栏里的 mermaid 按钮同时移除（AdminMarkdownField.vue）。
  markdownItPlugins: (plugins) => plugins.filter((plugin) => plugin.type !== 'mermaid'),
})
