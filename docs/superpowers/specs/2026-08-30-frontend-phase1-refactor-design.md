# GCMDB 前端第一阶段重构设计

> 日期：2026-08-30
> 范围：大组件拆分 + 重复代码提取 + 共享模型列表缓存

## 1. 目标

| 目标 | 衡量标准 |
|------|---------|
| 降低大文件行数 | search: 1953→~200, model-manage: 1090→~300, instance: 948→~350 |
| 消除重复代码 | condition builder UI 3→1 处, buildWhere 逻辑 3→1 处 |
| 消除重复 API 请求 | 模型列表从 4 次独立请求降为 1 次（全局缓存） |
| 零功能变更 | 所有页面行为与重构前完全一致 |

## 2. 现状分析

### 2.1 大文件

| 文件 | 行数 | 内容 |
|------|------|------|
| `src/views/search/index.vue` | 1953 | 5 Tab 模板 + 2 Drawer + 拖拽逻辑 + 6 composable 调用 |
| `src/views/model-manage/index.vue` | 1090 | 分组侧栏 + 模型表 + 1 Drawer(5 Tab) + 8 对话框 |
| `src/views/instance/index.vue` | 948 | 模型树 + 条件构建器 + 实例表 + 内联关系面板 + 2 对话框 |

### 2.2 重复代码

**buildWhere 逻辑**（条件数组 → 后端 where 格式）在 3 处独立实现：

| 位置 | 值字段名 | 差异 |
|------|---------|------|
| `views/instance/composables/useConditionBuilder.js:41-74` | `val` | 支持 overrideConditions 参数 |
| `views/search/composables/useInstance.js:150-181` | `val` | 内联，额外处理 globalSearch |
| `views/search/composables/useApiDebug.js:181-208` | `value` | 字段名不同（**Review 修正**：统一为 `val`） |

**Condition Builder UI**（AND/OR 条件行模板）在 3 处重复：

| 位置 | 行数 |
|------|------|
| `instance/index.vue:54-93` | ~40 行 |
| `search/index.vue:122-158` | ~37 行 |
| `search/index.vue:358-383` | ~26 行（API 调试页，小尺寸变体） |

### 2.3 重复 API 请求

以下页面各自独立请求模型列表，无共享缓存：

| 页面 | API 调用 | 用途 |
|------|---------|------|
| `search/index.vue:769` | `getAllModels()` + `getModelGroups()` + `getModelRelationTypes()` | Tab 数据源 |
| `instance/index.vue:733` | `listModelGroup()` + `listModel()` | 模型树 |
| `model-manage/index.vue:941` | `listModelGroup()` + `listModel()` + `listModelRelationType()` | 模型表 + 关系选项 |

注：`home/index.vue` 只调用 `getStats()` 获取聚合统计，**不独立请求模型列表**，不需要改。

## 3. 详细设计

### Step 1：共享模型列表 Pinia Store

**新增文件**：`src/stores/models.js`

```js
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getAllModels, getModelGroups, getModelRelationTypes } from '../api/search'

export const useModelsStore = defineStore('models', () => {
  const models = ref([])          // 过滤 is_usable !== false
  const groups = ref([])          // 模型分组
  const relationTypes = ref([])   // 关系类型
  const loading = ref(false)
  const loaded = ref(false)
  let pendingPromise = null       // Review 修正：并发去重

  async function fetchModels() {
    if (loaded.value && !loading.value) return
    // Review 修正：防止并发调用触发多次请求
    if (pendingPromise) return pendingPromise
    loading.value = true
    pendingPromise = (async () => {
      try {
        const [modelsRes, groupsRes, typesRes] = await Promise.all([
          getAllModels(),
          getModelGroups(),
          getModelRelationTypes(),
        ])
        models.value = (modelsRes.data || []).filter(m => m.is_usable !== false)
        groups.value = groupsRes.data || []
        relationTypes.value = typesRes.data || []
        loaded.value = true
      } finally {
        loading.value = false
        pendingPromise = null
      }
    })()
    return pendingPromise
  }

  // 仅标记失效，下次 fetchModels 时重新请求
  // 不清空现有数据，避免读取方短暂拿到空数组
  function invalidate() {
    loaded.value = false
    fetchModels()
  }

  return { models, groups, relationTypes, loading, loaded, fetchModels, invalidate }
})
```

**关键设计决策**：
- 统一使用 `api/search.js` 的 OpenAPI 接口（Bearer token 认证），返回全量数据
- **已验证**：`getAllModels()` 返回的字段包含 `id, group_id, group_name, alias, name, description, is_usable, icon, order`（后端 SQL 确认），满足 instance 页 `buildTree()` 对 `group_id` 的依赖
- store 过滤 `is_usable !== false`：model-manage 的模型表格仍使用自己的 `listModel()` 分页 API（可展示停用模型），store 仅用于下拉选择器（应只展示启用模型）
- `listModel()`（cookie 认证，分页）仍由 model-manage/instance 的分页表格独立使用
- `invalidate()` 不清空数据，后台静默刷新

