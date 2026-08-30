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
