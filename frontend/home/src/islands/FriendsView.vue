<template>
  <main ref="mainEl" class="friends-main">
    <GlassPanel class="friends-panel">
      <Skeleton v-if="loading" variant="card" :count="3" />

      <ContentState
        v-else-if="error"
        kind="error"
        size="panel"
        retry-text="重新加载"
        @retry="loadFirstPaint"
      >
        {{ error }}
      </ContentState>

      <ContentState v-else-if="links.length === 0" kind="empty" size="panel">
        暂无友链
      </ContentState>

      <template v-else>
        <!-- 顶部轻盈统计与串门入口 -->
        <div class="friends-toolbar">
          <div class="friends-toolbar__stat">
            <AppIcon icon="material-symbols:eco" class="friends-toolbar__leaf" />
            <span>已收录 <strong>{{ links.length }}</strong> 位朋友</span>
          </div>

          <button
            type="button"
            class="friends-visit-btn"
            :disabled="links.length === 0"
            @click="visitRandomFriend"
          >
            <AppIcon icon="material-symbols:shuffle" />
            <span>随机串门</span>
          </button>
        </div>

        <!-- 好友名片网格 -->
        <div class="card-grid">
          <a
            v-for="link in links"
            :key="link.id"
            class="friend-card"
            :href="link.url"
            target="_blank"
            rel="noopener noreferrer"
            data-reveal
          >
            <div class="card-preview">
              <img
                v-if="hasOwnCover(link)"
                :src="link.preview_image"
                :alt="link.name"
                class="preview-img"
                loading="lazy"
                @error="markFailed(link.preview_image)"
              />
              <!-- 无独立背景图时，把头像虚化为柔和色晕底，避免裁切人脸或出现双脸鬼影 -->
              <template v-else-if="link.avatar && !failedAvatars.has(link.avatar)">
                <img
                  :src="link.avatar"
                  alt=""
                  aria-hidden="true"
                  class="preview-img preview-img--aura"
                  loading="lazy"
                  @error="markFailed(link.avatar)"
                />
                <span class="preview-aura-veil" aria-hidden="true"></span>
              </template>
              <CoverFallback v-else :text="link.name.charAt(0)" variant="tinted" class="preview-fallback" />
              <span class="card-preview__scrim" aria-hidden="true"></span>
            </div>

            <div class="card-bottom">
              <div class="card-avatar-wrap">
                <img
                  v-if="link.avatar && !failedAvatars.has(link.avatar)"
                  :src="link.avatar"
                  alt=""
                  class="card-avatar"
                  loading="lazy"
                  @error="markFailed(link.avatar)"
                />
                <span v-else class="card-avatar card-avatar--fallback">
                  <CoverFallback :text="link.name.charAt(0)" />
                </span>
              </div>

              <div class="card-info">
                <div class="card-name-row">
                  <h3 class="card-title">{{ link.name }}</h3>
                  <AppIcon icon="material-symbols:arrow-outward-rounded" class="card-external" />
                </div>
                <p class="card-text" :title="link.description || ''">{{ link.description || '这个站点还没有简介' }}</p>
              </div>
            </div>
          </a>
        </div>
      </template>

      <!-- 交换友链区：左预览卡 + 右字段复制 -->
      <section class="friend-exchange" aria-labelledby="friend-exchange-title" data-reveal>
        <div class="friend-exchange__head">
          <div class="friend-exchange__title-group">
            <span class="friend-exchange__icon-wrap">
              <AppIcon icon="material-symbols:lightbulb-outline" />
            </span>
            <div>
              <h2 id="friend-exchange-title" class="friend-exchange__title">交换友链</h2>
              <p class="friend-exchange__hint">如果你想把我的小窝挂到你的友链墙上</p>
            </div>
          </div>

          <button type="button" class="friend-copy-all" @click="copyAllFields">
            <AppIcon icon="material-symbols:content-copy" />
            <span>复制全部 (YAML)</span>
          </button>
        </div>

        <div class="friend-exchange__grid">
          <!-- 左侧：我的名片实时预览 -->
          <div class="friend-preview-col">
            <span class="friend-preview-badge">名片预览</span>
            <a
              class="friend-card friend-card--self"
              :href="SITE.url"
              target="_blank"
              rel="noopener noreferrer"
            >
              <div class="card-preview">
                <img
                  :src="SITE.preview"
                  :alt="`${SITE.name} 站点背景图`"
                  class="preview-img"
                  loading="lazy"
                />
                <span class="card-preview__scrim" aria-hidden="true"></span>
              </div>

              <div class="card-bottom">
                <div class="card-avatar-wrap">
                  <img :src="SITE.avatar" :alt="SITE.name" class="card-avatar" loading="lazy" />
                </div>

                <div class="card-info">
                  <div class="card-name-row">
                    <h3 class="card-title">{{ SITE.name }}</h3>
                    <AppIcon icon="material-symbols:arrow-outward-rounded" class="card-external" />
                  </div>
                  <p class="card-text">{{ SITE.description }}</p>
                </div>
              </div>
            </a>
          </div>

          <!-- 右侧：逐行可复制信息 -->
          <div class="friend-fields">
            <div v-for="field in SITE_FIELDS" :key="field.label" class="friend-field">
              <span class="friend-field__label">{{ field.label }}</span>
              <span class="friend-field__value" :class="{ 'is-mono': field.mono }" :title="field.value">
                {{ field.value }}
              </span>
              <button
                type="button"
                class="friend-field__copy"
                :aria-label="`复制${field.label}`"
                @click="copyField(field)"
              >
                <AppIcon icon="material-symbols:content-copy" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- 如何申请友链：纸笺提示条 -->
      <section class="friend-apply" aria-label="如何申请友链" data-reveal>
        <span class="friend-apply__icon">
          <AppIcon icon="mdi:account-heart" />
        </span>
        <p class="friend-apply__text">
          <strong>如何申请友链？</strong>
          欢迎来串门交换友链！先在你的博客挂上我的链接（<a
            href="https://blog.yulabu.cn/"
            target="_blank"
            rel="noopener noreferrer"
          >Yulabu</a>），再通过<a href="mailto:hello@yulabu.cn">邮件</a>或在任意文章评论区留下你的博客地址就行，看到后会尽快加上～
        </p>
      </section>
    </GlassPanel>
  </main>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import CoverFallback from '@/components/ui/CoverFallback.vue'