**改动文件**：

| 文件 | 改动 |
|------|------|
| `views/search/index.vue` | `onMounted` 中删除 3 个 API 调用，改为 `const store = useModelsStore(); await store.fetchModels()`。`allModels/allModelGroups/allRelationTypes` 改为 `store.models/store.groups/store.relationTypes` |
| `views/instance/index.vue` | `buildTree()` 中 `allModels` 改为读 store。删除 `listModelGroup` + `listModel` 的初始化调用，改为 `store.fetchModels()`。保留 `listModelGroup` import 用于分组表格（如果有） |
| `views/model-manage/index.vue` | `loadRelationOptions()` 中 `allModelsForSelect` 改为读 store。`onMounted` 中加 `store.fetchModels()`。增删改操作后加 `store.invalidate()` |

**model-manage 写操作失效点**：

| 操作函数 | 行号 | 在何处加 store.invalidate() |
|---------|------|---------------------------|
| `handleSaveModel()` | 561 | `loadModels()` 之后 |
| `handleDeleteModel()` | 578 | `loadModels()` 之后 |
| `handleMoveGroup()` | 598 | `loadModels()` 之后 |
| `handleSaveGroup()` | 487 | `loadGroups()` 之后（新增分组影响模型树） |

---

### Step 2：共享 buildWhere 工具函数

**新增文件**：`src/utils/conditionBuilder.js`

```js
/**
 * 将条件数组转换为后端 where 查询格式
 *
 * @param {Array} conditions - 条件数组，每项 { group, field, op, val }
 * @returns {Array} 后端 where 数组
 */
export function buildWhere(conditions) {
  const group1 = []
  const orGroups = {}
  for (const c of conditions) {
    if (!c.op || c.val === '' || c.val === undefined) continue
    let cond = null
    if (c.op === 'search') {
      cond = { search: c.val }
    } else if (!c.field) {
      continue
    } else if (c.op === 'in') {
      const vals = c.val.split(',').map(v => v.trim()).filter(Boolean)
      if (vals.length) cond = { in: { [c.field]: vals } }
    } else {
      cond = { [c.op]: { [c.field]: c.val } }
    }
    if (!cond) continue
    const g = c.group || 1
    if (g === 1) {
      group1.push(cond)
    } else {
      if (!orGroups[g]) orGroups[g] = []
      orGroups[g].push(cond)
    }
  }
  const where = [...group1]
  for (const g of Object.keys(orGroups)) {
    if (orGroups[g].length) where.push({ or: orGroups[g] })
  }
  return where
}
```

> **Review 修正**：统一使用 `val` 字段名。useApiDebug 中 `apiConditions` 的 `value` 字段在 Step 2 中改为 `val`，消除字段名不一致问题。buildWhere 不再需要兼容两种字段名。

**改动文件**：

| 文件 | 改动 |
|------|------|
| `views/instance/composables/useConditionBuilder.js` | `buildWhere()` 改为 wrapper：`import { buildWhere as _buildWhere } from '../../../utils/conditionBuilder'`，保留 overrideConditions 参数和排序逻辑 |
| `views/search/composables/useInstance.js:150-181` | 删除内联 where 构建，改为 `import { buildWhere } from '../../../utils/conditionBuilder'`。globalSearch 条件追加逻辑保留在原处 |
| `views/search/composables/useApiDebug.js:181-208` | 删除 `buildWhereClause` 函数，改为 `import { buildWhere } from '../../../utils/conditionBuilder'`。所有调用处 `buildWhereClause(x)` → `buildWhere(x)`。**Review 修正**：同时将 `apiConditions` 的条件对象字段名从 `value` 统一为 `val`（涉及 `addApiOrGroup` 函数和 `selectApiEndpoint` 中的重置逻辑） |

**useConditionBuilder.js 改动后**：

```js
import { ref } from 'vue'
import { buildWhere as _buildWhere } from '../../../utils/conditionBuilder'

export const OPERATORS = [ /* 不变 */ ]

export function useConditionBuilder() {
  const conditions = ref([])
  // addCondition, addOrGroup, removeCondition, resetConditions, sortConditions 不变

  function buildWhere(overrideConditions) {
    const conds = overrideConditions || conditions.value
    conds.sort((a, b) => (a.group || 1) - (b.group || 1))
    return _buildWhere(conds)
  }

  return { conditions, addCondition, addOrGroup, removeCondition, resetConditions, sortConditions, buildWhere, OPERATORS }
}
```

---

