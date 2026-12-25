<template>
  <div ref="homeEl" class="home">
    <!-- 标签索引带：横跨内容区顶部（列表 + 右栏之上），生命周期与文章列表同属一个岛，
         选中态与列表/网格视图均由本组件的 ref 驱动 -->
    <TagIndex
      class="home-tags"
      data-stage-role="core"
      :initial-tags="initialTags"
      :active-tag-id="activeTagId"
      :layout-mode="layoutMode"
      @select="onTagSelect"
      @update:layout-mode="setLayoutMode"
    />

    <div class="home-layout" :class="{ 'is-single': !hasAside }">
      <main class="center">
        <PostList
          :category-id="activeTagId"
          :layout-mode="layoutMode"
          :initial-data="initialPosts"
          @clear="onClear"
        />
      </main>

      <!-- 右栏：近影 + 专栏。原来播放器搬去刊头后空出来的位置现在由它接管；
           构建期没拿到任何一边的数据时整列不渲染，列表回到满宽 -->
      <HomeAside
        v-if="hasAside"
        :initial-diaries="initialDiaries"
        :initial-columns="initialColumns"
      />
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import TagIndex from '@/components/home/TagIndex.vue'
import PostList from '@/components/home/PostList.vue'
import HomeAside from '@/components/home/HomeAside.vue'

// 构建期烘焙数据（blog.astro 注入），原样透传给子组件；空值由子组件兜底自行拉取。
// 不写 default：Astro 对 JS SFC 的函数式 default 会破坏 .vue 的类型生成
const props = defineProps({
  initialPosts: { type: Object },
  initialTags: { type: Array },
  initialDiaries: { type: Array },
  initialColumns: { type: Array }
})

// 右栏是否有内容：日记或专栏任一有数据就渲染。两者都空时列表占满主区
const hasAside = computed(
  () => (props.initialDiaries?.length || 0) > 0 || (props.initialColumns?.length || 0) > 0
)

// 说明：本组件负责「索引带 + 文章列表 + 右栏」。页面容器与刊头在
// Astro 层（pages/blog.astro + components/astro/PageFrame.astro）；
// 个人卡片与左栏 2026-11 退场，标签筛选从栏内小卡变成内容顶部的索引带。

const LAYOUT_KEY = 'yulabu_blog_layout'
const homeEl = ref(null)

// 标签筛选状态（null = 全部）。索引带与 PostList 同岛，一个 ref 就够
const activeTagId = ref(null)
// 水合稳态初值：SSR 与客户端首帧一致为 list，挂载后再读 localStorage 偏好
const layoutMode = ref('list')

function setLayoutMode(mode) {
  layoutMode.value = mode
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.blogLayout = mode
  }
  try {
    localStorage.setItem(LAYOUT_KEY, mode)
  } catch {
    /* 忽略无痕模式等存储异常 */
  }
}

function scrollToTopOfList() {
  const el = homeEl.value
  if (!el || typeof window === 'undefined') return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}

function onTagSelect(id) {
  activeTagId.value = id
  scrollToTopOfList()
}

function onClear() {
  activeTagId.value = null
  scrollToTopOfList()
}

onMounted(() => {
  try {
    const saved = localStorage.getItem(LAYOUT_KEY)
    if (saved === 'list' || saved === 'grid') {
      layoutMode.value = saved
      document.documentElement.dataset.blogLayout = saved
    }
  } catch {
    /* 忽略存储异常 */
  }
})
</script>

<style scoped>
.home {
  scroll-margin-top: 84px;
}

/* 主内容栅格：文章列表 + 右栏（近影 / 专栏）。
   去掉左栏后内容框收到 1120（PageFrame 给），列表 1fr + 右栏 220：
   1440 视口下列表约 832（改前 712），右栏不变。 */
.home-layout {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  gap: 20px;
  align-items: start;
}

/* 构建期没有近影/专栏数据时，整列不渲染，列表回到满宽 */
.home-layout.is-single {
  grid-template-columns: minmax(0, 1fr);
}

.center {
  min-width: 0;
  position: relative;
  z-index: 1;
}

/* 响应式降级
 * @lg 1180px  右栏落到列表下方（HomeAside 同步把近影改成横排）
 */
@media (max-width: 1180px) {
  .home-layout {
    grid-template-columns: minmax(0, 1fr);
    /* 右栏落到下方后列表会突然拿到整行宽度；收在 760px 居中，
       避免 1024 级平板上的文章卡被拉成一条长横条 */
    justify-items: center;
  }

  .center,
  .home-aside {
    width: 100%;
    max-width: 760px;
  }

  /* 索引带跟着列表收，否则它的左右边线会比文章卡宽出一截 */
  .home-tags {
    width: 100%;
    max-width: 760px;
    margin-right: auto;
    margin-left: auto;
  }
}
</style>
