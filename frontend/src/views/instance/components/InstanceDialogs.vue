<template>
  <div>
    <!-- 新建实例关系对话框 -->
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

    <el-dialog v-model="dialogVisible" :title="editingInstance ? '编辑实例' : '新增实例'" width="520px">
      <el-form :model="instanceForm" label-width="100px" class="instance-form">
        <el-form-item v-for="f in modelFields" :key="f.alias" :label="f.name" :required="f.is_required">
          <el-input v-if="f.type === 'string'" v-model="instanceForm[f.alias]" :placeholder="f.alias" />
          <el-input-number v-else-if="f.type === 'number'" v-model="instanceForm[f.alias]" style="width: 100%" />
          <el-switch v-else-if="f.type === 'bool'" v-model="instanceForm[f.alias]" />
          <el-date-picker v-else-if="f.type === 'date'" v-model="instanceForm[f.alias]" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          <el-date-picker v-else-if="f.type === 'datetime'" v-model="instanceForm[f.alias]" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" style="width: 100%" />
          <el-select v-else-if="f.type === 'enum'" v-model="instanceForm[f.alias]" style="width: 100%">
            <el-option v-for="opt in parseOptions(f.options)" :key="opt" :label="opt" :value="opt" />
          </el-select>
          <el-input v-else v-model="instanceForm[f.alias]" type="textarea" :rows="3" placeholder="JSON 格式" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  dialogVisible: { type: Boolean, required: true },
  editingInstance: { type: Object, default: null },
  instanceForm: { type: Object, required: true },
  modelFields: { type: Array, required: true },
  saving: { type: Boolean, default: false },
  relDialogVisible: { type: Boolean, default: false },
  relForm: { type: Object, default: () => ({}) },
  targetInstances: { type: Array, default: () => [] },
  targetInstancesLoading: { type: Boolean, default: false },
  relSaving: { type: Boolean, default: false },
})

const emit = defineEmits(['update:dialogVisible', 'save-instance', 'update:relDialogVisible', 'create-relation'])

const dialogVisible = computed({
  get: () => props.dialogVisible,
  set: (val) => emit('update:dialogVisible', val),
})

const relDialogVisible = computed({
  get: () => props.relDialogVisible,
  set: (val) => emit('update:relDialogVisible', val),
})

const parseOptions = (options) => {
  if (!options) return []
  try { return JSON.parse(options) } catch { return [] }
}

const getInstanceLabel = (inst) => {
  if (!inst.data) return ''
  const keys = Object.keys(inst.data).slice(0, 2)
  return keys.map(k => inst.data[k]).filter(Boolean).join(', ')
}

function handleSave() {
  emit('save-instance')
}

function handleCreateRelation() {
  emit('create-relation')
}
</script>

<style scoped>
.instance-form :deep(.el-form-item) {
  margin-bottom: 18px;
}
</style>
