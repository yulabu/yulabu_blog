<template>
  <!--
    博客页标签索引带（2026-11 个人卡片退场后接手标签筛选）。

    版式：内容区顶部的一条目录行 —— 上下两根发丝线，左边「索引 Index」，
    右边是一排「标签名 + 篇数」的纯文字按钮，选中的那项在线上压一段 2px 绿线。
    它不是卡片，没有底色、没有圆角、没有阴影，多一行就像目录多一栏。

    长大方式（标签会越来越多）：
      · 折叠态永远一行，只放文章数最多的 8 个；
      · 其余收在右端「N 个标签 ⌄」里，点开才在两条发丝线之内往下长；
      · 选中的标签若不在前 8，折叠态把它钉在第一位，筛选状态不会消失；
      · 排序按篇数降序、同数按 id —— 确定性排序，构建期与客户端算出来一致。

    数据：blog.astro 构建期烘焙（预渲染 HTML 里就有这一条带），挂载后按指纹
    静默对账（指纹 = id:count）；首屏烘焙失败时才回退到客户端取一次。
  -->
  <div v-if="tags.length || error" class="tag-index" role="group" aria-label="按标签筛选文章">
    <div class="tag-index__line">
      <span class="tag-index__label">索引<i>Index</i></span>

      <p v-if="error" class="tag-index__error">
        {{ error }}
        <button type="button" class="tag-index__retry" @click="loadTags">重试</button>
      </p>

      <div v-else class="tag-index__scroll">
        <button
          type="button"
          class="tag-index__tag"
          :class="{ 'is-active': activeTagId === null }"
          :aria-pressed="activeTagId === null"
          @click="emit('select', null)"
        >
          全部
        </button>
        <button
          v-for="tag in visibleTags"
          :key="tag.id"
          type="button"
          class="tag-index__tag"
          :class="{ 'is-active': activeTagId === tag.id }"
          :aria-pressed="activeTagId === tag.id"
          @click="pick(tag.id)"
        >
          {{ tag.name }}<b>{{ tag.count }}</b>
        </button>
      </div>

      <button
        v-if="!error && hiddenTags.length"
        type="button"
        class="tag-index__toggle"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{ expanded ? '收起' : `${tags.length} 个标签` }}
        <span class="tag-index__chev" :class="{ 'is-up': expanded }" aria-hidden="true">
          <AppIcon icon="material-symbols:keyboard-arrow-down" />
        </span>
      </button>
      <span v-else-if="!error" class="tag-index__count">{{ tags.length }} 个标签</span>

      <LayoutSwitch
        :model-value="layoutMode"
        label="文章视图切换"
        class="tag-index__switch"
        @update:model-value="emit('update:layoutMode', $event)"
      />
    </div>

    <div v-if="!error && expanded && hiddenTags.length" class="tag-index__more">
      <button
        v-for="tag in hiddenTags"
        :key="tag.id"
        type="button"
        class="tag-index__tag"
        :class="{ 'is-active': activeTagId === tag.id }"
        :aria-pressed="activeTagId === tag.id"
        @click="pick(tag.id)"
      >
        {{ tag.name }}<b>{{ tag.count }}</b>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import LayoutSwitch from '@/components/ui/LayoutSwitch.vue'
import { getTags } from '@/api/tag'
import { createSilentSync } from '@/utils/liveData'

const props = defineProps({
  // 构建期烘焙的标签：blog.astro 直接注入，页面必定传入（取数失败传空数组）。
  // 不写 default：Astro 对 JS SFC 的函数式 default 会破坏 .vue 的类型生成
  initialTags: { type: Array },
  // 当前筛选的标签 id（null = 全部）。状态由 HomeView 持有：
  // 索引带与文章列表现在同属一个岛，不再需要 stores/tagFilter 的跨岛单例
  activeTagId: { type: Number, default: null },
  // 列表 / 网格视图，由 HomeView 持有并持久化
  layoutMode: { type: String, default: 'list' }
})

const emit = defineEmits(['select', 'update:layoutMode'])

// 折叠态只放前 8 个。2 到 6 字的标签在 1072px 的内容宽里约 90px 一个，
// 8 个 + 「索引」+ 右端开关刚好一行；再长的英文标签允许落到第二行，不裁字
const VISIBLE = 8

// 只展示有文章的标签（count = 0 的是后台残留），构建期与客户端必须同一套归一化，
// 否则指纹永不相等、每次访问无谓重绘
function normalize(list) {
  return (list || []).filter((tag) => tag.count > 0)
}

function fingerprintOf(list) {
  return normalize(list)
    .map((tag) => `${tag.id}:${tag.count}`)
    .join(',')
}

const tags = ref(normalize(props.initialTags || []))
const error = ref('')
const expanded = ref(false)

// 篇数降序；同数按 id 升序。确定性排序：SSR 与客户端不能各排一套
const sortedTags = computed(() =>
  [...tags.value].sort((a, b) => b.count - a.count || a.id - b.id)
)