### Step 3：ConditionBuilder 组件

**新增文件**：`src/components/ConditionBuilder.vue`

提取 3 处重复的条件构建器模板为一个通用组件。

**Props**：

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `conditions` | Array | required | v-model，条件数组 `[{ group, field, op, val }]` |
| `fields` | Array | `[]` | 可选字段列表 `[{ alias, name, is_indexed }]` |
| `compact` | Boolean | `false` | 小尺寸模式（API 调试页用） |

**Events**：

| Event | 参数 | 说明 |
|-------|------|------|
| `update:conditions` | Array | v-model 更新 |
| `search` | — | 按 Enter 时触发（用于 instance 页回车搜索） |

**内部逻辑**：
- `sortedIndices` computed（按 group 排序的索引数组）
- `addOrGroup()` 方法
- 操作符列表使用 Step 2 中的共享 `OPERATORS`（从 `useConditionBuilder.js` 导出）

**改动文件**：

| 文件 | 改动 |
|------|------|
| `search/index.vue` 实例搜索 Tab | 122-158 行替换为 `<ConditionBuilder v-model:conditions="inst.conditions" :fields="inst.fields" @search="doInstanceSearch" />` |
| `search/index.vue` API 调试 Tab | 358-383 行替换为 `<ConditionBuilder v-model:conditions="apiConditions" :fields="apiModelFields" compact />` |
| `instance/index.vue` | 54-93 行替换为 `<ConditionBuilder v-model:conditions="conditions" :fields="modelFields" @search="loadInstances" />` |

注：Step 2 已将 `useApiDebug.js` 的 `apiConditions` 字段名统一为 `val`，ConditionBuilder 组件统一使用 `val` 字段，无需额外映射。

---

### Step 4：search/index.vue 拆分（1953 → ~200 行）

#### 4.1 拆分策略

5 个 Tab 各提取为独立组件。2 个 Drawer（拓扑图、关联实例）放进 InstanceTab 组件内部，因为：
- `useTopology` 依赖 `useInstance` 的 `inst` 状态 — 同组件内无跨组件通信问题
- `<el-drawer>` 基于 teleport，子组件内渲染也能覆盖全屏
- 配合 `<keep-alive>` 保证切 Tab 时 Drawer 不关闭

#### 4.2 新增文件

```
views/search/
  tabs/
    FulltextTab.vue
    InstanceTab.vue
    ModelBrowseTab.vue
    ApiDebugTab.vue
    LlmSearchTab.vue
```

#### 4.3 各 Tab 组件设计

##### FulltextTab.vue

**提取来源**：search/index.vue 模板 17-30 行 + 78-117 行

**Props**：`models` (Array)

**内部**：
```
import { useFulltext } from '../composables/useFulltext'
const props = defineProps({ models: Array })
const modelsRef = toRef(props, 'models')
const { ft, doFulltextSearch } = useFulltext(modelsRef)
```

**带走的样式**：`.search-box`, `.search-input`, `.search-model-select`, `.search-btn`, `.search-hero`, `.result-count`, `.data-tag`, `.pagination-wrap`

**组件名**：`FulltextTab`（用于 keep-alive include）

---

##### InstanceTab.vue（最复杂，~350 行）

**提取来源**：search/index.vue 模板 33-226 行 + 567-656 行（两个 Drawer）+ 相关逻辑

**Props**：`models` (Array)

**内部组合**：
```
import { useInstance } from '../composables/useInstance'
import { useTopology } from '../composables/useTopology'
import { useModelsStore } from '../../../stores/models'
import RelationPanel from '../components/RelationPanel.vue'
import ConditionBuilder from '../../../components/ConditionBuilder.vue'

const store = useModelsStore()
const props = defineProps({ models: Array })
const modelsRef = toRef(props, 'models')

// 所有 composable 在组件内部实例化
const { inst, instRelationCache, instRelations, ... } = useInstance(modelsRef)
// useTopology 需要 allModelGroups，直接从 store 读（减少 prop drilling）
// 注：useTopology 第 4 参数 instFields 未被使用，传 3 个参数即可
const { topoDrawerVisible, ... } = useTopology(modelsRef, computed(() => store.groups), inst)
```

**模板结构**：
```vue
<template>
  <!-- 搜索区（条件构建器 + 搜索框） -->
  <div class="search-hero hero-column">...</div>

  <!-- 结果区（实例表 + 关系表） -->
  <div class="results-area">...</div>

  <!-- 拓扑 Drawer（el-drawer，覆盖全屏） -->
  <el-drawer v-model="topoDrawerVisible" ...>...</el-drawer>

  <!-- 关联实例 Drawer -->
  <el-drawer v-model="relDrawerVisible" ...>...</el-drawer>
</template>
```

