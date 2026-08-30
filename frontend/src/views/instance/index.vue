<template>
  <div class="instance-page">
    <el-row :gutter="20">
      <el-col :span="treeCollapsed ? 1 : 5">
        <el-card class="model-tree-card" :class="{ collapsed: treeCollapsed }">
          <template #header>
            <div class="tree-header">
              <span v-show="!treeCollapsed">选择模型</span>
              <el-icon class="tree-collapse-btn" @click="treeCollapsed = !treeCollapsed">
                <Fold v-if="!treeCollapsed" /><Expand v-else />
              </el-icon>
            </div>
          </template>
          <template v-if="!treeCollapsed">
            <el-input v-model="modelSearch" placeholder="搜索模型..." clearable size="small" style="margin-bottom: 12px">
              <template #prefix><el-icon><Search /></el-icon></template>
            </el-input>
            <el-tree
              :data="treeData"
              :props="{ label: 'name', children: 'children' }"
              :filter-node-method="filterNode"
              node-key="id"
              ref="treeRef"
              highlight-current
              @node-click="onNodeClick"
              class="model-tree"
            />
          </template>
        </el-card>
      </el-col>
      <el-col :span="treeCollapsed ? 23 : 19">
        <el-card v-if="!currentModel">
          <el-empty description="请在左侧选择一个模型查看实例" />
        </el-card>
        <el-card v-else>
          <template #header>
            <div class="card-header">
              <div class="card-header-left">
                <span class="card-title">{{ currentModel.name }}</span>
                <el-tag size="small" type="info">{{ currentModel.alias }}</el-tag>
              </div>
              <div class="card-header-right">
                <el-button type="primary" size="small" @click="showCreateDialog">
                  <el-icon><Plus /></el-icon>新增
                </el-button>
                <el-button type="danger" size="small" :disabled="!selectedIds.length" @click="handleMulDelete">
                  <el-icon><Delete /></el-icon>批量删除 ({{ selectedIds.length }})
                </el-button>
              </div>
            </div>
          </template>

          <!-- 条件构建器 -->
          <div class="condition-builder-section">
            <div class="cond-search-row">
              <el-input v-model="globalSearch" placeholder="全局搜索所有字段..." clearable @keyup.enter="loadInstances" size="small" class="cond-search-input">
                <template #prefix><el-icon><Search /></el-icon></template>
              </el-input>
              <el-button type="primary" size="small" @click="loadInstances" :loading="loading">搜索</el-button>
              <el-button size="small" @click="resetAll">重置</el-button>
            </div>
            <ConditionBuilder v-model:conditions="conditions" :fields="modelFields" @search="loadInstances" />
          </div>

          <el-skeleton :loading="loading" animated :rows="5" :throttle="{ leading: 300, trailing: 200 }">
            <template #template>
              <el-skeleton-item variant="text" style="width: 30%; margin-bottom: 12px" />
              <div v-for="i in 5" :key="i" style="display: flex; gap: 12px; margin-bottom: 16px">
                <el-skeleton-item variant="text" style="width: 5%" />
                <el-skeleton-item variant="text" style="width: 8%" />
                <el-skeleton-item variant="text" style="width: 20%" />
                <el-skeleton-item variant="text" style="width: 20%" />
                <el-skeleton-item variant="text" style="width: 20%" />
                <el-skeleton-item variant="text" style="width: 15%" />
              </div>
            </template>
            <template #default>
          <el-table :data="instances" stripe v-loading="loading" highlight-current-row @selection-change="onSelectionChange" @expand-change="onExpandChange" style="margin-top: 12px" row-key="id">
            <el-table-column type="expand" width="45">
              <template #default="{ row }">
                <InstanceRelationPanel
                  :instance-id="row.id"
                  :cache="relationCache[row.id]"
                  :current-model="currentModel"
                  :model-relations="modelRelations"
                  :all-models="allModels"
                  :tab-change-handler="onTabChange"
                  @relations-updated="() => loadRelations(row)"
                />
              </template>
            </el-table-column>
            <el-table-column type="selection" width="45" />
            <el-table-column prop="id" label="ID" width="60" />
            <el-table-column v-for="col in tableColumns" :key="col.alias" :label="col.name" show-overflow-tooltip min-width="120">
              <template #default="{ row }">{{ row.data?.[col.alias] ?? '-' }}</template>
            </el-table-column>
            <el-table-column prop="created_at" label="创建时间" width="170" />
            <el-table-column label="操作" width="130" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="showEditDialog(row)">编辑</el-button>
                <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="暂无实例数据，请先选择一个模型" />
            </template>
          </el-table>
            </template>
          </el-skeleton>
          <div class="pagination-wrap">
            <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="total" :page-sizes="[10, 20, 50]" layout="total, sizes, prev, pager, next" @change="loadInstances" />
          </div>
        </el-card>
      </el-col>
    </el-row>

    <InstanceDialogs
      v-model:dialogVisible="dialogVisible"
      :editing-instance="editingInstance"
      :instance-form="instanceForm"
      :model-fields="modelFields"
      :saving="saving"
      @save-instance="handleSave"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Delete, Search, Fold, Expand } from '@element-plus/icons-vue'