const visibleTags = computed(() => {
  const list = sortedTags.value.slice(0, VISIBLE)
  if (props.activeTagId === null) return list
  const active = sortedTags.value.find((tag) => tag.id === props.activeTagId)
  if (!active || list.some((tag) => tag.id === active.id)) return list
  // 选中的标签被折叠时钉在第一位，同时挤掉最后一位 —— 行宽不变，状态可见
  return [active, ...list.slice(0, VISIBLE - 1)]
})

const hiddenTags = computed(() => {
  const shown = new Set(visibleTags.value.map((tag) => tag.id))
  return sortedTags.value.filter((tag) => !shown.has(tag.id))
})

const silentSync = createSilentSync({
  baked: fingerprintOf(props.initialTags || []),
  load: () => getTags(),
  key: fingerprintOf,
  apply: (list) => {
    tags.value = normalize(list)
  }
})

// 构建期没拿到标签时补一次；带里只有一行字，不为它做骨架屏（会撑出一次高度跳动）。
// 失败就在原处给「重试」，不弹 toast
async function loadTags() {
  error.value = ''
  try {
    tags.value = normalize(await getTags())
  } catch {
    error.value = '标签加载失败'
  }
}

// 再点一次同一个标签＝取消筛选；「全部」总是直接清空
function pick(id) {
  emit('select', props.activeTagId === id ? null : id)
}

onMounted(() => {
  if (tags.value.length) silentSync()
  else loadTags()
})
</script>

<style scoped>
.tag-index {
  margin-bottom: 12px;
  padding: 8px 14px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
}

.tag-index__line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
}

.tag-index__label {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  margin-right: 6px;
  color: var(--color-heading);
  font-family: var(--font-kai);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.06em;
  white-space: nowrap;
}

.tag-index__label i {
  color: var(--color-muted);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 10.5px;
  font-style: italic;
  font-weight: 600;
  letter-spacing: 0;
}

.tag-index__scroll {
  display: flex;
  flex: 1;
  min-width: 0;
  gap: 1px;
  overflow: hidden;
}

.tag-index__more {
  display: flex;
  flex-wrap: wrap;
  margin-top: 4px;
  padding: 6px 0 2px 88px;
  border-top: 1px solid var(--border-divider);
}

.tag-index__tag {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 30px;
  padding: 0 9px;
  border: 0;
  border-radius: var(--radius-control);
  background: none;
  color: var(--color-text);
  font-family: var(--font-kai);
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.tag-index__more .tag-index__tag {
  height: 28px;
  font-size: 12.5px;
}

.tag-index__tag b {
  color: var(--color-muted);
  font-family: var(--font-ui);
  font-size: 9.5px;
  font-weight: 500;
  transition: color 0.18s ease;
}

.tag-index__tag:hover {
  background: rgba(var(--color-primary-rgb), 0.07);
  color: var(--color-heading);
}

.tag-index__tag.is-active {
  background: rgba(var(--color-primary-rgb), 0.11);
  box-shadow: inset 0 0 0 1px rgba(var(--color-primary-rgb), 0.14);
  color: var(--color-primary-hover);
  font-weight: 700;
}

.tag-index__tag.is-active b {
  color: var(--color-primary);
}

.tag-index__tag:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}

.tag-index__toggle {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 3px;
  height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--color-primary-hover);
  font-family: var(--font-kai);
  font-size: 11.5px;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.tag-index__toggle:hover {
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);
}

.tag-index__toggle:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.tag-index__chev {
  display: inline-flex;
  font-size: 15px;
  transition: transform 0.2s var(--ease-standard);
}

.tag-index__chev.is-up {
  transform: rotate(180deg);
}

.tag-index__count {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  color: var(--color-muted);
  font-family: var(--font-ui);
  font-size: 11px;
  white-space: nowrap;
}

.tag-index__switch {
  margin-left: 4px;
}

.tag-index__error {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--color-muted);
  font-size: 11.5px;
}

.tag-index__retry {
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-primary-hover);
  font-size: 11.5px;
  text-decoration: underline;
  cursor: pointer;
}

@media (max-width: 768px) {
  .tag-index {
    padding: 7px 10px;
  }

  .tag-index__label {
    display: none;
  }

  .tag-index__line {
    gap: 8px;
  }

  .tag-index__scroll {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    mask-image: linear-gradient(90deg, #000 calc(100% - 40px), rgba(0, 0, 0, 0.45) calc(100% - 14px), transparent);
    -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 40px), rgba(0, 0, 0, 0.45) calc(100% - 14px), transparent);
  }

  .tag-index__scroll::-webkit-scrollbar {
    display: none;
  }

  .tag-index__count {
    display: none;
  }

  .tag-index__tag {
    flex: 0 0 auto;
    height: 34px;
    padding: 0 9px;
    font-size: 13px;
  }

  .tag-index__more {
    padding-left: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tag-index__tag,
  .tag-index__tag b,
  .tag-index__toggle,
  .tag-index__chev {
    transition: none;
  }
}
</style>
