<template>
  <main ref="pageEl" class="login-page" :class="{ 'is-leaving': leaving }">
    <!-- 外层承接平滑鼠标视差，内层做慢速 Ken Burns 呼吸放大，避免位移与缩放互相覆盖 -->
    <div ref="parallaxEl" class="login-backdrop-wrap" aria-hidden="true">
      <img
        class="login-backdrop"
        :src="loginBg"
        alt=""
        width="1242"
        height="777"
        decoding="async"
        fetchpriority="high"
      />
    </div>
    <div class="login-scrim" aria-hidden="true"></div>
    <!-- 林间阳光光尘：轻量 Canvas 2D（约 26 颗微粒），色调直接读自 main.css 令牌 -->
    <canvas ref="motesCanvas" class="login-motes" aria-hidden="true"></canvas>

    <!-- 幕墙边缘 2 颗极克制的浮空玻璃方片，致敬原版小巧思且远离人物面部 -->
    <div class="login-prism login-prism--top" aria-hidden="true"></div>
    <div class="login-prism login-prism--bottom" aria-hidden="true"></div>

    <!-- 右侧通顶半透深苔绿毛玻璃幕墙（移动端转为底部圆角上拉玻璃幕） -->
    <section class="login-curtain" aria-labelledby="login-title">
      <div class="login-curtain-glow" aria-hidden="true"></div>

      <div class="login-panel">
        <h1 id="login-title" class="login-title">Login</h1>

        <form class="login-form" novalidate @submit.prevent="handleLogin">
          <div class="login-field login-stagger" style="--delay: 280ms">
            <input
              id="login-username"
              ref="usernameInput"
              v-model.trim="adminName"
              class="login-input"
              type="text"
              name="username"
              placeholder=" "
              autocomplete="username"
              autocapitalize="off"
              spellcheck="false"
              required
              :disabled="submitting"
              :aria-describedby="loginError ? 'login-error' : undefined"
              @input="loginError = ''"
            />
            <label class="login-label" for="login-username">Username</label>
          </div>

          <div class="login-field login-stagger" style="--delay: 350ms">
            <div class="login-password">
              <input
                id="login-password"
                ref="passwordInput"
                v-model="adminPassword"
                class="login-input login-input--password"
                :type="showPassword ? 'text' : 'password'"
                name="password"
                placeholder=" "
                autocomplete="current-password"
                required
                :disabled="submitting"
                :aria-describedby="loginError ? 'login-error' : undefined"
                @input="loginError = ''"
              />
              <label class="login-label" for="login-password">Password</label>
              <button
                class="login-password-toggle"
                type="button"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                :title="showPassword ? 'Hide password' : 'Show password'"
                :disabled="submitting"
                @click="showPassword = !showPassword"
              >
                <AppIcon
                  :icon="showPassword ? 'material-symbols:visibility-off' : 'material-symbols:visibility'"
                />
              </button>
            </div>
          </div>

          <div class="login-submit-wrap login-stagger" style="--delay: 420ms">
            <AdminButton class="login-submit" variant="primary" type="submit" :loading="submitting">
              <span class="login-submit__label">{{ submitting ? 'Signing in' : 'Login' }}</span>
              <svg
                v-if="!submitting"
                class="login-submit__arrow"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M3 8h10M9 4l4 4-4 4"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </AdminButton>
          </div>

          <p
            v-if="loginError"
            id="login-error"
            :key="errorKey"
            class="login-error"
            role="alert"
          >
            {{ loginError }}
          </p>
        </form>
      </div>
    </section>

    <!-- 登录成功转场：右侧幕墙向右向左刷开铺满全屏（手机端自下向上），居中展示轻加载动画 -->
    <div v-if="leaving" class="login-sweep" role="status" aria-live="polite" aria-label="Entering admin">
      <div class="login-sweep-glow" aria-hidden="true"></div>
      <div class="login-loader">
        <span class="login-loader__ring" aria-hidden="true"></span>
        <span class="login-loader__text">Entering…</span>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