import { retrieveModel } from '../../api/model'
import { listModelGroup } from '../../api/modelGroup'
import { listModelRelation } from '../../api/modelRelation'
import { listInstance, retrieveInstance, createInstance, updateInstance, deleteInstance } from '../../api/instance'
import { sourceTargetRelation, targetSourceRelation } from '../../api/instanceRelation'
import { searchInstance } from '../../api/search'
import { useConditionBuilder } from './composables/useConditionBuilder'
import { useModelsStore } from '../../stores/models'
import ConditionBuilder from '../../components/ConditionBuilder.vue'
import InstanceRelationPanel from './components/InstanceRelationPanel.vue'
import InstanceDialogs from './components/InstanceDialogs.vue'

const store = useModelsStore()
const treeRef = ref(null)
const treeCollapsed = ref(false)
const modelSearch = ref('')
const treeData = ref([])
const currentModel = ref(null)
const modelFields = ref([])
const instances = ref([])
const loading = ref(false)
const globalSearch = ref('')
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)
const selectedIds = ref([])
const dialogVisible = ref(false)
const editingInstance = ref(null)
const instanceForm = ref({})
const saving = ref(false)

// ===== 实例关系 =====
const relationCache = ref({})
const allModels = ref([])
const modelRelations = ref([])

// 条件构建器
const { conditions, resetConditions, buildWhere } = useConditionBuilder()

const tableColumns = computed(() => modelFields.value.slice(0, 6))

const resetAll = () => {
  resetConditions()
  globalSearch.value = ''
  loadInstances()
}

const filterNode = (value, data) => {
  if (!value) return true
  return data.name.includes(value)
}

watch(modelSearch, (val) => { treeRef.value?.filter(val) })

const onNodeClick = async (data) => {
  if (!data.isModel) return
  currentModel.value = data
  const [modelRes, relRes] = await Promise.all([
    retrieveModel(data.id),
    listModelRelation({ source_id: data.id }),
  ])
  modelFields.value = (modelRes.data.groups || []).flatMap((g) => g.fields || [])
  modelRelations.value = relRes.data.results || []
  page.value = 1
  relationCache.value = {}
  conditions.value = []
  globalSearch.value = ''
  loadInstances()
}

const loadInstances = async () => {
  if (!currentModel.value) return
  loading.value = true
  try {
    const allConditions = [...conditions.value]
    if (globalSearch.value) {
      allConditions.push({ group: 1, field: '', op: 'search', val: globalSearch.value })
    }
    const where = buildWhere(allConditions)

    if (where.length) {
      const body = {
        model: currentModel.value.alias,
        __condition: {
          where,
          limit: pageSize.value,
          offset: (page.value - 1) * pageSize.value,
          order: ['-id'],
        },
      }
      const res = await searchInstance(body)
      instances.value = res.data?.results || []
      total.value = res.data?.count || 0
    } else {
      const params = { limit: pageSize.value, offset: (page.value - 1) * pageSize.value }
      const res = await listInstance(currentModel.value.id, params)
      instances.value = res.data.results
      total.value = res.data.count
    }
  } finally {
    loading.value = false
  }
}

const onSelectionChange = (rows) => { selectedIds.value = rows.map((r) => r.id) }

const showCreateDialog = () => {
  editingInstance.value = null
  const form = {}
  modelFields.value.forEach((f) => { form[f.alias] = f.type === 'bool' ? false : f.type === 'number' ? 0 : '' })
  instanceForm.value = form
  dialogVisible.value = true
}

const showEditDialog = (row) => {
  editingInstance.value = row
  instanceForm.value = { ...row.data }
  dialogVisible.value = true
}

const handleSave = async () => {
  saving.value = true
  try {
    if (editingInstance.value) {
      await updateInstance(editingInstance.value.id, { data: instanceForm.value })
    } else {
      await createInstance({ model_id: currentModel.value.id, data: instanceForm.value })
    }
    dialogVisible.value = false
    ElMessage.success('操作成功')
    loadInstances()
  } catch {
    // error shown by interceptor
  } finally {
    saving.value = false
  }
}

const handleDelete = async (row) => {
  await ElMessageBox.confirm('确定删除该实例？', '确认删除', { type: 'warning' })
  await deleteInstance(row.id)
  ElMessage.success('删除成功')
  loadInstances()
}

const handleMulDelete = async () => {
  await ElMessageBox.confirm(`确定删除选中的 ${selectedIds.value.length} 条实例？`, '确认批量删除', { type: 'warning' })
  const results = await Promise.allSettled(selectedIds.value.map((id) => deleteInstance(id)))
  const failed = results.filter(r => r.status === 'rejected')
  if (failed.length) {
    ElMessage.warning(`${failed.length} 条删除失败`)
  } else {
    ElMessage.success('批量删除成功')
  }
  loadInstances()
}

