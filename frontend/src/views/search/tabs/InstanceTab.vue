<template>
  <div class="instance-tab">
    <!-- 搜索区 -->
    <div class="search-hero hero-column">
      <div class="search-box">
        <el-select
          v-model="inst.modelId"
          placeholder="选择模型..."
          filterable
          class="search-model-select"
          @change="onModelChange"
        >
          <el-option
            v-for="m in models"
            :key="m.id"
            :label="`${m.name} (${m.alias})`"
            :value="m.id"
          />
        </el-select>
        <el-input v-model="inst.globalSearch" placeholder="全局搜索所有字段..." clearable @keyup.enter="doInstanceSearch" class="search-input">
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-button type="primary" class="search-btn" @click="doInstanceSearch" :loading="inst.loading" :disabled="!inst.modelId">搜索</el-button>
        <el-button class="search-btn" @click="resetInstance">重置</el-button>
      </div>
    </div>

    <!-- 结果区 -->
    <div class="results-area">
      <!-- 条件构建器 -->
      <ConditionBuilder v-if="inst.modelId" v-model:conditions="inst.conditions" :fields="inst.fields" @search="doInstanceSearch" />

      <div class="result-count" v-if="inst.count > 0">
        找到 <strong>{{ inst.count }}</strong> 条实例
        <el-button type="primary" size="small" style="margin-left: 12px" @click="openBatchTopo" :loading="inst.topoLoading">查看拓扑</el-button>
      </div>
      <el-skeleton :loading="inst.loading" animated :rows="5">
        <template #template>
          <div style="padding: 8px 0;">
            <el-skeleton-item v-for="i in 5" :key="i" variant="text" style="display: block; width: 100%; height: 40px; margin-bottom: 6px;" />
          </div>
        </template>
        <template #default>
          <el-table :data="inst.results" stripe size="small" highlight-current-row @expand-change="onInstExpandChange" row-key="id">
            <el-table-column type="expand" width="45">
              <template #default="{ row }">
                <RelationPanel
                  :instance-id="row.id"
                  :cache="instRelationCache[row.id]"
                  :tab-change-handler="handleTabChange"
                  @view-topo="(instId, modelId, modelName, modelAlias) => openTopoForInstance(instId, modelId, modelName, modelAlias)"
                  @open-detail="(instId, name, alias) => openRelDrawer(instId, name, alias)"
                />
              </template>
            </el-table-column>
            <el-table-column
              v-for="col in inst.columns"
              :key="col"
              :prop="col"
              :label="inst.columnLabelMap[col] || col"
              :min-width="calcColWidth(inst.columnLabelMap[col] || col)"
              show-overflow-tooltip
            />
            <el-table-column label="操作" width="100" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="openSingleTopo(row)">拓扑</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="选择模型并设置条件后点击搜索" />
            </template>
          </el-table>
        </template>
      </el-skeleton>
      <div v-if="inst.count > 0" class="pagination-wrap">
        <el-pagination
          v-model:current-page="inst.page"
          v-model:page-size="inst.pageSize"
          :total="inst.count"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next"
          @current-change="doInstanceSearch"
          @size-change="doInstanceSearch"
        />
      </div>
      <!-- 实例关系表格 -->
      <div v-if="instRelations.length" class="inst-relations-section">
        <div class="section-title">实例关系（{{ instRelations.length }} 条）</div>
        <el-table :data="instRelations" stripe size="small" highlight-current-row>
          <el-table-column prop="sourceLabel" label="源实例" min-width="150" />
          <el-table-column prop="relationType" label="关系类型" width="150">
            <template #default="{ row }">
              <el-tag size="small" type="primary">{{ row.relationType }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="targetLabel" label="目标实例" min-width="150" />
        </el-table>
      </div>
    </div>

    <!-- 拓扑图 Drawer -->
    <el-drawer v-model="topoDrawerVisible" :title="topoDrawerTitle" size="85%" direction="rtl" @close="onTopoDrawerClose">
      <div class="topo-drawer-content">
        <div class="topo-drawer-toolbar">
          <el-input v-model="topoGraphSearchText" placeholder="搜索节点..." clearable size="small" style="width: 240px" @input="onTopoGraphSearch">
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
          <span class="topo-node-count">已加载 {{ topoNodeCount }} 个节点</span>
        </div>
        <div class="topo-drawer-body">
          <div ref="topoGraphContainer" class="topo-graph" />
          <transition name="topo-slide">
            <div v-if="topoSelectedInstance" class="topo-detail-panel">
              <div class="panel-header">
                <div class="panel-title-row">
                  <span class="panel-model-name">{{ topoSelectedInstance.model_name }}</span>
                  <el-tag size="small" type="info">ID: {{ topoSelectedInstance.id }}</el-tag>
                </div>
                <el-icon class="panel-close" @click="topoSelectedInstance = null"><Close /></el-icon>
              </div>
              <div class="panel-section">
                <div class="panel-section-title">字段值</div>
                <el-table :data="topoFieldRows" size="small" stripe highlight-current-row max-height="360">
                  <el-table-column prop="name" label="字段" width="120" />
                  <el-table-column prop="alias" label="别名" width="100" />
                  <el-table-column prop="value" label="值" show-overflow-tooltip />
                </el-table>
              </div>
              <div class="panel-section">
                <div class="panel-section-title">关系</div>
                <template v-if="topoRelations.length">
                  <div v-for="rel in topoRelations" :key="rel.key" class="topo-relation-row" @click="focusTopoNode(rel.instanceId)">
                    <span class="topo-rel-direction" :class="rel.direction">{{ rel.direction === 'upstream' ? '上游' : '下游' }}</span>
                    <span class="topo-rel-type">{{ rel.typeLabel }}</span>
                    <span class="topo-rel-target">{{ rel.modelName }} #{{ rel.instanceId }}</span>
                  </div>
                </template>
                <template v-else>
                  <div class="panel-loading">暂无关系</div>
                </template>
              </div>
            </div>
          </transition>
        </div>
      </div>
    </el-drawer>

    <!-- 关联实例抽屉 -->
    <el-drawer v-model="relDrawerVisible" :title="relDrawerCurrent ? `${relDrawerCurrent.modelName} #${relDrawerCurrent.instanceId}` : '关联实例'" size="85%" direction="rtl" @close="closeRelDrawer">
      <div class="rel-drawer-content">
        <!-- 面包屑导航 -->
        <div v-if="relDrawerStack.length > 1" class="rel-breadcrumb">
          <span
            v-for="(item, idx) in relDrawerStack"
            :key="idx"
            class="rel-breadcrumb-item"
            :class="{ active: idx === relDrawerStack.length - 1 }"
            @click="idx < relDrawerStack.length - 1 && popToRelDrawer(idx)"
          >
            {{ item.modelName }} #{{ item.instanceId }}
            <el-icon v-if="idx < relDrawerStack.length - 1" class="rel-breadcrumb-sep"><ArrowRight /></el-icon>
          </span>
        </div>

        <!-- 当前实例字段值 -->
        <div v-if="relDrawerCurrent" class="rel-detail-section">
          <div class="rel-section-title">字段值</div>
          <div v-loading="relDrawerCurrent.loading">
            <el-table v-if="relDrawerCurrent.fields.length" :data="relDrawerFieldRows" size="small" stripe highlight-current-row max-height="300">
              <el-table-column prop="name" label="字段" width="150" />
              <el-table-column prop="alias" label="别名" width="120" />
              <el-table-column prop="value" label="值" show-overflow-tooltip />
            </el-table>
            <div v-else-if="!relDrawerCurrent.loading" class="rel-empty">暂无字段</div>
          </div>
        </div>

        <!-- 关联列表 -->
        <div v-if="relDrawerCurrent" class="rel-detail-section">
          <div class="rel-section-title">关联实例</div>
          <RelationPanel
            :instance-id="relDrawerCurrent.instanceId"
            :cache="relDrawerRelationCache[relDrawerCurrent.instanceId]"
            :tab-change-handler="handleRelDrawerTabChange"
            @view-topo="(instId, modelId, modelName, modelAlias) => openTopoForInstance(instId, modelId, modelName, modelAlias)"
            @open-detail="(instId, name, alias) => pushRelDrawer(instId, name, alias)"
          />
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<script setup>
import { toRef, computed, onDeactivated } from 'vue'
import { Search, ArrowRight, Close } from '@element-plus/icons-vue'
import { useInstance } from '../composables/useInstance'
import { useTopology } from '../composables/useTopology'
import { useModelsStore } from '../../../stores/models'
import RelationPanel from '../components/RelationPanel.vue'
import ConditionBuilder from '../../../components/ConditionBuilder.vue'

const store = useModelsStore()

const props = defineProps({
  models: { type: Array, required: true },
})

const modelsRef = toRef(props, 'models')

const {
  inst, instRelationCache, instRelations,
  onModelChange, doInstanceSearch, calcColWidth, resetInstance,
  onInstExpandChange, handleTabChange,
  relDrawerVisible, relDrawerStack, relDrawerCurrent, relDrawerRelationCache,
  openRelDrawer, pushRelDrawer, popRelDrawer, popToRelDrawer, closeRelDrawer,
  handleRelDrawerTabChange,
} = useInstance(modelsRef)

const allModelGroups = computed(() => store.groups)
const {
  topoDrawerVisible, topoDrawerTitle, topoGraphSearchText, topoSelectedInstance,
  topoGraphContainer, topoNodeCount, topoFieldRows, topoRelations,
  openBatchTopo, openSingleTopo, openTopoForInstance, onTopoGraphSearch, focusTopoNode, onTopoDrawerClose,
} = useTopology(modelsRef, allModelGroups, inst)

// 关联抽屉字段行
const relDrawerFieldRows = computed(() => {
  if (!relDrawerCurrent.value) return []
  const fields = relDrawerCurrent.value.fields || []
  const data = relDrawerCurrent.value.instanceData || {}
  return fields.map(f => ({
    name: f.name,
    alias: f.alias,
    value: data[f.alias] !== undefined && data[f.alias] !== null ? String(data[f.alias]) : '-',
  }))
})

// 切 Tab 时关闭 Drawer，避免 keep-alive 下状态残留
onDeactivated(() => {
  topoDrawerVisible.value = false
  relDrawerVisible.value = false
})
</script>

<style scoped>
.instance-tab {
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

.search-hero.hero-column {
  flex-direction: column;
  align-items: center;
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

.search-model-select {
  width: 200px;
  flex-shrink: 0;
}

.search-model-select :deep(.el-input__wrapper) {
  border-radius: 24px;
  height: 40px;
}

.search-btn {
  border-radius: 24px;
  padding: 0 28px;
  height: 40px;
  font-weight: 600;
  flex-shrink: 0;
}

.results-area {
  width: 100%;
  max-width: 960px;
}

.result-count {
  font-size: 13px;
  color: var(--color-text-muted);
  margin-bottom: 12px;
}

.result-count strong {
  color: var(--color-primary);
}

.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.inst-relations-section {
  margin-top: 16px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--color-border);
}

/* 拓扑 Drawer */
.topo-drawer-content {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.topo-drawer-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.topo-node-count {
  font-size: 13px;
  color: var(--color-text-muted);
  margin-left: auto;
}

.topo-drawer-body {
  display: flex;
  flex: 1;
  min-height: 0;
  position: relative;
}

.topo-graph {
  flex: 1;
  background: var(--color-background);
  border-radius: var(--radius-md);
  min-width: 0;
}

.topo-detail-panel {
  width: 340px;
  flex-shrink: 0;
  background: var(--color-surface);
  border-left: 1px solid var(--color-border);
  padding: 16px;
  overflow-y: auto;
  box-shadow: -4px 0 16px rgba(0, 0, 0, 0.06);
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 12px;
}

.panel-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.panel-model-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.panel-close {
  cursor: pointer;
  font-size: 18px;
  color: var(--color-text-muted);
  padding: 4px;
  border-radius: 4px;
  flex-shrink: 0;
}

.panel-close:hover {
  background: var(--color-muted);
  color: var(--color-text-primary);
}

.panel-section {
  margin-bottom: 14px;
}

.panel-section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--color-border);
}

.panel-loading {
  text-align: center;
  padding: 12px;
  font-size: 13px;
  color: var(--color-text-muted);
}

.topo-relation-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  cursor: pointer;
  border-radius: 4px;
  padding: 4px 6px;
  transition: background 0.15s ease;
}