// 后台登录页（方向 1 动态版）：全幅纳西妲林荫插画 + 慢呼吸与平滑鼠标视差 + 林间光尘微粒
// + 流动光影深苔绿毛玻璃幕墙 + 错峰入场编排 + 浮动标签与扫光按钮（零外部依赖，全走 GPU 合成）。
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AdminButton from '@/components/admin/AdminButton.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import { useAuthStore } from '@/stores/auth'
import loginBg from '@/assets/img/login_bg.webp'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const pageEl = ref<HTMLElement | null>(null)
const parallaxEl = ref<HTMLElement | null>(null)
const motesCanvas = ref<HTMLCanvasElement | null>(null)

const adminName = ref('')
const adminPassword = ref('')
const loginError = ref('')
const errorKey = ref(0)
const submitting = ref(false)
const leaving = ref(false)
const showPassword = ref(false)
const usernameInput = ref<HTMLInputElement | null>(null)
const passwordInput = ref<HTMLInputElement | null>(null)

// 只接受站内后台路径，避免把 redirect 参数当成任意跳转目标
function resolveRedirect(): string {
  const raw = Array.isArray(route.query.redirect) ? route.query.redirect[0] : route.query.redirect
  if (
    typeof raw === 'string' &&
    (raw === '/admin' || raw.startsWith('/admin/') || raw.startsWith('/admin?'))
  ) {
    return raw
  }
  return '/admin/dashboard'
}

function showError(message: string) {
  loginError.value = message
  errorKey.value += 1
}

async function handleLogin() {
  if (submitting.value) return
  loginError.value = ''

  if (!adminName.value || !adminPassword.value) {
    showError('Please enter username and password')
    await nextTick()
    if (!adminName.value) {
      usernameInput.value?.focus()
    } else {
      passwordInput.value?.focus()
    }
    return
  }

  submitting.value = true
  try {
    await authStore.login({
      admin_name: adminName.value,
      admin_password: adminPassword.value
    })
    if (reducedMotion) {
      await router.replace(resolveRedirect())
      return
    }
    // 先把右侧幕墙向左刷满全屏并停顿一拍展示加载环，再等后台异步路由就绪后切入
    leaving.value = true
    await new Promise((resolve) => window.setTimeout(resolve, 900))
    await router.replace(resolveRedirect())
  } catch (error) {
    leaving.value = false
    submitting.value = false
    showError(
      error instanceof Error && error.message ? error.message : 'Login failed, please try again'
    )
  }
}

// ---- 环境动态：平滑鼠标视差 + 林间阳光光尘（尊重 reduced-motion，失活时自动暂停） ----
interface Mote {
  x: number
  y: number
  r: number
  vx: number
  vy: number
  phase: number
  sway: number
  baseAlpha: number
  pulseSpeed: number
  color: string
}

let rafId = 0
let targetX = 0
let targetY = 0
let currentX = 0
let currentY = 0
let width = 0
let height = 0
let motes: Mote[] = []
let moteColors: string[] = []
let enableParallax = false
let reducedMotion = false
let cleanupFns: Array<() => void> = []

function createMote(initial = false): Mote {
  const color = moteColors[Math.floor(Math.random() * moteColors.length)] || 'currentColor'
  return {
    x: Math.random() * width,
    y: initial ? Math.random() * height : height + Math.random() * 40,
    r: Math.random() * 2.8 + 1.2,
    vx: (Math.random() - 0.35) * 0.16,
    vy: -(Math.random() * 0.24 + 0.1),
    phase: Math.random() * Math.PI * 2,
    sway: Math.random() * 0.35 + 0.1,
    baseAlpha: Math.random() * 0.42 + 0.18,
    pulseSpeed: Math.random() * 0.018 + 0.008,
    color
  }
}

function resizeCanvas() {
  const canvas = motesCanvas.value
  if (!canvas) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  width = window.innerWidth
  height = window.innerHeight
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const ctx = canvas.getContext('2d')
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (!motes.length && moteColors.length) {
    const count = width <= 768 ? 16 : 26
    motes = Array.from({ length: count }, () => createMote(true))
  }
}

