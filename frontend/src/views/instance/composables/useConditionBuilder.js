import { ref } from 'vue'
import { buildWhere as _buildWhere, OPERATORS } from '../../../utils/conditionBuilder'

export { OPERATORS }

export function useConditionBuilder() {
  const conditions = ref([])

  function addCondition(group = 1) {
    conditions.value.push({ group, field: '', op: 'eq', val: '' })
  }

  function addOrGroup() {
    const maxGroup = conditions.value.reduce((max, c) => Math.max(max, c.group || 1), 0)
    conditions.value.push({ group: maxGroup + 1, field: '', op: 'eq', val: '' })
  }

  function removeCondition(index) {
    conditions.value.splice(index, 1)
  }

  function resetConditions() {
    conditions.value = []
  }

  function sortConditions() {
    conditions.value.sort((a, b) => (a.group || 1) - (b.group || 1))
  }

  function buildWhere(overrideConditions) {
    const conds = overrideConditions || conditions.value
    const sorted = [...conds].sort((a, b) => (a.group || 1) - (b.group || 1))
    return _buildWhere(sorted)
  }

  return {
    conditions,
    addCondition,
    addOrGroup,
    removeCondition,
    resetConditions,
    sortConditions,
    buildWhere,
    OPERATORS,
  }
}
