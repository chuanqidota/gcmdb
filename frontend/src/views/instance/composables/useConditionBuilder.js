import { ref } from 'vue'
import { buildWhere as _buildWhere } from '../../../utils/conditionBuilder'

export const OPERATORS = [
  { label: '=', value: 'eq' },
  { label: '!=', value: 'ne' },
  { label: '>', value: 'gt' },
  { label: '>=', value: 'ge' },
  { label: '<', value: 'lt' },
  { label: '<=', value: 'le' },
  { label: '包含', value: 'contains' },
  { label: '开头是', value: 'startswith' },
  { label: '结尾是', value: 'endswith' },
  { label: '在列表', value: 'in' },
  { label: '模糊搜索', value: 'search' },
]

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
    conds.sort((a, b) => (a.group || 1) - (b.group || 1))
    return _buildWhere(conds)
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
