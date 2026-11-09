<template>
  <div class="home-layout" :class="{ 'is-single': !hasAside }">
    <main class="center">
      <TagBox class="mobile-tag-box" :initial-tags="initialTags" @select="onTagSelect" />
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
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { navigate } from 'astro:transitions/client'
import TagBox from '@/components/home/TagBox.vue'
import PostList from '@/components/home/PostList.vue'
import HomeAside from '@/components/home/HomeAside.vue'
import { activeTagId, clearActiveTag } from '@/stores/tagFilter'

// 构建期烘焙数据（index.astro 注入），原样透传给子组件；空值由子组件兜底自行拉取。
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

// 说明：本组件负责「文章列表 + 右栏」。全屏 Hero、常驻个人卡片左栏已上移到
// Astro 层（pages/index.astro + components/astro/PageFrame.astro）——
// 卡片要跨页 persist 就必须由 .astro 渲染，Hero 跟着一起走是为了保持
// 「刊头全宽、下方两列」的原结构不变。

// 水合稳态初值：SSR（静态预渲染）与客户端首帧一致为无搜索态，
// 真实搜索词在 onMounted 从 URL 同步（PostList 头部随后切换到搜索结果态）
const searchQuery = ref('')

onMounted(() => {
  searchQuery.value = new URLSearchParams(window.location.search).get('q') || ''
})

// 标签选中态是跨岛共享的（左栏 TagBox 与中栏 PostList 分属不同岛）
function onTagSelect(id) {
  activeTagId.value = id
}

function onClear() {
  clearActiveTag()
  if (searchQuery.value) {
    navigate('/')
  }
}
</script>

<style scoped>
/* 主内容栅格：文章列表 + 右栏（近影 / 专栏）。
   原来 640 + 280 空列的分配改为 1fr + 220 + 16 —— 列表拿到空列的大部分宽度
   （1440 视口约 712px，改前 640），右栏放近影与专栏。左栏由 PageFrame 提供。 */
.home-layout {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  gap: 16px;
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

.mobile-tag-box {
  display: none;
}

/* 响应式降级
 * @lg 1180px  右栏落到列表下方（HomeAside 同步把近影改成横排）
 * @sm 768px   单列，标签移到内容顶部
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
}

@media (max-width: 768px) {
  .home-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .mobile-tag-box {
    display: block;
    margin-bottom: 16px;
  }
}
</style>
