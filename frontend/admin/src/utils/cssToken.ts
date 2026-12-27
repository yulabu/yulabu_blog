// 读取运行时解析后的设计令牌值：ECharts 画布不解析 CSS 变量，需在浏览器里取具体色值。
// 只在图表组件挂载后调用；非浏览器环境返回空字符串。
export function readCssToken(name: string): string {
  if (typeof document === 'undefined') return ''
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}
