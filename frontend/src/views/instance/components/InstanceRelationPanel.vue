<template>
  <div class="relation-panel" v-loading="cache?.loading">
    <template v-if="cache?.groups?.length">
      <div class="relation-panel-header">
        <el-tabs v-model="cache.activeTab" @tab-change="(id) => onTabChange(Number(id))" class="relation-tabs-inline">
          <el-tab-pane v-for="g in cache.groups" :key="g.model_id" :name="String(g.model_id)">
            <template #label>
              <span class="tab-label">
                <span :class="['tab-direction', g.direction]">{{ g.direction === 'source' ? '→' : '←' }}</span>
                {{ g.model_display }}
                <el-badge :value="g.count" class="tab-badge" />
              </span>
            </template>
          </el-tab-pane>
        </el-tabs>
        <div class="relation-panel-actions">
          <el-button size="small" type="primary" @click="showAddRelationDialog"><el-icon><Plus /></el-icon>添加关系</el-button>
          <el-button size="small" type="danger" :disabled="!currentTabSelectedIds.length" @click="handleBatchDelete">批量删除 ({{ currentTabSelectedIds.length }})</el-button>
        </div>
      </div>

      <!-- 当前 Tab 的表格内容 -->
      <template v-for="g in cache.groups" :key="'content-' + g.model_id">
        <div v-if="String(g.model_id) === cache.activeTab">
          <el-table
            :data="paginatedInstances"
            size="small"
            stripe
            highlight-current-row
            row-key="id"
            v-loading="cache.tabData?.[g.model_id]?.loading"
          >
            <el-table-column width="40">
              <template #header>
                <el-checkbox
                  :model-value="isAllSelected"
                  :indeterminate="isIndeterminate"
                  @change="toggleSelectAll"
                />
              </template>
              <template #default="{ row: inst }">
                <el-checkbox
                  :model-value="isInstanceSelected(inst.id)"
                  @change="(val) => toggleInstanceSelection(inst.id, val)"
                />
              </template>
            </el-table-column>
            <el-table-column prop="id" label="ID" width="60" />
            <el-table-column
              v-for="f in (cache.tabData?.[g.model_id]?.fields || [])"
              :key="f.alias"
              :label="f.name"
              show-overflow-tooltip
              min-width="100"
            >
              <template #default="{ row: inst }">{{ inst.data?.[f.alias] ?? '-' }}</template>
            </el-table-column>
            <el-table-column prop="created_at" label="创建时间" width="170" />
            <el-table-column label="操作" width="80" fixed="right">
              <template #default="{ row: inst }">
                <el-button link type="danger" size="small" @click="handleDeleteSingle(inst.id)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="relation-pagination">
            <el-pagination
              v-model:current-page="currentPage"
              v-model:page-size="currentPageSize"
              :total="currentTabInstances.length"
              :page-sizes="[10, 20, 50]"
              layout="total, sizes, prev, pager, next"
              small
              background
            />
          </div>
        </div>
      </template>
    </template>

    <template v-else-if="!cache?.loading">
      <div class="relation-empty">未定义模型关系，请先在模型管理中配置</div>
    </template>

    <!-- 添加关系弹窗 -->
    <el-dialog v-model="relDialogVisible" title="新建实例关系" width="420px">
      <el-form :model="relForm" label-width="80px">
        <el-form-item label="当前实例">
          <el-input :model-value="relForm.source_display" disabled />
        </el-form-item>
        <el-form-item label="关联模型">
          <el-input :model-value="relForm.related_model_display" disabled />
        </el-form-item>
        <el-form-item label="选择实例" required>
          <el-select v-model="relForm.target_instance_ids" placeholder="选择要关联的实例" style="width: 100%" multiple filterable :loading="targetInstancesLoading">
            <el-option v-for="inst in targetInstances" :key="inst.id" :label="`#${inst.id} ${getInstanceLabel(inst)}`" :value="inst.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="relDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleCreateRelation" :loading="relSaving">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { listInstance } from '../../../api/instance'
import { createInstanceRelation, deleteInstanceRelationByKeys } from '../../../api/instanceRelation'

const props = defineProps({
  instanceId: { type: Number, required: true },
  cache: { type: Object, default: null },
  currentModel: { type: Object, default: null },
  modelRelations: { type: Array, default: () => [] },
  allModels: { type: Array, default: () => [] },
  tabChangeHandler: { type: Function, default: null },
})

const emit = defineEmits(['relations-updated'])

// 分页状态（响应式绑定到 cache.tabData）
const currentPage = computed({
  get: () => {
    const tab = props.cache?.activeTab
    return tab ? (props.cache.tabData?.[Number(tab)]?.page || 1) : 1
  },
  set: (val) => {
    const tab = props.cache?.activeTab
    if (tab && props.cache.tabData?.[Number(tab)]) {
      props.cache.tabData[Number(tab)].page = val
    }
  },
})

