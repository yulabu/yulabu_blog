<template>
  <div class="home">
    <!-- 标签索引带：横跨内容区顶部（列表 + 右栏之上），生命周期与文章列表同属一个岛，
         选中态直接由本组件的 ref 驱动，不再需要跨岛共享状态 -->
    <TagIndex
      class="home-tags"
      :initial-tags="initialTags"
      :active-tag-id="activeTagId"
      @select="onTagSelect"
    />

    <div class="home-layout" :class="{ 'is-single': !hasAside }">
      <main class="center">
        <PostList
          :category-id="activeTagId"
          :search-query="searchQuery"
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
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { navigate } from 'astro:transitions/client'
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

// 水合稳态初值：SSR（静态预渲染）与客户端首帧一致为无搜索态，
// 真实搜索词在 onMounted 从 URL 同步（PostList 头部随后切换到搜索结果态）
const searchQuery = ref('')

// 标签筛选状态（null = 全部）。索引带与 PostList 同岛，一个 ref 就够
const activeTagId = ref(null)

function syncSearchFromUrl() {
  searchQuery.value = new URLSearchParams(window.location.search).get('q') || ''
}

onMounted(() => {
  syncSearchFromUrl()
  // 同页软导航（Navbar/目录搜索、清空搜索）会改 URL query，保持同步
  document.addEventListener('astro:after-swap', syncSearchFromUrl)
  document.addEventListener('astro:page-load', syncSearchFromUrl)
})

onUnmounted(() => {
  document.removeEventListener('astro:after-swap', syncSearchFromUrl)
  document.removeEventListener('astro:page-load', syncSearchFromUrl)
})

function onTagSelect(id) {
  activeTagId.value = id
}

function onClear() {
  activeTagId.value = null
  if (searchQuery.value) {
    navigate('/blog')
  }
}
</script>

<style scoped>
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

.home-layout::before,
.home-layout::after {
  content: '';
  position: absolute;
  z-index: -1;
  border-radius: 50%;
  pointer-events: none;
  filter: blur(10px);
}

.home-layout::before {
  top: 80px;
  left: -120px;
  width: 300px;
  height: 300px;
  background: radial-gradient(circle, rgba(var(--color-primary-rgb), .12), transparent 70%);
}

.home-layout::after {
  right: -140px;
  bottom: 80px;
  width: 360px;
  height: 360px;
  background: radial-gradient(circle, rgba(var(--color-accent-rgb), .1), transparent 70%);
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