import ContentState from '@/components/ui/ContentState.vue'
import GlassPanel from '@/components/ui/GlassPanel.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { getFriendLinks } from '@/api/friend'
import { copyText } from '@/composables/useClipboard'
import { createSilentSync } from '@/utils/liveData'
import { useToast } from '@/stores/toast'
import personalImgMeta from '@/assets/img/Personal_img.webp'

const props = defineProps({
  // 构建期烘焙的友链列表（friends.astro 注入），页面必定传入（取数失败传空数组）。
  // 不写 default：Astro 对 JS SFC 的函数式 default 会破坏 .vue 的类型生成
  initialLinks: { type: Array }
})

const { toast } = useToast()

// 站长自己的友链信息（静态站点信息，不进后端）
const SITE = {
  name: 'Yulabu',
  url: 'https://blog.yulabu.cn/',
  avatar: personalImgMeta.src,
  avatarUrl: 'https://blog.yulabu.cn/avatar.webp',
  preview: '/og-image.jpg',
  previewUrl: 'https://blog.yulabu.cn/og-image.jpg',
  description: '纳西妲世界第一可爱'
}

const SITE_FIELDS = [
  { label: '名称', value: SITE.name, mono: false },
  { label: '网址', value: SITE.url, mono: true },
  { label: '头像', value: SITE.avatarUrl, mono: true },
  { label: '背景', value: SITE.previewUrl, mono: true },
  { label: '简介', value: SITE.description, mono: false }
]

