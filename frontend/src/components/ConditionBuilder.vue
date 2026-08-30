<template>
  <div class="condition-builder" :class="{ 'condition-builder--compact': compact }">
    <template v-for="(idx, di) in sortedIndices" :key="idx">
      <div v-if="di > 0 && (conditions[idx].group || 1) > (conditions[sortedIndices[di - 1]].group || 1)" :class="compact ? 'or-divider-sm' : 'or-divider'">
        <span>OR</span>
      </div>
      <div :class="[compact ? 'cb-cond-row-sm' : 'cb-cond-row', { 'or-highlight': (conditions[idx].group || 1) > 1 }]">
        <el-tag v-if="(conditions[idx].group || 1) === 1" size="small" type="info">AND</el-tag>
        <el-tag v-else size="small" type="warning">OR</el-tag>
        <el-select
          v-model="conditions[idx].field"
          placeholder="字段"
          :size="compact ? 'small' : 'default'"
          :style="{ width: compact ? '100px' : '180px' }"
          filterable
          :disabled="conditions[idx].op === 'search'"
        >
          <el-option v-for="f in fields" :key="f.alias" :value="f.alias">
            <span>{{ f.name }}</span>
            <el-tag v-if="f.is_indexed" size="small" type="primary" style="margin-left: 6px">索引</el-tag>
          </el-option>
        </el-select>
        <el-select
          v-model="conditions[idx].op"
          :size="compact ? 'small' : 'default'"
          :style="{ width: compact ? '110px' : '120px' }"
          @change="v => { if (v === 'search') conditions[idx].field = '' }"
        >
          <el-option v-for="op in OPERATORS" :key="op.value" :label="op.label" :value="op.value" />
        </el-select>
        <el-input
          v-model="conditions[idx].val"
          :placeholder="conditions[idx].op === 'search' ? '全文关键词' : '值'"
          :size="compact ? 'small' : 'default'"
          :style="compact ? { flex: 1 } : { flex: 2, minWidth: '120px' }"
          @keyup.enter="$emit('search')"
        />
        <el-button
          :link="compact"
          :type="compact ? 'danger' : undefined"
          :size="compact ? 'small' : 'default'"
          :circle="!compact"
          @click="removeCondition(idx)"
        >
          <el-icon v-if="compact"><Delete /></el-icon>
        </el-button>
        <template v-if="di === sortedIndices.length - 1">
          <span v-if="!compact" class="condition-spacer"></span>
          <el-button size="small" @click="addCondition">+ 添加条件</el-button>
          <el-button size="small" @click="addOrGroup">+ 添加 OR 组</el-button>
        </template>
      </div>
    </template>
    <div v-if="sortedIndices.length === 0" :class="compact ? 'cb-actions-sm' : 'cb-actions'">
      <el-button size="small" @click="addCondition">+ 添加条件</el-button>
      <el-button size="small" @click="addOrGroup">+ 添加 OR 组</el-button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { Delete } from '@element-plus/icons-vue'
import { OPERATORS } from '../views/instance/composables/useConditionBuilder'

const props = defineProps({
  conditions: { type: Array, required: true },
  fields: { type: Array, default: () => [] },
  compact: { type: Boolean, default: false },
})

const emit = defineEmits(['update:conditions', 'search'])

const sortedIndices = computed(() => {
  const arr = props.conditions
  return arr.map((_, i) => i).sort((a, b) => (arr[a].group || 1) - (arr[b].group || 1))
})

function addCondition(group = 1) {
  const arr = [...props.conditions]
  arr.push({ group, field: '', op: 'eq', val: '' })
  emit('update:conditions', arr)
}

function addOrGroup() {
  const maxGroup = props.conditions.reduce((max, c) => Math.max(max, c.group || 1), 0)
  const arr = [...props.conditions]
  arr.push({ group: maxGroup + 1, field: '', op: 'eq', val: '' })
  emit('update:conditions', arr)
}

function removeCondition(index) {
  const arr = [...props.conditions]
  arr.splice(index, 1)
  emit('update:conditions', arr)
}
</script>

<style scoped>
.condition-builder {
  margin-bottom: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--color-border);
  max-width: 960px;
  width: 100%;
}

.condition-builder--compact {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-width: none;
  padding-top: 0;
  border-top: none;
  margin-bottom: 0;
}

.cb-cond-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 6px;
}

.cb-cond-row-sm {
  display: flex;
  align-items: center;
  gap: 4px;
}

.cb-actions {
  display: flex;
  gap: 8px;
  margin-top: 2px;
}

.cb-actions-sm {
  display: flex;
  gap: 6px;
  margin-top: 4px;
}

.condition-spacer {
  flex: 1;
}

.or-divider {
  text-align: center;
  padding: 6px 0;
  color: #e6a23c;
  font-weight: bold;
  font-size: 13px;
  letter-spacing: 2px;
}

.or-divider span {
  background: var(--color-muted);
  padding: 2px 16px;
  border-radius: 4px;
  border: 1px dashed #e6a23c;
}

.or-divider-sm {
  text-align: center;
  padding: 4px 0;
  color: #e6a23c;
  font-weight: bold;
  font-size: 11px;
  letter-spacing: 2px;
}

.or-divider-sm span {
  padding: 1px 10px;
  border-radius: 3px;
  border: 1px dashed #e6a23c;
}

.or-highlight {
  background: #fdf6ec;
  border-radius: 6px;
  padding: 4px 8px;
}

.or-highlight.cb-cond-row-sm {
  border-radius: 4px;
  padding: 2px 4px;
}
</style>