**带走的样式**：`.search-hero`, `.cond-action-row`, `.condition-builder`, `.condition-row`, `.or-divider`, `.or-condition`, `.inst-relations-section`, `.topo-drawer-*`, `.topo-detail-panel`, `.rel-drawer-*`, `.rel-breadcrumb`

**组件名**：`InstanceTab`（用于 keep-alive include）

---

##### ModelBrowseTab.vue

**提取来源**：search/index.vue 模板 62-71 行 + 229-305 行

**Props**：`models` (Array), `groups` (Array), `types` (Array)

**内部**：
```
import { useModelBrowse } from '../composables/useModelBrowse'
const { modelSearch, expandedModelId, modelFieldsCache, groupedModels, toggleFields, resolveRelation } = useModelBrowse(modelsRef, groupsRef, typesRef)
```

**带走的样式**：`.model-group-*`, `.model-list`, `.model-card-*`, `.fields-inline`, `.field-group-*`, `.model-relations`, `.relation-item`

**组件名**：`ModelBrowseTab`

---

##### ApiDebugTab.vue

**提取来源**：search/index.vue 模板 308-444 行 + 724-752 行（拖拽逻辑）

**Props**：`models` (Array)

**内部**：
```
import { useApiDebug } from '../composables/useApiDebug'
import ConditionBuilder from '../../../components/ConditionBuilder.vue'

// 拖拽调宽状态和事件处理
const apiParamsWidth = ref(300)
const apiResizing = ref(false)
// onApiResizeStart, onApiResizeMove, onApiResizeEnd（从主文件搬入）
```

**带走的样式**：`.api-test-layout`, `.api-col-*`, `.api-resize-handle`, `.api-panel-title`, `.api-endpoint-*`, `.api-param-*`, `.api-condition-builder`, `.api-cond-row`, `.or-divider-sm`, `.or-row`, `.api-preview-*`, `.api-response-*`

**组件名**：`ApiDebugTab`

---

##### LlmSearchTab.vue

**提取来源**：search/index.vue 模板 447-564 行

**Props**：`models` (Array)

**内部**：
```
import { useLlmSearch } from '../composables/useLlmSearch'
const { llm, hasResults, doLlmSearch, doClearSession } = useLlmSearch(modelsRef)
```

**带走的样式**：`.llm-search-layout`, `.llm-search-box`, `.llm-search-input`, `.llm-search-btn`, `.llm-model-filter`, `.llm-filter-label`, `.llm-model-select`, `.llm-token-info`, `.llm-loading`, `.llm-thinking`, `.llm-analysis`, `.llm-section-title`, `.llm-*`

**组件名**：`LlmSearchTab`

---

#### 4.4 拆分后的 search/index.vue

```vue
<template>
  <div class="search-page">
    <div class="tab-bar">
      <span v-for="tab in tabs" :key="tab.name" class="tab-item"
        :class="{ active: activeTab === tab.name }"
        @click="switchTab(tab.name)">{{ tab.label }}</span>
    </div>

    <!-- 需要保持状态的 Tab（有 Drawer 或搜索结果） -->
    <keep-alive include="InstanceTab,FulltextTab,ModelBrowseTab">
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
import { ref, computed } from 'vue'
import { useModelsStore } from '../../stores/models'
import FulltextTab from './tabs/FulltextTab.vue'
import InstanceTab from './tabs/InstanceTab.vue'
import ModelBrowseTab from './tabs/ModelBrowseTab.vue'
import ApiDebugTab from './tabs/ApiDebugTab.vue'
import LlmSearchTab from './tabs/LlmSearchTab.vue'

const store = useModelsStore()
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
/* 仅保留 tab-bar 和 search-page 布局样式 */
.search-page { ... }
.tab-bar { ... }
.tab-item { ... }
.tab-item:hover { ... }
.tab-item.active { ... }
</style>
```

预计 ~80 行 template + ~30 行 script + ~40 行 style = **~150 行**

---

### Step 5：instance/index.vue 拆分（948 → ~350 行）

#### 5.1 新增文件

```
views/instance/
  components/
    InstanceRelationPanel.vue
    InstanceDialogs.vue
```

#### 5.2 InstanceRelationPanel.vue

**提取来源**：instance/index.vue 112-196 行（内联关系面板模板）+ 639-728 行（复选框管理、缓存操作、删除/批量删除逻辑）

**与 RelationPanel.vue 的区别**：RelationPanel 是 search 页的只读关联展示；InstanceRelationPanel 是 instance 页的可编辑关联面板（带复选框、批量删除、添加关系按钮）。

**设计决策**（Review 修正）：组件接收 `relationCache` 的 reactive 引用，**内部直接管理全部 CRUD 操作**（加载关系、Tab 切换、删除、批量删除、添加关系弹窗），不通过 emit 事件。因为 `relationCache` 是 `reactive({})` 引用传递，子组件的修改对父组件即时可见，数据流自然。

