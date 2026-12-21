<template>
  <!--
    博客页右栏：近影 + 专栏。
    原来播放器搬去刊头后，这里空出一列；现在用它承载「生活切片」与「专栏入口」，
    不再把博客页做成纯文章列表。

    视觉：近影沿用日记页的奶油相纸 / 胶带 / 批注语汇（只取缩略图与标题，
    点击统一去 /diary，不在这里开日记本）；专栏沿用 CD 封面的方形封面。
    数据：blog.astro 构建期烘焙，组件挂载后按指纹静默对账（发新日记/专栏无需重建）。
  -->
  <aside class="home-aside" aria-label="近影与专栏">
    <template v-if="diaryItems.length">
      <div class="home-aside__head">
        <b>近影</b>
        <span>Recent frames</span>
        <button
          type="button"
          class="home-aside__refresh"
          :disabled="refreshing"
          :aria-label="refreshing ? '正在换一批近影' : '换一批近影'"
          title="换一批"
          @click="refreshDiaries"
        >
          <span
            class="home-aside__refresh-icon"
            :class="{ 'is-spinning': refreshing }"
            aria-hidden="true"
          >
            <AppIcon icon="material-symbols:refresh" />
          </span>
        </button>
      </div>
      <div class="home-aside__frames">
        <a
          v-for="(item, index) in diaryItems"
          :key="item.diary.id"
          class="home-aside__frame"
          :class="`home-aside__frame--${index}`"
          :style="{ '--tilt': `${item.tilt}deg` }"
          href="/diary"
          :aria-label="`在记忆画廊查看：${item.title}`"
        >
          <span
            v-if="item.tape"
            class="home-aside__tape"
            :class="[
              `home-aside__tape--${item.quarter}`,
              item.tape.side === 'left' ? 'is-left' : 'is-right'
            ]"
            :style="{ '--tape-angle': `${item.tape.angle}deg` }"
            aria-hidden="true"
          ></span>
          <img
            v-if="item.cover"
            :src="item.cover"
            :alt="item.title"
            loading="lazy"
            decoding="async"
          />
          <p class="home-aside__cap">{{ item.caption }}</p>
        </a>
      </div>
    </template>

    <template v-if="columnItems.length">
      <div class="home-aside__head" :class="{ 'is-spaced': diaryItems.length }">
        <b>专栏</b>
        <span>Collections</span>
        <a href="/columns">全部 →</a>
      </div>
      <div class="home-aside__cols">
        <a
          v-for="column in columnItems"
          :key="column.id"
          class="home-aside__col"
          :href="`/columns/${column.id}`"
        >
          <img
            v-if="column.cover"
            :src="column.cover"
            :alt="`${column.name}专栏封面`"
            loading="lazy"
            decoding="async"
          />
          <span v-else class="home-aside__col-fallback" aria-hidden="true">
            {{ column.name.slice(0, 1) }}
          </span>
          <b>{{ column.name }}</b>
          <small>{{ column.post_count }} 篇</small>
        </a>
      </div>
    </template>

    <p v-if="diaryItems.length || columnItems.length" class="home-aside__colophon">
      Yulabu Journal · 2026
    </p>
  </aside>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { getPublicDiaries } from '@/api/diary'
import { getColumns } from '@/api/column'
import { createSilentSync, fingerprint } from '@/utils/liveData'
import {
  diaryCardTilt,
  diaryCover,
  diaryQuarter,
  diaryTape,
  diaryTitle
} from '@/utils/diary'

const props = defineProps({
  // 构建期烘焙；页面必定传入数组（失败时为空数组）。不写 default：
  // Astro 对 JS SFC 的函数式 default 会破坏 .vue 的类型生成
  initialDiaries: { type: Array },
  initialColumns: { type: Array }
})

const diaries = ref((props.initialDiaries || []).slice(0, 3))
const columns = ref((props.initialColumns || []).slice(0, 2))
const refreshing = ref(false)

// 首屏固定最新三则；点过刷新后切到 random，静默对账不得再把结果盖回最新
let diaryMode = 'latest'
// 第一次刷新才把整座画廊收进池子（pageSize 上限 50），之后只在本地洗牌
let diaryPool = null

// 近影批注只取第一句：日记正文首行可能很长，右栏只有 220px，
// 全句会被省略号切在句子中间。标题仍用完整首行（图片 alt / 无障碍标签）。
function captionOf(diary) {
  const title = diaryTitle(diary)
  return (title.split(/[，。！？!?；;]/)[0] || title).trim()
}

// 派生值全部是 id 的纯函数（倾斜/胶带/季度），SSR 与客户端一致
const diaryItems = computed(() =>
  diaries.value.slice(0, 3).map((diary) => ({
    diary,
    cover: diaryCover(diary),
    title: diaryTitle(diary),
    caption: captionOf(diary),
    tilt: diaryCardTilt(diary.id),
    tape: diaryTape(diary.id),
    quarter: diaryQuarter(diary.created_at)
  }))
)

