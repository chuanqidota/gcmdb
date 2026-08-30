<template>
  <div class="model-manage-page">
    <el-row :gutter="16" class="main-row">
      <!-- 左侧：分组列表 -->
      <el-col :span="5" class="left-panel">
        <el-card class="group-card">
          <template #header>
            <div class="card-header">
              <span>模型分组</span>
              <el-button type="primary" size="small" @click="showGroupDialog()">
                <el-icon><Plus /></el-icon>
              </el-button>
            </div>
          </template>
          <div class="group-list">
            <div class="group-item" :class="{ active: selectedGroupId === null }" @click="selectedGroupId = null">
              <span class="group-item-name">全部模型</span>
            </div>
            <div
              v-for="g in groups" :key="g.id"
              class="group-item"
              :class="{ active: selectedGroupId === g.id }"
              @click="selectedGroupId = g.id"
            >
              <span class="group-item-name">{{ g.name }}</span>
              <div class="group-item-actions">
                <el-button link size="small" @click.stop="showGroupDialog(g)"><el-icon><Edit /></el-icon></el-button>
                <el-button link size="small" type="danger" @click.stop="handleDeleteGroup(g)"><el-icon><Delete /></el-icon></el-button>
              </div>
            </div>
            <div
              v-if="ungroupedCount"
              class="group-item"
              :class="{ active: selectedGroupId === 'ungrouped' }"
              @click="selectedGroupId = 'ungrouped'"
            >
              <span class="group-item-name">未分组</span>
              <span class="group-item-count">{{ ungroupedCount }}</span>
            </div>
          </div>
        </el-card>
      </el-col>

      <!-- 右侧：模型列表 -->
      <el-col :span="19" class="right-panel">
        <el-card>
          <template #header>
            <div class="card-header">
              <div class="header-left">
                <span class="header-title">{{ currentGroupName }}</span>
                <el-input v-model="search" placeholder="搜索模型..." style="width: 240px; margin-left: 16px" clearable @clear="loadModels" @keyup.enter="loadModels">
                  <template #prefix><el-icon><Search /></el-icon></template>
                </el-input>
              </div>
              <el-button type="primary" @click="showModelDialog()">
                <el-icon><Plus /></el-icon>新增模型
              </el-button>
            </div>
          </template>
          <el-skeleton :loading="modelsLoading" animated :count="5">
            <template #template>
              <div style="padding: 8px 0">
                <el-skeleton-item v-for="i in 5" :key="i" variant="text" style="height: 40px; margin-bottom: 4px" />
              </div>
            </template>
            <template #default>
              <el-table :data="models" stripe highlight-current-row @row-click="onRowClick" row-class-name="model-row">
                <el-table-column prop="id" label="ID" width="60" />
                <el-table-column prop="alias" label="别名" width="130" />
                <el-table-column prop="name" label="名称" width="140" />
                <el-table-column prop="description" label="描述" show-overflow-tooltip />
                <el-table-column prop="is_usable" label="状态" width="80" align="center">
                  <template #default="{ row }">
                    <el-tag :type="row.is_usable ? 'success' : 'danger'" size="small" effect="light">{{ row.is_usable ? '启用' : '停用' }}</el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="操作" width="220" fixed="right">
                  <template #default="{ row }">
                    <el-button link type="primary" @click.stop="toggleDetail(row)">{{ expandedModelId === row.id ? '收起' : '配置' }}</el-button>
                    <el-button link type="primary" @click.stop="showModelDialog(row)">编辑</el-button>
                    <el-button link type="primary" @click.stop="showMoveGroupDialog(row)">移组</el-button>
                    <el-button link type="danger" @click.stop="handleDeleteModel(row)">删除</el-button>
                  </template>
                </el-table-column>
                <template #empty>
                  <el-empty description="暂无模型，请先创建模型" :image-size="80" />
                </template>
              </el-table>
            </template>
          </el-skeleton>
          <div class="pagination-wrap">
            <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="total" :page-sizes="[10, 20, 50]" layout="total, sizes, prev, pager, next" @change="loadModels" />
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 详情 Drawer -->
    <ModelDetailDrawer
      :model-id="expandedModelId"
      :model="expandedModel"
      @close="expandedModelId = null"
      @updated="loadModels"
    />

    <!-- 分组对话框 -->
    <el-dialog v-model="groupDialogVisible" :title="editingGroup ? '编辑分组' : '新增分组'" width="420px">
      <el-form :model="groupForm" label-width="70px">
        <el-form-item label="别名" required><el-input v-model="groupForm.alias" :disabled="!!editingGroup" placeholder="英文标识，如 datacenter" /></el-form-item>
        <el-form-item label="名称" required><el-input v-model="groupForm.name" placeholder="中文名称" /></el-form-item>
        <el-form-item label="描述"><el-input v-model="groupForm.description" type="textarea" :rows="3" /></el-form-item>
        <el-form-item label="排序"><el-input-number v-model="groupForm.order" :min="0" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="groupDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="groupSaving" @click="handleSaveGroup">确定</el-button>
      </template>
    </el-dialog>

    <!-- 模型对话框 -->
    <el-dialog v-model="modelDialogVisible" :title="editingModel ? '编辑模型' : '新增模型'" width="520px">
      <el-form :model="modelForm" label-width="70px">
        <el-form-item label="分组" required>
          <el-select v-model="modelForm.group_id" placeholder="选择所属分组" style="width: 100%">
            <el-option v-for="g in groups" :key="g.id" :label="g.name" :value="g.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="别名" required><el-input v-model="modelForm.alias" :disabled="!!editingModel" placeholder="英文标识，如 host" /></el-form-item>
        <el-form-item label="名称" required><el-input v-model="modelForm.name" placeholder="中文名称" /></el-form-item>
        <el-form-item label="描述"><el-input v-model="modelForm.description" type="textarea" :rows="3" /></el-form-item>
        <el-form-item label="图标"><el-input v-model="modelForm.icon" placeholder="图标名称" /></el-form-item>
        <el-form-item label="排序"><el-input-number v-model="modelForm.order" :min="0" /></el-form-item>
        <el-form-item label="启用"><el-switch v-model="modelForm.is_usable" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="modelDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="modelSaving" @click="handleSaveModel">确定</el-button>
      </template>
    </el-dialog>

    <!-- 移动分组对话框 -->
    <el-dialog v-model="moveGroupDialogVisible" title="移动分组" width="420px">
      <el-form label-width="70px">
        <el-form-item label="目标分组">
          <el-select v-model="moveToGroupId" placeholder="选择目标分组" style="width: 100%">
            <el-option v-for="g in groups" :key="g.id" :label="g.name" :value="g.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="moveGroupDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="moveGroupSaving" @click="handleMoveGroup">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Edit, Delete, Search } from '@element-plus/icons-vue'
