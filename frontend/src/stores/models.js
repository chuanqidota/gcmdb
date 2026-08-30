import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getAllModels, getModelGroups, getModelRelationTypes } from '../api/search'

export const useModelsStore = defineStore('models', () => {
  const models = ref([])          // 过滤 is_usable !== false
  const groups = ref([])          // 模型分组
  const relationTypes = ref([])   // 关系类型
  const loading = ref(false)
  const loaded = ref(false)
  let pendingPromise = null       // 并发去重

  async function fetchModels() {
    if (loaded.value && !loading.value) return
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
    return fetchModels()
  }

  return { models, groups, relationTypes, loading, loaded, fetchModels, invalidate }
})
