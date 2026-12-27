<template>
  <div class="calendar-shell">
  <div class="card">
    <header>
      <div class="day">{{ selectedDate.getDate() }}</div>
      <div class="month-year">
        <div class="month">{{ monthName }} {{ currentYear }}</div>
        <div class="nav">
          <button class="nav-btn" @click="prevMonth" aria-label="Previous month">
            <AppIcon icon="material-symbols:chevron-left" />
          </button>
          <button class="nav-btn today" @click="goToday">Today</button>
          <button class="nav-btn" @click="nextMonth" aria-label="Next month">
            <AppIcon icon="material-symbols:chevron-right" />
          </button>
        </div>
      </div>

      <div class="ring-left"></div>
      <div class="ring-right"></div>
    </header>

    <table class="calendar">
      <thead>
        <tr>
          <th v-for="(day, index) in weekdays" :key="index">{{ day }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(week, weekIndex) in weeks" :key="weekIndex">
          <td
            v-for="cell in week"
            :key="cell.date"
            :class="cellClass(cell)"
            @click="selectDate(cell)"
          >
            {{ cell.date }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'

const emit = defineEmits(['select'])

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const now = new Date()
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

const currentYear = ref(today.getFullYear())
const currentMonth = ref(today.getMonth())
const selectedDate = ref(new Date(today))

function isSameDay(d1, d2) {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  )
}

function getMonthCells(year, month) {
  const firstDay = new Date(year, month, 1)
  const startOffset = firstDay.getDay() // 周日=0
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const prevYear = month === 0 ? year - 1 : year
  const prevMonth = month === 0 ? 11 : month - 1
  const daysInPrevMonth = new Date(prevYear, prevMonth + 1, 0).getDate()

  const cells = []

  for (let i = 0; i < startOffset; i++) {
    const date = daysInPrevMonth - startOffset + i + 1
    cells.push({
      year: prevYear,
      month: prevMonth,
      date,
      isCurrentMonth: false
    })
  }

  for (let i = 1; i <= daysInMonth; i++) {
    cells.push({
      year,
      month,
      date: i,
      isCurrentMonth: true
    })
  }

  const remaining = (7 - (cells.length % 7)) % 7
  const nextYear = month === 11 ? year + 1 : year
  const nextMonth = month === 11 ? 0 : month + 1

  for (let i = 1; i <= remaining; i++) {
    cells.push({
      year: nextYear,
      month: nextMonth,
      date: i,
      isCurrentMonth: false
    })
  }

  return cells
}

const cells = computed(() => getMonthCells(currentYear.value, currentMonth.value))

const weeks = computed(() => {
  const result = []
  for (let i = 0; i < cells.value.length; i += 7) {
    result.push(cells.value.slice(i, i + 7))
  }
  return result
})

const monthName = computed(() => {
  return new Date(currentYear.value, currentMonth.value).toLocaleString('en-US', { month: 'long' })
})

function cellClass(cell) {
  const cellDate = new Date(cell.year, cell.month, cell.date)
  const isToday = isSameDay(cellDate, today)
  const isSelected = isSameDay(cellDate, selectedDate.value)
  return {
    'other-month': !cell.isCurrentMonth,
    'today': isToday,
    'selected': isSelected
  }
}

function selectDate(cell) {
  currentYear.value = cell.year
  currentMonth.value = cell.month
  const date = new Date(cell.year, cell.month, cell.date)
  selectedDate.value = date
  emit('select', date)
}

function goToday() {
  currentYear.value = today.getFullYear()
  currentMonth.value = today.getMonth()
  selectedDate.value = new Date(today)
  emit('select', new Date(today))
}

function prevMonth() {
  if (currentMonth.value === 0) {
    currentYear.value--
    currentMonth.value = 11
  } else {
    currentMonth.value--
  }
  selectedDate.value = new Date(currentYear.value, currentMonth.value, 1)
}

function nextMonth() {
  if (currentMonth.value === 11) {
    currentYear.value++
    currentMonth.value = 0
  } else {
    currentMonth.value++
  }
  selectedDate.value = new Date(currentYear.value, currentMonth.value, 1)
}
</script>

<style scoped>
.calendar-shell {
  border-radius: 0 0 var(--radius-card) var(--radius-card);
  background-color: var(--color-primary-soft);
  overflow: hidden;
}

.card {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: auto;
  border-radius: 0 0 var(--radius-card) var(--radius-card);
  background-color: var(--bg-card);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

header {
  position: relative;
  width: 100%;
  min-height: 140px;
  background-color: var(--color-primary-soft);
  color: var(--color-heading);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-6);
  background-size: cover;
  background-image: url('@/assets/img/calender.jpg');
}

.day {
  font-size: clamp(36px, 8vw, 56px);
  font-weight: bold;
  margin-right: var(--space-4);
  text-transform: uppercase;
  line-height: 1;
}

.month-year {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--space-2);
}

.month {
  font-size: clamp(18px, 4vw, 24px);
  font-weight: bold;
}

.nav {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

.nav-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--bg-card);
  color: var(--color-heading);
  font-size: 18px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.nav-btn.today {
  width: auto;
  padding: 0 var(--space-3);
  font-size: var(--font-size-xs);
  font-weight: 500;
}

.nav-btn:hover {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
}

.calendar {
  position: relative;
  table-layout: fixed;
  width: 100%;
  text-align: center;
  border-collapse: collapse;
  padding: var(--space-2);
}

.calendar thead {
  font-size: clamp(12px, 2.5vw, 14px);
  color: var(--color-muted);
}

.calendar th,
.calendar td {
  text-align: center;
  padding: clamp(8px, 2.5vw, 14px) 0;
}

.calendar th {
  font-weight: 600;
  padding-top: clamp(16px, 4vw, 24px);
  padding-bottom: var(--space-2);
}

.calendar td {
  border-radius: var(--radius-pill);
  font-size: clamp(14px, 3vw, 18px);
  font-weight: 500;
  color: var(--color-heading);
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
  aspect-ratio: 1 / 1;
}

.calendar td:hover {
  color: var(--color-primary);
  background-color: var(--color-primary-soft);
}

.calendar td.today {
  color: var(--color-primary);
  font-weight: 700;
  background-color: var(--color-primary-soft);
}

.calendar td.selected {
  color: var(--color-on-primary);
  background-color: var(--color-primary);
}

.calendar td.selected:hover {
  background-color: var(--color-primary-hover);
}

.calendar td.other-month {
  color: var(--color-muted);
  opacity: 0.55;
}

.ring-left,
.ring-right {
  position: absolute;
  bottom: -12px;
  z-index: 2;
}

.ring-left {
  left: var(--space-3);
}

.ring-right {
  right: var(--space-3);
}

.ring-left::before,
.ring-right::before {
  content: '';
  display: inline-block;
  width: 10px;
  height: 28px;
  border-radius: var(--radius-tag);
  background: var(--bg-card);
  box-shadow: var(--shadow-xs);
}
</style>
