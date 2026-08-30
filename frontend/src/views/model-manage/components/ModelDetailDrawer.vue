<template>
  <el-drawer :model-value="!!modelId" @update:model-value="(v) => { if (!v) $emit('close') }" :title="model ? `${model.name} (${model.alias})` : ''" size="85%" direction="rtl" @close="$emit('close')">
    <el-tabs v-model="detailTab">
      <!-- 字段管理 Tab -->
      <el-tab-pane label="字段" name="fields">
        <el-row :gutter="16">
          <el-col :span="6">
            <div class="field-group-list">
              <div class="field-group-header">
                <span>字段分组</span>
                <el-button size="small" type="primary" text @click="showFieldGroupDialog()"><el-icon><Plus /></el-icon></el-button>
              </div>
              <div class="group-item" :class="{ active: !selectedFieldGroup }" @click="selectedFieldGroup = null">
                <span class="group-item-name">全部字段</span>
              </div>
              <div
                v-for="g in detailData.fieldGroups" :key="g.id"
                class="group-item"
                :class="{ active: selectedFieldGroup === g.id }"
                @click="selectedFieldGroup = g.id"
              >
                <span class="group-item-name">{{ g.name }}</span>
                <div class="group-item-actions">
                  <el-button link size="small" @click.stop="showFieldGroupDialog(g)"><el-icon><Edit /></el-icon></el-button>
                  <el-button link size="small" type="danger" @click.stop="handleDeleteFieldGroup(g)"><el-icon><Delete /></el-icon></el-button>
                </div>
              </div>
            </div>
          </el-col>
          <el-col :span="18">
            <div class="card-header section-header">
              <span>字段列表</span>
              <el-button size="small" type="primary" @click="showFieldDialog()"><el-icon><Plus /></el-icon>新增字段</el-button>
            </div>
            <el-table :data="currentFields" stripe size="small" highlight-current-row>
              <el-table-column prop="id" label="ID" width="50" />
              <el-table-column prop="alias" label="别名" width="120" />
              <el-table-column prop="name" label="名称" width="120" />
              <el-table-column prop="type" label="类型" width="80">
                <template #default="{ row }"><el-tag size="small" effect="plain">{{ row.type }}</el-tag></template>
              </el-table-column>
              <el-table-column prop="is_required" label="必填" width="60" align="center">
                <template #default="{ row }">
                  <el-icon v-if="row.is_required" color="var(--color-destructive)"><CircleCheckFilled /></el-icon>
                  <span v-else>-</span>
                </template>
              </el-table-column>
              <el-table-column prop="is_indexed" label="索引" width="60" align="center">
                <template #default="{ row }">
                  <el-icon v-if="row.is_indexed" color="var(--color-primary)"><CircleCheckFilled /></el-icon>
                  <span v-else>-</span>
                </template>
              </el-table-column>
              <el-table-column prop="order" label="排序" width="60" />
              <el-table-column label="操作" width="120" fixed="right">
                <template #default="{ row }">
                  <el-button link type="primary" size="small" @click="showFieldDialog(row)">编辑</el-button>
                  <el-button link type="danger" size="small" @click="handleDeleteField(row)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-col>
        </el-row>
      </el-tab-pane>

      <!-- 唯一约束 Tab -->
      <el-tab-pane label="唯一约束" name="uniques">
        <div class="card-header section-header">
          <span>唯一约束</span>
          <el-button size="small" type="primary" @click="showUniqueDialog()"><el-icon><Plus /></el-icon>新增</el-button>
        </div>
        <el-table :data="detailData.uniques" stripe size="small" highlight-current-row v-if="detailData.uniques.length">
          <el-table-column prop="id" label="ID" width="60" />
          <el-table-column prop="fields" label="字段组合">
            <template #default="{ row }">
              <el-tag v-for="f in (row.fields || '').split(',')" :key="f" size="small" style="margin-right: 4px">{{ f }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="description" label="描述" />
          <el-table-column label="操作" width="80">
            <template #default="{ row }">
              <el-button link type="danger" size="small" @click="handleDeleteUnique(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-else description="暂无唯一约束" :image-size="48" />
      </el-tab-pane>

      <!-- 模型关系 Tab -->
      <el-tab-pane label="模型关系" name="relations">
        <div class="card-header section-header">
          <span>模型关系</span>
          <el-button size="small" type="primary" @click="showRelationDialog()"><el-icon><Plus /></el-icon>新增关系</el-button>
        </div>
        <el-table :data="detailData.relations" stripe size="small" highlight-current-row v-loading="detailData.relationsLoading">
          <el-table-column prop="id" label="ID" width="60" />
          <el-table-column prop="source_display" label="源模型" />
          <el-table-column prop="target_display" label="目标模型" />
          <el-table-column prop="type_display" label="关系类型" width="120" />
          <el-table-column prop="description" label="描述" show-overflow-tooltip />
          <el-table-column label="操作" width="80">
            <template #default="{ row }">
              <el-button link type="danger" size="small" @click="handleDeleteRelation(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- 关系类型 Tab -->
      <el-tab-pane label="关系类型" name="relationTypes">
        <div class="card-header section-header">
          <span>关系类型</span>
          <el-button size="small" type="primary" @click="showRtDialog()"><el-icon><Plus /></el-icon>新增</el-button>
        </div>
        <el-table :data="relationTypes" stripe size="small" highlight-current-row>
          <el-table-column prop="id" label="ID" width="60" />
          <el-table-column prop="name" label="名称" width="140" />
          <el-table-column prop="s2t" label="源 → 目标" />
          <el-table-column prop="t2s" label="目标 → 源" />
          <el-table-column prop="created_at" label="创建时间" width="170" />
          <el-table-column label="操作" width="120">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="showRtDialog(row)">编辑</el-button>
              <el-button link type="danger" size="small" @click="handleRtDelete(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- 字段关联 Tab -->
      <el-tab-pane label="字段关联" name="fieldRelations">
        <div class="card-header section-header">
          <span>字段关联</span>
          <el-button size="small" type="primary" @click="showFieldRelDialog()"><el-icon><Plus /></el-icon>新增关联</el-button>
        </div>
        <el-table :data="detailData.fieldRelations" stripe size="small" highlight-current-row v-loading="detailData.fieldRelationsLoading">
          <el-table-column prop="id" label="ID" width="60" />
          <el-table-column prop="source_model_display" label="源模型" width="140" />
          <el-table-column prop="source_field_display" label="源字段" width="140" />
          <el-table-column prop="target_model_display" label="目标模型" width="140" />
          <el-table-column prop="target_field_display" label="目标字段" width="140" />
          <el-table-column label="操作" width="80">
            <template #default="{ row }">
              <el-button link type="danger" size="small" @click="handleDeleteFieldRel(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-if="!detailData.fieldRelationsLoading && !detailData.fieldRelations.length" description="暂无字段关联" :image-size="48" />
      </el-tab-pane>
    </el-tabs>

    <!-- 字段分组对话框 -->
    <el-dialog v-model="fieldGroupDialogVisible" :title="editingFieldGroup ? '编辑字段分组' : '新增字段分组'" width="420px">
      <el-form :model="fieldGroupForm" label-width="60px">
        <el-form-item label="名称" required><el-input v-model="fieldGroupForm.name" placeholder="分组名称" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="fieldGroupDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="fieldGroupSaving" @click="handleSaveFieldGroup">确定</el-button>
      </template>
    </el-dialog>

    <!-- 字段对话框 -->
    <el-dialog v-model="fieldDialogVisible" :title="editingField ? '编辑字段' : '新增字段'" width="520px">
      <el-form :model="fieldForm" label-width="70px">
        <el-form-item label="别名" required><el-input v-model="fieldForm.alias" :disabled="!!editingField" placeholder="英文标识，如 hostname" /></el-form-item>
        <el-form-item label="名称" required><el-input v-model="fieldForm.name" placeholder="中文名称" /></el-form-item>
        <el-form-item label="类型" required>
          <el-select v-model="fieldForm.type" :disabled="!!editingField" style="width: 100%">
            <el-option v-for="t in fieldTypes" :key="t" :label="t" :value="t" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="fieldForm.type === 'enum'" label="选项" required>
          <el-input v-model="fieldForm.options" type="textarea" :rows="2" placeholder='JSON数组，如 ["dev","staging","prod"]' />
        </el-form-item>
        <el-form-item label="描述"><el-input v-model="fieldForm.description" placeholder="字段描述" /></el-form-item>
        <el-form-item label="分组" required>
          <el-select v-model="fieldForm.field_group_id" style="width: 100%">
            <el-option v-for="g in detailData.fieldGroups" :key="g.id" :label="g.name" :value="g.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="必填"><el-switch v-model="fieldForm.is_required" /></el-form-item>
        <el-form-item label="索引"><el-switch v-model="fieldForm.is_indexed" /></el-form-item>
        <el-form-item label="排序"><el-input-number v-model="fieldForm.order" :min="0" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="fieldDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="fieldSaving" @click="handleSaveField">确定</el-button>
      </template>
    </el-dialog>

    <!-- 唯一约束对话框 -->
    <el-dialog v-model="uniqueDialogVisible" title="新增唯一约束" width="420px">
      <el-form :model="uniqueForm" label-width="60px">
        <el-form-item label="字段" required>
          <el-select v-model="uniqueForm.fields" multiple style="width: 100%" placeholder="选择构成唯一约束的字段">
            <el-option v-for="f in detailData.allFields" :key="f.alias" :label="`${f.name} (${f.alias})`" :value="f.alias" />
          </el-select>
        </el-form-item>
        <el-form-item label="描述"><el-input v-model="uniqueForm.description" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="uniqueDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="uniqueSaving" @click="handleSaveUnique">确定</el-button>
      </template>
    </el-dialog>

    <!-- 关系对话框 -->
    <el-dialog v-model="relationDialogVisible" title="新增模型关系" width="420px">
      <el-form :model="relationForm" label-width="70px">
        <el-form-item label="源模型" required>
          <el-select v-model="relationForm.source_id" placeholder="选择源模型" style="width: 100%" filterable>
            <el-option v-for="m in allModelsForSelect" :key="m.id" :label="`${m.name} (${m.alias})`" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="目标模型" required>
          <el-select v-model="relationForm.target_id" placeholder="选择目标模型" style="width: 100%" filterable>
            <el-option v-for="m in targetModelOptions" :key="m.id" :label="`${m.name} (${m.alias})`" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="关系类型" required>
          <el-select v-model="relationForm.type_id" placeholder="选择关系类型" style="width: 100%">
            <el-option v-for="t in relationTypes" :key="t.id" :label="`${t.name} (${t.s2t})`" :value="t.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="描述"><el-input v-model="relationForm.description" type="textarea" :rows="3" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="relationDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="relationSaving" @click="handleSaveRelation">确定</el-button>
      </template>
    </el-dialog>

    <!-- 关系类型对话框 -->
    <el-dialog v-model="rtDialogVisible" :title="rtEditing ? '编辑关系类型' : '新增关系类型'" width="420px">
      <el-form :model="rtForm" label-width="70px">
        <el-form-item label="名称" required>
          <el-input v-model="rtForm.name" placeholder="如：运行、部署、依赖" />
        </el-form-item>
        <el-form-item label="源→目标" required>
          <el-input v-model="rtForm.s2t" placeholder="如：运行在" />
        </el-form-item>
        <el-form-item label="目标→源" required>
          <el-input v-model="rtForm.t2s" placeholder="如：被运行于" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="rtDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="rtSaving" @click="handleRtSave">确定</el-button>
      </template>
    </el-dialog>

    <!-- 字段关联对话框 -->
    <el-dialog v-model="fieldRelDialogVisible" title="新增字段关联" width="520px">
      <el-form :model="fieldRelForm" label-width="70px">
        <el-form-item label="源模型">
          <el-input :model-value="model ? `${model.name} (${model.alias})` : ''" disabled />
        </el-form-item>
        <el-form-item label="源字段" required>
          <el-select v-model="fieldRelForm.source_field_id" placeholder="选择源字段" style="width: 100%" filterable>
            <el-option v-for="f in detailData.allFields" :key="f.id" :label="`${f.name} (${f.alias})`" :value="f.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="目标模型" required>
          <el-select v-model="fieldRelForm.target_model_id" placeholder="选择目标模型" style="width: 100%" filterable @change="onTargetModelChange">
            <el-option v-for="m in targetModelsForFieldRel" :key="m.id" :label="`${m.name} (${m.alias})`" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="目标字段" required>
          <el-select v-model="fieldRelForm.target_field_id" placeholder="选择目标字段" style="width: 100%" filterable :disabled="!fieldRelForm.target_model_id">
            <el-option v-for="f in targetModelFields" :key="f.id" :label="`${f.name} (${f.alias})`" :value="f.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="fieldRelDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="fieldRelSaving" @click="handleSaveFieldRel">确定</el-button>
      </template>
    </el-dialog>
  </el-drawer>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Edit, Delete, CircleCheckFilled } from '@element-plus/icons-vue'
