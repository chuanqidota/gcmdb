<template>
  <div class="model-browse-tab">
    <div class="search-hero">
      <div class="search-box">
        <el-input
          v-model="modelSearch"
          placeholder="搜索模型名称、别名..."
          clearable
          class="search-input"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
      </div>
    </div>

    <div class="results-area">
      <div v-for="group in groupedModels" :key="group.id" class="model-group-section">
        <div class="model-group-header">{{ group.name }}</div>
        <div class="model-list">
          <template v-for="m in group.models" :key="m.id">
            <div
              class="model-card"
              :class="{ expanded: expandedModelId === m.id }"
              @click="toggleFields(m)"
            >
              <div class="model-card-header">
                <div class="model-card-info">
                  <span class="model-card-name">{{ m.name }}</span>
                  <el-tag size="small" type="info">{{ m.alias }}</el-tag>
                </div>
                <el-icon class="expand-icon" :class="{ rotated: expandedModelId === m.id }"><ArrowDown /></el-icon>
              </div>
              <div v-if="m.description" class="model-card-desc">{{ m.description }}</div>
            </div>
            <!-- 字段表内联展开（按分组） -->
            <div v-if="expandedModelId === m.id" class="fields-inline">
              <template v-if="modelFieldsCache[m.id]?.loading">
                <el-skeleton :rows="5" animated>
                  <template #template>
                    <div style="padding: 8px 0;">
                      <el-skeleton-item v-for="i in 5" :key="i" variant="text" style="display: block; width: 100%; height: 40px; margin-bottom: 6px;" />
                    </div>
                  </template>
                </el-skeleton>
              </template>
              <template v-else-if="modelFieldsCache[m.id]?.fieldGroups?.length">
                <div v-for="group in modelFieldsCache[m.id].fieldGroups" :key="group.name" class="field-group">
                  <div class="field-group-title">{{ group.name || '未分组' }}</div>
                  <el-table :data="group.fields" stripe size="small" :show-header="group._showHeader" highlight-current-row>
                    <el-table-column prop="alias" label="别名" width="150">
                      <template #default="{ row }">
                        <span>{{ row.alias }}</span>
                        <el-tag v-if="modelFieldsCache[m.id]?.uniqueAliases?.includes(row.alias)" size="small" type="warning" class="unique-tag">唯一</el-tag>
                        <el-tag v-if="row.is_indexed" size="small" type="primary" class="unique-tag">索引</el-tag>
                      </template>
                    </el-table-column>
                    <el-table-column prop="name" label="名称" width="150" />
                    <el-table-column prop="type" label="类型" width="100">
                      <template #default="{ row }">
                        <el-tag size="small" :type="typeTag[row.type] || 'info'">{{ row.type }}</el-tag>
                      </template>
                    </el-table-column>
                    <el-table-column prop="is_required" label="必填" width="80" align="center">
                      <template #default="{ row }">
                        <el-icon v-if="row.is_required" color="var(--color-destructive)"><CircleCheckFilled /></el-icon>
                        <span v-else>-</span>
                      </template>
                    </el-table-column>
                    <el-table-column prop="order" label="排序" width="80" align="center" />
                    <template #empty>
                      <el-empty description="暂无字段数据" />
                    </template>
                  </el-table>
                </div>
              </template>
              <template v-else>
                <div class="fields-loading">暂无字段</div>
              </template>
              <!-- 模型关系 -->
              <div v-if="modelFieldsCache[m.id]?.relations?.length" class="model-relations">
                <div class="relations-title">模型关系</div>
                <div v-for="rel in modelFieldsCache[m.id].relations" :key="rel.id" class="relation-item">
                  <span class="relation-type">{{ resolveRelation(rel).typeLabel }}</span>
                  <span class="relation-target">{{ resolveRelation(rel).targetName }}</span>
                  <span v-if="resolveRelation(rel).description" class="relation-desc">{{ resolveRelation(rel).description }}</span>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { toRef } from 'vue'
import { Search, CircleCheckFilled, ArrowDown } from '@element-plus/icons-vue'
import { useModelBrowse } from '../composables/useModelBrowse'

const props = defineProps({
  models: { type: Array, required: true },
  groups: { type: Array, required: true },
  types: { type: Array, required: true },
})

const typeTag = { string: '', number: 'success', bool: 'warning', date: 'info', datetime: 'info', json: 'danger' }

const modelsRef = toRef(props, 'models')
const groupsRef = toRef(props, 'groups')
const typesRef = toRef(props, 'types')

const { modelSearch, expandedModelId, modelFieldsCache, groupedModels, toggleFields, resolveRelation } = useModelBrowse(modelsRef, groupsRef, typesRef)
</script>

<style scoped>
.model-browse-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
}

.search-hero {
  width: 100%;
  display: flex;
  justify-content: center;
  margin-bottom: 16px;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 640px;
}

.search-input {
  flex: 1;
}

.search-input :deep(.el-input__wrapper) {
  border-radius: 24px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  padding: 4px 20px;
  height: 40px;
  transition: box-shadow 0.2s ease;
}

.search-input :deep(.el-input__wrapper:focus-within) {
  box-shadow: 0 2px 16px rgba(37, 99, 235, 0.15);
}

.results-area {
  width: 100%;
  max-width: 960px;
}

.model-group-section {
  margin-bottom: 24px;
}

.model-group-header {
  font-size: 16px;
  font-weight: 700;
  color: var(--color-text-primary);
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: 2px solid var(--color-primary);
}

.model-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.model-card {
  padding: 12px 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all 0.15s ease;
}

.model-card:hover {
  border-color: var(--color-primary);
  background: var(--color-muted);
}

.model-card.expanded {
  border-color: var(--color-primary);
  background: rgba(37, 99, 235, 0.03);
}

.model-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.model-card-info {
  display: flex;
  align-items: center;
  gap: 8px;
}

.model-card-name {
  font-weight: 600;
  color: var(--color-text-primary);
}

.model-card-desc {
  margin-top: 4px;
  font-size: 12px;
  color: var(--color-text-muted);
}

.expand-icon {
  transition: transform 0.2s ease;
  color: var(--color-text-muted);
}

.expand-icon.rotated {
  transform: rotate(180deg);
}

.fields-inline {
  margin: -2px 0 6px 0;
  padding: 12px 16px;
  border: 1px solid var(--color-primary);
  border-top: none;
  border-radius: 0 0 var(--radius-md) var(--radius-md);
  background: rgba(37, 99, 235, 0.02);
}

.fields-loading {
  text-align: center;
  padding: 16px;
  font-size: 13px;
  color: var(--color-text-muted);
}

.field-group {
  margin-bottom: 12px;
}

.field-group:last-child {
  margin-bottom: 0;
}

.field-group-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
  margin-bottom: 6px;
  padding-left: 2px;
}

.unique-tag {
  margin-left: 6px;
  vertical-align: middle;
}

.model-relations {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--color-border);
}

.relations-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
  margin-bottom: 8px;
}

.relation-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  font-size: 13px;
}

.relation-type {
  color: var(--color-primary);
  font-weight: 500;
}

.relation-target {
  font-weight: 600;
  color: var(--color-text-primary);
}

.relation-desc {
  color: var(--color-text-muted);
  font-size: 12px;
}
</style>
