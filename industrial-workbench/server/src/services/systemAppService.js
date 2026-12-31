// 模拟企业系统业务功能服务（沙箱）：在 mock_resources 上提供看板/新建/状态流转/查询等基础业务操作
// 所有写操作受角色权限约束、写入平台审计日志，不直接控制真实 OT 设备/安全联锁。
import { rows, one, nowIso, parseJson, withSavepoint } from '../db.js'
import { insertMockResource, findConnector, getSystemOverview, listResource, nextCapaNo } from './systemHub.js'
import { appendAudit } from './audit.js'
import { ROLES } from '../constants.js'

export class SystemAppError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export const SYSTEM_WRITE_ROLES = {
  conn_mes: ['operator', 'process', 'planning', 'manager', 'itot', 'admin'],
  conn_erp: ['planning', 'manager', 'itot', 'admin'],
  conn_plm: ['process', 'manager', 'itot', 'admin'],
  conn_qms: ['quality', 'manager', 'itot', 'admin'],
  conn_cmms: ['equipment', 'operator', 'manager', 'itot', 'admin'],
  conn_lims: ['quality', 'process', 'manager', 'itot', 'admin'],
  conn_scada: ['equipment', 'operator', 'process', 'itot', 'admin'],
  conn_opcua: ['equipment', 'itot', 'admin'],
  conn_mqtt: ['equipment', 'itot', 'admin'],
  conn_tsdb: ['process', 'quality', 'itot', 'admin'],
  conn_wms: ['planning', 'operator', 'manager', 'itot', 'admin']
}
const READ_ONLY_SYSTEMS = new Set(['conn_tsdb'])

const fail = (status, msg) => {
  throw new SystemAppError(status, msg)
}
const str = (v, fb = '', max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : typeof v === 'number' && Number.isFinite(v) ? String(v).slice(0, max) : fb)
const int = (v, fb = NaN, min = -1e9, max = 1e9) => {
  const n = Number(v)
  if (!Number.isFinite(n)) return fb
  const x = Math.round(n)
  if (!Number.isFinite(x) || x < min || x > max) return fb
  return x
}
const num = (v, fb = NaN, min = -1e9, max = 1e9) => {
  const n = Number(v)
  if (!Number.isFinite(n) || n < min || n > max) return fb
  return n
}
const compactDate = (iso = nowIso()) => String(iso).slice(0, 10).replace(/-/g, '')
const nowText = () => nowIso().slice(0, 16).replace('T', ' ')
const day = () => nowIso().slice(0, 10)
const addDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
const roleName = (role) => ROLES.find((r) => r.key === role)?.name || role

function getRecords(db, system, resource) {
  const data = listResource(db, system, resource)
  return data?.rows || []
}
function getRecord(db, system, resource, key) {
  return getRecords(db, system, resource).find((r) => String(r.__key) === String(key)) || null
}
function saveRecord(db, system, resource, key, data) {
  insertMockResource(db, system, resource, key, data)
}
function nextCode(records, field, prefix, width = 2) {
  const re = new RegExp('^' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d+)$')
  let max = 0
  for (const r of records) {
    const m = String(r[field] || '').match(re)
    if (m) max = Math.max(max, Number(m[1]) || 0)
  }
  return prefix + String(max + 1).padStart(width, '0')
}

export function getSystemApp(db, systemId, actor) {
  const c = findConnector(db, systemId)
  if (!c) return null
  const overview = getSystemOverview(db, c.id)
  const records = {}
  for (const r of overview.resources || []) {
    const data = listResource(db, c.id, r.key)
    records[r.key] = data?.rows || []
  }
  const roles = SYSTEM_WRITE_ROLES[c.id] || []
  const canWrite = Boolean(actor && roles.includes(actor.role) && !READ_ONLY_SYSTEMS.has(c.id))
  return {
    system: overview.system,
    resources: overview.resources || [],
    records,
    writeRoles: roles.map((role) => ({ role, label: roleName(role) })),
    canWrite,
    readOnly: READ_ONLY_SYSTEMS.has(c.id),
    sandbox: true,
    serverTime: nowIso()
  }
}

function audit(db, actor, action, targetType, targetId, detail = {}) {
  appendAudit(db, {
    actor: { id: actor.id, name: actor.name, role: actor.role, role_name: actor.role_name, permissions: [] },
    action: `system.action.${action}`,
    targetType: targetSystemType(targetType),
    targetId,
    detail
  })
}
function targetSystemType(t) {
  return t
}