import { listModel, retrieveModel } from '../../../api/model'
import { listModelRelation, createModelRelation, deleteModelRelation } from '../../../api/modelRelation'
import { listModelRelationType, createModelRelationType, updateModelRelationType, deleteModelRelationType } from '../../../api/modelRelationType'
import { createModelField, updateModelField, deleteModelField } from '../../../api/modelField'
import { createModelFieldGroup, updateModelFieldGroup, deleteModelFieldGroup } from '../../../api/modelFieldGroup'
import { listModelFieldUnique, createModelFieldUnique, deleteModelFieldUnique } from '../../../api/modelFieldUnique'
import { listModelFieldRelation, createModelFieldRelation, deleteModelFieldRelation } from '../../../api/modelFieldRelation'

const props = defineProps({
  modelId: { type: Number, default: null },
  model: { type: Object, default: null },
})

const emit = defineEmits(['close', 'updated'])

const fieldTypes = ['string', 'number', 'bool', 'date', 'datetime', 'json', 'enum']

// ===== 提交 Loading =====
const fieldGroupSaving = ref(false)
const fieldSaving = ref(false)
const uniqueSaving = ref(false)
const relationSaving = ref(false)
const rtSaving = ref(false)
const fieldRelSaving = ref(false)

// ===== 详情状态 =====
const detailTab = ref('fields')
const selectedFieldGroup = ref(null)