const columnItems = computed(() => columns.value.slice(0, 2))

function diaryFingerprint(list) {
  return fingerprint((list || []).map((d) => `${d.id}:${d.updated_at}`).join(','))
}

function columnFingerprint(list) {
  return fingerprint(
    (list || []).map((c) => `${c.id}:${c.post_count}:${c.updated_at ?? ''}`).join(',')
  )
}

// 水合后静默对账：指纹一致不动 DOM；新增/编辑日记、专栏篇数变化才替换
const diarySync = createSilentSync({
  baked: diaryFingerprint(diaries.value),
  load: async () => (await getPublicDiaries(1, 3)).diaries,
  key: diaryFingerprint,
  apply: (list) => {
    if (diaryMode !== 'latest') return
    diaries.value = (list || []).slice(0, 3)
  }
})

const columnSync = createSilentSync({
  baked: columnFingerprint(columns.value),
  load: () => getColumns(),
  key: columnFingerprint,
  apply: (list) => {
    columns.value = (list || []).slice(0, 2)
  }
})

function shuffle(list) {
  const out = list.slice()
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  return out
}

// 池子只收有封面的日记：近影本来就是看图的，纸笺（无图日记）不进随机。
// 50 是接口 pageSize 上限；画廊是个人规模，串行把剩余页拉完即可。
async function loadDiaryPool() {
  if (diaryPool) return diaryPool

  const first = await getPublicDiaries(1, 50)
  const all = [...first.diaries]
  for (let page = 2; page <= first.totalPages; page += 1) {
    const next = await getPublicDiaries(page, 50)
    all.push(...next.diaries)
  }

  const seen = new Set()
  diaryPool = all.filter((diary) => {
    if (seen.has(diary.id)) return false
    seen.add(diary.id)
    return Boolean(diaryCover(diary))
  })
  return diaryPool
}

// 优先给没出现过的；池子不够 3 张再拿当前三张补位。池子只有当前三张时，
// 至少用洗牌换掉顺序（三张卡的宽度档位会跟着变）。
function pickDiaries(source, current) {
  const currentIds = new Set(current.map((diary) => diary.id))
  const fresh = source.filter((diary) => !currentIds.has(diary.id))
  if (fresh.length >= 3) return shuffle(fresh).slice(0, 3)
  const rest = source.filter((diary) => currentIds.has(diary.id))
  return [...shuffle(fresh), ...shuffle(rest)].slice(0, 3)
}

async function refreshDiaries() {
  if (refreshing.value) return
  refreshing.value = true
  try {
    const source = await loadDiaryPool()
    const picked = pickDiaries(source, diaries.value)
    if (!picked.length) return
    // 池子就绪后再切 random：取数失败时仍允许静默对账修正最新三则
    diaryMode = 'random'
    diaries.value = picked
  } catch {
    // 取数失败保留当前三张，下次点击再试
  } finally {
    refreshing.value = false
  }
}

onMounted(() => {
  // 构建期没拿到数据时保持空态（首页对应列也不渲染），不在首屏补请求
  if (diaries.value.length) diarySync()
  if (columns.value.length) columnSync()
})
</script>

<style scoped>
.home-aside {
  /* 与 PageFrame 左栏同一套吸顶做法：top 96px 让开固定 Navbar，
     align-self: start 让 grid 项保持自身高度、在整行里滚动跟随。
     PageFrame 的 overflow-x: clip 不创建滚动容器，sticky 仍然有效。 */
  position: sticky;
  top: 96px;
  align-self: start;
  min-width: 0;
  width: 100%;
  font-family: var(--font-ui);
}

/* ---------- 节标题 ---------- */
.home-aside__head {
  display: flex;
  align-items: baseline;
  gap: 7px;
  padding: 22px 0 10px;
}

.home-aside__head.is-spaced {
  padding-top: 20px;
}

.home-aside__head b {
  font-family: var(--font-kai);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--color-heading);
}

.home-aside__head span {
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 12px;
  font-style: italic;
  font-weight: 600;
  color: var(--color-text);
}

.home-aside__head a {
  margin-left: auto;
  color: var(--color-primary-hover);
  font-size: 10px;
  text-decoration: none;
  white-space: nowrap;
}

.home-aside__head a:hover {
  text-decoration: underline;
}

