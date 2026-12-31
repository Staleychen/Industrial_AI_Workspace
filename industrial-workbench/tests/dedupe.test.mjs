import test from 'node:test'
import assert from 'node:assert/strict'
import { openDb, one, rows } from '../server/src/db.js'
import { seedAll } from '../server/src/seed/index.js'
import { ensureSystemData } from '../server/src/services/systemHub.js'
import { listApprovals } from '../server/src/services/approvalService.js'
import { ROLE_PERMISSIONS } from '../server/src/constants.js'
import { users as seedUsers } from '../server/src/seed/base.js'

function seededDb() {
  const db = openDb(':memory:')
  seedAll(db)
  ensureSystemData(db)
  return db
}

test('去重回归：审批列表支持 taskId 精确过滤（任务详情不再拉全量审批）', () => {
  const db = seededDb()
  const all = listApprovals(db, {})
  assert.ok(all.length >= 2)
  const byTask = listApprovals(db, { taskId: 'task-3' })
  assert.ok(byTask.length >= 1)
  assert.ok(byTask.every((a) => a.taskId === 'task-3'))
  const pendingTask3 = listApprovals(db, { taskId: 'task-3', status: 'pending' })
  assert.ok(pendingTask3.every((a) => a.taskId === 'task-3' && a.status === 'pending'))
  assert.equal(listApprovals(db, { taskId: 'NO-SUCH-TASK' }).length, 0)
  assert.ok(byTask.length < all.length || all.every((a) => a.taskId === 'task-3'))
})

test('去重回归：种子用户权限唯一来源为 ROLE_PERMISSIONS（不漂移）', () => {
  for (const u of seedUsers) {
    assert.deepEqual(u.permissions, ROLE_PERMISSIONS[u.role], `${u.id} 权限应与 ROLE_PERMISSIONS.${u.role} 一致`)
  }
  const db = seededDb()
  for (const u of rows(db, 'SELECT id, role, permissions FROM users')) {
    assert.deepEqual(JSON.parse(u.permissions), ROLE_PERMISSIONS[u.role], `${u.id} 落库权限应与角色默认权限一致`)
  }
  // 权限值未被本次重构意外改动
  assert.deepEqual(ROLE_PERMISSIONS.admin, ['*'])
  assert.ok(ROLE_PERMISSIONS.quality.includes('approvals:approve_quality'))
  assert.ok(ROLE_PERMISSIONS.equipment.includes('approvals:approve_work_order'))
  assert.ok(ROLE_PERMISSIONS.manager.includes('approvals:approve_all'))
  assert.ok(!ROLE_PERMISSIONS.itot.some((p) => p.startsWith('approvals:approve')))
})