**Props**：

| Prop | 类型 | 说明 |
|------|------|------|
| `instanceId` | Number | 当前实例 ID |
| `relationCache` | Object | 整个 `relationCache` reactive 对象的引用（非单条） |
| `currentModel` | Object | 当前选中的模型 |
| `modelRelations` | Array | 当前模型的模型关系定义列表 |

**Events**：

| Event | 参数 | 说明 |
|-------|------|------|
| `relations-updated` | — | 关系数据变更后通知父级（用于可能的刷新） |

**内部管理**：
- 关系加载（`loadRelations`）
- Tab 切换（`onTabChange`）
- 复选框状态（`isInstanceSelected`, `isAllSelected`, `isIndeterminate`, `toggleInstanceSelection`, `toggleSelectAll`）
- 分页逻辑（`getPaginatedInstances`）
- 删除单条关系（`handleDeleteSingleRelation`）
- 批量删除关系（`handleBatchDeleteRelations`）
- 缓存清理（`removeRelationFromCache`）
- 添加关系弹窗（`showRelationDialog` + 内嵌 `el-dialog`）
  - 注：添加关系弹窗需要获取目标模型实例列表，组件内部自行调用 `listInstance` API

**展开行处理**（Review 修正）：`<el-table>` 的 `@expand-change` 事件保留在 instance/index.vue 中。当行展开时，parent 调用 composable 的 `loadRelations(row)` 加载数据到 `relationCache`。InstanceRelationPanel 通过接收的 `relationCache` 引用读取数据并管理后续操作（Tab 切换、CRUD）。数据流：parent 触发初始加载 → composable 写入 cache → 子组件读取并管理。

**带走的样式**：`.relation-panel`, `.relation-panel-header`, `.relation-tabs-inline`, `.relation-panel-actions`, `.tab-label`, `.tab-direction`, `.tab-badge`, `.relation-pagination`, `.relation-empty`

---

#### 5.3 InstanceDialogs.vue

**提取来源**：instance/index.vue 244-263 行（新增/编辑实例对话框）

> **Review 修正**：新建关系对话框（224-242 行）已移入 InstanceRelationPanel 内部管理。InstanceDialogs 只保留实例 CRUD 对话框。

**Props**：

| Prop | 类型 | 说明 |
|------|------|------|
| `dialogVisible` | Boolean | 实例对话框显隐 |
| `editingInstance` | Object/null | 正在编辑的实例 |
| `instanceForm` | Object | 实例表单数据 |
| `modelFields` | Array | 当前模型字段列表 |
| `saving` | Boolean | 保存中 |

**Events**：

| Event | 说明 |
|-------|------|
| `update:dialogVisible` | 实例对话框显隐 |
| `save-instance` | 提交实例表单 |

---

#### 5.4 拆分后的 instance/index.vue

保留：
- 模型树（左侧，1-30 行）
- 模型头信息 + 新增/批量删除按钮（37-51 行）
- `<ConditionBuilder>` 替换条件构建器
- 实例主表格（96-213 行，展开列用 `<InstanceRelationPanel>`）
- 分页
- 模型树加载逻辑（`buildTree`）
- 实例 CRUD 函数（`loadInstances`, `handleSave`, `handleDelete`, `handleMulDelete`）
- `onExpandChange`（触发展开行加载）

搬走：
- 内联关系面板模板 + 复选框/缓存操作/删除逻辑 → InstanceRelationPanel（内部管理 CRUD）
- 对话框模板 → InstanceDialogs

---

### Step 6：model-manage/index.vue 拆分（1090 → ~300 行）

#### 6.1 新增文件

```
views/model-manage/
  components/
    ModelDetailDrawer.vue
```

#### 6.2 ModelDetailDrawer.vue

**提取来源**：model-manage/index.vue 98-247 行（Drawer + 5 Tab）+ 对应的全部 CRUD 函数

**设计原则**：Drawer 自包含 — 打开时自动加载数据，CRUD 操作后自己刷新，关闭时 emit。

**Props**：

| Prop | 类型 | 说明 |
|------|------|------|
| `modelId` | Number/null | 当前模型 ID，null 时不显示 |
| `model` | Object | 当前模型对象（name, alias 等） |

**Events**：

| Event | 说明 |
|-------|------|
| `close` | Drawer 关闭 |
| `updated` | 数据变更后通知父级（可选，用于刷新模型表） |

**内部管理的状态**（全部从主文件搬入）：