const SITE_YAML = [
  `- name: ${SITE.name}`,
  `  link: ${SITE.url}`,
  `  avatar: ${SITE.avatarUrl}`,
  `  cover: ${SITE.previewUrl}`,
  `  descr: ${SITE.description}`
].join('\n')

function cleanHost(rawUrl) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '')
  } catch {
    return (rawUrl || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  }
}

async function copyField(field) {
  const ok = await copyText(field.value)
  if (ok) toast(`${field.label}已复制`)
  else toast('复制失败，请手动输入', 'error')
}

async function copyAllFields() {
  const ok = await copyText(SITE_YAML)
  if (ok) toast('已复制友链 YAML 配置')
  else toast('复制失败，请手动复制', 'error')
}

// 有烘焙数据就直接渲染 → 预渲染 HTML 里就有内容，首屏不闪「加载中」
const links = ref(props.initialLinks || [])
const loading = ref(!links.value.length)
const error = ref('')
// 外链图加载失败的 URL（回落站名首字；友链图片一律外链，防盗链/死链不可避免）
const failedAvatars = ref(new Set())
const mainEl = ref(null)

function markFailed(url) {
  if (!url || failedAvatars.value.has(url)) return
  const next = new Set(failedAvatars.value)
  next.add(url)
  failedAvatars.value = next
}

function hasOwnCover(link) {
  return Boolean(link.preview_image && !failedAvatars.value.has(link.preview_image))
}

function visitRandomFriend() {
  if (!links.value.length) return
  const picked = links.value[Math.floor(Math.random() * links.value.length)]
  if (picked?.url) {
    window.open(picked.url, '_blank', 'noopener,noreferrer')
  }
}

// 水合前就已失败的外链图不会再补发 error 事件，挂载后补扫一遍
function sweepBrokenImages() {
  const imgs = mainEl.value?.querySelectorAll('.preview-img, .card-avatar')
  if (!imgs) return
  for (const img of imgs) {
    const src = img.getAttribute('src')
    if (src && img.complete && img.naturalWidth === 0) {
      markFailed(src)
    }
  }
}

// 友链的排序/字段都可能被后台改动，指纹带上会变的字段
function fingerprintOf(list) {
  return (list ?? [])
    .map((l) => `${l.id}:${l.name}:${l.url}:${l.avatar ?? ''}:${l.preview_image ?? ''}:${l.description ?? ''}`)
    .join(',')
}

const silentSync = createSilentSync({
  baked: fingerprintOf(props.initialLinks),
  load: () => getFriendLinks(),
  key: fingerprintOf,
  apply: (list) => {
    links.value = list
  }
})

async function loadFirstPaint() {
  loading.value = true
  error.value = ''
  try {
    links.value = await getFriendLinks()
  } catch {
    error.value = '友链加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  sweepBrokenImages()
  if (props.initialLinks.length) silentSync()
  else loadFirstPaint()
})
</script>

<style scoped>
.friends-main {
  min-width: 0;
}

.friends-panel {
  padding: 22px 26px 26px;
  border-radius: var(--radius-card);
}

/* ---------- 顶部轻盈统计与串门栏 ---------- */
.friends-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 16px;
  margin-bottom: 18px;
  border-bottom: 1px solid var(--border-divider);
}

.friends-toolbar__stat {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--font-ui);
  font-size: 13px;
  color: var(--color-muted);
}

.friends-toolbar__leaf {
  font-size: 16px;
  color: var(--color-primary);
}

