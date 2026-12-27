<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    class="app-icon"
    viewBox="0 0 24 24"
    aria-hidden="true"
    role="img"
    v-html="body"
  ></svg>
</template>

<script setup lang="ts">
// 同步渲染的本地图标组件：从 src/assets/icons.json 查图标内容，不请求外网图标服务。
// 新增或删除图标后更新 scripts/build-icons.mjs 的清单并运行 npm run icons。
import { computed } from 'vue'
import iconsData from '@/assets/icons.json'

interface IconCollection {
  icons?: Record<string, { body?: string }>
  aliases?: Record<string, { parent?: string }>
}

const props = defineProps<{
  icon: string
}>()

const collections = iconsData as Record<string, IconCollection>

function resolveBody(icon: string): string {
  const [prefix, ...rest] = icon.split(':')
  const name = rest.join(':')
  if (!prefix || !name) return ''
  const collection = collections[prefix]
  if (!collection) return ''

  let key = name
  for (let depth = 0; depth < 8; depth += 1) {
    const direct = collection.icons?.[key]?.body
    if (direct) return direct
    const parent = collection.aliases?.[key]?.parent
    if (!parent) return ''
    key = parent
  }
  return ''
}

const body = computed(() => resolveBody(props.icon))
</script>

<style scoped>
.app-icon {
  display: inline-block;
  width: 1em;
  height: 1em;
  flex-shrink: 0;
  vertical-align: middle;
}
</style>