.home-aside__refresh {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  margin-left: auto;
  padding: 5px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: var(--color-primary-hover);
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.home-aside__refresh:hover:not(:disabled) {
  background: rgba(var(--color-primary-rgb), 0.1);
  color: var(--color-primary);
}

.home-aside__refresh:disabled {
  cursor: default;
  opacity: 0.6;
}

.home-aside__refresh:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.home-aside__refresh-icon {
  display: inline-flex;
  font-size: 17px;
  line-height: 1;
  transform-origin: center;
}

.home-aside__refresh-icon.is-spinning {
  animation: home-aside-spin 0.8s linear infinite;
}

@keyframes home-aside-spin {
  to { transform: rotate(360deg); }
}

/* ---------- 近影：相纸 + 胶带 + 批注 ---------- */
.home-aside__frames {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 8px;
}

.home-aside__frame {
  position: relative;
  display: block;
  width: 100%;
  padding: 6px 6px 0;
  background: var(--gallery-print);
  box-shadow: var(--gallery-print-shadow);
  color: var(--paper-ink);
  text-decoration: none;
  transform: rotate(var(--tilt, 0deg));
  transition: transform 0.3s var(--ease-standard), box-shadow 0.3s ease;
}

.home-aside__frame--1 {
  width: 88%;
  margin-left: auto;
}

.home-aside__frame--2 {
  width: 96%;
  margin-left: 8px;
}

.home-aside__frame:hover,
.home-aside__frame:focus-visible {
  transform: translateY(-3px) rotate(0deg);
  box-shadow: var(--gallery-print-shadow-hover);
}

.home-aside__frame:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}

.home-aside__frame img {
  display: block;
  width: 100%;
  height: 116px;
  object-fit: cover;
}

.home-aside__cap {
  overflow: hidden;
  margin: 0;
  padding: 7px 2px 8px;
  color: var(--paper-ink);
  font-family: var(--font-kai);
  font-size: 12px;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-aside__tape {
  position: absolute;
  top: -8px;
  z-index: 2;
  width: 54px;
  height: 17px;
  opacity: 0.86;
  pointer-events: none;
  transform: rotate(var(--tape-angle, 0deg));
  clip-path: polygon(2% 0, 100% 4%, 97% 100%, 0 95%);
  box-shadow: inset 0 1px 0 var(--border-light);
}

.home-aside__tape.is-left {
  left: 13%;
}

.home-aside__tape.is-right {
  right: 11%;
}

.home-aside__tape--0 { background: var(--gallery-tape-1); }
.home-aside__tape--1 { background: var(--gallery-tape-2); }
.home-aside__tape--2 { background: var(--gallery-tape-3); }
.home-aside__tape--3 { background: var(--gallery-tape-4); }

/* ---------- 专栏：两枚方形封面 ---------- */
.home-aside__cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.home-aside__col {
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.home-aside__col img,
.home-aside__col-fallback {
  display: block;
  width: 100%;
  aspect-ratio: 1 / 1;
  object-fit: cover;
  border: 1px solid rgba(255, 255, 255, 0.55);
  box-shadow: 0 10px 20px -14px rgba(45, 90, 65, 0.55);
  transition: transform 0.25s var(--ease-standard);
}

.home-aside__col:hover img {
  transform: translateY(-2px);
}

.home-aside__col-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(var(--color-primary-rgb), 0.12);
  color: var(--color-primary);
  font-family: var(--font-kai);
  font-size: 28px;
  font-weight: 700;
}

.home-aside__col b {
  display: block;
  overflow: hidden;
  margin-top: 6px;
  color: var(--color-heading);
  font-family: var(--font-kai);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-aside__col small {
  display: block;
  margin-top: 1px;
  color: var(--color-text);
  font-size: 9px;
}

.home-aside__colophon {
  margin: 18px 0 0;
  padding-top: 10px;
  border-top: 1px solid var(--border-divider);
  color: var(--color-text);
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 10.5px;
  font-style: italic;
  letter-spacing: 0.04em;
}

/* ---------- 窄桌面 / 平板：右栏落到列表下方，近影变横排 ---------- */
@media (max-width: 1180px) {
  .home-aside {
    /* 窄屏右栏已落到列表下方，不再吸顶 */
    position: static;
    margin-top: 6px;
    padding-top: 2px;
    border-top: 1px solid var(--border-divider);
  }

  .home-aside__head {
    padding-top: 16px;
  }

  .home-aside__frames {
    flex-direction: row;
    gap: 14px;
    overflow: hidden;
  }

  .home-aside__frame,
  .home-aside__frame--1,
  .home-aside__frame--2 {
    width: 31%;
    margin: 0;
  }

  .home-aside__frame img {
    height: 120px;
  }

  .home-aside__cols {
    display: flex;
    gap: 12px;
  }

  .home-aside__col {
    width: 120px;
  }
}

@media (max-width: 768px) {
  .home-aside__frames {
    overflow-x: auto;
    scrollbar-width: none;
  }

  .home-aside__frames::-webkit-scrollbar {
    display: none;
  }

  .home-aside__frame,
  .home-aside__frame--1,
  .home-aside__frame--2 {
    flex: 0 0 148px;
    width: 148px;
  }

  .home-aside__frame img {
    height: 92px;
  }

  .home-aside__col {
    width: 104px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-aside__frame,
  .home-aside__col img {
    transition: none;
  }

  .home-aside__refresh-icon.is-spinning {
    animation: none;
  }

  .home-aside__frame:hover,
  .home-aside__frame:focus-visible {
    transform: rotate(var(--tilt, 0deg));
  }

  .home-aside__col:hover img {
    transform: none;
  }
}
</style>
