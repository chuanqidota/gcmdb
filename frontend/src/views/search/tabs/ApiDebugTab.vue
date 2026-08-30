<template>
  <div class="api-debug-tab api-test-layout" :class="{ resizing: apiResizing }">
    <!-- 左栏：接口列表 -->
    <div class="api-col-endpoints">
      <div class="api-panel-title">OpenAPI 接口</div>
      <div class="api-endpoint-groups">
        <div v-for="group in apiEndpointGroups" :key="group.name" class="api-endpoint-group">
          <div class="api-group-title" @click="group.collapsed = !group.collapsed">
            <el-icon><ArrowRight v-if="group.collapsed" /><ArrowDown v-else /></el-icon>
            {{ group.name }}
          </div>
          <div v-show="!group.collapsed" class="api-group-items">
            <div
              v-for="ep in group.endpoints"
              :key="ep.key"
              :class="['api-endpoint-item', { active: apiSelectedKey === ep.key }]"
              @click="selectApiEndpoint(ep)"
            >
              <span class="api-method-tag" :class="ep.method.toLowerCase()">{{ ep.method }}</span>
              <span class="api-ep-name">{{ ep.name }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 中栏：参数表单 -->
    <div class="api-col-params" :style="{ width: apiParamsWidth + 'px' }">
      <div v-if="apiSelected" class="api-param-section">
        <div class="api-panel-title">参数 — {{ apiSelected.name }}</div>
        <div class="api-param-form">
          <div v-for="p in apiSelected.params" :key="p.key" class="api-param-row">
            <label class="api-param-label">
              {{ p.label }}
              <span v-if="p.required" class="api-required">*</span>
            </label>

            <el-input v-if="p.type === 'input'" v-model="apiParamValues[p.key]" :placeholder="p.placeholder || ''" size="small" />
            <el-input-number v-else-if="p.type === 'number'" v-model="apiParamValues[p.key]" :min="0" :placeholder="p.label" size="small" style="width: 100%" />
            <el-select v-else-if="p.type === 'select'" v-model="apiParamValues[p.key]" :placeholder="p.placeholder || '请选择'" size="small" style="width: 100%" filterable>
              <el-option v-for="opt in getApiOptions(p)" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>
            <el-select v-else-if="p.type === 'multi-select'" v-model="apiParamValues[p.key]" :placeholder="p.placeholder || '可多选'" size="small" style="width: 100%" multiple filterable collapse-tags collapse-tags-tooltip>
              <el-option v-for="opt in getApiOptions(p)" :key="opt.value" :label="opt.label" :value="opt.value" />
            </el-select>

            <!-- 多行文本 -->
            <el-input v-else-if="p.type === 'textarea'" v-model="apiParamValues[p.key]" type="textarea" :rows="4" :placeholder="p.placeholder || ''" size="small" class="api-json-textarea" />

            <!-- 条件构建器 -->
            <div v-else-if="p.type === 'condition-builder'" class="api-condition-builder">
              <ConditionBuilder v-model:conditions="apiConditions" :fields="apiModelFields" compact />
            </div>
          </div>

          <template v-if="isApiReadOnly">
            <el-alert type="warning" :closable="false" show-icon style="margin-top: 12px">
              <template #title>该接口为写入操作，仅支持构造请求参数，不允许直接执行</template>
            </el-alert>
          </template>
          <el-button v-else type="primary" style="width: 100%; margin-top: 12px" @click="sendApiRequest" :loading="apiSending">
            发送请求
          </el-button>
        </div>
      </div>
      <div v-else class="api-param-empty">
        <el-icon size="40" color="var(--color-text-muted)"><ArrowLeft /></el-icon>
        <span>请在左侧选择接口</span>
      </div>
    </div>

    <!-- 拖拽调宽手柄 -->
    <div
      class="api-resize-handle"
      :class="{ active: apiResizing }"
      @mousedown="onApiResizeStart"
    />

    <!-- 右栏：请求预览 + 响应 -->
    <div class="api-col-response">
      <!-- 请求预览 -->
      <div class="api-request-preview">
        <div class="api-preview-header">
          <span class="api-panel-title">请求</span>
          <el-button size="small" link @click="copyApiRequest">
            <el-icon><CopyDocument /></el-icon> 复制
          </el-button>
        </div>
        <div class="api-preview-url">{{ apiRequestUrl }}</div>
        <pre v-if="apiRequestBody" class="api-preview-body">{{ apiRequestBody }}</pre>
      </div>

      <!-- 响应结果 -->
      <div class="api-response-section">
        <div class="api-response-header">
          <span class="api-panel-title">响应</span>
          <div class="api-response-actions">
            <span v-if="apiResponseStatus !== null" class="api-response-meta">
              <el-tag :type="apiResponseStatus === 200 ? 'success' : 'danger'" size="small">{{ apiResponseStatus }}</el-tag>
              <span class="api-response-time">{{ apiResponseTime }}ms</span>
            </span>
            <el-button v-if="apiResponseData !== null" size="small" link @click="copyApiResponse">
              <el-icon><CopyDocument /></el-icon> 复制
            </el-button>
          </div>
        </div>
        <div v-if="apiResponseData === null" class="api-response-empty">
          点击「发送请求」查看响应结果
        </div>
        <pre v-else class="api-response-body"><code>{{ formatJson(apiResponseData) }}</code></pre>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, toRef, onMounted, onBeforeUnmount } from 'vue'
import { ArrowDown, ArrowRight, ArrowLeft, CopyDocument } from '@element-plus/icons-vue'
import { useApiDebug } from '../composables/useApiDebug'
import ConditionBuilder from '../../../components/ConditionBuilder.vue'

const props = defineProps({
  models: { type: Array, required: true },
})