function renderFrame() {
  if (document.hidden) {
    rafId = 0
    return
  }

  // 1) 阻尼鼠标视差：背景轻轻反向移动，和右侧玻璃幕墙形成景深
  if (enableParallax && parallaxEl.value) {
    currentX += (targetX - currentX) * 0.055
    currentY += (targetY - currentY) * 0.055
    parallaxEl.value.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0)`
  }

  // 2) 阳光光尘微粒：径向渐变光晕 + 轻盈斜飘与呼吸明暗
  const canvas = motesCanvas.value
  const ctx = canvas?.getContext('2d')
  if (canvas && ctx) {
    ctx.clearRect(0, 0, width, height)
    for (let i = 0; i < motes.length; i += 1) {
      const m = motes[i]
      if (!m) continue
      m.phase += m.pulseSpeed
      m.x += m.vx + Math.sin(m.phase) * m.sway * 0.25
      m.y += m.vy
      if (m.y < -24 || m.x < -30 || m.x > width + 30) {
        motes[i] = createMote(false)
        continue
      }
      const alpha = m.baseAlpha * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(m.phase * 1.4)))
      const halo = m.r * 3.8
      const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, halo)
      grad.addColorStop(0, m.color)
      grad.addColorStop(1, 'transparent')
      ctx.globalAlpha = alpha
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(m.x, m.y, halo, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  rafId = requestAnimationFrame(renderFrame)
}

function startLoop() {
  if (reducedMotion || rafId) return
  rafId = requestAnimationFrame(renderFrame)
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}

onMounted(() => {
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reducedMotion) return

  const styles = pageEl.value ? getComputedStyle(pageEl.value) : null
  moteColors = [
    styles?.getPropertyValue('--login-mote-gold').trim(),
    styles?.getPropertyValue('--login-mote-mint').trim(),
    styles?.getPropertyValue('--login-mote-ivory').trim()
  ].filter((c): c is string => Boolean(c))

  enableParallax = window.matchMedia('(pointer: fine)').matches
  resizeCanvas()

  const onResize = () => resizeCanvas()
  window.addEventListener('resize', onResize, { passive: true })
  cleanupFns.push(() => window.removeEventListener('resize', onResize))

  if (enableParallax) {
    const onMouseMove = (event: MouseEvent) => {
      const nx = event.clientX / Math.max(window.innerWidth, 1) - 0.5
      const ny = event.clientY / Math.max(window.innerHeight, 1) - 0.5
      targetX = -nx * 24
      targetY = -ny * 16
    }
    const onMouseLeave = () => {
      targetX = 0
      targetY = 0
    }
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    document.addEventListener('mouseleave', onMouseLeave, { passive: true })
    cleanupFns.push(() => {
      window.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseleave', onMouseLeave)
    })
  }

  const onVisibility = () => {
    if (document.hidden) stopLoop()
    else startLoop()
  }
  document.addEventListener('visibilitychange', onVisibility)
  cleanupFns.push(() => document.removeEventListener('visibilitychange', onVisibility))

  startLoop()
})

onBeforeUnmount(() => {
  stopLoop()
  for (const fn of cleanupFns) fn()
  cleanupFns = []
})
</script>

<style scoped>
.login-page {
  /* 局部覆盖 AdminButton 配色，仅作用于登录页，不影响后台其余页面 */
  --color-primary: var(--login-submit-bg);
  --color-primary-hover: var(--login-submit-hover-bg);
  --color-on-primary: var(--login-submit-text);
  --login-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --login-curtain-width: clamp(380px, 39vw, 540px);

  position: relative;
  display: flex;
  justify-content: flex-end;
  min-height: 100vh;
  min-height: 100dvh;
  overflow: hidden;
  background: var(--login-backdrop-fallback);
}

/* 外层留出微弱余量，避免视差偏移或呼吸放大露出黑边 */
.login-backdrop-wrap {
  position: fixed;
  inset: -24px;
  z-index: 0;
  pointer-events: none;
  user-select: none;
  will-change: transform;
}

.login-backdrop {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  /* 人物面部位于原图偏左 28% 处，缩放时优先锚住左侧保证构图不被右侧幕墙挡住 */
  object-position: 22% center;
  transform-origin: 28% 46%;
  animation:
    login-backdrop-settle 1.1s var(--login-ease) both,
    login-ken-burns 26s ease-in-out 0.6s infinite alternate;
  will-change: transform;
}

.login-scrim {
  position: fixed;
  inset: 0;
  z-index: 1;
  background: var(--login-scrim);
  pointer-events: none;
}

.login-motes {
  position: fixed;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}

/* 幕墙边界上的 2 颗极克制浮空玻璃方片：延续原版小巧思，且绝不干扰左侧人物 */
.login-prism {
  position: fixed;
  z-index: 4;
  border-radius: 10px;
  background: var(--login-prism-bg);
  border-top: 1px solid var(--login-prism-border-light);
  border-left: 1px solid var(--login-prism-border-light);
  border-right: 1px solid var(--login-prism-border-soft);
  border-bottom: 1px solid var(--login-prism-border-soft);
  box-shadow: var(--login-prism-shadow);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  pointer-events: none;
  animation: login-prism-float 9s ease-in-out infinite;
}

.login-prism--top {
  top: 17%;
  right: calc(var(--login-curtain-width) - 18px);
  width: 40px;
  height: 40px;
}

.login-prism--bottom {
  bottom: 15%;
  right: calc(var(--login-curtain-width) - 12px);
  width: 26px;
  height: 26px;
  border-radius: 7px;
  animation-delay: -4.2s;
  animation-duration: 11s;
}

.login-curtain {
  position: relative;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--login-curtain-width);
  min-height: 100vh;
  min-height: 100dvh;
  padding: 48px clamp(36px, 5vw, 72px);
  overflow: hidden;
  border-left: 1px solid var(--login-curtain-border);
  background: var(--login-curtain-bg);
  -webkit-backdrop-filter: blur(18px) saturate(1.18);
  backdrop-filter: blur(18px) saturate(1.18);
  box-shadow: var(--login-curtain-shadow);
  animation: login-curtain-enter 0.72s var(--login-ease) 0.06s both;
}

/* 幕墙背后缓缓流动的两团林荫阳光色晕，让深苔绿磨砂玻璃具有活的光影折射 */
.login-curtain-glow {
  position: absolute;
  inset: -20%;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(50% 42% at 24% 20%, var(--login-curtain-glow-1) 0%, transparent 72%),
    radial-gradient(46% 40% at 82% 82%, var(--login-curtain-glow-2) 0%, transparent 72%);
  animation: login-glow-drift 18s ease-in-out infinite alternate;
  will-change: transform, opacity;
}

.login-panel {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 332px;
}

.login-title {
  position: relative;
  margin-bottom: 52px;
  color: var(--login-on-glass);
  font-family: var(--font-login-display);
  font-size: 42px;
  font-weight: 700;
  line-height: 1.08;
  letter-spacing: 0.02em;
  text-shadow: var(--login-on-glass-shadow);
  animation: login-rise 0.62s var(--login-ease) 0.18s both;
}

.login-title::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: -14px;
  width: 48px;
  height: 3px;
  border-radius: var(--radius-pill);
  background: var(--login-on-glass);
  transform-origin: left center;
  animation: login-bar-draw 0.56s var(--login-ease) 0.28s both;
}

.login-stagger {
  animation: login-rise 0.58s var(--login-ease) var(--delay, 0ms) both;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.login-field {
  position: relative;
  width: 100%;
}

/* 焦点高亮下划线从左向右生长 */
.login-field::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 1.5px;
  background: var(--login-line-focus);
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 0.34s var(--login-ease);
  pointer-events: none;
}

.login-field:focus-within::after {
  transform: scaleX(1);
}

.login-input {
  width: 100%;
  height: 46px;
  padding: 14px 0 6px;
  border: none;
  border-bottom: 1px solid var(--login-line);
  border-radius: 0;
  background: transparent;
  color: var(--login-on-glass);
  font-size: 15px;
  font-weight: 500;
  letter-spacing: 0.02em;
  outline: none;
  transition: border-color 0.2s ease;
}

.login-input:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* 浮动标签：未输入时安静落在横线上，聚焦或有值时丝滑缩小上浮 */
.login-label {
  position: absolute;
  left: 0;
  top: 16px;
  color: var(--login-label);
  font-size: 15px;
  font-weight: 400;
  letter-spacing: 0.02em;
  line-height: 1;
  pointer-events: none;
  transform-origin: left top;
  transition: transform 0.24s var(--login-ease), color 0.2s ease, letter-spacing 0.24s ease;
}

.login-input:focus + .login-label,
.login-input:not(:placeholder-shown) + .login-label,
.login-input:-webkit-autofill + .login-label {
  transform: translateY(-17px) scale(0.76);
  color: var(--login-label-active);
  letter-spacing: 0.08em;
}

/* 抑制浏览器自动填充底色，保住通透下划线观感 */
.login-input:-webkit-autofill,
.login-input:-webkit-autofill:hover,
.login-input:-webkit-autofill:focus {
  -webkit-text-fill-color: var(--login-on-glass);
  caret-color: var(--login-on-glass);
  transition: background-color 9999s ease-in-out 0s;
}

.login-password {
  position: relative;
}

.login-input--password {
  padding-right: 40px;
}

/* 隐藏 Edge / IE 原生密码显隐与清除图标，避免和自定义眼睛按钮出现双图标 */
.login-input--password::-ms-reveal,
.login-input--password::-ms-clear {
  display: none;
}

.login-password-toggle {
  position: absolute;
  bottom: 4px;
  right: -6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: none;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--login-on-glass-muted);
  font-size: 19px;
  transition: color 0.15s ease, background-color 0.15s ease, transform 0.15s ease;
}

.login-password-toggle:hover:not(:disabled) {
  background: var(--login-on-glass-hover-bg);
  color: var(--login-on-glass);
}

.login-password-toggle:active:not(:disabled) {
  transform: scale(0.92);
}

.login-password-toggle:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.login-submit-wrap {
  margin-top: 12px;
}

.login-form .login-submit {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 46px;
  padding: 0 24px;
  border-radius: var(--radius-md);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.04em;
  box-shadow: var(--login-submit-shadow);
  transition: background-color 0.2s ease, transform 0.22s var(--login-ease), box-shadow 0.22s ease;
}

/* 悬浮扫过按钮表面的一道柔和草绿晨光 */
.login-form .login-submit::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--login-submit-sheen);
  transform: translateX(-115%);
  transition: transform 0.65s var(--login-ease);
  pointer-events: none;
}

.login-form .login-submit:hover:not(:disabled) {
  transform: translateY(-1.5px);
}

.login-form .login-submit:hover:not(:disabled)::before {
  transform: translateX(115%);
}

.login-form .login-submit:active:not(:disabled) {
  transform: translateY(0);
}

.login-submit__label,
.login-submit__arrow {
  position: relative;
  z-index: 1;
}

.login-submit__arrow {
  width: 15px;
  height: 15px;
  transition: transform 0.24s var(--login-ease);
}

.login-form .login-submit:hover:not(:disabled) .login-submit__arrow {
  transform: translateX(4px);
}

.login-error {
  padding: 9px 14px;
  border: 1px solid var(--login-error-border);
  border-radius: var(--radius-md);
  background: var(--login-error-bg);
  color: var(--login-error-text);
  font-size: var(--font-size-sm);
  line-height: 1.45;
  animation: login-shake 0.36s ease both;
}

/* ---- 登录成功离场：表单轻退 + 边缘方片收走 + 幕墙向左刷满全屏并留加载动画 ---- */
.login-page.is-leaving .login-panel {
  opacity: 0;
  transform: translateX(-20px);
  transition: opacity 0.22s ease, transform 0.32s var(--login-ease);
}

.login-page.is-leaving .login-prism {
  opacity: 0;
  transform: translateX(-48px) scale(0.84);
  animation: none;
  transition: opacity 0.26s ease, transform 0.38s var(--login-ease);
}

.login-sweep {
  position: fixed;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-left: 1.5px solid var(--login-sweep-edge);
  background: var(--login-sweep-bg);
  box-shadow: var(--login-sweep-shadow);
  -webkit-backdrop-filter: blur(22px) saturate(1.18);
  backdrop-filter: blur(22px) saturate(1.18);
  animation: login-sweep-left 0.56s cubic-bezier(0.76, 0, 0.24, 1) both;
}

.login-sweep-glow {
  position: absolute;
  inset: -15%;
  pointer-events: none;
  background:
    radial-gradient(40% 42% at 30% 28%, var(--login-curtain-glow-1) 0%, transparent 72%),
    radial-gradient(42% 38% at 72% 76%, var(--login-curtain-glow-2) 0%, transparent 72%);
  animation: login-glow-drift 10s ease-in-out infinite alternate;
}

.login-loader {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  color: var(--login-on-glass);
  animation: login-loader-in 0.38s var(--login-ease) 0.4s both;
}

.login-loader__ring {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-pill);
  border: 2px solid var(--login-loader-track);
  border-top-color: var(--login-loader-arc);
  animation: login-spin 0.85s linear infinite;
}

.login-loader__text {
  font-family: var(--font-login-display);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.08em;
  opacity: 0.92;
}

@keyframes login-sweep-left {
  from {
    transform: translateX(calc(100vw - var(--login-curtain-width)));
  }
  to {
    transform: translateX(0);
  }
}

@keyframes login-sweep-up {
  from {
    transform: translateY(60vh);
  }
  to {
    transform: translateY(0);
  }
}

@keyframes login-loader-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes login-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes login-backdrop-settle {
  from {
    opacity: 0.3;
  }
  to {
    opacity: 1;
  }
}

@keyframes login-ken-burns {
  from {
    transform: scale(1.02) translate3d(0, 0, 0);
  }
  to {
    transform: scale(1.07) translate3d(-0.8%, -0.6%, 0);
  }
}

@keyframes login-curtain-enter {
  from {
    opacity: 0;
    transform: translateX(30px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes login-curtain-enter-mobile {
  from {
    opacity: 0;
    transform: translateY(32px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes login-rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes login-bar-draw {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

@keyframes login-glow-drift {
  from {
    transform: translate3d(-4%, -3%, 0) scale(1);
    opacity: 0.85;
  }
  to {
    transform: translate3d(5%, 4%, 0) scale(1.08);
    opacity: 1;
  }
}

@keyframes login-prism-float {
  0%,
  100% {
    transform: translateY(-10px);
  }
  50% {
    transform: translateY(10px);
  }
}

@keyframes login-shake {
  0%,
  100% {
    transform: translateX(0);
  }
  22% {
    transform: translateX(-6px);
  }
  44% {
    transform: translateX(5px);
  }
  66% {
    transform: translateX(-3px);
  }
  84% {
    transform: translateX(2px);
  }
}

@media (max-width: 768px) {
  .login-page {
    flex-direction: column;
    justify-content: flex-end;
  }

  .login-backdrop-wrap {
    inset: -12px;
  }

  .login-backdrop {
    /* 竖屏优先把人物面部放在上半区，避开底部玻璃幕 */
    object-position: 28% top;
    transform-origin: 28% 20%;
  }

  .login-scrim {
    background: var(--login-scrim-mobile);
  }

  .login-prism {
    display: none;
  }

  .login-curtain {
    width: 100%;
    min-height: auto;
    padding: 34px 28px calc(36px + env(safe-area-inset-bottom));
    border-left: none;
    border-top: 1px solid var(--login-curtain-border);
    border-radius: 24px 24px 0 0;
    background: var(--login-curtain-bg-mobile);
    box-shadow: var(--login-curtain-shadow-mobile);
    animation-name: login-curtain-enter-mobile;
  }

  .login-panel {
    max-width: 100%;
  }

  .login-title {
    margin-bottom: 34px;
    font-size: 34px;
  }

  .login-title::after {
    bottom: -11px;
    width: 40px;
    height: 2.5px;
  }

  .login-form {
    gap: 22px;
  }

  .login-submit-wrap {
    margin-top: 8px;
  }

  .login-sweep {
    border-left: none;
    border-top: 1.5px solid var(--login-sweep-edge);
    box-shadow: var(--login-sweep-shadow-mobile);
    animation-name: login-sweep-up;
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-backdrop,
  .login-curtain,
  .login-curtain-glow,
  .login-prism,
  .login-title,
  .login-title::after,
  .login-stagger,
  .login-error,
  .login-sweep,
  .login-sweep-glow,
  .login-loader,
  .login-loader__ring {
    animation: none;
  }

  .login-motes {
    display: none;
  }

  .login-field::after,
  .login-input,
  .login-label,
  .login-password-toggle,
  .login-form .login-submit,
  .login-form .login-submit::before,
  .login-submit__arrow {
    transition: none;
  }
}
</style>
