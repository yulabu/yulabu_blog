<template>
  <!--
    日记照片墙：展签 + 有机手账拼贴行。
    按真实宽高比把照片分组排成宽窄不一、高低错落的拼贴行（utils/diary 的 packDiaryRows，
    确定性纯函数，SSR 与客户端首帧一致，零 CLS、零裁切）。
    职责只有「墙与展签」；一件陈列的视觉/点击测量在 DiaryPrint。
  -->
  <section class="diary-gallery" :aria-label="`记忆画廊，共 ${total} 篇`">
    <header class="diary-gallery__label">
      <span class="diary-gallery__kicker">MEMORY WALL</span>
      <span class="diary-gallery__rule" aria-hidden="true"></span>
      <span class="diary-gallery__count">共 {{ total }} 篇</span>
    </header>

    <div class="diary-gallery__wall">
      <div
        v-for="(row, rIdx) in rows"
        :key="`row-${rIdx}-${row[0].diary.id}`"
        class="diary-gallery__row"
        :class="{ 'is-single': row.length === 1 }"
      >
        <div
          v-for="item in row"
          :key="item.diary.id"
          class="diary-gallery__item"
          :class="{
            'is-active': item.index === activeIndex,
            'is-wide': item.isWide
          }"
          :style="{
            '--weight': item.weight,
            '--offset-y': `${diaryCardOffset(item.diary.id)}px`
          }"
          data-reveal
        >
          <DiaryPrint
            :diary="item.diary"
            :index="item.index"
            :prefer-original="item.isWide"
            @open="onOpen(item.index, $event)"
          />
        </div>
      </div>
    </div>

    <slot />
  </section>
</template>

<script setup>
import { computed } from 'vue'
import DiaryPrint from '@/components/diary/DiaryPrint.vue'
import { diaryCardOffset, packDiaryRows } from '@/utils/diary'

const props = defineProps({
  diaries: { type: Array, default: () => [] },
  total: { type: Number, default: 0 },
  /** 正在读的那张：本子打开时把墙上的原件藏起来，避免与飞行冲印重影 */
  activeIndex: { type: Number, default: -1 }
})

const emit = defineEmits(['open'])

const rows = computed(() => packDiaryRows(props.diaries))

function onOpen(index, payload) {
  emit('open', { ...payload, index })
}
</script>

<style scoped>
.diary-gallery {
  position: relative;
  isolation: isolate;
  width: 100%;
}

/* 墙面：两束极淡的顶光 + 一层几乎看不见的纤维纹理；不使用图片 */
.diary-gallery::before {
  content: '';
  position: absolute;
  inset: -14px -20px 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(58% 38% at 24% 0%, var(--gallery-wall-light) 0%, transparent 72%),
    radial-gradient(46% 30% at 82% 4%, var(--gallery-wall-light-2) 0%, transparent 74%),
    repeating-linear-gradient(0deg, var(--gallery-wall-fiber) 0 1px, transparent 1px 3px),
    repeating-linear-gradient(90deg, var(--gallery-wall-fiber) 0 1px, transparent 1px 4px);
}

.diary-gallery__label {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 22px;
  padding: 9px 14px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-card);
  background: var(--glass-bg);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  backdrop-filter: blur(var(--glass-blur)) saturate(1.06);
  font-family: var(--font-ui);
}

.diary-gallery__kicker {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.22em;
  color: var(--color-heading);
  white-space: nowrap;
}

.diary-gallery__rule {
  flex: 1;
  height: 1px;
  background: var(--border-divider);
  opacity: 0.8;
}

.diary-gallery__count {
  font-size: 11.5px;
  letter-spacing: 0.06em;
  color: var(--color-muted);
  white-space: nowrap;
}

/* 拼贴墙：行内按真实宽高比分配宽度，整体视觉轻重错落且完全不裁切 */
.diary-gallery__wall {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 34px;
  padding: 16px 4px 12px;
}

.diary-gallery__row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 28px;
}

.diary-gallery__item {
  position: relative;
  flex: var(--weight, 1) 1 0;
  min-width: 0;
  max-width: 390px;
  margin-top: var(--offset-y, 0px);
  transition: opacity 0.2s ease;
}

/* 横图允许更舒展地铺开，避免被压成窄条 */
.diary-gallery__item.is-wide {
  max-width: 580px;
}

/* 末行只有 1 张时适度居中，不拉成整屏宽条 */
.diary-gallery__row.is-single .diary-gallery__item {
  flex: 0 1 360px;
}

.diary-gallery__row.is-single .diary-gallery__item.is-wide {
  flex: 0 1 560px;
}

/* 悬停某张卡时提一层，倾角扶正不压在邻卡下面 */
.diary-gallery__item:hover,
.diary-gallery__item:focus-within {
  z-index: 4;
}

/* 本子打开时藏起被点的那一张；关闭后淡回来 */
.diary-gallery__item.is-active {
  opacity: 0;
}

/* 窄屏（<= 768px）：退回柔和的 2 列自适应拼贴，去掉垂直负偏移保证好滑不遮挡 */
@media (max-width: 768px) {
  .diary-gallery__wall {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px 14px;
    padding: 10px 0 8px;
  }

  .diary-gallery__row {
    display: contents;
  }

  .diary-gallery__item,
  .diary-gallery__item.is-wide,
  .diary-gallery__row.is-single .diary-gallery__item,
  .diary-gallery__row.is-single .diary-gallery__item.is-wide {
    max-width: none;
    margin-top: 0;
  }

  /* 宽横图在手机端自然跨满 2 列，完整舒展展示 */
  .diary-gallery__item.is-wide {
    grid-column: 1 / -1;
  }
}

@media (max-width: 480px) {
  .diary-gallery__wall {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }
}
</style>