const detailData = ref({
  fieldGroups: [],
  allFields: [],
  uniques: [],
  relations: [],
  relationsLoading: false,
  fieldRelations: [],
  fieldRelationsLoading: false,
})

const currentFields = computed(() => {
  if (!selectedFieldGroup.value) return detailData.value.allFields
  return detailData.value.allFields.filter(f => f.field_group_id === selectedFieldGroup.value)
})

// ===== 数据加载 =====
watch(() => props.modelId, async (id) => {
  if (!id) return
  detailTab.value = 'fields'
  selectedFieldGroup.value = null
  try {
    await Promise.all([loadDetail(id), loadRelationOptions()])
  } catch {
    // loadDetail/loadRelationOptions have internal error handling
  }
}, { immediate: true })

const loadDetail = async (modelId) => {
  try {
    const res = await retrieveModel(modelId)
    const d = res.data
    detailData.value.fieldGroups = (d.groups || []).map(g => ({ id: g.group.id, name: g.group.name, order: g.group.order }))
    detailData.value.allFields = (d.groups || []).flatMap(g => g.fields || [])
  } catch {
    detailData.value.fieldGroups = []
    detailData.value.allFields = []
  }
  try {
    const uRes = await listModelFieldUnique(modelId)
    detailData.value.uniques = uRes.data || []
  } catch {
    detailData.value.uniques = []
  }
  loadRelations(modelId)
  loadFieldRelations(modelId)
}