```
detailTab, selectedFieldGroup, detailData,
// 字段分组 CRUD
fieldGroupDialogVisible, editingFieldGroup, fieldGroupForm, fieldGroupSaving,
// 字段 CRUD
fieldDialogVisible, editingField, fieldForm, fieldSaving,
// 唯一约束 CRUD
uniqueDialogVisible, uniqueForm, uniqueSaving,
// 模型关系 CRUD
relationDialogVisible, relationForm, relationSaving, allModelsForSelect, relationTypes,
// 关系类型 CRUD
rtDialogVisible, rtEditing, rtForm, rtSaving,
// 字段关联 CRUD
fieldRelDialogVisible, fieldRelForm, fieldRelSaving, targetModelFields,
```

**内部管理的函数**（全部从主文件搬入）：

```
// 数据加载
loadDetail, loadRelations, loadFieldRelations, loadRelationOptions,
currentFields (computed),
// 字段分组
showFieldGroupDialog, handleSaveFieldGroup, handleDeleteFieldGroup,
// 字段
showFieldDialog, handleSaveField, handleDeleteField,
// 唯一约束
showUniqueDialog, handleSaveUnique, handleDeleteUnique,
// 模型关系
targetModelOptions (computed), showRelationDialog, handleSaveRelation, handleDeleteRelation,
// 关系类型
showRtDialog, handleRtSave, handleRtDelete,
// 字段关联
targetModelsForFieldRel (computed), onTargetModelChange, showFieldRelDialog, handleSaveFieldRel, handleDeleteFieldRel,
```

**数据获取**：

```js
watch(() => props.modelId, async (id) => {
  if (!id) return
  // 并行加载详情和关系选项
  await Promise.all([loadDetail(id), loadRelationOptions()])
}, { immediate: true })
```

> **Review 修正**：`loadRelationOptions()` 暂保持原样调用内部 API（`listModel` + `listModelRelationType`），不从 store 读取。保守方案避免字段不一致风险。后续确认 `getAllModels()` 字段完整性后可优化为读 store。

**带走的样式**：Drawer 内的全部样式（`.detail-header`, `.field-group-list`, `.field-group-header`, `.section-header`）

---

#### 6.3 拆分后的 model-manage/index.vue

保留：
- 左侧分组列表（1-42 行）
- 右侧模型表格（45-95 行）
- `<ModelDetailDrawer>` 组件引用
- 分组 CRUD（`loadGroups`, `showGroupDialog`, `handleSaveGroup`, `handleDeleteGroup`）
- 模型 CRUD（`loadModels`, `showModelDialog`, `handleSaveModel`, `handleDeleteModel`）
- 移动分组（`showMoveGroupDialog`, `handleMoveGroup`）
- 分组/模型/移动分组 3 个对话框

搬走：
- 详情 Drawer + 5 Tab + 5 对话框 → ModelDetailDrawer
- `allModelsForSelect`, `relationTypes` 状态 + `loadRelationOptions()` → ModelDetailDrawer（**Review 修正**：主文件无引用，安全移入）

---

### Step 7：清理空目录

| 目录 | 原因 |
|------|------|
| `src/constants/` | 空目录，无任何文件或引用 |
| `src/views/403/` | 空目录，路由中无对应页面 |

---

## 4. 完整改动清单

### 新增文件（12 个）

| # | 文件路径 | 行数估计 |
|---|---------|---------|
| 1 | `src/stores/models.js` | ~35 |
| 2 | `src/utils/conditionBuilder.js` | ~35 |
| 3 | `src/components/ConditionBuilder.vue` | ~120 |
| 4 | `src/views/search/tabs/FulltextTab.vue` | ~120 |
| 5 | `src/views/search/tabs/InstanceTab.vue` | ~450 |
| 6 | `src/views/search/tabs/ModelBrowseTab.vue` | ~200 |
| 7 | `src/views/search/tabs/ApiDebugTab.vue` | ~280 |
| 8 | `src/views/search/tabs/LlmSearchTab.vue` | ~200 |
| 9 | `src/views/instance/components/InstanceRelationPanel.vue` | ~180 |
| 10 | `src/views/instance/components/InstanceDialogs.vue` | ~80 |
| 11 | `src/views/model-manage/components/ModelDetailDrawer.vue` | ~800 |
| 12 | — | — |

### 改动文件（8 个）

| # | 文件路径 | 改动类型 |
|---|---------|---------|
| 1 | `src/views/search/index.vue` | 重写（1953→~150） |
| 2 | `src/views/instance/index.vue` | 重写（948→~350） |
| 3 | `src/views/model-manage/index.vue` | 重写（1090→~300） |
| 4 | `src/views/instance/composables/useConditionBuilder.js` | buildWhere 改为 wrapper |
| 5 | `src/views/search/composables/useInstance.js` | 删除内联 buildWhere |
| 6 | `src/views/search/composables/useApiDebug.js` | 删除 buildWhereClause |
| 7 | `src/views/search/components/RelationPanel.vue` | 不变 |
| 8 | `src/views/instance/composables/useConditionBuilder.js` | 不变（就是 #4） |