.friends-toolbar__stat strong {
  color: var(--color-heading);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.friends-visit-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 13px;
  border: 1px solid rgba(var(--color-primary-rgb), 0.22);
  border-radius: 999px;
  background: rgba(var(--color-primary-rgb), 0.08);
  color: var(--color-primary);
  font-family: var(--font-ui);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.friends-visit-btn:hover:not(:disabled) {
  border-color: rgba(var(--color-gold-rgb), 0.55);
  background: rgba(var(--color-primary-rgb), 0.14);
  transform: translateY(-1px);
}

.friends-visit-btn:active:not(:disabled) {
  transform: translateY(0);
}

.friends-visit-btn :deep(svg) {
  font-size: 15px;
}

/* ---------- 好友名片网格：桌面 4 列紧凑陈列 ---------- */
.card-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.friend-card {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-media);
  background: var(--bg-card-strong);
  overflow: hidden;
  text-decoration: none;
  color: inherit;
  box-shadow: 0 6px 20px -14px rgba(10, 32, 18, 0.22);
  transition: transform 0.24s var(--ease-standard), box-shadow 0.24s ease, border-color 0.24s ease;
}

.friend-card:hover {
  transform: translateY(-3px);
  border-color: rgba(var(--color-gold-rgb), 0.58);
  box-shadow: 0 14px 28px -18px rgba(10, 32, 18, 0.36);
}

.card-preview {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: rgba(var(--color-primary-rgb), 0.08);
}

.preview-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.35s var(--ease-standard);
}

.friend-card:hover .preview-img:not(.preview-img--aura) {
  transform: scale(1.045);
}

/* 无独立封面时：放大虚化色晕底，营造氛围且不出现第二张清晰人脸 */
.preview-img--aura {
  transform: scale(1.45);
  filter: blur(18px) saturate(1.25);
  opacity: 0.92;
}

.friend-card:hover .preview-img--aura {
  transform: scale(1.52);
}

.preview-aura-veil {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 22% 76%, rgba(var(--color-gold-rgb), 0.16), transparent 56%),
    linear-gradient(135deg, rgba(var(--color-primary-rgb), 0.12), rgba(255, 252, 244, 0.08));
  pointer-events: none;
}

.card-preview__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 58%, rgba(8, 22, 14, 0.18));
  pointer-events: none;
}

.preview-fallback {
  width: 100%;
  height: 100%;
}

/* 底栏：左圆头像 + 右单行标题简介（参考紧凑四列卡片比例） */
.card-bottom {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
}

/* 圆形头像：固定浅纸白衬底，确保透明底深色 favicon 在暗色模式也清晰 */
.card-avatar-wrap {
  flex: 0 0 42px;
  width: 42px;
  height: 42px;
  padding: 2px;
  border-radius: 50%;
  background: #f6f7f2;
  box-shadow: 0 2px 8px rgba(8, 24, 14, 0.14);
  transition: transform 0.28s var(--ease-standard);
}

.friend-card:hover .card-avatar-wrap {
  transform: scale(1.06) rotate(6deg);
}

.card-avatar {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  background: #f6f7f2;
}

.card-avatar--fallback {
  display: flex;
  overflow: hidden;
  background: rgba(var(--color-primary-rgb), 0.12);
}

.card-avatar--fallback :deep(.ui-cover-fallback) {
  font-size: 16px;
}

.card-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-family: var(--font-ui);
}

.card-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.card-title {
  margin: 0;
  font-family: var(--font-kai);
  font-size: 15px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--color-heading);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.2s ease;
}

.friend-card:hover .card-title {
  color: var(--color-primary);
}

.card-external {
  flex-shrink: 0;
  margin-left: auto;
  font-size: 14px;
  color: var(--color-muted);
  opacity: 0.65;
  transition: color 0.2s ease, transform 0.2s ease, opacity 0.2s ease;
}

.friend-card:hover .card-external {
  color: var(--color-primary);
  opacity: 1;
  transform: translate(2px, -2px);
}

.card-text {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---------- 交换友链区 ---------- */
.friend-exchange {
  margin-top: 28px;
  padding-top: 22px;
  border-top: 1px dashed var(--border-divider);
}

.friend-exchange__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.friend-exchange__title-group {
  display: flex;
  align-items: center;
  gap: 12px;
}

.friend-exchange__icon-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: rgba(var(--color-gold-rgb), 0.14);
  color: var(--color-gold);
  font-size: 18px;
}

