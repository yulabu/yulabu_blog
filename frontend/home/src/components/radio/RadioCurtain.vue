<template>
  <div
    v-if="open"
    class="radio-curtain"
    :class="{ 'is-sheening': phase !== 'in', 'is-collapsing': phase === 'out' }"
  >
    <div class="radio-curtain__inner">
      <div
        class="radio-curtain__bg"
        :class="{ 'is-fallback': !cover }"
        :style="bgStyle"
        aria-hidden="true"
      />
      <div class="radio-curtain__veil" aria-hidden="true" />
      <div class="radio-curtain__petals" aria-hidden="true">
        <span
          v-for="(p, i) in petals"
          :key="i"
          class="radio-curtain__petal"
          :style="petalStyle(p)"
        />
      </div>
      <div class="radio-curtain__sheen" aria-hidden="true" />
      <div class="radio-curtain__content">
        <h2 v-if="stationName" class="radio-curtain__name">{{ stationName }}</h2>
        <p class="radio-curtain__status" role="status">
          <span class="radio-curtain__spinner" aria-hidden="true" />
          <span>{{ status }}</span>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
// 电台幕布：纯展示。进入 / 切台 / 深链三种时机与全部计时都在 RadioView，
// 组件只管「长什么样」和两个 CSS 相位（sheen = 收幕前扫光，out = 高度回缩）。
//
// 为什么用 v-if + CSS 动画而不是 <Transition>：幕布是预渲染 HTML 的一部分，
// 首次绘制就要从高度 0 长出来；<Transition> 的 enter 在初始渲染不跑，
// 加 appear 又会在水合后把已经画好的幕布压回 0 再重播（能看见一次抽搐）。
import { computed } from 'vue'
import { petalParams, petalStyle } from '@/utils/petals'

const props = defineProps({
  open: { type: Boolean, default: false },
  /** 'in' | 'sheen'（扫光，收幕前）| 'out'（高度回缩） */
  phase: { type: String, default: 'in' },
  cover: { type: String, default: '' },
  stationName: { type: String, default: '' },
  status: { type: String, default: '正在调频…' }
})

// 一层花瓣：全屏面积比 PostSplash 的卡片大，尺寸/透明度单独定过（手机端 CSS 只留前 6 片）
const petals = petalParams(12, 211, { dur: [7.5, 12], size: [13, 22], o: [0.6, 0.86] })

const bgStyle = computed(() => (props.cover ? { backgroundImage: `url("${props.cover}")` } : {}))
</script>

<style scoped>
.radio-curtain {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 3000;
  width: 100%;
  height: 100svh;
  overflow: hidden;
  background: #05100b;
  /* 从顶部拉下（高度 0 → 满）。幕布是预渲染 HTML，首次绘制就开始长。
     fill 不能写 both：收幕要把动画摘掉再过渡到 0，动画的 fill 会顶住高度、
     让 100svh → 0 的 transition 不成立（实踩：收幕变成瞬收）。 */
  animation: radio-curtain-grow 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}

.radio-curtain__inner {
  position: relative;
  height: 100svh;
  overflow: hidden;
}

/* 台封面铺满，整段可见期缓慢放大 + 变虚 */
.radio-curtain__bg {
  position: absolute;
  inset: -32px;
  background-position: center;
  background-size: cover;
  filter: blur(0) saturate(0.9) brightness(0.72);
  transform: scale(1.02);
  animation: radio-curtain-drift 2.4s cubic-bezier(0, 0, 0.2, 1) forwards;
}