export function executeSystemAction(db, { systemId, action, payload, actor }) {
  const c = findConnector(db, systemId)
  if (!c) fail(404, '系统不存在')
  if (!actor) fail(401, '请先登录')
  const allowedRoles = SYSTEM_WRITE_ROLES[c.id] || []
  if (!allowedRoles.includes(actor.role)) fail(403, `当前角色「${roleName(actor.role)}」无「${c.name}」业务操作权限（允许角色：${allowedRoles.map(roleName).join(' / ')}）`)
  if (READ_ONLY_SYSTEMS.has(c.id)) fail(403, `${c.name} 为只读时序查询系统，不支持业务写入操作`)
  const p = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}
  const sys = c.id
  return withSavepoint(
    db,
    () => {
      switch (action) {
        // ========================= MES =========================
        case 'mes.create_order': {
          const product = str(p.product, '', 80)
          if (!product) fail(400, '请填写产品名称')
          const qty = int(p.plan_qty, NaN, 1, 100000)
          if (!Number.isFinite(qty)) fail(400, '计划数量必须为 1-100000 的整数')
          const lines = getRecords(db, sys, 'lines')
          const line = lines.find((l) => l.name === str(p.line)) || lines[0]
          if (!line) fail(400, '无可用产线')
          const priority = ['高', '中', '低'].includes(p.priority) ? p.priority : '中'
          const orders = getRecords(db, sys, 'production_orders')
          const orderNo = nextCode(orders, 'order_no', `MO-${compactDate()}-`, 2)
          const rec = {
            order_no: orderNo,
            product,
            line: line.name,
            plan_qty: qty,
            done_qty: 0,
            unit: str(p.unit, '件', 20),
            progress_pct: 0,
            status: '待下达',
            priority,
            planned_start: nowText(),
            planned_end: str(p.planned_end, `${addDays(2)} 18:00`, 40),
            customer: str(p.customer, '未指定客户', 60),
            so_no: str(p.so_no, '', 40),
            equipment_code: str(p.equipment_code, line.name.includes('喷煤') ? 'M-101' : 'K-201', 40),
            remark: str(p.remark, '模拟 MES 新建工单', 200)
          }
          saveRecord(db, sys, 'production_orders', orderNo, rec)
          audit(db, actor, action, 'mes_order', orderNo, { product, plan_qty: qty, line: line.name })
          return { message: `制造工单 ${orderNo} 已创建（待下达）`, record: rec, key: orderNo }
        }
        case 'mes.release_order': {
          const orderNo = str(p.order_no)
          const o = getRecord(db, sys, 'production_orders', orderNo)
          if (!o) fail(404, '制造工单不存在')
          if (o.status !== '待下达') fail(409, `工单当前状态为「${o.status}」，仅待下达工单可下达`)
          const rec = { ...o, status: '已下达', released_by: actor.name, released_at: nowIso() }
          saveRecord(db, sys, 'production_orders', orderNo, rec)
          audit(db, actor, action, 'mes_order', orderNo, { from: o.status, to: '已下达' })
          return { message: `工单 ${orderNo} 已下达至产线`, record: rec, key: orderNo }
        }
        case 'mes.start_order': {
          const orderNo = str(p.order_no)
          const o = getRecord(db, sys, 'production_orders', orderNo)
          if (!o) fail(404, '制造工单不存在')
          if (o.status !== '已下达') fail(409, `工单当前状态为「${o.status}」，请先下达后再开工`)
          const rec = { ...o, status: '生产中', planned_start: nowText(), started_by: actor.name }
          saveRecord(db, sys, 'production_orders', orderNo, rec)
          const line = getRecords(db, sys, 'lines').find((l) => l.name === o.line)
          if (line) saveRecord(db, sys, 'lines', line.__key, { ...line, status: '运行', current_order: orderNo, current_product: o.product })
          audit(db, actor, action, 'mes_order', orderNo, { from: o.status, to: '生产中' })
          return { message: `工单 ${orderNo} 已开工（生产中）`, record: rec, key: orderNo }
        }
        case 'mes.report': {
          const orderNo = str(p.order_no)
          const o = getRecord(db, sys, 'production_orders', orderNo)
          if (!o) fail(404, '制造工单不存在')
          if (o.status !== '生产中') fail(409, `工单当前状态为「${o.status}」，仅生产中工单可报工`)
          const okQty = int(p.qty_ok, 0, 0, 200000)
          const ngQty = int(p.qty_ng, 0, 0, 200000)
          if (okQty + ngQty <= 0) fail(400, '报工数量（合格+不良）必须大于 0')
          const doneQty = Number(o.done_qty || 0) + okQty
          const progress = Math.min(100, Math.round((doneQty / Math.max(1, Number(o.plan_qty) || 1)) * 1000) / 10)
          const finished = doneQty >= Number(o.plan_qty || 0)
          const updatedOrder = { ...o, done_qty: doneQty, progress_pct: progress, status: finished ? '已完成' : '生产中', reported_at: nowText() }
          saveRecord(db, sys, 'production_orders', orderNo, updatedOrder)
          const reports = getRecords(db, sys, 'work_reports')
          const reportNo = nextCode(reports, 'report_no', `RP-${compactDate()}-`, 3)
          const report = {
            report_no: reportNo,
            order_no: orderNo,
            process: o.line || '生产',
            equipment_code: str(p.equipment_code, o.equipment_code || 'K-201', 40),
            operator: str(p.operator, actor.name, 40),
            shift: str(p.shift, '白班', 20),
            qty_ok: okQty,
            qty_ng: ngQty,
            start_time: o.planned_start || nowText(),
            end_time: nowText(),
            standard_cycle_sec: 15,
            actual_cycle_sec: int(p.actual_cycle_sec, 14, 1, 3600),
            status: '已完成',
            note: str(p.note, `模拟报工：合格 ${okQty} / 不良 ${ngQty}`, 300)
          }
          saveRecord(db, sys, 'work_reports', reportNo, report)
          for (const b of getRecords(db, sys, 'batches').filter((x) => x.order_no === orderNo)) {
            const newGood = Math.min(Number(b.qty || 0), Number(b.good_qty || 0) + okQty)
            saveRecord(db, sys, 'batches', b.__key, { ...b, good_qty: newGood, fpy: Number((newGood / Math.max(1, Number(b.qty) || 1)).toFixed(3)), quality_status: ngQty > 0 ? '待检' : b.quality_status })
          }
          audit(db, actor, action, 'mes_order', orderNo, { report_no: reportNo, qty_ok: okQty, qty_ng: ngQty, status: updatedOrder.status })
          return { message: `报工完成（${reportNo}）：合格 ${okQty} 件、不良 ${ngQty} 件${finished ? '，工单已完工' : ''}`, record: report, key: reportNo, order: updatedOrder }
        }
        case 'mes.close_order': {
          const orderNo = str(p.order_no)
          const o = getRecord(db, sys, 'production_orders', orderNo)
          if (!o) fail(404, '制造工单不存在')
          if (o.status !== '生产中') fail(409, `工单当前状态为「${o.status}」，仅生产中工单可关闭`)
          const rec = { ...o, status: '已完成', progress_pct: 100, closed_by: actor.name, closed_at: nowText() }
          saveRecord(db, sys, 'production_orders', orderNo, rec)
          audit(db, actor, action, 'mes_order', orderNo, { from: o.status, to: '已完成' })
          return { message: `制造工单 ${orderNo} 已关闭`, record: rec, key: orderNo }
        }

        // ========================= ERP =========================
        case 'erp.create_sales_order': {
          const customer = str(p.customer, '', 80)
          const product = str(p.product, '', 80)
          if (!customer) fail(400, '请填写客户名称')
          if (!product) fail(400, '请填写产品名称')
          const qty = int(p.qty, NaN, 1, 1000000)
          if (!Number.isFinite(qty)) fail(400, '订单数量必须为正整数')
          const price = num(p.unit_price, NaN, 0, 1e9)
          if (!Number.isFinite(price)) fail(400, '请填写合法单价')
          const orders = getRecords(db, sys, 'sales_orders')
          const soNo = nextCode(orders, 'so_no', 'SO-2026-', 3)
          const rec = {
            so_no: soNo, customer, product, qty, unit: str(p.unit, '件', 20), unit_price: price,
            amount: Math.round(qty * price * 100) / 100, order_date: day(), due_date: str(p.due_date, addDays(7), 20),
            status: '待确认', priority: ['高', '中', '低'].includes(p.priority) ? p.priority : '中', linked_order: '', remark: str(p.remark, '模拟 ERP 新建销售订单', 200)
          }
          saveRecord(db, sys, 'sales_orders', soNo, rec)
          audit(db, actor, action, 'erp_so', soNo, { customer, product, qty, amount: rec.amount })
          return { message: `销售订单 ${soNo} 已创建（待确认）`, record: rec, key: soNo }
        }
        case 'erp.confirm_sales_order': {
          const soNo = str(p.so_no)
          const o = getRecord(db, sys, 'sales_orders', soNo)
          if (!o) fail(404, '销售订单不存在')
          if (o.status !== '待确认') fail(409, `订单当前状态为「${o.status}」，仅待确认订单可确认`)
          const rec = { ...o, status: '已确认', confirmed_by: actor.name, confirmed_at: nowText() }
          saveRecord(db, sys, 'sales_orders', soNo, rec)
          audit(db, actor, action, 'erp_so', soNo, { from: o.status, to: '已确认' })
          return { message: `销售订单 ${soNo} 已确认`, record: rec, key: soNo }
        }
        case 'erp.create_purchase_order': {
          const materialCode = str(p.material_code, '', 60)
          const material = getRecords(db, sys, 'materials').find((m) => m.material_code === materialCode)
          if (!material) fail(400, '物料编码不存在，请从物料主数据选择')
          const suppliers = getRecords(db, sys, 'suppliers')
          const supplier = suppliers.find((s) => s.supplier_code === str(p.supplier_code) || s.name === str(p.supplier)) || suppliers[0]
          if (!supplier) fail(400, '无可用供应商')
          const qty = int(p.qty, NaN, 1, 1000000)
          if (!Number.isFinite(qty)) fail(400, '采购数量必须为正整数')
          const price = num(p.unit_price, NaN, 0, 1e9)
          const unitPrice = Number.isFinite(price) ? price : Number(material.standard_cost || 0)
          const orders = getRecords(db, sys, 'purchase_orders')
          const poNo = nextCode(orders, 'po_no', `PO-${compactDate()}-`, 2)
          const rec = {
            po_no: poNo, supplier: supplier.name, supplier_code: supplier.supplier_code, material_code: material.material_code,
            material_name: material.material_name, qty, unit: material.unit || str(p.unit, '件', 20), unit_price: unitPrice,
            amount: Math.round(qty * unitPrice * 100) / 100, order_date: day(), promised_date: str(p.promised_date, addDays(7), 20),
            actual_date: '', status: '待收货', remark: str(p.remark, '模拟 ERP 新建采购订单', 200)
          }
          saveRecord(db, sys, 'purchase_orders', poNo, rec)
          audit(db, actor, action, 'erp_po', poNo, { material_code: material.material_code, qty, supplier: supplier.name })
          return { message: `采购订单 ${poNo} 已创建（待收货）`, record: rec, key: poNo }
        }
        case 'erp.receive_purchase': {
          const poNo = str(p.po_no)
          const po = getRecord(db, sys, 'purchase_orders', poNo)
          if (!po) fail(404, '采购订单不存在')
          if (po.status === '已到货') fail(409, '采购订单已收货')
          const updatedPo = { ...po, status: '已到货', actual_date: day(), received_by: actor.name }
          saveRecord(db, sys, 'purchase_orders', poNo, updatedPo)
          const invList = getRecords(db, sys, 'inventory')
          const inv = invList.find((i) => i.material_code === po.material_code)
          const material = getRecords(db, sys, 'materials').find((m) => m.material_code === po.material_code)
          let updatedInv
          if (inv) {
            const newQty = Number(inv.qty || 0) + Number(po.qty || 0)
            const reserved = Number(inv.reserved_qty || 0)
            updatedInv = { ...inv, qty: newQty, available_qty: Math.max(0, newQty - reserved), last_movement_date: day(), status: newQty - reserved <= 0 ? '缺货' : reserved > 0 ? '部分冻结' : '正常' }
            saveRecord(db, sys, 'inventory', inv.__key, updatedInv)
          } else {
            const newQty = Number(po.qty || 0)
            updatedInv = {
              material_code: po.material_code, material_name: po.material_name || material?.material_name || po.material_code,
              warehouse: '原料库B', location: 'B-01-01', qty: newQty, unit: po.unit || material?.unit || '件', reserved_qty: 0,
              available_qty: newQty, safety_stock: Number(material?.safety_stock || 0), status: '正常', last_movement_date: day()
            }
            saveRecord(db, sys, 'inventory', po.material_code, updatedInv)
          }
          audit(db, actor, action, 'erp_po', poNo, { material_code: po.material_code, qty: po.qty, inventory_qty: updatedInv.qty })
          return { message: `采购订单 ${poNo} 已收货入库，${updatedInv.material_name} 库存增至 ${updatedInv.qty} ${updatedInv.unit}`, record: updatedPo, key: poNo, inventory: updatedInv }
        }

        // ========================= PLM =========================
        case 'plm.create_document': {
          const title = str(p.title, '', 100)
          if (!title) fail(400, '请填写文档/图纸标题')
          const docs = getRecords(db, sys, 'documents')
          const docNo = nextCode(docs, 'doc_no', `DWG-${new Date().getFullYear()}-`, 3)
          const version = str(p.version, 'v1.0', 20)
          const rec = {
            doc_no: docNo, title, doc_type: str(p.doc_type, '零件图', 40), product: str(p.product, '烧结齿轮坯', 60), version,
            status: '设计中', owner: str(p.owner, actor.name, 40), effective_date: '', file_ref: `PLM/${docNo}-${version}-draft.pdf`,
            change_note: str(p.change_note, '模拟 PLM 新建图纸', 200)
          }
          saveRecord(db, sys, 'documents', docNo, rec)
          audit(db, actor, action, 'plm_doc', docNo, { title, version })
          return { message: `图纸/文档 ${docNo} 已创建（设计中）`, record: rec, key: docNo }
        }
        case 'plm.publish_document': {
          const docNo = str(p.doc_no)
          const doc = getRecord(db, sys, 'documents', docNo)
          if (!doc) fail(404, '图纸/文档不存在')
          if (doc.status === '已发布') fail(409, '文档已发布')
          const rec = { ...doc, status: '已发布', effective_date: day(), released_by: actor.name }
          saveRecord(db, sys, 'documents', docNo, rec)
          audit(db, actor, action, 'plm_doc', docNo, { from: doc.status, to: '已发布' })
          return { message: `文档 ${docNo} 已发布生效`, record: rec, key: docNo }
        }
        case 'plm.create_eco': {
          const title = str(p.title, '', 120)
          const affected = str(p.affected_item, '', 80)
          if (!title) fail(400, '请填写变更标题')
          if (!affected) fail(400, '请填写受影响物料/文档/标准编号')
          const ecos = getRecords(db, sys, 'ecos')
          const ecoNo = nextCode(ecos, 'eco_no', 'ECO-2026-', 3)
          const rec = {
            eco_no: ecoNo, title, affected_item: affected, reason: str(p.reason, '模拟 PLM 变更申请', 200),
            impact_level: ['高', '中', '低'].includes(p.impact_level) ? p.impact_level : '中', requester: str(p.requester, actor.name, 40),
            status: '草稿', submitted_at: '', target_date: str(p.target_date, addDays(14), 20), description: str(p.description, '', 500)
          }
          saveRecord(db, sys, 'ecos', ecoNo, rec)
          audit(db, actor, action, 'plm_eco', ecoNo, { title, affected_item: affected })
          return { message: `工程变更单 ${ecoNo} 已创建（草稿）`, record: rec, key: ecoNo }
        }
        case 'plm.submit_eco':
        case 'plm.review_eco':
        case 'plm.implement_eco': {
          const ecoNo = str(p.eco_no)
          const eco = getRecord(db, sys, 'ecos', ecoNo)
          if (!eco) fail(404, '工程变更单不存在')
          let rec = { ...eco }
          if (action === 'plm.submit_eco') {
            if (eco.status !== '草稿') fail(409, `变更单当前状态为「${eco.status}」，仅草稿可提交评审`)
            rec = { ...eco, status: '待评审', submitted_at: day() }
          } else if (action === 'plm.review_eco') {
            if (eco.status !== '待评审') fail(409, `变更单当前状态为「${eco.status}」，仅待评审可评审`)
            const decision = str(p.decision)
            if (!['approve', 'reject'].includes(decision)) fail(400, '请选择批准或驳回')
            rec = { ...eco, status: decision === 'approve' ? '已批准' : '已驳回', reviewed_by: actor.name, reviewed_at: nowIso(), review_note: str(p.note, decision === 'approve' ? '评审通过' : '评审驳回', 200) }
          } else {
            if (eco.status !== '已批准') fail(409, `变更单当前状态为「${eco.status}」，仅已批准变更可实施`)
            rec = { ...eco, status: '已实施', implemented_by: actor.name, implemented_at: nowIso() }
            const doc = getRecord(db, sys, 'documents', String(eco.affected_item || ''))
            if (doc) {
              const ver = String(doc.version || 'v1.0')
              const m = ver.match(/^v(\d+)\.(\d+)$/)
              const nextVer = m ? `v${m[1]}.${Number(m[2]) + 1}` : 'v1.1'
              saveRecord(db, sys, 'documents', doc.__key, { ...doc, version: nextVer, status: '已发布', effective_date: day(), change_note: `${ecoNo} ${eco.title}`.slice(0, 200), file_ref: `PLM/${doc.doc_no}-${nextVer}.pdf` })
            }
            const std = getRecord(db, sys, 'standards', String(eco.affected_item || ''))
            if (std) saveRecord(db, sys, 'standards', std.__key, { ...std, status: '现行', change_ref: ecoNo })
          }
          saveRecord(db, sys, 'ecos', ecoNo, rec)
          audit(db, actor, action, 'plm_eco', ecoNo, { from: eco.status, to: rec.status })
          return { message: `变更单 ${ecoNo} 状态已更新为「${rec.status}」`, record: rec, key: ecoNo }
        }

        // ========================= QMS =========================
        case 'qms.create_inspection': {
          const batchNo = str(p.batch_no, '', 60)
          const item = str(p.item, '', 80)
          if (!batchNo) fail(400, '请填写批次号')
          if (!item) fail(400, '请填写检验对象/产品')
          const sampleQty = int(p.sample_qty, NaN, 1, 100000)
          if (!Number.isFinite(sampleQty)) fail(400, '抽样数量必须为正整数')
          let okQty = p.ok_qty === undefined || p.ok_qty === '' ? NaN : int(p.ok_qty, NaN, 0, sampleQty)
          let ngQty = p.ng_qty === undefined || p.ng_qty === '' ? NaN : int(p.ng_qty, NaN, 0, sampleQty)
          if (!Number.isFinite(okQty) && !Number.isFinite(ngQty)) {
            okQty = sampleQty
            ngQty = 0
          } else if (!Number.isFinite(ngQty)) ngQty = sampleQty - okQty
          else if (!Number.isFinite(okQty)) okQty = sampleQty - ngQty
          if (okQty < 0 || ngQty < 0 || okQty + ngQty !== sampleQty) fail(400, '合格数 + 不合格数必须等于抽样数量')
          const inspectType = str(p.inspect_type, '成品检验', 40)
          const prefix = inspectType.includes('来料') ? 'IQC' : inspectType.includes('过程') ? 'IPQC' : inspectType.includes('成品') ? 'FQC' : 'QI'
          const orders = getRecords(db, sys, 'inspection_orders')
          const inspectNo = nextCode(orders, 'inspect_no', `${prefix}-${compactDate()}-`, 2)
          const result = ngQty > 0 ? '不合格' : '合格'
          const rec = {
            inspect_no: inspectNo, inspect_type: inspectType, batch_no: batchNo, item, sample_qty: sampleQty, ok_qty: okQty, ng_qty: ngQty,
            result, inspector: str(p.inspector, actor.name, 40), inspect_time: nowText(), remark: str(p.remark, '模拟 QMS 新建检验单', 200)
          }
          saveRecord(db, sys, 'inspection_orders', inspectNo, rec)
          let defect = null
          if (ngQty > 0) {
            const defects = getRecords(db, sys, 'defects')
            const defectCode = nextCode(defects, 'code', `QF-${compactDate()}-`, 2)
            defect = {
              code: defectCode, batch_no: batchNo, product: item, defect_type: '检验不合格', qty: ngQty, severity: ngQty >= 10 ? '高' : '中',
              station: inspectType, status: '待处理', found_at: nowText(), description: `检验单 ${inspectNo} 发现 ${ngQty} 件不合格，待质量工程师处置。`
            }
            saveRecord(db, sys, 'defects', defectCode, defect)
          }
          audit(db, actor, action, 'qms_inspection', inspectNo, { batch_no: batchNo, result, ng_qty: ngQty, defect_code: defect?.code || null })
          return { message: `检验单 ${inspectNo} 已创建：${result}${defect ? `，自动生成缺陷记录 ${defect.code}` : ''}`, record: rec, key: inspectNo, defect }
        }
        case 'qms.update_defect_status': {
          const code = str(p.code)
          const status = str(p.status)
          if (!['待处理', '处理中', '已关闭'].includes(status)) fail(400, '缺陷状态非法')
          const row = getRecord(db, sys, 'defects', code)
          if (!row) fail(404, '缺陷记录不存在')
          if (row.status === status) fail(409, `缺陷已是「${status}」状态`)
          const rec = { ...row, status, updated_by: actor.name, updated_at: nowIso() }
          saveRecord(db, sys, 'defects', code, rec)
          audit(db, actor, action, 'qms_defect', code, { from: row.status, to: status })
          return { message: `缺陷 ${code} 状态已更新为「${status}」`, record: rec, key: code }
        }
        case 'qms.create_capa': {
          const source = str(p.source, '人工发起', 80)
          const issue = str(p.issue, '', 200)
          const act = str(p.action, '', 300)
          if (!issue) fail(400, '请填写问题描述')
          if (!act) fail(400, '请填写纠正措施')
          const capaNo = nextCapaNo(db)
          const rec = {
            capa_no: capaNo, source, issue, action: act, owner: str(p.owner, '陈思雨', 40),
            due_date: str(p.due_date, addDays(14), 20), status: '执行中', verify_result: '待验证', linked_ref: str(p.linked_ref, '模拟 QMS 新建', 80)
          }
          saveRecord(db, sys, 'capas', capaNo, rec)
          audit(db, actor, action, 'qms_capa', capaNo, { source, owner: rec.owner })
          return { message: `CAPA ${capaNo} 已创建（执行中）`, record: rec, key: capaNo }
        }
        case 'qms.advance_capa': {
          const capaNo = str(p.capa_no)
          const target = str(p.target)
          const row = getRecord(db, sys, 'capas', capaNo)
          if (!row) fail(404, 'CAPA 不存在')
          const allowed = { '执行中': ['待验证'], '待验证': ['已关闭', '执行中'], '已关闭': [] }
          if (!(allowed[row.status] || []).includes(target)) fail(409, `CAPA 当前状态为「${row.status}」，不能流转到「${target}」`)
          const rec = { ...row, status: target, verify_result: target === '已关闭' ? str(p.verify_result, '验证通过，措施有效', 200) : target === '执行中' ? str(p.verify_result, '验证不通过，继续整改', 200) : row.verify_result, updated_by: actor.name }
          saveRecord(db, sys, 'capas', capaNo, rec)
          audit(db, actor, action, 'qms_capa', capaNo, { from: row.status, to: target })
          return { message: `CAPA ${capaNo} 状态已更新为「${target}」`, record: rec, key: capaNo }
        }

        // ========================= CMMS =========================
        case 'cmms.create_work_order': {
          const eqCode = str(p.equipment_code, '', 40)
          const eq = getRecords(db, sys, 'equipment').find((e) => e.code === eqCode)
          if (!eq) fail(400, '设备编码不存在，请从设备台账选择')
          const title = str(p.title, '', 120)
          if (!title) fail(400, '请填写工单标题')
          const orders = getRecords(db, sys, 'work_orders')
          const year = new Date().getFullYear()
          const code = nextCode(orders, 'code', `WO-${year}-`, 4)
          const rec = {
            code, equipment_code: eq.code, title, type: str(p.type, '维修工单', 40), priority: ['高', '中', '低'].includes(p.priority) ? p.priority : '中',
            status: '待派工', assignee: '', created_at: nowIso(), source_system: 'CMMS', note: str(p.note, '模拟 CMMS 新建维修工单', 300), parts: []
          }
          saveRecord(db, sys, 'work_orders', code, rec)
          audit(db, actor, action, 'cmms_wo', code, { equipment_code: eq.code, title })
          return { message: `维修工单 ${code} 已创建（待派工）`, record: rec, key: code }
        }
        case 'cmms.assign_work_order': {
          const code = str(p.code)
          const assignee = str(p.assignee, '', 40)
          if (!assignee) fail(400, '请选择/填写维修负责人')
          const row = getRecord(db, sys, 'work_orders', code)
          if (!row) fail(404, '维修工单不存在')
          if (row.status !== '待派工') fail(409, `工单当前状态为「${row.status}」，仅待派工可派工`)
          const rec = { ...row, status: '已派工', assignee, assigned_by: actor.name, assigned_at: nowIso() }
          saveRecord(db, sys, 'work_orders', code, rec)
          audit(db, actor, action, 'cmms_wo', code, { assignee, from: row.status, to: '已派工' })
          return { message: `工单 ${code} 已派工给 ${assignee}`, record: rec, key: code }
        }
        case 'cmms.start_work_order': {
          const code = str(p.code)
          const row = getRecord(db, sys, 'work_orders', code)
          if (!row) fail(404, '维修工单不存在')
          if (!['已派工', '待维修', '待接单'].includes(row.status)) fail(409, `工单当前状态为「${row.status}」，请先派工后再开始维修`)
          const rec = { ...row, status: '进行中', assignee: row.assignee || actor.name, started_at: nowIso(), started_by: actor.name }
          saveRecord(db, sys, 'work_orders', code, rec)
          audit(db, actor, action, 'cmms_wo', code, { from: row.status, to: '进行中' })
          return { message: `工单 ${code} 已开始维修（进行中）`, record: rec, key: code }
        }
        case 'cmms.complete_work_order': {
          const code = str(p.code)
          const row = getRecord(db, sys, 'work_orders', code)
          if (!row) fail(404, '维修工单不存在')
          if (row.status !== '进行中') fail(409, `工单当前状态为「${row.status}」，仅进行中工单可完工`)
          const hours = num(p.repair_hours, NaN, 0, 1000)
          const parts = Array.isArray(p.parts) ? p.parts.map((x) => str(x, '', 60)).filter(Boolean) : row.parts || []
          const rec = {
            ...row, status: '待验收', repair_hours: Number.isFinite(hours) ? hours : row.repair_hours || 1,
            parts, note: `${row.note || ''}${row.note ? '；' : ''}完工说明：${str(p.note, '维修完成，待验收', 300)}`.trim(), completed_at: nowIso(), completed_by: actor.name
          }
          saveRecord(db, sys, 'work_orders', code, rec)
          audit(db, actor, action, 'cmms_wo', code, { from: row.status, to: '待验收', repair_hours: rec.repair_hours })
          return { message: `工单 ${code} 已完工，待验收`, record: rec, key: code }
        }
        case 'cmms.accept_work_order': {
          const code = str(p.code)
          const row = getRecord(db, sys, 'work_orders', code)
          if (!row) fail(404, '维修工单不存在')
          if (row.status !== '待验收') fail(409, `工单当前状态为「${row.status}」，仅待验收工单可验收`)
          const rec = { ...row, status: '已完成', accepted_by: actor.name, accepted_at: nowIso(), accept_note: str(p.note, '验收通过', 200) }
          saveRecord(db, sys, 'work_orders', code, rec)
          audit(db, actor, action, 'cmms_wo', code, { from: row.status, to: '已完成' })
          return { message: `工单 ${code} 验收通过，已完成`, record: rec, key: code }
        }
        case 'cmms.create_fault': {
          const eqCode = str(p.equipment_code, '', 40)
          if (!getRecords(db, sys, 'equipment').some((e) => e.code === eqCode)) fail(400, '设备编码不存在')
          const type = str(p.fault_type, '', 60)
          const symptom = str(p.symptom, '', 300)
          if (!type) fail(400, '请填写故障类型')
          if (!symptom) fail(400, '请填写故障现象')
          const list = getRecords(db, sys, 'fault_records')
          const faultNo = nextCode(list, 'fault_no', `FL-${compactDate()}-`, 2)
          const rec = {
            fault_no: faultNo, equipment_code: eqCode, fault_type: type, symptom, root_cause: '', occurred_at: str(p.occurred_at, nowText(), 40),
            downtime_min: int(p.downtime_min, 0, 0, 100000), repair_hours: 0, status: '待处理', linked_work_order: ''
          }
          saveRecord(db, sys, 'fault_records', faultNo, rec)
          audit(db, actor, action, 'cmms_fault', faultNo, { equipment_code: eqCode, fault_type: type })
          return { message: `故障记录 ${faultNo} 已上报（待处理）`, record: rec, key: faultNo }
        }

        // ========================= LIMS =========================
        case 'lims.create_sample': {
          const type = str(p.sample_type, '油液', 40)
          const prefix = type.includes('油液') ? 'OIL' : type.includes('成品') ? 'FG' : 'MAT'
          const samples = getRecords(db, sys, 'samples')
          const sampleNo = nextCode(samples, 'sample_no', `${prefix}-${compactDate()}-`, 2)
          const rec = {
            sample_no: sampleNo, sample_type: type, source: str(p.source, '', 120), sampled_at: nowText(), sampled_by: str(p.sampled_by, actor.name, 40),
            priority: ['加急', '常规'].includes(p.priority) ? p.priority : '常规', status: '待检', test_items: str(p.test_items, type.includes('油液') ? '水分 / 铁谱 / 黏度 / 酸值' : '抗拉强度 / 硬度 / 成分', 200)
          }
          if (!rec.source) fail(400, '请填写样品来源（设备/批次/物料）')
          saveRecord(db, sys, 'samples', sampleNo, rec)
          audit(db, actor, action, 'lims_sample', sampleNo, { sample_type: type, source: rec.source })
          return { message: `样品 ${sampleNo} 已登记（待检）`, record: rec, key: sampleNo }
        }
        case 'lims.enter_result': {
          const sampleNo = str(p.sample_no)
          const sample = getRecord(db, sys, 'samples', sampleNo)
          if (!sample) fail(404, '样品不存在')
          if (!['待检', '检验中'].includes(sample.status)) fail(409, `样品当前状态为「${sample.status}」，不能录入结果`)
          const kind = str(p.kind, sample.sample_type.includes('油液') ? 'oil' : 'material')
          const tester = str(p.tested_by, actor.name, 40)
          let rec, test, result
          if (kind === 'oil') {
            const moisture = num(p.moisture_pct, 0, 0, 100)
            const fe = num(p.fe_ppm, 0, 0, 100000)
            const viscosity = num(p.viscosity_40c, 100, 1, 10000)
            const acid = num(p.acid_value, 0, 0, 100)
            if (![moisture, fe, viscosity, acid].every(Number.isFinite)) fail(400, '油液指标数值非法')
            result = moisture > 0.1 || fe > 150 || acid > 2 ? '异常' : '正常'
            const tests = getRecords(db, sys, 'oil_tests')
            const testNo = nextCode(tests, 'test_no', `OILT-${compactDate()}-`, 2)
            test = {
              test_no: testNo, sample_no: sampleNo, equipment_code: str(p.equipment_code, 'M-101', 40), moisture_pct: moisture, fe_ppm: fe,
              viscosity_40c: viscosity, acid_value: acid, result, conclusion: str(p.conclusion, `水分 ${moisture}%、铁谱 ${fe} ppm、40℃黏度 ${viscosity} cSt、酸值 ${acid} mgKOH/g，判定 ${result}`, 300),
              tested_by: tester, tested_at: nowText()
            }
            saveRecord(db, sys, 'oil_tests', testNo, test)
          } else {
            const tensile = num(p.tensile_mpa, NaN, 1, 5000)
            const hardness = num(p.hardness_hrc, NaN, 1, 100)
            if (!Number.isFinite(tensile) || !Number.isFinite(hardness)) fail(400, '请填写合法抗拉强度与硬度')
            const compOk = str(p.composition_ok, '是', 10)
            result = tensile >= 650 && hardness >= 45 && hardness <= 65 && compOk === '是' ? '合格' : '不合格'
            const tests = getRecords(db, sys, 'material_tests')
            const testNo = nextCode(tests, 'test_no', `MATT-${compactDate()}-`, 2)
            test = {
              test_no: testNo, sample_no: sampleNo, batch_no: str(p.batch_no, sample.source.split(' ').pop() || '', 60), material: str(p.material, '烧结齿轮坯', 60),
              tensile_mpa: tensile, hardness_hrc: hardness, composition_ok: compOk, result, tested_by: tester, tested_at: nowText()
            }
            saveRecord(db, sys, 'material_tests', testNo, test)
          }
          rec = { ...sample, status: '待审核', result, tested_by: tester, tested_at: nowText(), test_no: test.test_no }
          saveRecord(db, sys, 'samples', sampleNo, rec)
          audit(db, actor, action, 'lims_sample', sampleNo, { test_no: test.test_no, result })
          return { message: `样品 ${sampleNo} 检验结果已录入：${result}，待审核`, record: test, key: test.test_no, sample: rec }
        }
        case 'lims.review_sample': {
          const sampleNo = str(p.sample_no)
          const decision = str(p.decision)
          if (!['approve', 'reject'].includes(decision)) fail(400, '请选择审核通过或退回复检')
          const sample = getRecord(db, sys, 'samples', sampleNo)
          if (!sample) fail(404, '样品不存在')
          if (sample.status !== '待审核') fail(409, `样品当前状态为「${sample.status}」，仅待审核样品可审核`)
          const rec = decision === 'approve'
            ? { ...sample, status: '已完成', reviewed_by: actor.name, reviewed_at: nowIso(), review_note: str(p.note, '审核通过', 200) }
            : { ...sample, status: '待检', reviewed_by: actor.name, reviewed_at: nowIso(), review_note: str(p.note, '审核退回，需复检', 200) }
          saveRecord(db, sys, 'samples', sampleNo, rec)
          audit(db, actor, action, 'lims_sample', sampleNo, { decision, from: sample.status, to: rec.status })
          return { message: decision === 'approve' ? `样品 ${sampleNo} 审核通过，已完成` : `样品 ${sampleNo} 已退回复检`, record: rec, key: sampleNo }
        }

        // ========================= SCADA =========================
        case 'scada.ack_alarm':
        case 'scada.close_alarm': {
          const code = str(p.code)
          const row = getRecord(db, sys, 'alarms', code)
          if (!row) fail(404, 'SCADA 报警不存在')
          if (row.status === '已关闭') fail(409, '报警已关闭')
          let rec
          if (action === 'scada.ack_alarm') {
            rec = { ...row, status: '已确认', ack_by: actor.name, ack_at: nowIso(), ack_note: str(p.note, '已确认，开始处置', 200) }
          } else {
            rec = { ...row, status: '已关闭', root_cause: str(p.root_cause, row.root_cause || '已确认并处理完毕', 200), closed_by: actor.name, closed_at: nowIso() }
          }
          saveRecord(db, sys, 'alarms', code, rec)
          audit(db, actor, action, 'scada_alarm', code, { from: row.status, to: rec.status })
          return { message: action === 'scada.ack_alarm' ? `报警 ${code} 已确认` : `报警 ${code} 已关闭`, record: rec, key: code }
        }

        // ========================= OPC UA =========================
        case 'opcua.read_node': {
          const nodeId = str(p.node_id)
          const node = getRecord(db, sys, 'nodes', nodeId)
          if (!node) fail(404, 'OPC UA 节点不存在')
          const value = Number(node.value)
          const jitter = typeof value === 'number' && Number.isFinite(value) ? Math.round((value + (Math.random() - 0.5) * Math.abs(value || 1) * 0.002) * 10000) / 10000 : value
          audit(db, actor, action, 'opcua_node', nodeId, { value: jitter })
          return { message: `节点 ${node.display_name || nodeId} 读取成功：${jitter} ${node.unit || ''}（只读模拟）`, record: { ...node, value: jitter, timestamp: nowIso(), quality: 'Good' }, key: nodeId }
        }
        case 'opcua.create_subscription': {
          const nodeId = str(p.node_id)
          const node = getRecord(db, sys, 'nodes', nodeId)
          if (!node) fail(404, 'OPC UA 节点不存在')
          if (String(node.access || '').includes('write') && !String(node.access || '').includes('read')) fail(409, '只读接入模式禁止订阅控制写节点')
          const existing = getRecords(db, sys, 'subscriptions').find((s) => s.node === nodeId && s.status === '活动')
          if (existing) fail(409, '该节点已存在活动订阅')
          const subs = getRecords(db, sys, 'subscriptions')
          const subId = nextCode(subs, 'sub_id', 'SUB-', 3)
          const rec = { sub_id: subId, session_id: str(p.session_id, 'SESS-001', 40), node: nodeId, interval_ms: int(p.interval_ms, 1000, 200, 60000), status: '活动', last_notify: nowIso() }
          saveRecord(db, sys, 'subscriptions', subId, rec)
          audit(db, actor, action, 'opcua_sub', subId, { node: nodeId, interval_ms: rec.interval_ms })
          return { message: `已创建订阅 ${subId}（${nodeId}）`, record: rec, key: subId }
        }
        case 'opcua.cancel_subscription': {
          const subId = str(p.sub_id)
          const sub = getRecord(db, sys, 'subscriptions', subId)
          if (!sub) fail(404, '订阅不存在')
          if (sub.status !== '活动') fail(409, '订阅已取消')
          const rec = { ...sub, status: '已取消', cancelled_by: actor.name, cancelled_at: nowIso() }
          saveRecord(db, sys, 'subscriptions', subId, rec)
          audit(db, actor, action, 'opcua_sub', subId, { node: sub.node })
          return { message: `订阅 ${subId} 已取消`, record: rec, key: subId }
        }

        // ========================= MQTT =========================
        case 'mqtt.publish': {
          const topic = str(p.topic, '', 200)
          const t = getRecord(db, sys, 'topics', topic)
          if (!t) fail(400, 'Topic 不存在，请先从主题列表选择')
          if (/DCMD|NCMD|CMD|CONTROL|WRITE/i.test(topic) || /DCMD|NCMD|CMD/i.test(String(t.message_type || ''))) fail(403, '禁止向控制命令类 Topic 发布消息（平台红线：模拟系统仅允许业务遥测/事件发布）')
          const rawVal = p.value
          const value = typeof rawVal === 'number' && Number.isFinite(rawVal) ? rawVal : Number(rawVal)
          if (!Number.isFinite(value) && !str(rawVal)) fail(400, '请填写消息值（数值或文本）')
          const msgs = getRecords(db, sys, 'messages')
          const msgId = nextCode(msgs, 'msg_id', `MSG-${compactDate()}-`, 3)
          const rec = {
            msg_id: msgId, topic, timestamp: nowIso(), metric: str(p.metric, topic.split('/').pop() || 'value', 80),
            value: Number.isFinite(value) ? value : str(rawVal, '', 80), unit: str(p.unit, '', 20), quality: ['good', 'bad', 'uncertain'].includes(p.quality) ? p.quality : 'good'
          }
          saveRecord(db, sys, 'messages', msgId, rec)
          saveRecord(db, sys, 'topics', t.__key, { ...t, message_count: Number(t.message_count || 0) + 1, last_message_at: nowText() })
          audit(db, actor, action, 'mqtt_topic', topic, { msg_id: msgId, metric: rec.metric, value: rec.value })
          return { message: `模拟消息 ${msgId} 已发布到 ${topic}`, record: rec, key: msgId }
        }

        // ========================= WMS =========================
        case 'wms.create_inbound': {
          const materialCode = str(p.material_code, '', 60)
          const qty = int(p.qty, NaN, 1, 1000000)
          if (!materialCode) fail(400, '请选择/填写物料编码')
          if (!Number.isFinite(qty)) fail(400, '入库数量必须为正整数')
          const material = getRecords(db, 'conn_erp', 'materials').find((m) => m.material_code === materialCode) || getRecords(db, sys, 'stock').find((s) => s.material_code === materialCode)
          const wh = str(p.warehouse, '原料库B', 40)
          const list = getRecords(db, sys, 'inbound_orders')
          const inboundNo = nextCode(list, 'inbound_no', `IN-${compactDate()}-`, 2)
          const rec = {
            inbound_no: inboundNo, type: str(p.type, '采购入库', 40), reference: str(p.reference, '模拟手工入库', 80),
            material_code: materialCode, name: str(p.name, material?.material_name || material?.name || materialCode, 100), qty,
            unit: str(p.unit, material?.unit || '件', 20), warehouse: wh, location: str(p.location, 'B-01-01', 60),
            status: '待收货', created_at: nowText(), completed_at: '', operator: str(p.operator, actor.name, 40)
          }
          saveRecord(db, sys, 'inbound_orders', inboundNo, rec)
          audit(db, actor, action, 'wms_inbound', inboundNo, { material_code: materialCode, qty, warehouse: wh })
          return { message: `入库单 ${inboundNo} 已创建（待收货）`, record: rec, key: inboundNo }
        }
        case 'wms.confirm_inbound': {
          const inboundNo = str(p.inbound_no)
          const order = getRecord(db, sys, 'inbound_orders', inboundNo)
          if (!order) fail(404, '入库单不存在')
          if (order.status === '已完成') fail(409, '入库单已完成收货')
          const stocks = getRecords(db, sys, 'stock')
          let stock = stocks.find((s) => String(s.material_code) === String(order.material_code) && s.warehouse === order.warehouse)
          if (!stock) stock = stocks.find((s) => s.name === order.name && s.warehouse === order.warehouse)
          let newQty
          if (stock) {
            newQty = Number(stock.qty || 0) + Number(order.qty || 0)
            saveRecord(db, sys, 'stock', stock.__key, { ...stock, qty: newQty, status: stock.status === '冻结' ? '冻结' : '正常' })
          } else {
            newQty = Number(order.qty || 0)
            const sku = `WH-${order.warehouse.replace(/[^A-Za-z0-9]/g, '')}-${order.material_code}-01`
            stock = {
              sku, material_code: order.material_code, name: order.name, batch_no: '—', qty: newQty, unit: order.unit, location: order.location || 'B-01-01',
              warehouse: order.warehouse, production_date: '—', expiry_date: '—', status: '正常', owner: actor.name
            }
            saveRecord(db, sys, 'stock', sku, stock)
          }
          const rec = { ...order, status: '已完成', completed_at: nowText(), confirmed_by: actor.name }
          saveRecord(db, sys, 'inbound_orders', inboundNo, rec)
          const moves = getRecords(db, sys, 'stock_movements')
          const moveNo = nextCode(moves, 'move_no', `MV-${compactDate()}-`, 2)
          const movement = { move_no: moveNo, time: nowText(), type: '入库', material: order.name, qty: Number(order.qty), unit: order.unit, warehouse: order.warehouse, reference: inboundNo, operator: actor.name, balance_after: newQty }
          saveRecord(db, sys, 'stock_movements', moveNo, movement)
          audit(db, actor, action, 'wms_inbound', inboundNo, { stock_qty_after: newQty, movement: moveNo })
          return { message: `入库单 ${inboundNo} 已收货上架，${order.name} 库存变为 ${newQty} ${order.unit}`, record: rec, key: inboundNo, movement }
        }
        case 'wms.create_outbound': {
          const sku = str(p.sku, '', 80)
          const stock = getRecord(db, sys, 'stock', sku) || getRecords(db, sys, 'stock').find((s) => s.material_code === str(p.material_code) && s.warehouse === str(p.warehouse))
          if (!stock) fail(400, '请选择有效的库存批次（SKU）')
          if (stock.status === '冻结') fail(409, '该库存批次已冻结，不能创建出库单')
          const qty = int(p.qty, NaN, 1, 1000000)
          if (!Number.isFinite(qty)) fail(400, '出库数量必须为正整数')
          if (qty > Number(stock.qty || 0)) fail(409, `库存不足：${stock.name} 当前仅 ${stock.qty} ${stock.unit}`)
          const list = getRecords(db, sys, 'outbound_orders')
          const outboundNo = nextCode(list, 'outbound_no', `OUT-${compactDate()}-`, 2)
          const rec = {
            outbound_no: outboundNo, sku: stock.__key, material_code: stock.material_code, type: str(p.type, '销售出库', 40),
            reference: str(p.reference, '模拟出库', 80), name: stock.name, qty, unit: stock.unit, warehouse: stock.warehouse,
            status: '待出库', created_at: nowText(), operator: str(p.operator, actor.name, 40)
          }
          saveRecord(db, sys, 'outbound_orders', outboundNo, rec)
          audit(db, actor, action, 'wms_outbound', outboundNo, { sku: stock.__key, qty })
          return { message: `出库单 ${outboundNo} 已创建（待出库）`, record: rec, key: outboundNo }
        }
        case 'wms.confirm_outbound': {
          const outboundNo = str(p.outbound_no)
          const order = getRecord(db, sys, 'outbound_orders', outboundNo)
          if (!order) fail(404, '出库单不存在')
          if (order.status === '已出库') fail(409, '出库单已完成出库')
          const stock = getRecord(db, sys, 'stock', order.sku) || getRecords(db, sys, 'stock').find((s) => s.material_code === order.material_code && s.warehouse === order.warehouse && s.name === order.name)
          if (!stock) fail(409, '对应库存批次不存在，无法出库')
          if (stock.status === '冻结') fail(409, '库存批次已冻结，不能出库，请先解冻')
          const qty = Number(order.qty || 0)
          if (Number(stock.qty || 0) < qty) fail(409, `库存不足：${stock.name} 当前仅 ${stock.qty} ${stock.unit}`)
          const newQty = Number(stock.qty || 0) - qty
          saveRecord(db, sys, 'stock', stock.__key, { ...stock, qty: newQty, status: newQty <= 0 ? '缺货' : stock.status === '冻结' ? '冻结' : '正常' })
          const rec = { ...order, status: '已出库', completed_at: nowText(), confirmed_by: actor.name }
          saveRecord(db, sys, 'outbound_orders', outboundNo, rec)
          const moves = getRecords(db, sys, 'stock_movements')
          const moveNo = nextCode(moves, 'move_no', `MV-${compactDate()}-`, 2)
          const movement = { move_no: moveNo, time: nowText(), type: '出库', material: order.name, qty, unit: order.unit, warehouse: order.warehouse, reference: outboundNo, operator: actor.name, balance_after: newQty }
          saveRecord(db, sys, 'stock_movements', moveNo, movement)
          audit(db, actor, action, 'wms_outbound', outboundNo, { stock_qty_after: newQty, movement: moveNo })
          return { message: `出库单 ${outboundNo} 已拣货出库，${order.name} 剩余 ${newQty} ${order.unit}`, record: rec, key: outboundNo, movement }
        }
        case 'wms.freeze_stock':
        case 'wms.unfreeze_stock': {
          const sku = str(p.sku)
          const stock = getRecord(db, sys, 'stock', sku)
          if (!stock) fail(404, '库存批次不存在')
          const target = action === 'wms.freeze_stock' ? '冻结' : '正常'
          if (stock.status === target) fail(409, `库存批次已是「${target}」状态`)
          const rec = { ...stock, status: target, updated_by: actor.name, updated_at: nowIso() }
          saveRecord(db, sys, 'stock', sku, rec)
          audit(db, actor, action, 'wms_stock', sku, { from: stock.status, to: target })
          return { message: `库存批次 ${stock.name}（${sku}）已${target === '冻结' ? '冻结' : '解冻'}`, record: rec, key: sku }
        }
        default:
          fail(400, `不支持的业务操作：${action}`)
      }
    },
    'system_app_action'
  )
}