.friend-exchange__title {
  margin: 0;
  font-family: var(--font-kai);
  font-size: 17px;
  font-weight: 700;
  color: var(--color-heading);
}

.friend-exchange__hint {
  margin: 2px 0 0;
  font-family: var(--font-ui);
  font-size: 12.5px;
  color: var(--color-muted);
}

.friend-copy-all {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border: 1px solid rgba(var(--color-primary-rgb), 0.24);
  border-radius: var(--radius-control);
  background: rgba(var(--color-primary-rgb), 0.09);
  color: var(--color-primary);
  font-family: var(--font-ui);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.friend-copy-all:hover {
  border-color: var(--color-primary);
  background: rgba(var(--color-primary-rgb), 0.16);
  transform: translateY(-1px);
}

.friend-copy-all :deep(svg) {
  font-size: 14px;
}

.friend-exchange__grid {
  display: grid;
  grid-template-columns: minmax(250px, 300px) minmax(0, 1fr);
  gap: 20px;
  align-items: center;
  margin-top: 16px;
}

.friend-preview-col {
  position: relative;
}

.friend-preview-badge {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 2;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 253, 246, 0.88);
  color: #2c4a35;
  font-family: var(--font-ui);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
}

.friend-card--self {
  height: 100%;
}

.friend-fields {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.friend-field {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px 8px 14px;
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-control);
  background: var(--bg-card);
  transition: border-color 0.2s ease, background 0.2s ease;
}

.friend-field:hover {
  border-color: rgba(var(--color-primary-rgb), 0.3);
  background: var(--bg-card-strong);
}

.friend-field__label {
  flex-shrink: 0;
  width: 36px;
  font-family: var(--font-ui);
  font-size: 12.5px;
  color: var(--color-muted);
}

.friend-field__value {
  flex: 1;
  min-width: 0;
  font-family: var(--font-ui);
  font-size: 13px;
  font-weight: 500;
  color: var(--color-heading);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.friend-field__value.is-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12.5px;
}

.friend-field__copy {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-control);
  background: rgba(var(--color-primary-rgb), 0.09);
  color: var(--color-primary);
  font-size: 14px;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease;
}

.friend-field__copy:hover {
  background: var(--color-primary);
  color: #fff;
}

/* ---------- 如何申请友链：纸笺提示条 ---------- */
.friend-apply {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 18px;
  padding: 13px 16px;
  border: 1px solid rgba(var(--color-gold-rgb), 0.28);
  border-radius: var(--radius-media);
  background: rgba(var(--color-gold-rgb), 0.08);
}

.friend-apply__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(var(--color-gold-rgb), 0.16);
  color: var(--color-gold);
  font-size: 16px;
}

.friend-apply__text {
  margin: 0;
  font-family: var(--font-ui);
  font-size: 13px;
  line-height: 1.65;
  color: var(--color-text);
}

.friend-apply__text strong {
  margin-right: 6px;
  color: var(--color-heading);
}

.friend-apply__text a {
  color: var(--color-primary);
  font-weight: 600;
  text-decoration: none;
  border-bottom: 1px dashed rgba(var(--color-primary-rgb), 0.45);
}

.friend-apply__text a:hover {
  border-bottom-style: solid;
}

/* ---------- 响应式 ---------- */
@media (max-width: 1024px) {
  .card-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 820px) {
  .friend-exchange__grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .friend-preview-col {
    max-width: 340px;
    width: 100%;
    margin: 0 auto;
  }
}

@media (max-width: 560px) {
  .card-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
}

@media (max-width: 520px) {
  .friends-panel {
    padding: 18px 14px 20px;
  }

  .friend-exchange__head {
    align-items: flex-start;
  }

  .friend-apply {
    align-items: flex-start;
    padding: 12px 13px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .friend-card,
  .card-avatar-wrap,
  .preview-img,
  .friends-visit-btn,
  .friend-copy-all {
    transition: none;
  }

  .friend-card:hover .card-avatar-wrap {
    transform: none;
  }
}
</style>