import { listModelGroup, createModelGroup, patchModelGroup, deleteModelGroup } from '../../api/modelGroup'
import { listModel, createModel, updateModel, deleteModel, patchModelGroupId } from '../../api/model'
import { useModelsStore } from '../../stores/models'
import ModelDetailDrawer from './components/ModelDetailDrawer.vue'

const store = useModelsStore()

// ===== 提交 Loading =====
const groupSaving = ref(false)
const modelSaving = ref(false)
const moveGroupSaving = ref(false)

// ===== 分组 =====
const groups = ref([])
const selectedGroupId = ref(null)
const ungroupedCount = ref(0)

const loadGroups = async () => {
  const res = await listModelGroup({ limit: 1000 })
  groups.value = res.data.results || []
}

const currentGroupName = computed(() => {
  if (selectedGroupId.value === null) return '全部模型'
  if (selectedGroupId.value === 'ungrouped') return '未分组'
  return groups.value.find(g => g.id === selectedGroupId.value)?.name || '模型列表'
})

// 分组对话框
const groupDialogVisible = ref(false)
const editingGroup = ref(null)
const groupForm = ref({ alias: '', name: '', description: '', order: 0 })

const showGroupDialog = (group) => {
  editingGroup.value = group || null
  groupForm.value = group
    ? { alias: group.alias, name: group.name, description: group.description, order: group.order }
    : { alias: '', name: '', description: '', order: 0 }
  groupDialogVisible.value = true
}

const handleSaveGroup = async () => {
  groupSaving.value = true
  try {
    if (editingGroup.value) {
      await patchModelGroup(editingGroup.value.id, { name: groupForm.value.name, description: groupForm.value.description })
    } else {
      await createModelGroup(groupForm.value)
    }
    groupDialogVisible.value = false
    ElMessage.success('操作成功')
    loadGroups()
    store.invalidate()
  } finally {
    groupSaving.value = false
  }
}

const handleDeleteGroup = async (group) => {
  await ElMessageBox.confirm(`确定删除分组「${group.name}」？`, '确认删除', { type: 'warning' })
  await deleteModelGroup(group.id)
  ElMessage.success('删除成功')
  if (selectedGroupId.value === group.id) selectedGroupId.value = null
  loadGroups()
  loadModels()
  store.invalidate()
}

// ===== 模型列表 =====
const models = ref([])
const modelsLoading = ref(false)
const search = ref('')
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)

const loadModels = async () => {
  modelsLoading.value = true
  try {
    const params = { search: search.value, limit: pageSize.value, offset: (page.value - 1) * pageSize.value }
    if (selectedGroupId.value === 'ungrouped') {
      params.ungrouped = true
    } else if (selectedGroupId.value !== null) {
      params.group_id = selectedGroupId.value
    }
    const res = await listModel(params)
    models.value = res.data.results || []
    total.value = res.data.count || 0
  } finally {
    modelsLoading.value = false
  }
}

