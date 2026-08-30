<template>
  <div class="search-page">
    <!-- Tab 栏 -->
    <div class="tab-bar">
      <span
        v-for="tab in tabs"
        :key="tab.name"
        class="tab-item"
        :class="{ active: activeTab === tab.name }"
        @click="switchTab(tab.name)"
      >{{ tab.label }}</span>
    </div>

    <!-- 需要保持状态的 Tab（有 Drawer 或搜索结果） -->
    <keep-alive include="FulltextTab,InstanceTab,ModelBrowseTab">
      <InstanceTab v-if="activeTab === 'instance'" :models="allModels" />
      <FulltextTab v-else-if="activeTab === 'fulltext'" :models="allModels" />
      <ModelBrowseTab v-else-if="activeTab === 'model'" :models="allModels"
        :groups="allModelGroups" :types="allRelationTypes" />
    </keep-alive>

    <!-- 不需要保持状态的 Tab -->
    <ApiDebugTab v-if="activeTab === 'api'" :models="allModels" />
    <LlmSearchTab v-if="activeTab === 'llm'" :models="allModels" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useModelsStore } from '../../stores/models'
import FulltextTab from './tabs/FulltextTab.vue'
import InstanceTab from './tabs/InstanceTab.vue'
import ModelBrowseTab from './tabs/ModelBrowseTab.vue'
import ApiDebugTab from './tabs/ApiDebugTab.vue'
import LlmSearchTab from './tabs/LlmSearchTab.vue'

const store = useModelsStore()
store.fetchModels().catch(() => ElMessage.error('加载模型列表失败'))

const allModels = computed(() => store.models)
const allModelGroups = computed(() => store.groups)
const allRelationTypes = computed(() => store.relationTypes)

const tabs = [
  { name: 'fulltext', label: '全文检索' },
  { name: 'instance', label: '实例搜索' },
  { name: 'model', label: '模型浏览' },
  { name: 'api', label: '接口调试' },
  { name: 'llm', label: '大模型检索' },
]
const activeTab = ref('fulltext')
function switchTab(name) { activeTab.value = name }
</script>

<style scoped>
.search-page {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: var(--page-height);
}

/* ===== Tab 栏 ===== */
.tab-bar {
  display: flex;
  gap: 32px;
  margin-top: 24px;
  margin-bottom: 24px;
}

.tab-item {
  font-size: 16px;
  color: var(--color-text-secondary);
  cursor: pointer;
  padding-bottom: 8px;
  border-bottom: 3px solid transparent;
  transition: all 0.2s ease;
  user-select: none;
}

.tab-item:hover {
  color: var(--color-text-primary);
}

.tab-item.active {
  color: var(--color-primary);
  border-bottom-color: var(--color-primary);
  font-weight: 600;
}
</style>