// ===== 展开行加载 =====
const onExpandChange = (row, expanded) => {
  if (expanded.length && !relationCache.value[row.id]) {
    loadRelations(row)
  }
}

const loadRelations = async (row) => {
  const existing = relationCache.value[row.id]
  const activeTab = existing?.activeTab || ''
  const tabData = { ...(existing?.tabData || {}) }
  if (activeTab && tabData[activeTab]) {
    delete tabData[activeTab]
  }
  relationCache.value[row.id] = { groups: [], loading: true, activeTab, tabData }
  try {
    const [srcRes, tgtRes] = await Promise.all([
      sourceTargetRelation(row.id),
      targetSourceRelation(row.id),
    ])

    const instanceGroupMap = new Map()
    for (const g of (srcRes.data || [])) {
      instanceGroupMap.set(g.model_id, { direction: 'source', ...g, instanceIds: g.instances })
    }
    for (const g of (tgtRes.data || [])) {
      instanceGroupMap.set(g.model_id, { direction: 'target', ...g, instanceIds: g.instances })
    }

    const groups = []
    for (const mr of modelRelations.value) {
      const isSource = mr.source_id === currentModel.value.id
      const relatedModelId = isSource ? mr.target_id : mr.source_id
      const direction = isSource ? 'source' : 'target'
      const existingGroup = instanceGroupMap.get(relatedModelId)
      if (existingGroup) {
        groups.push(existingGroup)
      } else {
        const relatedModel = allModels.value.find(m => m.id === relatedModelId)
        groups.push({
          direction,
          model_id: relatedModelId,
          model_display: relatedModel ? relatedModel.name : `模型#${relatedModelId}`,
          count: 0,
          instanceIds: [],
        })
      }
    }

    relationCache.value[row.id].groups = groups
    relationCache.value[row.id].loading = false

    if (groups.length) {
      const tabToLoad = groups.find(g => String(g.model_id) === activeTab) ? activeTab : String(groups[0].model_id)
      relationCache.value[row.id].activeTab = tabToLoad
      onTabChange(row, Number(tabToLoad))
    }
  } catch {
    relationCache.value[row.id] = { groups: [], loading: false, activeTab: '', tabData: {} }
  }
}

const onTabChange = async (row, modelId) => {
  const cache = relationCache.value[row.id]
  if (!cache || cache.tabData[modelId]) return

  const group = cache.groups.find(g => g.model_id === modelId)
  if (!group) return

  cache.tabData[modelId] = { fields: [], instances: [], loading: true, page: 1, pageSize: 10, selectedIds: [] }
  relationCache.value = { ...relationCache.value }

  try {
    const modelRes = await retrieveModel(modelId)
    const fields = (modelRes.data.groups || []).flatMap(g => g.fields || [])
    cache.tabData[modelId].fields = fields.slice(0, 8)

    const instResults = await Promise.allSettled(
      group.instanceIds.map(id => retrieveInstance(id))
    )
    cache.tabData[modelId].instances = instResults
      .filter(r => r.status === 'fulfilled')
      .map(r => r.value.data)
  } catch {
    // ignore
  } finally {
    cache.tabData[modelId].loading = false
    relationCache.value = { ...relationCache.value }
  }
}

// ===== 初始化 =====
const buildTree = async () => {
  await store.fetchModels()
  const gRes = await listModelGroup({ limit: 1000 })
  const groups = gRes.data.results
  allModels.value = store.models
  treeData.value = groups.map((g) => ({
    id: `g-${g.id}`,
    name: g.name,
    children: store.models.filter((m) => m.group_id === g.id).map((m) => ({ id: m.id, name: m.name, alias: m.alias, isModel: true })),
  }))
}

onMounted(buildTree)
</script>

<style scoped>
.instance-page {
  height: var(--page-height);
}

.model-tree-card {
  height: 100%;
  transition: all 0.2s ease;
}

.model-tree-card.collapsed :deep(.el-card__body) {
  padding: 0;
  display: none;
}

.model-tree-card :deep(.el-card__body) {
  padding: 12px;
}

.tree-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tree-collapse-btn {
  cursor: pointer;
  font-size: 16px;
  color: var(--color-text-secondary);
  padding: 2px;
  border-radius: 4px;
  transition: all 0.15s ease;
}

.tree-collapse-btn:hover {
  background: var(--color-muted);
  color: var(--color-primary);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.card-header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.card-header-right {
  display: flex;
  gap: 8px;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
}

.condition-builder-section {
  margin-bottom: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--color-border);
}

.cond-search-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
}

.cond-search-input {
  flex: 1;
  max-width: 360px;
}

.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