const currentPageSize = computed({
  get: () => {
    const tab = props.cache?.activeTab
    return tab ? (props.cache.tabData?.[Number(tab)]?.pageSize || 10) : 10
  },
  set: (val) => {
    const tab = props.cache?.activeTab
    if (tab && props.cache.tabData?.[Number(tab)]) {
      props.cache.tabData[Number(tab)].pageSize = val
    }
  },
})

const currentTabInstances = computed(() => {
  const tab = props.cache?.activeTab
  if (!tab) return []
  return props.cache.tabData?.[Number(tab)]?.instances || []
})

const paginatedInstances = computed(() => {
  const instances = currentTabInstances.value
  const size = currentPageSize.value
  const start = (currentPage.value - 1) * size
  return instances.slice(start, start + size)
})

const currentTabSelectedIds = computed(() => {
  const tab = props.cache?.activeTab
  if (!tab) return []
  return props.cache.tabData?.[Number(tab)]?.selectedIds || []
})

// 复选框管理
function isInstanceSelected(instId) {
  return currentTabSelectedIds.value.includes(instId)
}

const isAllSelected = computed(() => {
  const pageInstances = paginatedInstances.value
  return pageInstances.length > 0 && pageInstances.every(inst => currentTabSelectedIds.value.includes(inst.id))
})

const isIndeterminate = computed(() => {
  const pageInstances = paginatedInstances.value
  const selected = pageInstances.filter(inst => currentTabSelectedIds.value.includes(inst.id))
  return selected.length > 0 && selected.length < pageInstances.length
})

function toggleInstanceSelection(instId, checked) {
  const tab = props.cache?.activeTab
  if (!tab) return
  const tabData = props.cache.tabData?.[Number(tab)]
  if (!tabData) return
  if (checked) {
    if (!tabData.selectedIds.includes(instId)) {
      tabData.selectedIds = [...tabData.selectedIds, instId]
    }
  } else {
    tabData.selectedIds = tabData.selectedIds.filter(id => id !== instId)
  }
}

function toggleSelectAll(checked) {
  const tab = props.cache?.activeTab
  if (!tab) return
  const tabData = props.cache.tabData?.[Number(tab)]
  if (!tabData) return
  const pageInstances = paginatedInstances.value
  if (checked) {
    const newIds = pageInstances.map(inst => inst.id).filter(id => !tabData.selectedIds.includes(id))
    tabData.selectedIds = [...tabData.selectedIds, ...newIds]
  } else {
    const pageIds = new Set(pageInstances.map(inst => inst.id))
    tabData.selectedIds = tabData.selectedIds.filter(id => !pageIds.has(id))
  }
}

// Tab 切换
function onTabChange(modelId) {
  if (props.tabChangeHandler) {
    props.tabChangeHandler({ id: props.instanceId }, modelId)
  }
}

// 删除单条关系
async function handleDeleteSingle(targetInstId) {
  const group = currentGroup.value
  if (!group) return
  await ElMessageBox.confirm(`确定删除实例 #${props.instanceId} 与 #${targetInstId} 的关系？`, '确认删除', { type: 'warning' })
  const sourceModelId = group.direction === 'source' ? props.currentModel.id : group.model_id
  const targetModelId = group.direction === 'source' ? group.model_id : props.currentModel.id
  const sourceId = group.direction === 'source' ? props.instanceId : targetInstId
  const targetId = group.direction === 'source' ? targetInstId : props.instanceId
  await deleteInstanceRelationByKeys({ source_model_id: sourceModelId, target_model_id: targetModelId, source_id: sourceId, target_id: targetId })
  ElMessage.success('删除成功')
  removeRelationFromCache(group, [targetInstId])
}

// 批量删除
async function handleBatchDelete() {
  const group = currentGroup.value
  if (!group) return
  const ids = currentTabSelectedIds.value
  if (!ids.length) return
  await ElMessageBox.confirm(`确定删除选中的 ${ids.length} 条关系？`, '确认删除', { type: 'warning' })
  const succeeded = []
  for (const targetInstId of ids) {
    const sourceModelId = group.direction === 'source' ? props.currentModel.id : group.model_id
    const targetModelId = group.direction === 'source' ? group.model_id : props.currentModel.id
    const sourceId = group.direction === 'source' ? props.instanceId : targetInstId
    const targetId = group.direction === 'source' ? targetInstId : props.instanceId
    try {
      await deleteInstanceRelationByKeys({ source_model_id: sourceModelId, target_model_id: targetModelId, source_id: sourceId, target_id: targetId })
      succeeded.push(targetInstId)
    } catch { /* skip */ }
  }
  if (succeeded.length) {
    ElMessage.success(`成功删除 ${succeeded.length} 条关系`)
    removeRelationFromCache(group, succeeded)
  } else {
    ElMessage.error('删除失败')
  }
}

// 当前激活的 group
const currentGroup = computed(() => {
  const tab = props.cache?.activeTab
  if (!tab) return null
  return props.cache.groups?.find(g => String(g.model_id) === tab) || null
})