### 删除文件/目录（2 个）

| # | 路径 |
|---|------|
| 1 | `src/constants/`（空目录） |
| 2 | `src/views/403/`（空目录） |

---

## 5. 执行顺序

每步完成后页面功能应完全不变，可独立验证。

| 阶段 | Step | 验证点 |
|------|------|--------|
| 1 | 新建 `stores/models.js` + 改 3 页面数据源 | 搜索/实例/模型管理页面正常加载，模型列表正确 |
| 2 | 新建 `utils/conditionBuilder.js` + 改 3 composable | 实例搜索条件查询、API 调试条件查询功能正常 |
| 3 | 新建 `ConditionBuilder.vue` + 改 3 处模板 | 条件构建器 UI 正常，AND/OR 分组、添加/删除条件正常 |
| 4a | 提取 `FulltextTab.vue` | 全文检索 Tab 正常 |
| 4b | 提取 `ModelBrowseTab.vue` | 模型浏览 Tab 正常 |
| 4c | 提取 `InstanceTab.vue`（含 Drawer） | 实例搜索 + 拓扑图 + 关联抽屉全部正常；切 Tab 再切回，Drawer 状态保留 |
| 4d | 提取 `ApiDebugTab.vue` | 接口调试 Tab 正常，拖拽调宽正常 |
| 4e | 提取 `LlmSearchTab.vue` | 大模型检索 Tab 正常 |
| 5a | 提取 `InstanceRelationPanel.vue` | 实例展开行关系面板正常，复选框/批量删除正常 |
| 5b | 提取 `InstanceDialogs.vue` | 新增/编辑实例对话框正常，新建关系对话框正常 |
| 6 | 提取 `ModelDetailDrawer.vue` | 模型配置 Drawer 正常，字段/约束/关系/类型/关联 CRUD 全部正常 |
| 7 | 清理空目录 | 无影响 |

---

## 6. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| keep-alive 导致内存增加 | 低（3 个轻量 Tab） | API/LLM Tab 不用 keep-alive |
| Drawer 在 keep-alive 组件内关闭后状态残留 | 低 | InstanceTab 内部 onDeactivated 关闭 Drawer |
| store.fetchModels 失败时页面空白 | 中 | 各页面 catch 中 fallback 到空数组 |
| model-manage 写操作后 store 未及时刷新 | 低 | 每个写操作后显式调 store.invalidate() |
| scoped 样式迁移遗漏 | 中 | 每个 Tab 提取后逐页面视觉比对 |

---

## 7. Review 记录

### Review Round 1：对照源码验证（3 个修正）

| # | 问题 | 修正 |
|---|------|------|
| A | home/index.vue 用 `getStats()` 不请求模型列表 | 从 Step 1 改动文件中移除 |
| B | search 页 Drawer 跨组件状态共享问题 | Drawer 放进 InstanceTab + keep-alive 方案 |
| C | model-manage ModelDetailDrawer 数据获取策略 | Drawer 自包含：watch modelId 自动加载，内部管理 loadRelationOptions |

### Review Round 2：逻辑完整性（3 个修正）

| # | 问题 | 修正 |
|---|------|------|
| F | InstanceRelationPanel 事件/函数归属不清 | 改为内部管理 CRUD（接收 reactive cache 引用），不 emit 事件 |
| G | useTopology 第 4 参数 instFields 未使用 | 文档标注：传 3 参数即可 |
| H | loadRelationOptions 移入 Drawer 后主文件无引用 | 确认安全移入 |

### Review Round 3：边界情况（3 个修正）

| # | 问题 | 修正 |
|---|------|------|
| I | keep-alive + v-if 合法性 | 确认 Vue 3 中可行 |
| J | apiConditions 字段名 value vs val 不统一 | Step 2 中统一 useApiDebug 为 `val`，buildWhere 简化为只支持 `val` |
| K | InstanceTab 获取 groups 方式 | 直接从 store 读取，减少 prop drilling |

### Review Round 4：并发安全与字段验证（5 个修正）

| # | 问题 | 修正 |
|---|------|------|
| L | `fetchModels()` 并发调用未去重 | 增加 pendingPromise 去重机制 |
| M | store `getAllModels()` 字段完整性未验证 | 已验证后端 SQL：返回 `group_id, group_name` 等全部字段，满足 instance 页 buildTree 依赖 |
| N | InstanceRelationPanel `onExpandChange` 归属不明确 | 明确：parent 处理展开事件触发初始加载，子组件接管后续 CRUD |
| O | typo "send 的样式" | 修正为 "带走的样式" |
| P | ModelDetailDrawer `loadRelationOptions` 可优化 | 保守方案：暂保持调用内部 API，后续可改为读 store |