const loadRelations = async (modelId) => {
  detailData.value.relationsLoading = true
  try {
    const res = await listModelRelation({ source_id: modelId, limit: 1000 })
    detailData.value.relations = res.data.results || []
  } catch {
    detailData.value.relations = []
  } finally {
    detailData.value.relationsLoading = false
  }
}

const loadFieldRelations = async (modelId) => {
  detailData.value.fieldRelationsLoading = true
  try {
    const res = await listModelFieldRelation(modelId)
    detailData.value.fieldRelations = res.data || []
  } catch {
    detailData.value.fieldRelations = []
  } finally {
    detailData.value.fieldRelationsLoading = false
  }
}

// ===== 关系选项 =====
const allModelsForSelect = ref([])
const relationTypes = ref([])

const targetModelOptions = computed(() => {
  const sourceId = props.modelId
  const existingTargetIds = new Set((detailData.value.relations || []).map(r => r.target_id))
  return allModelsForSelect.value.filter(m => m.id !== sourceId && !existingTargetIds.has(m.id))
})

const loadRelationOptions = async () => {
  const [m, t] = await Promise.all([
    listModel({ limit: 1000 }),
    listModelRelationType({ limit: 1000 }),
  ])
  allModelsForSelect.value = m.data.results || []
  relationTypes.value = t.data.results || []
}