// 从缓存中移除关系
function removeRelationFromCache(group, ids) {
  const cache = props.cache
  if (!cache) return
  const tabData = cache.tabData?.[group.model_id]
  if (tabData) {
    tabData.instances = tabData.instances.filter(inst => !ids.includes(inst.id))
    tabData.selectedIds = (tabData.selectedIds || []).filter(id => !ids.includes(id))
  }
  group.instanceIds = group.instanceIds.filter(id => !ids.includes(id))
  group.count = group.instanceIds.length
  if (group.count === 0) {
    cache.groups = cache.groups.filter(g => g.model_id !== group.model_id)
    delete cache.tabData[group.model_id]
    if (cache.groups.length) {
      cache.activeTab = String(cache.groups[0].model_id)
    }
  }
  emit('relations-updated')
}

// 添加关系弹窗
const relDialogVisible = ref(false)
const relSaving = ref(false)
const relForm = ref({ source_instance_id: null, source_display: '', related_model_id: null, related_model_display: '', target_instance_ids: [] })
const targetInstances = ref([])
const targetInstancesLoading = ref(false)

function findModelRelation(relatedModelId) {
  return props.modelRelations.find(r =>
    (r.source_id === props.currentModel.id && r.target_id === relatedModelId) ||
    (r.target_id === props.currentModel.id && r.source_id === relatedModelId)
  )
}

function getRelatedInstanceIds(modelId) {
  const cache = props.cache
  if (!cache) return new Set()
  const ids = new Set()
  for (const g of cache.groups) {
    if (g.model_id === modelId) {
      g.instanceIds.forEach(id => ids.add(id))
    }
  }
  return ids
}

function getInstanceLabel(inst) {
  if (!inst.data) return ''
  const keys = Object.keys(inst.data).slice(0, 2)
  return keys.map(k => inst.data[k]).filter(Boolean).join(', ')
}

async function showAddRelationDialog() {
  const group = currentGroup.value
  if (!group) return
  const relatedModelId = group.model_id
  const mr = findModelRelation(relatedModelId)
  const relatedModel = props.allModels.find(m => m.id === relatedModelId)
  const relatedDisplay = relatedModel ? `${relatedModel.name} (${relatedModel.alias})` : `模型#${relatedModelId}`
  relForm.value = {
    source_instance_id: props.instanceId,
    source_display: `#${props.instanceId} (模型: ${props.currentModel.name})`,
    related_model_id: relatedModelId,
    related_model_display: relatedDisplay,
    model_relation: mr,
    target_instance_ids: [],
  }
  targetInstances.value = []
  relDialogVisible.value = true
  targetInstancesLoading.value = true
  try {
    const res = await listInstance(relatedModelId, { limit: 1000 })
    const all = res.data.results || []
    const relatedIds = getRelatedInstanceIds(relatedModelId)
    targetInstances.value = all.filter(inst => !relatedIds.has(inst.id))
  } catch {
    targetInstances.value = []
  } finally {
    targetInstancesLoading.value = false
  }
}

async function handleCreateRelation() {
  if (!relForm.value.related_model_id || !relForm.value.target_instance_ids.length) return
  const mr = relForm.value.model_relation
  if (!mr) { ElMessage.error('未找到模型关系定义'); return }
  relSaving.value = true
  try {
    const currentId = props.currentModel.id
    const relatedId = relForm.value.related_model_id
    const isCurrentSource = mr.source_id === currentId
    const sourceModelId = isCurrentSource ? currentId : relatedId
    const targetModelId = isCurrentSource ? relatedId : currentId
    const sourceInstanceId = relForm.value.source_instance_id
    const results = await Promise.allSettled(
      relForm.value.target_instance_ids.map(targetId =>
        createInstanceRelation({
          source_model_id: sourceModelId,
          target_model_id: targetModelId,
          source_instance_id: isCurrentSource ? sourceInstanceId : targetId,
          target_instance_id: isCurrentSource ? targetId : sourceInstanceId,
        })
      )
    )
    const failed = results.filter(r => r.status === 'rejected')
    if (failed.length) {
      ElMessage.warning(`${failed.length} 条创建失败`)
    } else {
      ElMessage.success('创建成功')
    }
    relDialogVisible.value = false
    emit('relations-updated')
  } catch {
    ElMessage.error('创建失败')
  } finally {
    relSaving.value = false
  }
}
</script>

<style scoped>
.relation-panel {
  padding: 12px 20px;
  background: var(--color-muted);
  border-radius: var(--radius-md);
  margin: 4px 0;
}

.relation-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.relation-panel-header :deep(.el-tabs__header) {
  margin: 0;
}

.relation-tabs-inline {
  flex: 1;
  min-width: 0;
}

.relation-panel-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
  margin-left: 16px;
}

.tab-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tab-direction {
  font-weight: 700;
  font-size: 13px;
}

.tab-direction.source {
  color: var(--color-primary);
}

.tab-direction.target {
  color: var(--color-warning);
}

.tab-badge {
  margin-left: 4px;
}

.tab-badge :deep(.el-badge__content) {
  font-size: 10px;
}

.relation-pagination {
  display: flex;
  justify-content: center;
  margin-top: 8px;
}

.relation-empty {
  text-align: center;
  padding: 24px;
  font-size: 13px;
  color: var(--color-text-muted);
}
</style>