.radio-curtain__bg.is-fallback {
  background:
    radial-gradient(circle at 50% 38%, rgba(169, 221, 151, 0.22), transparent 62%),
    linear-gradient(160deg, #0b2017, #05100b);
}

/* 暗色纱：中心压暗（文字落在封面的亮部也能读），上下再收一层；不做整屏平涂，
   否则台封面本身就没得看了 */
.radio-curtain__veil {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(
      ellipse 64% 58% at 50% 46%,
      rgba(4, 14, 10, 0.52) 0%,
      rgba(4, 14, 10, 0.3) 54%,
      transparent 78%
    ),
    linear-gradient(
      180deg,
      rgba(4, 14, 10, 0.42) 0%,
      rgba(4, 14, 10, 0.6) 46%,
      rgba(4, 14, 10, 0.88) 100%
    );
  opacity: 0.55;
  animation: radio-curtain-veil 0.9s ease-out forwards;
}

.radio-curtain__petals {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

/* 花瓣形状与文章过渡卡片同一套（非对称圆角 + 浅粉→深粉），这里只留一层 */
.radio-curtain__petal {
  position: absolute;
  top: 0;
  left: var(--x);
  width: var(--size);
  height: calc(var(--size) * 1.15);
  border-radius: 62% 38% 58% 42% / 55% 62% 38% 45%;
  background:
    radial-gradient(48% 48% at 28% 24%, rgba(255, 255, 255, 0.3), transparent 64%),
    linear-gradient(150deg, var(--color-sakura-light), var(--color-sakura-deep));
  rotate: var(--tilt);
  opacity: var(--o);
  animation:
    radio-curtain-petal-fall var(--dur) linear var(--delay) infinite,
    radio-curtain-petal-flutter calc(var(--dur) / 3.6) ease-in-out var(--delay) infinite;
}

@keyframes radio-curtain-grow {
  from {
    height: 0;
  }
  to {
    height: 100svh;
  }
}

@keyframes radio-curtain-drift {
  to {
    transform: scale(1.12);
    filter: blur(9px) saturate(0.86) brightness(0.66);
  }
}

@keyframes radio-curtain-drift-mobile {
  to {
    transform: scale(1.06);
    filter: blur(6px) saturate(0.86) brightness(0.66);
  }
}

@keyframes radio-curtain-veil {
  to {
    opacity: 0.9;
  }
}

@keyframes radio-curtain-petal-fall {
  0% {
    translate: 0 -10vh;
    opacity: 0;
  }
  8% {
    opacity: var(--o);
  }
  25% {
    translate: calc(var(--drift) * 0.3) 24vh;
  }
  50% {
    translate: calc(var(--drift) * 0.72) 52vh;
  }
  75% {
    translate: calc(var(--drift) * 0.52) 82vh;
  }
  92% {
    opacity: var(--o);
  }
  100% {
    translate: var(--drift) 110vh;
    opacity: 0;
  }
}

@keyframes radio-curtain-petal-flutter {
  0%,
  100% {
    transform: rotate(-30deg) rotateY(0deg);
  }
  50% {
    transform: rotate(18deg) rotateY(52deg);
  }
}

/* 中心内容：台名 + 一句状态词（不搬参考站的 logo 盘与梗文案） */
.radio-curtain__content {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 0 24px;
  text-align: center;
  color: #eef6ea;
  font-family: var(--font-kai);
}

.radio-curtain__name {
  max-width: 860px;
  margin: 0;
  font-size: clamp(26px, 3.4vw, 42px);
  font-weight: 600;
  line-height: 1.45;
  letter-spacing: 0.04em;
  text-shadow: 0 2px 28px rgba(0, 0, 0, 0.35);
}

.radio-curtain__status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 12px;
  letter-spacing: 0.22em;
  color: rgba(238, 246, 234, 0.62);
}

.radio-curtain__spinner {
  width: 13px;
  height: 13px;
  border: 1.5px solid rgba(238, 246, 234, 0.24);
  border-top-color: rgba(238, 246, 234, 0.9);
  border-radius: 50%;
  animation: radio-curtain-spin 0.7s linear infinite;
}

@keyframes radio-curtain-spin {
  to {
    transform: rotate(360deg);
  }
}

/* 扫光：收幕前扣一次斜向亮带，不循环 */
.radio-curtain__sheen {
  position: absolute;
  inset: 0;
  z-index: 3;
  background: linear-gradient(105deg, transparent 34%, rgba(255, 255, 255, 0.42) 48%, transparent 62%);
  translate: -120% 0;
  opacity: 0;
  pointer-events: none;
}

.radio-curtain.is-sheening .radio-curtain__sheen {
  animation: radio-curtain-sheen 0.9s ease-out 1 both;
}

@keyframes radio-curtain-sheen {
  0% {
    translate: -120% 0;
    opacity: 0;
  }
  22% {
    opacity: 1;
  }
  100% {
    translate: 120% 0;
    opacity: 0;
  }
}

/* 收幕：高度满 → 0，从下往上揭开；内层固定 100svh，内容不会被压扁 */
.radio-curtain.is-collapsing {
  animation: none;
  height: 0;
  transition: height 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}

/* 手机：花瓣少一半、缩放/模糊更轻、字号收一点（更短更轻） */
@media (max-width: 768px) {
  .radio-curtain__petal:nth-child(n + 7) {
    display: none;
  }

  .radio-curtain__bg {
    animation-name: radio-curtain-drift-mobile;
    animation-duration: 1.8s;
  }

  .radio-curtain__name {
    font-size: clamp(24px, 6.4vw, 32px);
  }

  .radio-curtain__content {
    gap: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .radio-curtain {
    animation: none;
  }

  .radio-curtain__bg {
    animation: none;
    filter: blur(6px) saturate(0.86) brightness(0.7);
    transform: scale(1.04);
  }

  .radio-curtain__veil {
    animation: none;
    opacity: 0.86;
  }

  .radio-curtain__petal,
  .radio-curtain__sheen,
  .radio-curtain__spinner {
    display: none;
  }

  .radio-curtain.is-collapsing {
    height: 100svh;
    opacity: 0;
    transition: opacity 0.2s ease;
  }
}
</style>
