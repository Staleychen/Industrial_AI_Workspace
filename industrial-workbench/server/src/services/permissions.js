// 统一的权限判断：基于 users.permissions（JSON 数组），供接口与审批服务共用
export function permissionsOf(user) {
  if (!user) return []
  let p = user.permissions
  if (typeof p === 'string') {
    try {
      p = JSON.parse(p)
    } catch {
      p = []
    }
  }
  return Array.isArray(p) ? p.map((x) => String(x)) : []
}

export function hasPermission(user, permission) {
  if (!user || !permission) return false
  const perms = permissionsOf(user)
  return perms.includes('*') || perms.includes(permission)
}

export function approvalPermissionFor(approverRole, actionType) {
  if (approverRole === 'equipment' || actionType === 'write_work_order') return 'approvals:approve_work_order'
  if (approverRole === 'quality' || actionType === 'write_qms_action') return 'approvals:approve_quality'
  if (approverRole === 'process' || actionType === 'process_change') return 'approvals:approve_process'
  return `approvals:approve_${approverRole || 'unknown'}`
}

export function canApproveApproval(actor, approval) {
  if (!actor || !approval) return false
  const requestedBy = approval.requested_by ?? approval.requestedBy ?? null
  if (requestedBy && actor.id && String(requestedBy) === String(actor.id)) return false
  if (hasPermission(actor, 'approvals:approve_all')) return true
  const role = approval.approver_role ?? approval.approverRole ?? ''
  const actionType = approval.action_type ?? approval.actionType ?? ''
  return hasPermission(actor, approvalPermissionFor(role, actionType))
}