.topo-relation-row:hover {
  background: var(--color-muted);
}

.topo-rel-direction {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 3px;
  flex-shrink: 0;
}

.topo-rel-direction.upstream {
  background: #DBEAFE;
  color: #2563EB;
}

.topo-rel-direction.downstream {
  background: #D1FAE5;
  color: #059669;
}

.topo-rel-type {
  color: var(--color-primary);
  font-weight: 500;
}

.topo-rel-target {
  font-weight: 500;
  color: var(--color-text-primary);
}

.topo-slide-enter-active,
.topo-slide-leave-active {
  transition: all 0.25s ease;
}

.topo-slide-enter-from,
.topo-slide-leave-to {
  transform: translateX(100%);
  opacity: 0;
}

/* 关联实例抽屉 */
.rel-drawer-content {
  display: flex;
  flex-direction: column;
  gap: 20px;
  height: 100%;
}

.rel-breadcrumb {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 8px 12px;
  background: var(--color-muted);
  border-radius: var(--radius-md);
  font-size: 13px;
}

.rel-breadcrumb-item {
  cursor: pointer;
  color: var(--color-primary);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.rel-breadcrumb-item.active {
  color: var(--color-text-primary);
  font-weight: 600;
  cursor: default;
}

.rel-breadcrumb-sep {
  color: var(--color-text-muted);
  font-size: 12px;
}

.rel-detail-section {
  flex-shrink: 0;
}

.rel-section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--color-border);
}

.rel-empty {
  text-align: center;
  padding: 24px;
  font-size: 13px;
  color: var(--color-text-muted);
}
</style>
