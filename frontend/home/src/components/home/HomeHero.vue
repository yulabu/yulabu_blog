<template>
  <div class="home-hero" :class="{ collapsed }">
    <!-- 刊头自带左文案 + 右播放器；高度随 .home-hero 在 100svh / 2/3 视口两态过渡 -->
    <WelcomeBanner variant="home" />
    <div class="scroll-hint" @click="scrollToContent">
      <span>SCROLL TO EXPLORE</span>
      <span class="hint-arrow" aria-hidden="true"></span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useUiStore } from '@/stores/ui'
import WelcomeBanner from '@/components/home/WelcomeBanner.vue'

const uiStore = useUiStore()
const collapsed = ref(false)
let listener: (() => void) | null = null

function handleScroll() {
  if (!collapsed.value && window.scrollY > 20) {
    collapsed.value = true
    uiStore.setHomeHeroCollapsed(true)
    if (listener) {
      window.removeEventListener('scroll', listener)
      listener = null
    }
  }
}

function scrollToContent() {
  window.scrollTo({ top: 100, behavior: 'smooth' })
}

onMounted(() => {
  if (uiStore.homeHeroCollapsed) {
    collapsed.value = true
  } else {
    listener = handleScroll
    window.addEventListener('scroll', handleScroll, { passive: true })
  }
})

onUnmounted(() => {
  if (listener) {
    window.removeEventListener('scroll', listener)
  }
})
</script>

<style scoped>
.home-hero {
  position: relative;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
  transition: height 0.8s cubic-bezier(0.25, 0.8, 0.25, 1);
}

.home-hero.collapsed {
  height: max(calc(100svh / 3 * 2), 360px);
}

.home-hero :deep(.banner) {
  height: 100vh;
  height: 100svh;
  transition: height 0.8s cubic-bezier(0.25, 0.8, 0.25, 1);
}

.home-hero.collapsed :deep(.banner) {
  height: max(calc(100svh / 3 * 2), 360px);
}

/* 首页展开时 Navbar 是隐藏的（见 Navbar.showNavbar），所以不需要 76px 的让位 */
.home-hero :deep(.content) {
  padding-top: 0;
  transition: padding-top 0.8s cubic-bezier(0.25, 0.8, 0.25, 1);
}

.home-hero.collapsed :deep(.content) {
  padding-top: 76px;
}

.home-hero :deep(.bg) {
  transform: scale(1.02);
}

/* 展开态的标题用刊头默认档；折叠后随 banner 一起收小 */
.home-hero :deep(.site-title) {
  font-size: clamp(40px, 4.6vw, 64px);
  transition: font-size 0.8s cubic-bezier(0.25, 0.8, 0.25, 1);
}

.home-hero.collapsed :deep(.site-title) {
  font-size: clamp(32px, 3.4vw, 46px);
}

.home-hero :deep(.subtitle) {
  font-size: clamp(18px, 2.4vw, 34px);
  transition: font-size 0.8s cubic-bezier(0.25, 0.8, 0.25, 1);
}

.home-hero.collapsed :deep(.subtitle) {
  font-size: clamp(16px, 1.8vw, 26px);
}

/* 老访客（折叠态会话）进入首页：首帧直接渲染折叠布局，不播折叠动画。
   Layout 的内联脚本在首帧前按 sessionStorage 给 html 打 data-hero-collapsed，
   水合后 collapsed class 翻转时各项计算值与这里一致 → 无跳变、无内容暴露。
   新访客（无标记）不走这些规则，向下滚动时照旧播折叠动画。
   注意：整个选择器包 :global()——Vue scoped 对「:global + 后代 + :deep」混用
   会错误地丢弃后代部分（实测规则塌缩成只匹配 html），全 :global 最可靠 */
:global(html[data-hero-collapsed] .home-hero),
:global(html[data-hero-collapsed] .home-hero .banner) {
  height: max(calc(100svh / 3 * 2), 360px);
  transition: none;
}

:global(html[data-hero-collapsed] .home-hero .content) {
  padding-top: 76px;
  transition: none;
}

:global(html[data-hero-collapsed] .home-hero .site-title) {
  font-size: clamp(32px, 3.4vw, 46px);
  transition: none;
}

:global(html[data-hero-collapsed] .home-hero .subtitle) {
  font-size: clamp(16px, 1.8vw, 26px);
  transition: none;
}

:global(html[data-hero-collapsed] .home-hero .waves) {
  opacity: 1;
  transition: none;
}

:global(html[data-hero-collapsed] .home-hero .scroll-hint) {
  opacity: 0;
  pointer-events: none;
  transition: none;
}

.home-hero :deep(.waves) {
  opacity: 0;
  transition: opacity 0.5s ease 0.2s;
}

.home-hero.collapsed :deep(.waves) {
  opacity: 1;
}

.home-hero:not(.collapsed) :deep(.bg) {
  background-position: top center;
}

/* 底部提示：左缘对齐刊头文案列（同一个 1320 容器 + page-padding），
   文字 + 小箭头，箭头单独做上下浮动 */
.scroll-hint {
  position: absolute;
  bottom: 34px;
  left: 50%;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 10px;
  width: min(1320px, 100%);
  padding-left: var(--page-padding);
  transform: translateX(-50%);
  color: rgba(255, 255, 255, .62);
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 10px;
  letter-spacing: .28em;
  opacity: 1;
  cursor: pointer;
  transition: opacity .5s ease, color .2s ease;
}

.scroll-hint:hover {
  color: rgba(255, 255, 255, .9);
}

.home-hero.collapsed .scroll-hint {
  opacity: 0;
  pointer-events: none;
}

.hint-arrow {
  width: 8px;
  height: 8px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg);
  animation: bounce 1.6s ease-in-out infinite;
}

@keyframes bounce {
  0%, 100% { transform: rotate(45deg) translate(0, 0); }
  50% { transform: rotate(45deg) translate(3px, 3px); }
}

@media (max-width: 768px) {
  .home-hero {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-hero,
  .home-hero :deep(.banner),
  .home-hero :deep(.content),
  .home-hero :deep(.site-title),
  .home-hero :deep(.subtitle) {
    transition: none;
  }

  .hint-arrow {
    animation: none;
  }
}
</style>
