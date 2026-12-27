<template>
  <div class="admin-data-table-wrap">
    <table class="admin-data-table">
      <thead>
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            :class="col.class"
          >
            {{ col.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in data" :key="resolveKey(row)">
          <td
            v-for="col in columns"
            :key="col.key"
            :class="col.class"
          >
            <slot
              :name="`cell-${col.key}`"
              :row="row"
              :value="row[col.key]"
              :index="index"
            >
              {{ row[col.key] }}
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
const props = defineProps({
  columns: {
    type: Array,
    required: true
  },
  data: {
    type: Array,
    default: () => []
  },
  rowKey: {
    type: [String, Function],
    default: 'id'
  }
})

function resolveKey(row) {
  if (typeof props.rowKey === 'function') {
    return props.rowKey(row)
  }
  return row[props.rowKey]
}
</script>

<style scoped>
.admin-data-table-wrap {
  width: 100%;
  overflow-x: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
}

.admin-data-table {
  width: 100%;
  min-width: 560px;
  border-collapse: collapse;
  font-size: var(--font-size-sm);
}

.admin-data-table th,
.admin-data-table td {
  padding: var(--space-3);
  text-align: left;
  vertical-align: middle;
  border-bottom: 1px solid var(--color-border);
}

.admin-data-table th {
  background: var(--color-primary-soft);
  color: var(--color-heading);
  font-weight: 600;
  white-space: nowrap;
}

.admin-data-table tbody tr {
  transition: background-color 0.15s ease;
}

.admin-data-table tbody tr:hover {
  background: var(--bg-hover);
}

.admin-data-table tbody tr:last-child td {
  border-bottom: none;
}

.admin-data-table :deep(.text-center) {
  text-align: center;
}
</style>
