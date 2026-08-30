<template>
  <div>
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
})

const emit = defineEmits(['update:dialogVisible', 'save-instance'])

const dialogVisible = computed({
  get: () => props.dialogVisible,
  set: (val) => emit('update:dialogVisible', val),
})

const parseOptions = (options) => {
  if (!options) return []
  try { return JSON.parse(options) } catch { return [] }
}

function handleSave() {
  emit('save-instance')
}
</script>

<style scoped>
.instance-form :deep(.el-form-item) {
  margin-bottom: 18px;
}
</style>