// ===== 字段分组 CRUD =====
const fieldGroupDialogVisible = ref(false)
const editingFieldGroup = ref(null)
const fieldGroupForm = ref({ name: '' })

const showFieldGroupDialog = (group) => {
  editingFieldGroup.value = group || null
  fieldGroupForm.value = group ? { name: group.name } : { name: '' }
  fieldGroupDialogVisible.value = true
}

const handleSaveFieldGroup = async () => {
  fieldGroupSaving.value = true
  try {
    if (editingFieldGroup.value) {
      await updateModelFieldGroup(editingFieldGroup.value.id, { name: fieldGroupForm.value.name })
    } else {
      await createModelFieldGroup({ model_id: props.modelId, name: fieldGroupForm.value.name })
    }
    fieldGroupDialogVisible.value = false
    ElMessage.success('操作成功')
    loadDetail(props.modelId)
    emit('updated')
  } finally {
    fieldGroupSaving.value = false
  }
}

const handleDeleteFieldGroup = async (group) => {
  await ElMessageBox.confirm(`确定删除分组「${group.name}」？`, '确认删除', { type: 'warning' })
  await deleteModelFieldGroup(group.id)
  ElMessage.success('删除成功')
  if (selectedFieldGroup.value === group.id) selectedFieldGroup.value = null
  loadDetail(props.modelId)
  emit('updated')
}

// ===== 字段 CRUD =====
const fieldDialogVisible = ref(false)
const editingField = ref(null)
const fieldForm = ref({ alias: '', name: '', type: 'string', description: '', options: '', is_required: false, is_indexed: false, order: 0, field_group_id: null })

const showFieldDialog = (field) => {
  editingField.value = field || null
  fieldForm.value = field
    ? { alias: field.alias, name: field.name, type: field.type, description: field.description || '', options: field.options || '', is_required: field.is_required, is_indexed: field.is_indexed, order: field.order, field_group_id: field.field_group_id }
    : { alias: '', name: '', type: 'string', description: '', options: '', is_required: false, is_indexed: false, order: 0, field_group_id: selectedFieldGroup.value || detailData.value.fieldGroups[0]?.id }
  fieldDialogVisible.value = true
}

const handleSaveField = async () => {
  fieldSaving.value = true
  try {
    if (editingField.value) {
      await updateModelField(editingField.value.id, { field_group_id: fieldForm.value.field_group_id, name: fieldForm.value.name, is_required: fieldForm.value.is_required, is_indexed: fieldForm.value.is_indexed, order: fieldForm.value.order })
    } else {
      await createModelField({ ...fieldForm.value, model_id: props.modelId })
    }
    fieldDialogVisible.value = false
    ElMessage.success('操作成功')
    loadDetail(props.modelId)
    emit('updated')
  } finally {
    fieldSaving.value = false
  }
}

const handleDeleteField = async (field) => {
  await ElMessageBox.confirm(`确定删除字段「${field.name}」？`, '确认删除', { type: 'warning' })
  await deleteModelField(field.id)
  ElMessage.success('删除成功')
  loadDetail(props.modelId)
  emit('updated')
}

// ===== 唯一约束 CRUD =====
const uniqueDialogVisible = ref(false)
const uniqueForm = ref({ fields: [], description: '' })

const showUniqueDialog = () => {
  uniqueForm.value = { fields: [], description: '' }
  uniqueDialogVisible.value = true
}

const handleSaveUnique = async () => {
  uniqueSaving.value = true
  try {
    await createModelFieldUnique({ model_id: props.modelId, fields: uniqueForm.value.fields.join(','), description: uniqueForm.value.description })
    uniqueDialogVisible.value = false
    ElMessage.success('创建成功')
    loadDetail(props.modelId)
    emit('updated')
  } finally {
    uniqueSaving.value = false
  }
}

const handleDeleteUnique = async (row) => {
  await ElMessageBox.confirm('确定删除该唯一约束？', '确认删除', { type: 'warning' })
  await deleteModelFieldUnique(row.id)
  ElMessage.success('删除成功')
  loadDetail(props.modelId)
  emit('updated')
}

// ===== 模型关系 CRUD =====
const relationDialogVisible = ref(false)
const relationForm = ref({ source_id: null, target_id: null, type_id: null, description: '' })