const modelsRef = toRef(props, 'models')

const {
  apiEndpointGroups, apiSelectedKey, apiSelected, apiParamValues, apiConditions,
  apiSending, apiRequestUrl, apiRequestBody, apiResponseData, apiResponseStatus, apiResponseTime,
  apiOperators, apiModelFields, apiSavedSqls, addApiOrGroup, sortedApiIndices,
  getApiOptions, selectApiEndpoint, sendApiRequest, copyApiRequest, copyApiResponse,
  isApiReadOnly, loadApiSavedSqls, formatJson,
} = useApiDebug(modelsRef)

// 拖拽调宽
const apiParamsWidth = ref(300)
const apiResizing = ref(false)
let startX = 0
let startWidth = 0

function onApiResizeStart(e) {
  e.preventDefault()
  apiResizing.value = true
  startX = e.clientX
  startWidth = apiParamsWidth.value
  document.addEventListener('mousemove', onApiResizeMove)
  document.addEventListener('mouseup', onApiResizeEnd)
}

function onApiResizeMove(e) {
  const delta = e.clientX - startX
  apiParamsWidth.value = Math.min(600, Math.max(200, startWidth + delta))
}

function onApiResizeEnd() {
  apiResizing.value = false
  document.removeEventListener('mousemove', onApiResizeMove)
  document.removeEventListener('mouseup', onApiResizeEnd)
}

onMounted(() => {
  loadApiSavedSqls()
})

onBeforeUnmount(() => {
  document.removeEventListener('mousemove', onApiResizeMove)
  document.removeEventListener('mouseup', onApiResizeEnd)
})
</script>

<style scoped>
.api-test-layout {
  display: flex;
  gap: 12px;
  width: 100%;
  height: var(--page-height);
  align-self: stretch;
}

.api-test-layout.resizing {
  user-select: none;
  cursor: col-resize;
}

.api-col-endpoints {
  width: 180px;
  flex-shrink: 0;
  overflow-y: auto;
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
}

.api-col-params {
  width: 300px;
  min-width: 200px;
  max-width: 600px;
  flex-shrink: 0;
  overflow-y: auto;
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
}

.api-resize-handle {
  width: 6px;
  cursor: col-resize;
  border-radius: 3px;
  background: transparent;
  transition: background 0.15s;
  flex-shrink: 0;
  position: relative;
}

.api-resize-handle:hover,
.api-resize-handle.active {
  background: var(--color-primary-light-5, #c0c4cc);
}

.api-resize-handle::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 2px;
  height: 24px;
  border-radius: 1px;
  background: var(--color-border);
  opacity: 0;
  transition: opacity 0.15s;
}

.api-resize-handle:hover::after,
.api-resize-handle.active::after {
  opacity: 1;
}

.api-param-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 12px;
  color: var(--color-text-muted);
  font-size: 13px;
}

.api-panel-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  padding: 12px 16px 8px;
}

.api-endpoint-groups {
  padding: 0 8px;
}

.api-group-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
  padding: 8px;
  cursor: pointer;
  border-radius: 6px;
}

.api-group-title:hover {
  background: var(--color-muted);
}

.api-group-items {
  padding: 0 0 4px 0;
}

.api-endpoint-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px 5px 16px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 12px;
  color: var(--color-text-secondary);
  transition: all 0.15s;
}

.api-endpoint-item:hover {
  background: var(--color-muted);
  color: var(--color-text-primary);
}

.api-endpoint-item.active {
  background: var(--color-primary);
  color: #fff;
}

.api-method-tag {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 3px;
  flex-shrink: 0;
}

.api-method-tag.get {
  background: #DBEAFE;
  color: #1D4ED8;
}

.api-method-tag.post {
  background: #FEF3C7;
  color: #92400E;
}

.api-endpoint-item.active .api-method-tag {
  background: rgba(255,255,255,0.25);
  color: #fff;
}

.api-ep-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.api-param-section {
  margin-top: 0;
}

.api-param-form {
  padding: 0 16px 16px;
}

.api-param-row {
  margin-bottom: 12px;
}

.api-param-label {
  display: block;
  font-size: 12px;
  font-weight: 500;
  color: var(--color-text-secondary);
  margin-bottom: 4px;
}

.api-required {
  color: #EF4444;
}

.api-condition-builder {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.api-json-textarea :deep(textarea) {
  font-family: 'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace;
  font-size: 12px;
  line-height: 1.5;
}

.api-col-response {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  overflow-y: auto;
}

.api-request-preview {
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  overflow: hidden;
}

.api-preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
}

.api-preview-header .api-panel-title {
  padding: 12px 0 8px;
}

.api-preview-url {
  padding: 0 16px 8px;
  font-family: 'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace;
  font-size: 13px;
  color: var(--color-primary);
  word-break: break-all;
}

.api-preview-body {
  margin: 0;
  padding: 12px 16px;
  background: #1E293B;
  color: #E2E8F0;
  font-family: 'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace;
  font-size: 12px;
  line-height: 1.6;
  overflow-x: auto;
  max-height: 200px;
}

.api-response-section {
  flex: 1;
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.api-response-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
}

.api-response-header .api-panel-title {
  padding: 12px 0 8px;
}

.api-response-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.api-response-meta {
  display: flex;
  align-items: center;
  gap: 8px;
}

.api-response-time {
  font-size: 12px;
  color: var(--color-text-muted);
}

.api-response-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-muted);
  font-size: 13px;
}

.api-response-body {
  flex: 1;
  margin: 0;
  padding: 12px 16px;
  background: #1E293B;
  color: #E2E8F0;
  font-family: 'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace;
  font-size: 12px;
  line-height: 1.6;
  overflow: auto;
}
</style>