const loadUngroupedCount = async () => {
  const res = await listModel({ ungrouped: true, limit: 1 })
  ungroupedCount.value = res.data.count || 0
}

watch(selectedGroupId, () => {
  page.value = 1
  loadModels()
})

// 模型对话框
const modelDialogVisible = ref(false)
const editingModel = ref(null)
const modelForm = ref({ group_id: null, alias: '', name: '', description: '', icon: '', order: 0, is_usable: true })

const showModelDialog = (row) => {
  editingModel.value = row || null
  modelForm.value = row
    ? { group_id: row.group_id, alias: row.alias, name: row.name, description: row.description, icon: row.icon, order: row.order, is_usable: row.is_usable }
    : { group_id: selectedGroupId.value && selectedGroupId.value !== 'ungrouped' ? selectedGroupId.value : null, alias: '', name: '', description: '', icon: '', order: 0, is_usable: true }
  modelDialogVisible.value = true
}

const handleSaveModel = async () => {
  modelSaving.value = true
  try {
    if (editingModel.value) {
      await updateModel(editingModel.value.id, { name: modelForm.value.name, description: modelForm.value.description, is_usable: modelForm.value.is_usable, icon: modelForm.value.icon, order: modelForm.value.order })
    } else {
      await createModel(modelForm.value)
    }
    modelDialogVisible.value = false
    ElMessage.success('操作成功')
    loadModels()
    loadUngroupedCount()
    store.invalidate()
  } finally {
    modelSaving.value = false
  }
}

const handleDeleteModel = async (row) => {
  await ElMessageBox.confirm(`确定删除模型「${row.name}」？删除后其字段和字段分组也将被删除。`, '确认删除', { type: 'warning' })
  await deleteModel(row.id)
  ElMessage.success('删除成功')
  if (expandedModelId.value === row.id) expandedModelId.value = null
  loadModels()
  loadUngroupedCount()
  store.invalidate()
}

// 移动分组
const moveGroupDialogVisible = ref(false)
const moveTargetModel = ref(null)
const moveToGroupId = ref(null)

const showMoveGroupDialog = (row) => {
  moveTargetModel.value = row
  moveToGroupId.value = row.group_id
  moveGroupDialogVisible.value = true
}

const handleMoveGroup = async () => {
  if (!moveTargetModel.value || !moveToGroupId.value) return
  moveGroupSaving.value = true
  try {
    await patchModelGroupId(moveTargetModel.value.id, { group_id: moveToGroupId.value })
    moveGroupDialogVisible.value = false
    ElMessage.success('移动成功')
    loadModels()
    loadUngroupedCount()
    store.invalidate()
  } finally {
    moveGroupSaving.value = false
  }
}

// ===== 模型详情展开 =====
const expandedModelId = ref(null)
const expandedModel = ref({})

const toggleDetail = (row) => {
  if (expandedModelId.value === row.id) {
    expandedModelId.value = null
    return
  }
  expandedModelId.value = row.id
  expandedModel.value = row
}

const onRowClick = (row) => {
  toggleDetail(row)
}

// ===== 初始化 =====
onMounted(async () => {
  try {
    await Promise.all([loadGroups(), loadModels(), loadUngroupedCount(), store.fetchModels()])
  } catch {
    // individual loaders have their own error handling
  }
})
</script>

<style scoped>
.model-manage-page {
  height: var(--page-height);
}

.main-row {
  height: 100%;
}

.left-panel {
  height: 100%;
}

.group-card {
  height: 100%;
}

.group-card :deep(.el-card__body) {
  padding: 8px 12px;
  overflow-y: auto;
  max-height: calc(var(--page-height) - 120px);
}

.right-panel {
  height: 100%;
  overflow-y: auto;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.header-title {
  font-weight: 600;
  font-size: 15px;
  color: var(--color-text-primary);
  white-space: nowrap;
}

/* 分组列表 */
.group-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.group-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s ease;
  font-size: 13px;
}

.group-item:hover {
  background: var(--color-muted);
}

.group-item.active {
  background: var(--color-primary-lighter);
}

.group-item.active .group-item-name {
  color: var(--color-primary);
  font-weight: 600;
}

.group-item-name {
  font-weight: 500;
  color: var(--color-text-primary);
}

.group-item-count {
  font-size: 11px;
  color: var(--color-text-muted);
  background: var(--color-muted);
  padding: 1px 6px;
  border-radius: 10px;
}

.group-item-actions {
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.group-item:hover .group-item-actions {
  opacity: 1;
}

/* 分页 */
.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.model-row {
  cursor: pointer;
}
</style>
