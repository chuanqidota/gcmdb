<template>
  <div class="fulltext-tab">
    <div class="search-hero">
      <div class="search-box">
        <el-input
          v-model="ft.keyword"
          placeholder="输入关键词搜索全部模型数据..."
          clearable
          @keyup.enter="doFulltextSearch"
          class="search-input"
        />
        <el-select v-model="ft.modelAlias" placeholder="全部模型" clearable filterable class="search-model-select">
          <el-option label="全部模型" value="" />
          <el-option v-for="m in models" :key="m.id" :label="m.name" :value="m.alias" />
        </el-select>
        <el-button type="primary" class="search-btn" @click="doFulltextSearch" :loading="ft.loading">搜索</el-button>
      </div>
    </div>

    <div class="results-area">
      <template v-if="ft.results.length > 0 || ft.loading">
        <div class="result-count" v-if="ft.count > 0">找到 <strong>{{ ft.count }}</strong> 条结果</div>
        <el-skeleton :loading="ft.loading" animated :rows="5">
          <template #template>
            <div style="padding: 8px 0;">
              <el-skeleton-item v-for="i in 5" :key="i" variant="text" style="display: block; width: 100%; height: 40px; margin-bottom: 6px;" />
            </div>
          </template>
          <template #default>
            <el-table :data="ft.results" stripe size="small" highlight-current-row>
              <el-table-column prop="id" label="ID" width="80" />
              <el-table-column prop="model_name" label="模型" width="120">
                <template #default="{ row }"><el-tag size="small">{{ row.model_name }}</el-tag></template>
              </el-table-column>
              <el-table-column prop="model_alias" label="别名" width="100" />
              <el-table-column label="数据" min-width="300">
                <template #default="{ row }">
                  <span v-for="(v, k) in (row.data || {})" :key="k" class="data-tag">
                    <strong>{{ k }}:</strong> {{ v }}
                  </span>
                </template>
              </el-table-column>
              <template #empty>
                <el-empty description="输入关键词或选择模型开始搜索" />
              </template>
            </el-table>
          </template>
        </el-skeleton>
        <div v-if="ft.count > 0" class="pagination-wrap">
          <el-pagination
            v-model:current-page="ft.page"
            v-model:page-size="ft.pageSize"
            :total="ft.count"
            :page-sizes="[10, 20, 50]"
            layout="total, sizes, prev, pager, next"
            @current-change="doFulltextSearch"
            @size-change="doFulltextSearch"
          />
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { toRef } from 'vue'
import { useFulltext } from '../composables/useFulltext'

const props = defineProps({
  models: { type: Array, required: true },
})

const modelsRef = toRef(props, 'models')
const { ft, doFulltextSearch } = useFulltext(modelsRef)
</script>

<style scoped>
.fulltext-tab {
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

.data-tag {
  display: inline-block;
  font-size: 12px;
  padding: 1px 6px;
  margin: 2px 4px 2px 0;
  background: var(--color-muted);
  border-radius: 4px;
  color: var(--color-text-secondary);
}

.data-tag strong {
  color: var(--color-text-primary);
}

.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