### Review Round 5：实现与设计文档对齐（2 个修正）

| # | 问题 | 修正 |
|---|------|------|
| Q | InstanceDialogs.vue 包含多余的"新建实例关系"对话框（spec §5.3 明确该对话框应在 InstanceRelationPanel 内部管理） | 删除 InstanceDialogs.vue 中的关系对话框模板、props、emit 及相关函数 |
| R | InstanceTab.vue 缺少 `onDeactivated` hook（spec §6 风险缓解要求） | 添加 `onDeactivated` 关闭 `topoDrawerVisible` 和 `relDrawerVisible` |

### Review Round 6：Code Review 发现（6 个修正）

| # | 严重度 | 问题 | 修正 |
|---|--------|------|------|
| S | Critical | `search/index.vue` 未调用 `store.fetchModels()`，首次访问搜索页所有 Tab 模型列表为空 | 添加 `store.fetchModels()` 调用 |
| T | Critical | `InstanceRelationPanel.vue` 的 `onTabChange` 为空函数，Tab 切换不加载数据；`tab-change-handler` prop 未声明 | 声明 `tabChangeHandler` prop，`onTabChange` 内调用该 handler |
| U | Moderate | `ConditionBuilder.vue`（共享组件）从 `views/instance/composables/` 导入 OPERATORS，依赖方向错误 | OPERATORS 移至 `utils/conditionBuilder.js`，ConditionBuilder 和 useConditionBuilder 均从 utils 导入 |
| V | Moderate | `useConditionBuilder.buildWhere()` 对 conditions 数组原地排序，触发不必要的 reactive 更新 | 改为 `[...conds].sort()` 创建副本后再排序 |
| W | Low | `ModelDetailDrawer.loadRelationOptions` 绕过 store 直接调用 `listModel({limit:1000})` | 保持现状（保守方案，spec §Step 6 已说明） |
| X | Low | `useInstance.js` 中 `loadInstRelations` 与 `loadRelDrawerRelations` 逻辑重复 | 记录为后续优化项（不影响功能） |

### Review Round 7：第二轮 Code Review（6 个修正）

| # | 严重度 | 问题 | 修正 |
|---|--------|------|------|
| Y | Critical | `InstanceRelationPanel.onTabChange` 传 `props.instanceId`（Number）给 parent 的 `onTabChange(row, modelId)`，parent 访问 `row.id` 得到 `undefined` | 改为传 `{ id: props.instanceId }` |
| Z | Moderate | `handleBatchDelete` 无论成功/失败都显示"批量删除成功"并清除所有 ID | 跟踪成功删除的 ID，仅移除已成功的，失败时显示错误 |
| AA | Moderate | `@relations-updated` handler 为空函数 `() => {}`，创建关系后面板不刷新 | 改为 `loadRelations(row)` 重新加载 |
| AB | Moderate | `handleDeleteGroup` 缺少 `store.invalidate()`，其他写操作都有 | 添加 `store.invalidate()` |
| AC | Moderate | `ModelDetailDrawer` watch 中 `Promise.all` 无 try/catch，任一 API 失败导致整个 drawer 加载崩溃 | 添加 try/catch |
| AD | Moderate | `model-manage` onMounted 的 `Promise.all` 无 try/catch，store.fetchModels 失败导致其他成功数据被丢弃 | 添加 try/catch |

### Review Round 8：第三轮 Code Review（4 个修正）

| # | 严重度 | 问题 | 修正 |
|---|--------|------|------|
| AE | Bug | `instance/index.vue` 的 `@relations-updated="loadRelations(row)"` 立即求值返回 Promise，handler 永远不触发 | 改为 `@relations-updated="() => loadRelations(row)"` |
| AF | Bug | `model-manage/index.vue` 的 `@updated="() => {}"` 空函数，Drawer 内 CRUD 后表格不刷新 | 改为 `@updated="loadModels"` |
| AG | Moderate | `stores/models.js` 的 `invalidate()` 不返回 `fetchModels()` Promise，调用方无法 await | 添加 `return fetchModels()` |
| AH | Moderate | `search/index.vue` 的 `store.fetchModels()` 无错误处理，失败时页面静默空白 | 添加 `.catch()` + `ElMessage.error` 提示 |

### Review Round 9：最终审查（1 个修正）

| # | 严重度 | 问题 | 修正 |
|---|--------|------|------|
| AI | Low | `search/index.vue` 导入了未使用的 `onMounted` | 移除多余 import |

> **结论**：经过 9 轮 Review（设计 4 轮 + 对齐 1 轮 + Code Review 4 轮），累计修正 33 个问题。所有已知 Bug 已修复，代码库状态健康。