const showRelationDialog = () => {
  relationForm.value = { source_id: props.modelId, target_id: null, type_id: null, description: '' }
  relationDialogVisible.value = true
}

const handleSaveRelation = async () => {
  relationSaving.value = true
  try {
    await createModelRelation(relationForm.value)
    relationDialogVisible.value = false
    ElMessage.success('创建成功')
    loadRelations(props.modelId)
    emit('updated')
  } finally {
    relationSaving.value = false
  }
}

const handleDeleteRelation = async (row) => {
  await ElMessageBox.confirm('确定删除该关系？', '确认删除', { type: 'warning' })
  await deleteModelRelation(row.id)
  ElMessage.success('删除成功')
  loadRelations(props.modelId)
  emit('updated')
}

// ===== 关系类型 CRUD =====
const rtDialogVisible = ref(false)
const rtEditing = ref(null)
const rtForm = ref({ name: '', s2t: '', t2s: '' })

const showRtDialog = (row) => {
  rtEditing.value = row || null
  rtForm.value = row ? { name: row.name, s2t: row.s2t, t2s: row.t2s } : { name: '', s2t: '', t2s: '' }
  rtDialogVisible.value = true
}

const handleRtSave = async () => {
  rtSaving.value = true
  try {
    if (rtEditing.value) {
      await updateModelRelationType(rtEditing.value.id, rtForm.value)
    } else {
      await createModelRelationType(rtForm.value)
    }
    rtDialogVisible.value = false
    ElMessage.success('操作成功')
    loadRelationOptions()
  } finally {
    rtSaving.value = false
  }
}

const handleRtDelete = async (row) => {
  await ElMessageBox.confirm(`确定删除「${row.name}」？`, '确认删除', { type: 'warning' })
  await deleteModelRelationType(row.id)
  ElMessage.success('删除成功')
  loadRelationOptions()
}

// ===== 字段关联 CRUD =====
const fieldRelDialogVisible = ref(false)
const fieldRelForm = ref({ source_field_id: null, target_model_id: null, target_field_id: null })
const targetModelFields = ref([])

const targetModelsForFieldRel = computed(() => {
  const relationTargetIds = new Set((detailData.value.relations || []).map(r => r.target_id))
  const relationSourceIds = new Set((detailData.value.relations || []).map(r => r.source_id))
  const relatedIds = new Set([...relationTargetIds, ...relationSourceIds])
  relatedIds.delete(props.modelId)
  return allModelsForSelect.value.filter(m => relatedIds.has(m.id))
})

const onTargetModelChange = async (modelId) => {
  fieldRelForm.value.target_field_id = null
  targetModelFields.value = []
  if (!modelId) return
  try {
    const res = await retrieveModel(modelId)
    const groups = res.data.groups || []
    targetModelFields.value = groups.flatMap(g => g.fields || [])
  } catch {
    targetModelFields.value = []
  }
}

const showFieldRelDialog = () => {
  fieldRelForm.value = { source_field_id: null, target_model_id: null, target_field_id: null }
  targetModelFields.value = []
  fieldRelDialogVisible.value = true
}

const handleSaveFieldRel = async () => {
  const f = fieldRelForm.value
  if (!f.source_field_id || !f.target_model_id || !f.target_field_id) {
    ElMessage.warning('请填写所有必填项')
    return
  }
  fieldRelSaving.value = true
  try {
    await createModelFieldRelation({
      source_model_id: props.modelId,
      target_model_id: f.target_model_id,
      source_field_id: f.source_field_id,
      target_field_id: f.target_field_id,
    })
    fieldRelDialogVisible.value = false
    ElMessage.success('创建成功')
    loadFieldRelations(props.modelId)
    emit('updated')
  } finally {
    fieldRelSaving.value = false
  }
}

const handleDeleteFieldRel = async (row) => {
  await ElMessageBox.confirm('确定删除该字段关联？', '确认删除', { type: 'warning' })
  await deleteModelFieldRelation(row.id)
  ElMessage.success('删除成功')
  loadFieldRelations(props.modelId)
  emit('updated')
}
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.section-header {
  margin-bottom: 12px;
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

.group-item-actions {
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.group-item:hover .group-item-actions {
  opacity: 1;
}

.field-group-list {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: 8px;
}

.field-group-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 8px 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
  border-bottom: 1px solid var(--color-border);
  margin-bottom: 4px;
}
</style>
