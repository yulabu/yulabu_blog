<template>
  <div class="welcome-card">
    <div class="left">
      <div class="greeting">{{ greeting }}</div>
      <div class="user">
        <span class="user-name">{{ adminName }}</span>
      </div>
    </div>

    <div class="right">
      <div class="time">{{ currentTime }}</div>
      <div class="date">{{ currentDateText }}</div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'

defineProps({
  adminName: {
    type: String,
    default: '管理员'
  }
})

const now = ref(new Date())
let timeoutId = null

const greeting = computed(() => {
  const hour = now.value.getHours()
  if (hour < 6) return '凌晨好'
  if (hour < 12) return '早上好'
  if (hour < 18) return '下午好'
  return '晚上好'
})

const currentDateText = computed(() => {
  const d = now.value
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const date = String(d.getDate()).padStart(2, '0')
  return `${year}年${month}月${date}日 ${weekdays[d.getDay()]}`
})

const currentTime = computed(() => {
  const d = now.value
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  const s = String(d.getSeconds()).padStart(2, '0')
  return `${h}:${m}:${s}`
})

function tick() {
  now.value = new Date()
}

function scheduleNextSecond() {
  const msToNextSecond = 1_000 - (Date.now() % 1_000) + 20
  timeoutId = setTimeout(() => {
    tick()
    scheduleNextSecond()
  }, msToNextSecond)
}

onMounted(() => {
  tick()
  scheduleNextSecond()
})

onUnmounted(() => {
  if (timeoutId) clearTimeout(timeoutId)
})
</script>

<style scoped>
.welcome-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}

.left {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.greeting {
  font-size: 24px;
  font-weight: 600;
  color: var(--color-heading);
}

.user {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.user-name {
  font-size: var(--font-size-lg);
  font-weight: 500;
  color: var(--color-primary);
}

.right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--space-1);
}

.time {
  font-size: 36px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 2px;
  color: var(--color-primary);
  font-variant-numeric: tabular-nums;
}

.date {
  font-size: var(--font-size-base);
  color: var(--color-muted);
}

@media (max-width: 600px) {
  .welcome-card {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-4);
  }

  .right {
    align-items: flex-start;
  }

  .time {
    font-size: 28px;
  }
}
</style>
