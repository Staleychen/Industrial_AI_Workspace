import React, { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Descriptions, Drawer, Input, InputNumber, Modal, Progress, Select, Table, Tabs, Tag } from 'antd'
import {
  CheckCircleOutlined,
  DownloadOutlined,
  ExperimentOutlined,
  InboxOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SendOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import { message } from '../utils/feedback'
import EChart from '../components/Charts'

const statusColor = (v: any): string => {
  const s = String(v || '')
  if (/报警|异常|缺货|缺料|延期|逾期|离线|不合格|已驳回|冻结|拒绝|故障|高危|停用/.test(s)) return 'red'
  if (/预警|待检|待排产|进行中|生产中|在途|待审批|待收货|待上架|质检中|即将到期|偏低|试制|设计中|审批中|校准中|执行中|待验证|让步接收|处理中|待派工|已派工|待验收|待审核|待下达|待确认|待出库|草稿|待评审|暂停/.test(s)) return 'orange'
  if (/正常|合格|已完成|已修复|在线|活动|已关闭|已到货|已出库|已发货|已实施|已批准|已恢复|量产|运行|现行|受控|充足|通过|已发布|已确认|已下达|已实施/.test(s)) return 'green'
  return 'blue'
}
const st = (v: any) => <Tag color={statusColor(v)} style={{ marginInlineEnd: 0 }}>{v ?? '—'}</Tag>
const showVal = (v: any) => {
  if (v === null || v === undefined || v === '') return <span className="wb-subtle">—</span>
  if (typeof v === 'object') return <span className="wb-mono" style={{ fontSize: 12 }}>{JSON.stringify(v)}</span>
  return <span>{String(v)}</span>
}
const sum = (list: any[], field: string) => list.reduce((s, r) => s + (Number(r[field]) || 0), 0)
const trendLabel = (t: any) => (t && typeof t === 'object' ? (t.rising ? '上升' : '下降') : t || '—')
const fmtNum = (n: number) => (Number.isFinite(n) ? n.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) : '—')

function exportCsv(filename: string, rows: any[], columns: any[]) {
  const cols = columns.filter((c) => c.dataIndex && c.dataIndex !== 'actions')
  const esc = (v: any) => {
    if (v === null || v === undefined) return ''
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [cols.map((c) => esc(typeof c.title === 'string' ? c.title : c.dataIndex)).join(','), ...rows.map((r) => cols.map((c) => esc(r[c.dataIndex])).join(','))]
  const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function Kpi({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: string; tone?: string }) {
  return (
    <div className="wb-card" style={{ padding: '12px 14px', minWidth: 140, flex: '1 1 140px', borderTop: `3px solid ${tone || '#2A80E9'}` }}>
      <div className="wb-subtle" style={{ fontSize: 12 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.4, marginTop: 2 }}>{value}</div>
      {sub ? <div className="wb-subtle" style={{ fontSize: 12 }}>{sub}</div> : null}
    </div>
  )
}

function TableCard({ title, rows, columns, extra, onRow, emptyText }: { title: string; rows: any[]; columns: any[]; extra?: React.ReactNode; onRow?: (r: any) => any; emptyText?: string }) {
  const [kw, setKw] = useState('')
  const filtered = useMemo(() => {
    const k = kw.trim().toLowerCase()
    if (!k) return rows
    return rows.filter((r) => columns.some((c) => c.dataIndex && c.dataIndex !== 'actions' && String(r[c.dataIndex] ?? '').toLowerCase().includes(k)))
  }, [rows, kw, columns])
  return (
    <div className="wb-card" style={{ marginBottom: 14 }}>
      <div className="wb-flex-between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
        <div className="wb-card-title" style={{ margin: 0 }}><span>{title}</span><span className="wb-subtle">共 {rows.length} 条{kw ? `，筛选 ${filtered.length} 条` : ''} · 点击行查看详情</span></div>
        <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
          <Input allowClear size="small" prefix={<span className="wb-subtle">筛选</span>} value={kw} onChange={(e) => setKw(e.target.value)} style={{ width: 160 }} />
          <Button size="small" icon={<DownloadOutlined />} onClick={() => exportCsv(`${title}-${new Date().toISOString().slice(0, 10)}.csv`, filtered, columns)}>导出</Button>
          {extra}
        </div>
      </div>
      <Table
        size="small"
        rowKey={(r: any, i?: number) => String(r.__key || r.code || r.order_no || r.so_no || r.po_no || r.inspect_no || r.capa_no || r.doc_no || r.eco_no || r.sample_no || r.test_no || r.sku || r.node_id || r.tag || r.topic || r.slug || r.name || r.measurement || r.plan_no || r.tool_no || r.id || i)}
        columns={columns}
        dataSource={filtered}
        pagination={{ pageSize: 8, hideOnSinglePage: true, size: 'small' }}
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: emptyText || '暂无数据' }}
        onRow={onRow ? (r: any) => ({ onClick: () => onRow(r), style: { cursor: 'pointer' } }) : undefined}
      />
    </div>
  )
}

type FieldDef = { name: string; label: string; type?: 'text' | 'number' | 'select' | 'textarea'; options?: any[]; placeholder?: string; required?: boolean; min?: number; max?: number; defaultValue?: any; full?: boolean }

function FormModal({ state, busy, onCancel, onSubmit }: { state: any; busy: boolean; onCancel: () => void; onSubmit: () => void }) {
  if (!state) return null
  const setVal = (name: string, v: any) => state.onChange(name, v)
  const fields: FieldDef[] = state.fields || []
  const values = state.values || {}
  const normOpts = (opts: any[]) => (opts || []).map((o) => (typeof o === 'object' ? o : { label: String(o), value: o }))
  const err = fields.find((f) => f.required && (values[f.name] === undefined || values[f.name] === null || String(values[f.name]).trim() === ''))
  return (
    <Modal open title={state.title} onCancel={onCancel} onOk={onSubmit} okText={state.okText || '提交'} cancelText="取消" confirmLoading={busy} width={640} destroyOnClose>
      {state.hint ? <Alert type="info" showIcon style={{ marginBottom: 12 }} message={<span style={{ fontSize: 13 }}>{state.hint}</span>} /> : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        {fields.map((f) => (
          <div key={f.name} data-field={f.name} style={{ gridColumn: f.full || f.type === 'textarea' ? '1 / -1' : 'auto' }}>
            <div style={{ fontSize: 12.5, marginBottom: 4, color: '#4a5568' }}>{f.label}{f.required ? <span style={{ color: '#E45757' }}> *</span> : null}</div>
            {f.type === 'select' ? (
              <Select style={{ width: '100%' }} value={values[f.name] === '' || values[f.name] === undefined ? undefined : values[f.name]} options={normOpts(f.options || [])} placeholder={f.placeholder || `请选择${f.label}`} onChange={(v) => setVal(f.name, v)} showSearch optionFilterProp="label" allowClear={!f.required} />
            ) : f.type === 'number' ? (
              <InputNumber style={{ width: '100%' }} value={values[f.name] === '' || values[f.name] === undefined || values[f.name] === null ? null : Number(values[f.name])} min={f.min} max={f.max} placeholder={f.placeholder} onChange={(v) => setVal(f.name, v)} />
            ) : f.type === 'textarea' ? (
              <Input.TextArea rows={3} value={values[f.name] ?? ''} placeholder={f.placeholder} onChange={(e) => setVal(f.name, e.target.value)} />
            ) : (
              <Input value={values[f.name] ?? ''} placeholder={f.placeholder} onChange={(e) => setVal(f.name, e.target.value)} />
            )}
          </div>
        ))}
      </div>
      {err ? <div style={{ color: '#E45757', fontSize: 12, marginTop: 10 }}>请填写：{err.label}</div> : null}
    </Modal>
  )
}

const optList = (list: any[], valueKey: string, labelKey: string) => list.map((x) => ({ value: x[valueKey], label: x[labelKey] || x[valueKey] }))

export default function SystemBizWorkspace({ systemId }: { systemId: string }) {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [tab, setTab] = useState('')
  const [modal, setModal] = useState<any>(null)
  const [drawer, setDrawer] = useState<{ title: string; record: any } | null>(null)
  const [series, setSeries] = useState<any>(null)
  const [seriesLoading, setSeriesLoading] = useState(false)
  const [measurement, setMeasurement] = useState('')

  const load = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await api.get(`/systems/${systemId}/app`)
      setData(res)
      setError('')
      return res
    } catch (e: any) {
      setError(e.message || '加载业务工作台失败')
      return null
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    setData(null)
    setModal(null)
    setDrawer(null)
    setSeries(null)
    setTab('')
    setMeasurement('')
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [systemId])

  const records: Record<string, any[]> = data?.records || {}
  const R = (resource: string): any[] => (Array.isArray(records[resource]) ? records[resource] : [])
  const canWrite = Boolean(data?.canWrite)
  const readOnly = Boolean(data?.readOnly)

  const runAction = async (action: string, payload: any, closeModal = true): Promise<any | null> => {
    setBusy(action)
    try {
      const res = await api.post(`/systems/${systemId}/app/action`, { action, payload })
      message.success(res.message || '操作成功')
      if (closeModal) setModal(null)
      await load(true)
      return res
    } catch (e: any) {
      message.error(e.message || '操作失败')
      return null
    } finally {
      setBusy('')
    }
  }

  const openForm = (cfg: { title: string; action: string; fields: FieldDef[]; okText?: string; hint?: string }) => {
    const values: any = {}
    for (const f of cfg.fields) {
      if (f.defaultValue !== undefined) values[f.name] = f.defaultValue
      else if (f.type === 'select' && f.options?.length) {
        const first = f.options[0]
        values[f.name] = typeof first === 'object' ? first.value : first
      } else values[f.name] = ''
    }
    setModal({ ...cfg, values, onChange: (name: string, v: any) => setModal((m: any) => (m ? { ...m, values: { ...m.values, [name]: v } } : m)) })
  }
  const submitModal = async () => {
    if (!modal) return
    const missing = (modal.fields || []).find((f: FieldDef) => f.required && (modal.values[f.name] === undefined || modal.values[f.name] === null || String(modal.values[f.name]).trim() === ''))
    if (missing) {
      message.warning(`请填写${missing.label}`)
      return
    }
    await runAction(modal.action, modal.values)
  }

  // TSDB 时序查询
  const loadSeries = async (name?: string) => {
    const m = name || measurement
    if (!m) return
    setSeriesLoading(true)
    try {
      const res = await api.get(`/systems/${systemId}/series`, { measurement: m })
      setSeries(res)
      setMeasurement(res?.measurement || m)
    } catch (e: any) {
      message.error(e.message || '时序查询失败')
      setSeries(null)
    } finally {
      setSeriesLoading(false)
    }
  }
  useEffect(() => {
    if (systemId !== 'conn_tsdb' || !data) return
    const m = (data.records?.measurements || [])[0]?.name || ''
    if (m && !measurement) {
      setMeasurement(m)
      loadSeries(m)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, systemId])
  const tsChartOption = useMemo(() => {
    if (!series?.series?.length) return null
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 46, right: 18, top: 28, bottom: 28 },
      xAxis: { type: 'category', data: series.series.map((p: any) => p.t), axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', name: series.unit, scale: true },
      series: [{ name: series.name, type: 'line', smooth: true, symbol: 'none', data: series.series.map((p: any) => p.value), lineStyle: { color: '#2A80E9', width: 2 }, areaStyle: { color: 'rgba(42,128,233,.12)' }, markLine: { silent: true, symbol: 'none', data: [...(series.warnHigh != null ? [{ yAxis: series.warnHigh, name: '预警', lineStyle: { color: '#F3AD48', type: 'dashed' } }] : []), ...(series.alarmHigh != null ? [{ yAxis: series.alarmHigh, name: '报警', lineStyle: { color: '#E45757', type: 'dashed' } }] : [])] } }]
    }
  }, [series])

  if (loading && !data) return <div className="wb-card" style={{ padding: 36, textAlign: 'center' }}><ReloadOutlined spin style={{ fontSize: 20, color: '#2A80E9' }} /><div className="wb-subtle" style={{ marginTop: 8 }}>正在加载系统业务工作台…</div></div>
  if (error && !data) return <Alert type="error" showIcon message="系统业务工作台加载失败" description={error} action={<Button size="small" onClick={() => load()}>重试</Button>} />
  if (!data) return null

  const openRow = (title: string, r: any) => setDrawer({ title, record: r })
  const detailCols = [
    { title: '字段', dataIndex: 'k', key: 'k', width: 190 },
    { title: '值', dataIndex: 'v', key: 'v', render: (v: any) => showVal(v) }
  ]
  const drawerItems = drawer ? Object.entries(drawer.record || {}).filter(([k]) => !k.startsWith('__')).map(([k, v]) => ({ k, v: typeof v === 'object' ? JSON.stringify(v, null, 2) : v })) : []

  const sysId = data.system?.id || systemId
  const tabKeyMap: Record<string, string> = {
    conn_mes: 'orders', conn_erp: 'sales', conn_plm: 'docs', conn_qms: 'inspections', conn_cmms: 'workorders',
    conn_lims: 'samples', conn_scada: 'tags', conn_opcua: 'nodes', conn_mqtt: 'topics', conn_tsdb: 'query', conn_wms: 'stock'
  }
  const firstTab = tabKeyMap[sysId] || 'main'
  const activeTab = tab || firstTab

  const renderMes = () => {
    const orders = R('production_orders'); const reports = R('work_reports'); const batches = R('batches'); const lines = R('lines')
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="制造工单" value={orders.length} sub={`待下达 ${orders.filter((o) => o.status === '待下达').length} · 待开工 ${orders.filter((o) => o.status === '已下达').length}`} />
        <Kpi label="生产中" value={orders.filter((o) => o.status === '生产中').length} tone="#F3AD48" />
        <Kpi label="已完成工单" value={orders.filter((o) => o.status === '已完成').length} tone="#3BA776" sub={`完工率 ${orders.length ? Math.round((orders.filter((o) => o.status === '已完成').length / orders.length) * 100) : 0}%`} />
        <Kpi label="累计报工合格" value={fmtNum(sum(reports, 'qty_ok'))} sub={`不良 ${fmtNum(sum(reports, 'qty_ng'))}`} tone="#7B61FF" />
        <Kpi label="批次追溯" value={batches.length} sub={`平均 FPY ${batches.length ? (batches.reduce((s, b) => s + Number(b.fpy || 0), 0) / batches.length).toFixed(3) : '—'}`} tone="#2A80E9" />
      </div>
    )
    const orderFields: FieldDef[] = [
      { name: 'product', label: '产品名称', required: true, defaultValue: '烧结齿轮坯' },
      { name: 'line', label: '产线', type: 'select', options: optList(lines, 'name', 'name'), required: true },
      { name: 'plan_qty', label: '计划数量', type: 'number', min: 1, max: 100000, required: true, defaultValue: 500 },
      { name: 'priority', label: '优先级', type: 'select', options: ['高', '中', '低'], defaultValue: '中' },
      { name: 'planned_end', label: '计划完工', placeholder: '如 2027-01-05 18:00', defaultValue: '2027-01-05 18:00' },
      { name: 'customer', label: '客户', defaultValue: '江淮传动科技' },
      { name: 'remark', label: '备注', type: 'textarea', defaultValue: '模拟 MES 新建工单' }
    ]
    const reportFields = (orderNo?: string): FieldDef[] => [
      { name: 'order_no', label: '制造工单', type: 'select', options: optList(orders.filter((o) => o.status === '生产中'), 'order_no', 'order_no'), required: true, defaultValue: orderNo },
      { name: 'qty_ok', label: '合格数量', type: 'number', min: 0, required: true, defaultValue: 100 },
      { name: 'qty_ng', label: '不良数量', type: 'number', min: 0, defaultValue: 0 },
      { name: 'operator', label: '操作人', defaultValue: '赵磊' },
      { name: 'shift', label: '班次', type: 'select', options: ['白班', '中班', '夜班'], defaultValue: '白班' },
      { name: 'equipment_code', label: '设备编码', defaultValue: 'K-201' },
      { name: 'note', label: '报工备注', type: 'textarea', defaultValue: '模拟报工' }
    ]
    const orderCols: any[] = [
      { title: '工单号', dataIndex: 'order_no', key: 'order_no', fixed: 'left' },
      { title: '产品', dataIndex: 'product', key: 'product' },
      { title: '产线', dataIndex: 'line', key: 'line' },
      { title: '优先级', dataIndex: 'priority', key: 'priority', render: (v: any) => <Tag color={v === '高' ? 'red' : v === '中' ? 'orange' : 'default'}>{v}</Tag> },
      { title: '计划', dataIndex: 'plan_qty', key: 'plan_qty' },
      { title: '已完成', dataIndex: 'done_qty', key: 'done_qty' },
      { title: '进度', dataIndex: 'progress_pct', key: 'progress_pct', render: (v: any) => <Progress percent={Number(v) || 0} size="small" style={{ width: 110, margin: 0 }} /> },
      { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) },
      { title: '计划完工', dataIndex: 'planned_end', key: 'planned_end' },
      {
        title: '操作', key: 'actions', fixed: 'right', width: 240,
        render: (_: any, r: any) => (
          <div className="wb-flex" style={{ gap: 4, flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
            {canWrite && r.status === '待下达' ? <Button size="small" type="primary" loading={busy === 'mes.release_order'} onClick={() => runAction('mes.release_order', { order_no: r.order_no })}>下达</Button> : null}
            {canWrite && r.status === '已下达' ? <Button size="small" icon={<PlayCircleOutlined />} loading={busy === 'mes.start_order'} onClick={() => runAction('mes.start_order', { order_no: r.order_no })}>开工</Button> : null}
            {canWrite && r.status === '生产中' ? <Button size="small" loading={busy === 'mes.report'} onClick={() => openForm({ title: `生产报工 · ${r.order_no}`, action: 'mes.report', okText: '提交报工', fields: reportFields(r.order_no), hint: `计划 ${r.plan_qty}，已完成 ${r.done_qty}；报工后自动生成报工单并更新批次与工单进度。` })}>报工</Button> : null}
            {canWrite && r.status === '生产中' ? <Button size="small" danger loading={busy === 'mes.close_order'} onClick={() => runAction('mes.close_order', { order_no: r.order_no })}>关闭</Button> : null}
          </div>
        )
      }
    ]
    const reportCols: any[] = [
      { title: '报工单号', dataIndex: 'report_no', key: 'report_no' }, { title: '工单号', dataIndex: 'order_no', key: 'order_no' }, { title: '工序', dataIndex: 'process', key: 'process' },
      { title: '设备', dataIndex: 'equipment_code', key: 'equipment_code' }, { title: '操作人', dataIndex: 'operator', key: 'operator' }, { title: '班次', dataIndex: 'shift', key: 'shift' },
      { title: '合格', dataIndex: 'qty_ok', key: 'qty_ok' }, { title: '不良', dataIndex: 'qty_ng', key: 'qty_ng' }, { title: '结束时间', dataIndex: 'end_time', key: 'end_time' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '备注', dataIndex: 'note', key: 'note' }
    ]
    const batchCols: any[] = [
      { title: '批次号', dataIndex: 'batch_no', key: 'batch_no' }, { title: '工单号', dataIndex: 'order_no', key: 'order_no' }, { title: '产品', dataIndex: 'product', key: 'product' }, { title: '产线', dataIndex: 'line', key: 'line' },
      { title: '数量', dataIndex: 'qty', key: 'qty' }, { title: '合格数', dataIndex: 'good_qty', key: 'good_qty' }, { title: 'FPY', dataIndex: 'fpy', key: 'fpy' }, { title: '质量状态', dataIndex: 'quality_status', key: 'quality_status', render: (v: any) => st(v) }, { title: '物料批号', dataIndex: 'material_lot', key: 'material_lot' }, { title: '开始时间', dataIndex: 'start_at', key: 'start_at' }, { title: '工艺参数', dataIndex: 'params', key: 'params' }
    ]
    const lineCols: any[] = [
      { title: '产线编码', dataIndex: 'code', key: 'code' }, { title: '产线名称', dataIndex: 'name', key: 'name' }, { title: '类型', dataIndex: 'type', key: 'type' }, { title: '产能', dataIndex: 'capacity', key: 'capacity' },
      { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '当前工单', dataIndex: 'current_order', key: 'current_order' }, { title: '当前产品', dataIndex: 'current_product', key: 'current_product' }, { title: 'OEE', dataIndex: 'oee', key: 'oee', render: (v: any) => `${Math.round((Number(v) || 0) * 100)}%` }
    ]
    return (
      <>
        {kpis}
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          { key: 'orders', label: `生产工单（${orders.length}）`, children: <TableCard title="生产工单" rows={orders} columns={orderCols} onRow={(r) => openRow(`制造工单 · ${r.order_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建制造工单', action: 'mes.create_order', okText: '创建工单', fields: orderFields, hint: '新工单初始状态为「待下达」，随后可下达、开工、报工；数据写入沙箱 MES。' })}>新建工单</Button> : null} /> },
          { key: 'reports', label: `生产报工（${reports.length}）`, children: <TableCard title="生产报工记录" rows={reports} columns={reportCols} onRow={(r) => openRow(`报工单 · ${r.report_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建生产报工', action: 'mes.report', okText: '提交报工', fields: reportFields() })}>新增报工</Button> : null} /> },
          { key: 'batches', label: `批次追溯（${batches.length}）`, children: <TableCard title="生产批次追溯" rows={batches} columns={batchCols} onRow={(r) => openRow(`批次 · ${r.batch_no}`, r)} /> },
          { key: 'lines', label: `产线状态（${lines.length}）`, children: <TableCard title="产线运行状态" rows={lines} columns={lineCols} onRow={(r) => openRow(`产线 · ${r.name}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderErp = () => {
    const sales = R('sales_orders'); const pos = R('purchase_orders'); const inv = R('inventory'); const mats = R('materials'); const sups = R('suppliers')
    const lowStock = inv.filter((i) => Number(i.qty) <= Number(i.safety_stock || 0))
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="销售订单" value={sales.length} sub={`待确认 ${sales.filter((s) => s.status === '待确认').length} 个`} />
        <Kpi label="销售金额合计" value={`¥${fmtNum(sum(sales, 'amount'))}`} tone="#7B61FF" />
        <Kpi label="采购订单" value={pos.length} sub={`待收货 ${pos.filter((p) => p.status === '待收货').length} 个`} tone="#F3AD48" />
        <Kpi label="库存物料" value={inv.length} sub={`低库存预警 ${lowStock.length} 项`} tone={lowStock.length ? '#E45757' : '#3BA776'} />
        <Kpi label="合格供应商" value={sups.length} tone="#3BA776" />
      </div>
    )
    const customerOpts = ['江淮传动科技', '华东重工装备', '恒力液压', '三一重工', '中联重科', '徐工机械'].map((x) => ({ label: x, value: x }))
    const salesFields: FieldDef[] = [
      { name: 'customer', label: '客户', type: 'select', options: customerOpts, required: true },
      { name: 'product', label: '产品', type: 'select', options: optList(mats, 'material_name', 'material_name'), required: true },
      { name: 'qty', label: '数量', type: 'number', min: 1, max: 1000000, required: true, defaultValue: 200 },
      { name: 'unit_price', label: '单价（元）', type: 'number', min: 0, required: true, defaultValue: 245 },
      { name: 'due_date', label: '交期', defaultValue: '2027-01-15' },
      { name: 'priority', label: '优先级', type: 'select', options: ['高', '中', '低'], defaultValue: '中' },
      { name: 'remark', label: '备注', type: 'textarea', defaultValue: '模拟 ERP 新建销售订单' }
    ]
    const poFields: FieldDef[] = [
      { name: 'material_code', label: '采购物料', type: 'select', options: optList(mats, 'material_code', 'material_name'), required: true },
      { name: 'supplier_code', label: '供应商', type: 'select', options: sups.map((s) => ({ label: `${s.name}（${s.rating}级）`, value: s.supplier_code })) },
      { name: 'qty', label: '采购数量', type: 'number', min: 1, max: 1000000, required: true, defaultValue: 100 },
      { name: 'unit_price', label: '含税单价（元）', type: 'number', min: 0, defaultValue: 100 },
      { name: 'promised_date', label: '承诺到货日', defaultValue: '2027-01-10' },
      { name: 'remark', label: '备注', type: 'textarea', defaultValue: '模拟 ERP 新建采购订单' }
    ]
    const salesCols: any[] = [
      { title: '销售单号', dataIndex: 'so_no', key: 'so_no', fixed: 'left' }, { title: '客户', dataIndex: 'customer', key: 'customer' }, { title: '产品', dataIndex: 'product', key: 'product' },
      { title: '数量', dataIndex: 'qty', key: 'qty' }, { title: '单价', dataIndex: 'unit_price', key: 'unit_price' }, { title: '金额', dataIndex: 'amount', key: 'amount', render: (v: any) => `¥${fmtNum(Number(v))}` },
      { title: '交期', dataIndex: 'due_date', key: 'due_date' }, { title: '优先级', dataIndex: 'priority', key: 'priority' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => <div onClick={(e) => e.stopPropagation()}>{canWrite && r.status === '待确认' ? <Button size="small" type="primary" loading={busy === 'erp.confirm_sales_order'} onClick={() => runAction('erp.confirm_sales_order', { so_no: r.so_no })}>确认订单</Button> : null}</div> }
    ]
    const poCols: any[] = [
      { title: '采购单号', dataIndex: 'po_no', key: 'po_no', fixed: 'left' }, { title: '供应商', dataIndex: 'supplier', key: 'supplier' }, { title: '物料', dataIndex: 'material_name', key: 'material_name' },
      { title: '数量', dataIndex: 'qty', key: 'qty' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '单价', dataIndex: 'unit_price', key: 'unit_price' }, { title: '金额', dataIndex: 'amount', key: 'amount', render: (v: any) => `¥${fmtNum(Number(v))}` },
      { title: '承诺到货', dataIndex: 'promised_date', key: 'promised_date' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => <div onClick={(e) => e.stopPropagation()}>{canWrite && r.status !== '已到货' ? <Button size="small" type="primary" icon={<CheckCircleOutlined />} loading={busy === 'erp.receive_purchase'} onClick={() => runAction('erp.receive_purchase', { po_no: r.po_no })}>收货入库</Button> : null}</div> }
    ]
    const invCols: any[] = [
      { title: '物料编码', dataIndex: 'material_code', key: 'material_code' }, { title: '物料名称', dataIndex: 'material_name', key: 'material_name' }, { title: '仓库', dataIndex: 'warehouse', key: 'warehouse' }, { title: '库位', dataIndex: 'location', key: 'location' },
      { title: '库存量', dataIndex: 'qty', key: 'qty' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '预留', dataIndex: 'reserved_qty', key: 'reserved_qty' }, { title: '可用', dataIndex: 'available_qty', key: 'available_qty' },
      { title: '安全库存', dataIndex: 'safety_stock', key: 'safety_stock' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any, r: any) => Number(r.qty) <= Number(r.safety_stock || 0) ? <Tag color="red">低于安全库存</Tag> : st(v) }, { title: '最近变动', dataIndex: 'last_movement_date', key: 'last_movement_date' }
    ]
    const matCols: any[] = [
      { title: '物料编码', dataIndex: 'material_code', key: 'material_code' }, { title: '名称', dataIndex: 'material_name', key: 'material_name' }, { title: '分类', dataIndex: 'category', key: 'category' }, { title: '规格', dataIndex: 'spec', key: 'spec' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '标准成本', dataIndex: 'standard_cost', key: 'standard_cost' }, { title: '安全库存', dataIndex: 'safety_stock', key: 'safety_stock' }, { title: 'ABC', dataIndex: 'abc_class', key: 'abc_class' }
    ]
    const supCols: any[] = [
      { title: '供应商编码', dataIndex: 'supplier_code', key: 'supplier_code' }, { title: '名称', dataIndex: 'name', key: 'name' }, { title: '类别', dataIndex: 'category', key: 'category' }, { title: '联系人', dataIndex: 'contact', key: 'contact' }, { title: '电话', dataIndex: 'phone', key: 'phone' }, { title: '评级', dataIndex: 'rating', key: 'rating' }, { title: '准时率', dataIndex: 'on_time_rate', key: 'on_time_rate', render: (v: any) => `${Math.round(Number(v || 0) * 100)}%` }, { title: '质量合格率', dataIndex: 'quality_rate', key: 'quality_rate', render: (v: any) => `${(Number(v || 0) * 100).toFixed(1)}%` }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }
    ]
    return (
      <>
        {kpis}
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          { key: 'sales', label: `销售订单（${sales.length}）`, children: <TableCard title="销售订单" rows={sales} columns={salesCols} onRow={(r) => openRow(`销售订单 · ${r.so_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建销售订单', action: 'erp.create_sales_order', okText: '创建订单', fields: salesFields })}>新建销售订单</Button> : null} /> },
          { key: 'purchase', label: `采购订单（${pos.length}）`, children: <TableCard title="采购订单" rows={pos} columns={poCols} onRow={(r) => openRow(`采购订单 · ${r.po_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建采购订单', action: 'erp.create_purchase_order', okText: '创建采购单', fields: poFields })}>新建采购订单</Button> : null} /> },
          { key: 'inventory', label: `库存（${inv.length}）`, children: <TableCard title="库存余额" rows={inv} columns={invCols} onRow={(r) => openRow(`库存 · ${r.material_name}`, r)} /> },
          { key: 'materials', label: `物料主数据（${mats.length}）`, children: <TableCard title="物料主数据" rows={mats} columns={matCols} onRow={(r) => openRow(`物料 · ${r.material_name}`, r)} /> },
          { key: 'suppliers', label: `供应商（${sups.length}）`, children: <TableCard title="合格供应商" rows={sups} columns={supCols} onRow={(r) => openRow(`供应商 · ${r.name}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderPlm = () => {
    const docs = R('documents'); const ecos = R('ecos'); const parts = R('parts'); const boms = R('bom_structures'); const stds = R('standards')
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="图纸/文档" value={docs.length} sub={`已发布 ${docs.filter((d) => d.status === '已发布').length} · 设计中 ${docs.filter((d) => d.status === '设计中').length}`} />
        <Kpi label="工程变更 ECO" value={ecos.length} sub={`草稿 ${ecos.filter((e) => e.status === '草稿').length} · 待评审 ${ecos.filter((e) => e.status === '待评审').length}`} tone="#F3AD48" />
        <Kpi label="已实施变更" value={ecos.filter((e) => e.status === '已实施').length} tone="#3BA776" />
        <Kpi label="零件/物料" value={parts.length} tone="#7B61FF" />
        <Kpi label="BOM 行" value={boms.length} sub={`标准 ${stds.length} 项`} tone="#2A80E9" />
      </div>
    )
    const docFields: FieldDef[] = [
      { name: 'title', label: '图纸/文档标题', required: true, placeholder: '如 烧结齿轮坯精加工图' },
      { name: 'doc_type', label: '文档类型', type: 'select', options: ['零件图', '装配图', '工艺图', '检验规范', '变更通知'], defaultValue: '零件图' },
      { name: 'product', label: '产品', defaultValue: '烧结齿轮坯' },
      { name: 'version', label: '版本', defaultValue: 'v1.0' },
      { name: 'owner', label: '负责人', defaultValue: '李设计' },
      { name: 'change_note', label: '说明', type: 'textarea', defaultValue: '模拟 PLM 新建图纸' }
    ]
    const ecoFields: FieldDef[] = [
      { name: 'title', label: '变更标题', required: true, placeholder: '如 烧结温度窗口收紧至 ±10℃' },
      { name: 'affected_item', label: '受影响物料/文档/标准编号', required: true, placeholder: '现有编号如 STD-QC-018 / PT-2101' },
      { name: 'reason', label: '变更原因', type: 'textarea', defaultValue: '质量改进' },
      { name: 'impact_level', label: '影响等级', type: 'select', options: ['高', '中', '低'], defaultValue: '中' },
      { name: 'requester', label: '发起人', defaultValue: '陈思雨' },
      { name: 'target_date', label: '计划完成日', defaultValue: '2027-01-15' },
      { name: 'description', label: '变更说明', type: 'textarea' }
    ]
    const docCols: any[] = [
      { title: '文档编号', dataIndex: 'doc_no', key: 'doc_no' }, { title: '标题', dataIndex: 'title', key: 'title' }, { title: '类型', dataIndex: 'doc_type', key: 'doc_type' }, { title: '产品', dataIndex: 'product', key: 'product' }, { title: '版本', dataIndex: 'version', key: 'version' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '负责人', dataIndex: 'owner', key: 'owner' }, { title: '生效日期', dataIndex: 'effective_date', key: 'effective_date' },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => <div onClick={(e) => e.stopPropagation()}>{canWrite && r.status !== '已发布' ? <Button size="small" type="primary" loading={busy === 'plm.publish_document'} onClick={() => runAction('plm.publish_document', { doc_no: r.doc_no })}>发布生效</Button> : null}</div> }
    ]
    const ecoCols: any[] = [
      { title: 'ECO 编号', dataIndex: 'eco_no', key: 'eco_no' }, { title: '标题', dataIndex: 'title', key: 'title' }, { title: '受影响项', dataIndex: 'affected_item', key: 'affected_item' }, { title: '原因', dataIndex: 'reason', key: 'reason' }, { title: '影响等级', dataIndex: 'impact_level', key: 'impact_level' }, { title: '发起人', dataIndex: 'requester', key: 'requester' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '目标日期', dataIndex: 'target_date', key: 'target_date' },
      { title: '操作', key: 'actions', fixed: 'right', width: 250, render: (_: any, r: any) => (
        <div className="wb-flex" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
          {canWrite && r.status === '草稿' ? <Button size="small" type="primary" loading={busy === 'plm.submit_eco'} onClick={() => runAction('plm.submit_eco', { eco_no: r.eco_no })}>提交评审</Button> : null}
          {canWrite && r.status === '待评审' ? <><Button size="small" type="primary" loading={busy === 'plm.review_eco'} onClick={() => runAction('plm.review_eco', { eco_no: r.eco_no, decision: 'approve', note: '评审通过' })}>批准</Button><Button size="small" danger loading={busy === 'plm.review_eco'} onClick={() => runAction('plm.review_eco', { eco_no: r.eco_no, decision: 'reject', note: '评审驳回' })}>驳回</Button></> : null}
          {canWrite && r.status === '已批准' ? <Button size="small" loading={busy === 'plm.implement_eco'} onClick={() => runAction('plm.implement_eco', { eco_no: r.eco_no })}>实施变更</Button> : null}
        </div>
      ) }
    ]
    const partCols: any[] = [
      { title: '零件号', dataIndex: 'part_no', key: 'part_no' }, { title: '名称', dataIndex: 'name', key: 'name' }, { title: '材料', dataIndex: 'material', key: 'material' }, { title: '规格', dataIndex: 'spec', key: 'spec' }, { title: '重量kg', dataIndex: 'weight_kg', key: 'weight_kg' }, { title: '版本', dataIndex: 'version', key: 'version' }, { title: '阶段', dataIndex: 'lifecycle_stage', key: 'lifecycle_stage' }, { title: '适用设备', dataIndex: 'used_on', key: 'used_on' }
    ]
    const bomCols: any[] = [
      { title: 'BOM 行', dataIndex: 'bom_line', key: 'bom_line' }, { title: '父件', dataIndex: 'parent_name', key: 'parent_name', render: (v: any, r: any) => `${v || '—'}（${r.parent_part}）` }, { title: '子件', dataIndex: 'child_name', key: 'child_name', render: (v: any, r: any) => `${v || '—'}（${r.child_part}）` }, { title: '用量', dataIndex: 'qty', key: 'qty' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '版本', dataIndex: 'version', key: 'version' }
    ]
    return (
      <>
        {kpis}
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          { key: 'docs', label: `图纸文档（${docs.length}）`, children: <TableCard title="图纸与文档库" rows={docs} columns={docCols} onRow={(r) => openRow(`文档 · ${r.doc_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建图纸/文档', action: 'plm.create_document', okText: '创建文档', fields: docFields })}>新建图纸</Button> : null} /> },
          { key: 'ecos', label: `工程变更（${ecos.length}）`, children: <TableCard title="工程变更单（ECO）" rows={ecos} columns={ecoCols} onRow={(r) => openRow(`变更单 · ${r.eco_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建工程变更 ECO', action: 'plm.create_eco', okText: '创建变更单', fields: ecoFields })}>新建变更</Button> : null} /> },
          { key: 'parts', label: `零件物料（${parts.length}）`, children: <TableCard title="零件与物料" rows={parts} columns={partCols} onRow={(r) => openRow(`零件 · ${r.part_no}`, r)} /> },
          { key: 'bom', label: `BOM 结构（${boms.length}）`, children: <TableCard title="BOM 结构" rows={boms} columns={bomCols} onRow={(r) => openRow(`BOM · ${r.bom_line}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderQms = () => {
    const insp = R('inspection_orders'); const defects = R('defects'); const capas = R('capas'); const reports8d = R('eight_d_reports'); const comps = R('complaints')
    const sampleSum = sum(insp, 'sample_qty'); const okSum = sum(insp, 'ok_qty')
    const passRate = sampleSum ? ((okSum / sampleSum) * 100).toFixed(1) : '—'
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="检验单" value={insp.length} sub={`一次合格率 ${passRate}%`} tone="#3BA776" />
        <Kpi label="待处理缺陷" value={defects.filter((d) => d.status !== '已关闭').length} sub={`缺陷总数 ${defects.length}`} tone="#E45757" />
        <Kpi label="CAPA 纠正措施" value={capas.length} sub={`执行中 ${capas.filter((c) => c.status === '执行中').length} · 待验证 ${capas.filter((c) => c.status === '待验证').length}`} tone="#F3AD48" />
        <Kpi label="8D 报告" value={reports8d.length} sub={`关闭 ${reports8d.filter((r) => r.status === '已关闭').length}`} tone="#7B61FF" />
        <Kpi label="客诉" value={comps.length} tone="#2A80E9" />
      </div>
    )
    const inspFields: FieldDef[] = [
      { name: 'inspect_type', label: '检验类型', type: 'select', options: ['成品检验', '过程检验', '来料检验'], defaultValue: '成品检验' },
      { name: 'batch_no', label: '批次号', required: true, defaultValue: 'B20261231' },
      { name: 'item', label: '检验对象/产品', required: true, defaultValue: '烧结齿轮坯' },
      { name: 'sample_qty', label: '抽样数量', type: 'number', min: 1, required: true, defaultValue: 30 },
      { name: 'ok_qty', label: '合格数（留空自动）', type: 'number', min: 0, max: 100000 },
      { name: 'ng_qty', label: '不合格数（留空自动）', type: 'number', min: 0, max: 100000 },
      { name: 'inspector', label: '检验员', defaultValue: '检验员组' },
      { name: 'remark', label: '备注', type: 'textarea', defaultValue: '模拟 QMS 新建检验单' }
    ]
    const capaFields: FieldDef[] = [
      { name: 'source', label: '来源', defaultValue: '综合调度' },
      { name: 'issue', label: '问题描述', type: 'textarea', required: true, placeholder: '如 来料水分波动超出控制上限' },
      { name: 'action', label: '纠正措施', type: 'textarea', required: true, placeholder: '如 加严来料检验并推动供应商整改' },
      { name: 'owner', label: '责任人', defaultValue: '陈思雨' },
      { name: 'due_date', label: '期限', defaultValue: '2027-01-15' },
      { name: 'linked_ref', label: '关联单据', defaultValue: '模拟 QMS 新建' }
    ]
    const inspCols: any[] = [
      { title: '检验单号', dataIndex: 'inspect_no', key: 'inspect_no', fixed: 'left' }, { title: '类型', dataIndex: 'inspect_type', key: 'inspect_type' }, { title: '批次', dataIndex: 'batch_no', key: 'batch_no' }, { title: '对象', dataIndex: 'item', key: 'item' },
      { title: '抽样', dataIndex: 'sample_qty', key: 'sample_qty' }, { title: '合格', dataIndex: 'ok_qty', key: 'ok_qty' }, { title: '不合格', dataIndex: 'ng_qty', key: 'ng_qty' }, { title: '结论', dataIndex: 'result', key: 'result', render: (v: any) => st(v) }, { title: '检验员', dataIndex: 'inspector', key: 'inspector' }, { title: '检验时间', dataIndex: 'inspect_time', key: 'inspect_time' }
    ]
    const defectCols: any[] = [
      { title: '缺陷编号', dataIndex: 'code', key: 'code' }, { title: '批次', dataIndex: 'batch_no', key: 'batch_no' }, { title: '产品', dataIndex: 'product', key: 'product' }, { title: '类型', dataIndex: 'defect_type', key: 'defect_type' }, { title: '数量', dataIndex: 'qty', key: 'qty' }, { title: '严重度', dataIndex: 'severity', key: 'severity' }, { title: '工位', dataIndex: 'station', key: 'station' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => <div className="wb-flex" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>{canWrite && r.status === '待处理' ? <Button size="small" loading={busy === 'qms.update_defect_status'} onClick={() => runAction('qms.update_defect_status', { code: r.code, status: '处理中' })}>开始处理</Button> : null}{canWrite && r.status !== '已关闭' ? <Button size="small" type="primary" loading={busy === 'qms.update_defect_status'} onClick={() => runAction('qms.update_defect_status', { code: r.code, status: '已关闭' })}>关闭</Button> : null}</div> }
    ]
    const capaCols: any[] = [
      { title: 'CAPA 编号', dataIndex: 'capa_no', key: 'capa_no' }, { title: '来源', dataIndex: 'source', key: 'source' }, { title: '问题描述', dataIndex: 'issue', key: 'issue' }, { title: '纠正措施', dataIndex: 'action', key: 'action' }, { title: '责任人', dataIndex: 'owner', key: 'owner' }, { title: '期限', dataIndex: 'due_date', key: 'due_date' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '验证结果', dataIndex: 'verify_result', key: 'verify_result' },
      { title: '操作', key: 'actions', fixed: 'right', width: 250, render: (_: any, r: any) => (
        <div className="wb-flex" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
          {canWrite && r.status === '执行中' ? <Button size="small" loading={busy === 'qms.advance_capa'} onClick={() => runAction('qms.advance_capa', { capa_no: r.capa_no, target: '待验证' })}>提交验证</Button> : null}
          {canWrite && r.status === '待验证' ? <><Button size="small" type="primary" loading={busy === 'qms.advance_capa'} onClick={() => runAction('qms.advance_capa', { capa_no: r.capa_no, target: '已关闭', verify_result: '验证通过，措施有效' })}>验证关闭</Button><Button size="small" loading={busy === 'qms.advance_capa'} onClick={() => runAction('qms.advance_capa', { capa_no: r.capa_no, target: '执行中', verify_result: '验证不通过，继续整改' })}>退回整改</Button></> : null}
        </div>
      ) }
    ]
    const d8Cols: any[] = [
      { title: '8D 编号', dataIndex: 'report_no', key: 'report_no' }, { title: '批次', dataIndex: 'batch_no', key: 'batch_no' }, { title: '缺陷类型', dataIndex: 'defect_type', key: 'defect_type' }, { title: '负责人', dataIndex: 'owner', key: 'owner' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '进度', dataIndex: 'progress', key: 'progress' }, { title: '开始日期', dataIndex: 'opened_at', key: 'opened_at' }, { title: '关闭日期', dataIndex: 'closed_at', key: 'closed_at' }
    ]
    return (
      <>
        {kpis}
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          { key: 'inspections', label: `检验单（${insp.length}）`, children: <TableCard title="质量检验单" rows={insp} columns={inspCols} onRow={(r) => openRow(`检验单 · ${r.inspect_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建质量检验单', action: 'qms.create_inspection', okText: '提交检验单', fields: inspFields, hint: '合格数/不合格数留空时默认全部合格；填写后两者之和须等于抽样数量，发现不合格将自动生成待处理缺陷记录。' })}>新建检验单</Button> : null} /> },
          { key: 'defects', label: `缺陷记录（${defects.length}）`, children: <TableCard title="缺陷记录" rows={defects} columns={defectCols} onRow={(r) => openRow(`缺陷 · ${r.code}`, r)} /> },
          { key: 'capas', label: `CAPA（${capas.length}）`, children: <TableCard title="纠正与预防措施 CAPA" rows={capas} columns={capaCols} onRow={(r) => openRow(`CAPA · ${r.capa_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建 CAPA 纠正措施', action: 'qms.create_capa', okText: '创建 CAPA', fields: capaFields })}>新建 CAPA</Button> : null} /> },
          { key: 'eightd', label: `8D 报告（${reports8d.length}）`, children: <TableCard title="8D 报告" rows={reports8d} columns={d8Cols} onRow={(r) => openRow(`8D · ${r.report_no}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderCmms = () => {
    const wos = R('work_orders'); const faults = R('fault_records'); const equip = R('equipment'); const insp = R('inspections'); const spares = R('spare_parts')
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="维修工单" value={wos.length} sub={`待派工 ${wos.filter((w) => w.status === '待派工').length} · 进行中 ${wos.filter((w) => w.status === '进行中').length}`} />
        <Kpi label="待验收" value={wos.filter((w) => w.status === '待验收').length} tone="#F3AD48" />
        <Kpi label="已完成" value={wos.filter((w) => w.status === '已完成').length} tone="#3BA776" />
        <Kpi label="故障记录" value={faults.length} sub={`待处理 ${faults.filter((f) => f.status === '待处理').length}`} tone="#E45757" />
        <Kpi label="设备台账" value={equip.length} sub={`运行 ${equip.filter((e) => e.status === '运行').length} · 点检 ${insp.length} 条`} tone="#7B61FF" />
      </div>
    )
    const woFields: FieldDef[] = [
      { name: 'equipment_code', label: '设备', type: 'select', options: equip.map((e) => ({ label: `${e.code} ${e.name}（${e.line}）`, value: e.code })), required: true },
      { name: 'title', label: '工单标题', required: true, placeholder: '如 M-101 主轴承异响检查' },
      { name: 'type', label: '工单类型', type: 'select', options: ['维修工单', '预防性维护', '点检异常', '抢修工单'], defaultValue: '维修工单' },
      { name: 'priority', label: '优先级', type: 'select', options: ['高', '中', '低'], defaultValue: '中' },
      { name: 'note', label: '故障描述/作业要求', type: 'textarea', defaultValue: '模拟 CMMS 新建维修工单' }
    ]
    const faultFields: FieldDef[] = [
      { name: 'equipment_code', label: '设备', type: 'select', options: equip.map((e) => ({ label: `${e.code} ${e.name}（${e.line}）`, value: e.code })), required: true },
      { name: 'fault_type', label: '故障类型', required: true, placeholder: '如 轴承故障 / 温度异常' },
      { name: 'symptom', label: '故障现象', type: 'textarea', required: true, placeholder: '如 振动 7.4 mm/s、温度 82℃' },
      { name: 'downtime_min', label: '停机时长（分钟）', type: 'number', min: 0, defaultValue: 30 },
      { name: 'occurred_at', label: '发生时间', placeholder: '留空默认当前时间' }
    ]
    const woCols: any[] = [
      { title: '工单号', dataIndex: 'code', key: 'code', fixed: 'left' }, { title: '设备', dataIndex: 'equipment_code', key: 'equipment_code' }, { title: '标题', dataIndex: 'title', key: 'title' }, { title: '类型', dataIndex: 'type', key: 'type' }, { title: '优先级', dataIndex: 'priority', key: 'priority' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '负责人', dataIndex: 'assignee', key: 'assignee' }, { title: '创建时间', dataIndex: 'created_at', key: 'created_at' },
      { title: '操作', key: 'actions', fixed: 'right', width: 280, render: (_: any, r: any) => (
        <div className="wb-flex" style={{ gap: 4, flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
          {canWrite && r.status === '待派工' ? <Button size="small" type="primary" loading={busy === 'cmms.assign_work_order'} onClick={() => openForm({ title: `派工 · ${r.code}`, action: 'cmms.assign_work_order', okText: '确认派工', fields: [{ name: 'code', label: '工单号', defaultValue: r.code, full: true }, { name: 'assignee', label: '维修负责人', type: 'select', options: ['张明远', '赵磊', '王建国', '李文博', '陈思雨', '李强'], required: true, full: true }] })}>派工</Button> : null}
          {canWrite && ['已派工', '待维修'].includes(r.status) ? <Button size="small" icon={<PlayCircleOutlined />} loading={busy === 'cmms.start_work_order'} onClick={() => runAction('cmms.start_work_order', { code: r.code })}>开始维修</Button> : null}
          {canWrite && r.status === '进行中' ? <Button size="small" loading={busy === 'cmms.complete_work_order'} onClick={() => openForm({ title: `完工 · ${r.code}`, action: 'cmms.complete_work_order', okText: '提交完工', fields: [{ name: 'code', label: '工单号', defaultValue: r.code, full: true }, { name: 'repair_hours', label: '维修工时（小时）', type: 'number', min: 0, defaultValue: 2 }, { name: 'note', label: '完工说明', type: 'textarea', defaultValue: '已更换/修复并试运行正常' }] })}>完工</Button> : null}
          {canWrite && r.status === '待验收' ? <Button size="small" type="primary" icon={<CheckCircleOutlined />} loading={busy === 'cmms.accept_work_order'} onClick={() => runAction('cmms.accept_work_order', { code: r.code, note: '验收通过' })}>验收</Button> : null}
        </div>
      ) }
    ]
    const faultCols: any[] = [
      { title: '故障单号', dataIndex: 'fault_no', key: 'fault_no' }, { title: '设备', dataIndex: 'equipment_code', key: 'equipment_code' }, { title: '故障类型', dataIndex: 'fault_type', key: 'fault_type' }, { title: '现象', dataIndex: 'symptom', key: 'symptom' }, { title: '停机分钟', dataIndex: 'downtime_min', key: 'downtime_min' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '关联工单', dataIndex: 'linked_work_order', key: 'linked_work_order' }
    ]
    const equipCols: any[] = [
      { title: '设备编码', dataIndex: 'code', key: 'code' }, { title: '名称', dataIndex: 'name', key: 'name' }, { title: '类型', dataIndex: 'type', key: 'type' }, { title: '产线', dataIndex: 'line', key: 'line' }, { title: '位置', dataIndex: 'location', key: 'location' }, { title: '关键度', dataIndex: 'criticality', key: 'criticality' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '责任人', dataIndex: 'custodian', key: 'custodian' }
    ]
    const inspCols: any[] = [
      { title: '记录号', dataIndex: 'record_no', key: 'record_no' }, { title: '设备', dataIndex: 'equipment_code', key: 'equipment_code' }, { title: '点检项', dataIndex: 'item', key: 'item' }, { title: '测点', dataIndex: 'point', key: 'point' }, { title: '标准', dataIndex: 'standard', key: 'standard' }, { title: '实测', dataIndex: 'value', key: 'value' }, { title: '结果', dataIndex: 'result', key: 'result', render: (v: any) => st(v) }, { title: '点检人', dataIndex: 'inspector', key: 'inspector' }, { title: '时间', dataIndex: 'inspected_at', key: 'inspected_at' }
    ]
    const spareCols: any[] = [
      { title: '备件编码', dataIndex: 'part_code', key: 'part_code' }, { title: '名称', dataIndex: 'name', key: 'name' }, { title: '规格', dataIndex: 'spec', key: 'spec' }, { title: '库存', dataIndex: 'stock_qty', key: 'stock_qty' }, { title: '安全库存', dataIndex: 'safety_stock', key: 'safety_stock' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '库位', dataIndex: 'location', key: 'location' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }
    ]
    return (
      <>
        {kpis}
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          { key: 'workorders', label: `维修工单（${wos.length}）`, children: <TableCard title="维修工单" rows={wos} columns={woCols} onRow={(r) => openRow(`维修工单 · ${r.code}`, r)} extra={canWrite ? <><Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建维修工单', action: 'cmms.create_work_order', okText: '创建工单', fields: woFields })}>新建维修工单</Button><Button size="small" onClick={() => openForm({ title: '上报设备故障', action: 'cmms.create_fault', okText: '提交故障', fields: faultFields })}>故障上报</Button></> : null} /> },
          { key: 'faults', label: `故障记录（${faults.length}）`, children: <TableCard title="故障记录" rows={faults} columns={faultCols} onRow={(r) => openRow(`故障 · ${r.fault_no}`, r)} /> },
          { key: 'equipment', label: `设备台账（${equip.length}）`, children: <TableCard title="设备台账" rows={equip} columns={equipCols} onRow={(r) => openRow(`设备 · ${r.name}`, r)} /> },
          { key: 'inspections', label: `点检记录（${insp.length}）`, children: <TableCard title="点检记录" rows={insp} columns={inspCols} onRow={(r) => openRow(`点检 · ${r.record_no}`, r)} /> },
          { key: 'spares', label: `备件库存（${spares.length}）`, children: <TableCard title="备件库存" rows={spares} columns={spareCols} onRow={(r) => openRow(`备件 · ${r.name}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderLims = () => {
    const samples = R('samples'); const oil = R('oil_tests'); const mat = R('material_tests'); const instr = R('instruments')
    const abnormal = [...oil, ...mat].filter((t) => ['异常', '不合格'].includes(t.result)).length
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="检验样品" value={samples.length} sub={`待检 ${samples.filter((s) => s.status === '待检').length} · 待审核 ${samples.filter((s) => s.status === '待审核').length}`} />
        <Kpi label="已完成" value={samples.filter((s) => s.status === '已完成').length} tone="#3BA776" />
        <Kpi label="异常/不合格" value={abnormal} sub={`油液 ${oil.length} · 材质 ${mat.length}`} tone={abnormal ? '#E45757' : '#3BA776'} />
        <Kpi label="化验仪器" value={instr.length} sub={`正常 ${instr.filter((i) => i.status === '正常').length}`} tone="#7B61FF" />
      </div>
    )
    const sampleFields: FieldDef[] = [
      { name: 'sample_type', label: '样品类型', type: 'select', options: ['油液', '成品', '原材料', '材质'], defaultValue: '油液' },
      { name: 'source', label: '样品来源', required: true, placeholder: '如 M-101 主轴承润滑油 / 烧结齿轮坯 B20261231' },
      { name: 'priority', label: '优先级', type: 'select', options: ['常规', '加急'], defaultValue: '常规' },
      { name: 'test_items', label: '检验项目', defaultValue: '水分 / 铁谱 / 黏度 / 酸值' },
      { name: 'sampled_by', label: '采样人', defaultValue: '陈思雨' }
    ]
    const oilFields = (s: any): FieldDef[] => [
      { name: 'sample_no', label: '样品编号', defaultValue: s.sample_no, full: true }, { name: 'kind', label: '检验类型', type: 'select', options: [{ label: '油液检测', value: 'oil' }], defaultValue: 'oil' },
      { name: 'equipment_code', label: '设备编码', defaultValue: 'M-101' },
      { name: 'moisture_pct', label: '水分（%）', type: 'number', min: 0, max: 100, defaultValue: 0.04 },
      { name: 'fe_ppm', label: '铁谱（ppm）', type: 'number', min: 0, max: 100000, defaultValue: 24 },
      { name: 'viscosity_40c', label: '40℃ 黏度（cSt）', type: 'number', min: 1, max: 10000, defaultValue: 137 },
      { name: 'acid_value', label: '酸值（mgKOH/g）', type: 'number', min: 0, max: 100, defaultValue: 0.85 },
      { name: 'tested_by', label: '检验人', defaultValue: '王工（化验）' }
    ]
    const matFields = (s: any): FieldDef[] => [
      { name: 'sample_no', label: '样品编号', defaultValue: s.sample_no, full: true }, { name: 'kind', label: '检验类型', type: 'select', options: [{ label: '材质/力学性能', value: 'material' }], defaultValue: 'material' },
      { name: 'tensile_mpa', label: '抗拉强度（MPa）', type: 'number', min: 1, max: 5000, defaultValue: 690 },
      { name: 'hardness_hrc', label: '硬度（HRC）', type: 'number', min: 1, max: 100, defaultValue: 57 },
      { name: 'composition_ok', label: '成分合格', type: 'select', options: ['是', '否'], defaultValue: '是' },
      { name: 'material', label: '材质/产品', defaultValue: '烧结齿轮坯' },
      { name: 'tested_by', label: '检验人', defaultValue: '赵工（化验）' }
    ]
    const sampleCols: any[] = [
      { title: '样品编号', dataIndex: 'sample_no', key: 'sample_no', fixed: 'left' }, { title: '类型', dataIndex: 'sample_type', key: 'sample_type' }, { title: '来源', dataIndex: 'source', key: 'source' }, { title: '优先级', dataIndex: 'priority', key: 'priority' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '结果', dataIndex: 'result', key: 'result', render: (v: any) => (v ? st(v) : <span className="wb-subtle">—</span>) }, { title: '检验单号', dataIndex: 'test_no', key: 'test_no' }, { title: '采样时间', dataIndex: 'sampled_at', key: 'sampled_at' },
      { title: '操作', key: 'actions', fixed: 'right', width: 320, render: (_: any, r: any) => (
        <div className="wb-flex" style={{ gap: 4, flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
          {canWrite && ['待检', '检验中'].includes(r.status) ? <><Button size="small" loading={busy === 'lims.enter_result'} onClick={() => openForm({ title: `油液检验结果 · ${r.sample_no}`, action: 'lims.enter_result', okText: '提交结果', fields: oilFields(r), hint: '水分>0.1%、铁谱>150ppm 或酸值>2 判定异常；提交后样品转为待审核。' })}>油液结果</Button><Button size="small" loading={busy === 'lims.enter_result'} onClick={() => openForm({ title: `材质检验结果 · ${r.sample_no}`, action: 'lims.enter_result', okText: '提交结果', fields: matFields(r), hint: '抗拉强度≥650MPa、硬度 45~65HRC 且成分合格判定合格；提交后样品转为待审核。' })}>材质结果</Button></> : null}
          {canWrite && r.status === '待审核' ? <><Button size="small" type="primary" loading={busy === 'lims.review_sample'} onClick={() => runAction('lims.review_sample', { sample_no: r.sample_no, decision: 'approve', note: '审核通过' })}>审核通过</Button><Button size="small" danger loading={busy === 'lims.review_sample'} onClick={() => runAction('lims.review_sample', { sample_no: r.sample_no, decision: 'reject', note: '审核退回，复检' })}>退回复检</Button></> : null}
        </div>
      ) }
    ]
    const oilCols: any[] = [
      { title: '检验单号', dataIndex: 'test_no', key: 'test_no' }, { title: '样品编号', dataIndex: 'sample_no', key: 'sample_no' }, { title: '设备', dataIndex: 'equipment_code', key: 'equipment_code' }, { title: '水分%', dataIndex: 'moisture_pct', key: 'moisture_pct' }, { title: '铁谱ppm', dataIndex: 'fe_ppm', key: 'fe_ppm' }, { title: '黏度cSt', dataIndex: 'viscosity_40c', key: 'viscosity_40c' }, { title: '酸值', dataIndex: 'acid_value', key: 'acid_value' }, { title: '结果', dataIndex: 'result', key: 'result', render: (v: any) => st(v) }, { title: '结论', dataIndex: 'conclusion', key: 'conclusion' }
    ]
    const matCols: any[] = [
      { title: '检验单号', dataIndex: 'test_no', key: 'test_no' }, { title: '样品编号', dataIndex: 'sample_no', key: 'sample_no' }, { title: '批次', dataIndex: 'batch_no', key: 'batch_no' }, { title: '材质', dataIndex: 'material', key: 'material' }, { title: '抗拉MPa', dataIndex: 'tensile_mpa', key: 'tensile_mpa' }, { title: '硬度HRC', dataIndex: 'hardness_hrc', key: 'hardness_hrc' }, { title: '成分合格', dataIndex: 'composition_ok', key: 'composition_ok' }, { title: '结果', dataIndex: 'result', key: 'result', render: (v: any) => st(v) }
    ]
    const instrCols: any[] = [
      { title: '仪器编码', dataIndex: 'code', key: 'code' }, { title: '名称', dataIndex: 'name', key: 'name' }, { title: '型号', dataIndex: 'model', key: 'model' }, { title: '位置', dataIndex: 'location', key: 'location' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '上次校准', dataIndex: 'last_calibration', key: 'last_calibration' }, { title: '下次校准', dataIndex: 'next_calibration', key: 'next_calibration' }, { title: '负责人', dataIndex: 'owner', key: 'owner' }
    ]
    return (
      <>
        {kpis}
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          { key: 'samples', label: `样品检验（${samples.length}）`, children: <TableCard title="实验室样品与审核" rows={samples} columns={sampleCols} onRow={(r) => openRow(`样品 · ${r.sample_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '登记实验室样品', action: 'lims.create_sample', okText: '登记样品', fields: sampleFields })}>登记样品</Button> : null} /> },
          { key: 'oil', label: `油液检测（${oil.length}）`, children: <TableCard title="油液检测记录" rows={oil} columns={oilCols} onRow={(r) => openRow(`油液检验 · ${r.test_no}`, r)} /> },
          { key: 'material', label: `材质检测（${mat.length}）`, children: <TableCard title="材质与力学性能检测" rows={mat} columns={matCols} onRow={(r) => openRow(`材质检验 · ${r.test_no}`, r)} /> },
          { key: 'instruments', label: `仪器（${instr.length}）`, children: <TableCard title="化验仪器台账" rows={instr} columns={instrCols} onRow={(r) => openRow(`仪器 · ${r.name}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderScada = () => {
    const tags = R('tags'); const alarms = R('alarms'); const nodes = R('nodes')
    const abnormalTags = tags.filter((t) => t.alarm_state && t.alarm_state !== '正常').length
    const activeAlarms = alarms.filter((a) => a.status !== '已关闭')
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="实时测点" value={tags.length} sub={`异常测点 ${abnormalTags} 个`} tone={abnormalTags ? '#E45757' : '#3BA776'} />
        <Kpi label="活动报警" value={activeAlarms.length} sub={`未确认 ${alarms.filter((a) => !['已确认', '已关闭'].includes(a.status)).length}`} tone="#F3AD48" />
        <Kpi label="边缘网关" value={nodes.length} sub={`在线 ${nodes.filter((n) => n.status === '在线').length}`} tone="#2A80E9" />
        <Kpi label="采集点规模" value={fmtNum(sum(nodes, 'points'))} sub="全部网关点位" tone="#7B61FF" />
      </div>
    )
    const tagCols: any[] = [
      { title: '位号', dataIndex: 'tag', key: 'tag' }, { title: '设备', dataIndex: 'equipment_code', key: 'equipment_code' }, { title: '名称', dataIndex: 'name', key: 'name' }, { title: '实时值', dataIndex: 'value', key: 'value' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '质量', dataIndex: 'quality', key: 'quality' }, { title: '报警状态', dataIndex: 'alarm_state', key: 'alarm_state', render: (v: any) => st(v) }, { title: '预警高', dataIndex: 'warn_high', key: 'warn_high' }, { title: '报警高', dataIndex: 'alarm_high', key: 'alarm_high' }, { title: '更新时间', dataIndex: 'update_time', key: 'update_time' }
    ]
    const alarmCols: any[] = [
      { title: '报警编号', dataIndex: 'code', key: 'code' }, { title: '设备', dataIndex: 'equipment_code', key: 'equipment_code' }, { title: '等级', dataIndex: 'level', key: 'level' }, { title: '报警内容', dataIndex: 'message', key: 'message' }, { title: '发生时间', dataIndex: 'occurred_at', key: 'occurred_at' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '确认人', dataIndex: 'ack_by', key: 'ack_by' }, { title: '根因', dataIndex: 'root_cause', key: 'root_cause' },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => (
        <div className="wb-flex" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
          {canWrite && r.status !== '已关闭' && r.status !== '已确认' ? <Button size="small" type="primary" loading={busy === 'scada.ack_alarm'} onClick={() => openForm({ title: `确认报警 · ${r.code}`, action: 'scada.ack_alarm', okText: '确认报警', fields: [{ name: 'code', label: '报警编号', defaultValue: r.code, full: true }, { name: 'note', label: '确认说明', type: 'textarea', defaultValue: '已确认，开始处置' }] })}>确认</Button> : null}
          {canWrite && r.status !== '已关闭' ? <Button size="small" loading={busy === 'scada.close_alarm'} onClick={() => openForm({ title: `关闭报警 · ${r.code}`, action: 'scada.close_alarm', okText: '关闭报警', fields: [{ name: 'code', label: '报警编号', defaultValue: r.code, full: true }, { name: 'root_cause', label: '根因与处置', type: 'textarea', defaultValue: r.root_cause || '已调整工艺参数并复核正常' }] })}>关闭</Button> : null}
        </div>
      ) }
    ]
    const nodeCols: any[] = [
      { title: '节点', dataIndex: 'node', key: 'node' }, { title: '类型', dataIndex: 'type', key: 'type' }, { title: '协议', dataIndex: 'protocol', key: 'protocol' }, { title: '地址', dataIndex: 'address', key: 'address' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '采集周期ms', dataIndex: 'cycle_ms', key: 'cycle_ms' }, { title: '点位数', dataIndex: 'points', key: 'points' }, { title: '最近通信', dataIndex: 'last_comm', key: 'last_comm' }
    ]
    return (
      <>
        {kpis}
        <Alert type="info" showIcon style={{ marginBottom: 12 }} message={<span style={{ fontSize: 12.5 }}>SCADA 监控沙箱：仅支持报警确认/关闭等监视处置动作，不提供设备控制参数写入；实时趋势可到「数据资源浏览」或数字孪生查看。</span>} />
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          { key: 'tags', label: `实时测点（${tags.length}）`, children: <TableCard title="SCADA 实时测点" rows={tags} columns={tagCols} onRow={(r) => openRow(`测点 · ${r.tag}`, r)} /> },
          { key: 'alarms', label: `报警中心（${alarms.length}）`, children: <TableCard title="SCADA 报警" rows={alarms} columns={alarmCols} onRow={(r) => openRow(`报警 · ${r.code}`, r)} /> },
          { key: 'nodes', label: `边缘网关（${nodes.length}）`, children: <TableCard title="SCADA 采集节点" rows={nodes} columns={nodeCols} onRow={(r) => openRow(`节点 · ${r.node}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderOpcua = () => {
    const nodes = R('nodes'); const subs = R('subscriptions'); const sessions = R('sessions')
    const activeSubs = subs.filter((s) => s.status === '活动')
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="OPC UA 节点" value={nodes.length} sub={`可读 ${nodes.filter((n) => String(n.access || '').includes('read')).length}`} />
        <Kpi label="活动订阅" value={activeSubs.length} sub={`订阅总数 ${subs.length}`} tone="#3BA776" />
        <Kpi label="会话" value={sessions.length} sub={`活动 ${sessions.filter((s) => s.status === '活动').length}`} tone="#7B61FF" />
      </div>
    )
    const nodeCols: any[] = [
      { title: 'NodeId', dataIndex: 'node_id', key: 'node_id', fixed: 'left' }, { title: '显示名称', dataIndex: 'display_name', key: 'display_name' }, { title: '数据类型', dataIndex: 'data_type', key: 'data_type' }, { title: '权限', dataIndex: 'access', key: 'access' }, { title: '当前值', dataIndex: 'value', key: 'value' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '质量', dataIndex: 'quality', key: 'quality' }, { title: '时间戳', dataIndex: 'timestamp', key: 'timestamp' },
      { title: '操作', key: 'actions', fixed: 'right', width: 200, render: (_: any, r: any) => (
        <div className="wb-flex" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
          <Button size="small" loading={busy === 'opcua.read_node'} onClick={async () => {
            setBusy('opcua.read_node')
            try {
              const res = await api.post(`/systems/${systemId}/app/action`, { action: 'opcua.read_node', payload: { node_id: r.node_id } })
              message.success(res.message || '读取成功')
              if (res.record) setDrawer({ title: `节点读取结果 · ${res.record.display_name || r.node_id}`, record: res.record })
            } catch (e: any) { message.error(e.message || '读取失败') } finally { setBusy('') }
          }}>读取</Button>
          {canWrite && !activeSubs.some((s) => s.node === r.node_id) ? <Button size="small" loading={busy === 'opcua.create_subscription'} onClick={() => openForm({ title: `创建订阅 · ${r.display_name || r.node_id}`, action: 'opcua.create_subscription', okText: '创建订阅', fields: [{ name: 'node_id', label: 'NodeId', defaultValue: r.node_id, full: true }, { name: 'interval_ms', label: '采样间隔（ms）', type: 'number', min: 200, max: 60000, defaultValue: 1000 }, { name: 'session_id', label: '会话', type: 'select', options: optList(sessions.filter((s) => s.status === '活动'), 'session_id', 'session_id'), defaultValue: sessions[0]?.session_id || 'SESS-001' }] })}>订阅</Button> : null}
        </div>
      ) }
    ]
    const subCols: any[] = [
      { title: '订阅ID', dataIndex: 'sub_id', key: 'sub_id' }, { title: '会话', dataIndex: 'session_id', key: 'session_id' }, { title: '节点', dataIndex: 'node', key: 'node' }, { title: '间隔ms', dataIndex: 'interval_ms', key: 'interval_ms' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '最近通知', dataIndex: 'last_notify', key: 'last_notify' },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => <div onClick={(e) => e.stopPropagation()}>{canWrite && r.status === '活动' ? <Button size="small" danger loading={busy === 'opcua.cancel_subscription'} onClick={() => runAction('opcua.cancel_subscription', { sub_id: r.sub_id })}>取消订阅</Button> : null}</div> }
    ]
    const sessionCols: any[] = [
      { title: '会话ID', dataIndex: 'session_id', key: 'session_id' }, { title: '客户端', dataIndex: 'client', key: 'client' }, { title: '端点', dataIndex: 'endpoint', key: 'endpoint' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '订阅数', dataIndex: 'subscriptions', key: 'subscriptions' }, { title: '安全策略', dataIndex: 'security', key: 'security' }, { title: '开始时间', dataIndex: 'started_at', key: 'started_at' }
    ]
    return (
      <>
        {kpis}
        <Alert type="info" showIcon style={{ marginBottom: 12 }} message={<span style={{ fontSize: 12.5 }}>OPC UA 采集接入沙箱：支持节点浏览、只读读取测试、订阅创建/取消；禁止写入设备控制参数（采集连接器保持只读最小权限）。</span>} />
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          { key: 'nodes', label: `节点浏览（${nodes.length}）`, children: <TableCard title="OPC UA 节点浏览器" rows={nodes} columns={nodeCols} onRow={(r) => openRow(`节点 · ${r.node_id}`, r)} /> },
          { key: 'subs', label: `订阅管理（${subs.length}）`, children: <TableCard title="OPC UA 订阅" rows={subs} columns={subCols} onRow={(r) => openRow(`订阅 · ${r.sub_id}`, r)} /> },
          { key: 'sessions', label: `会话（${sessions.length}）`, children: <TableCard title="OPC UA 会话" rows={sessions} columns={sessionCols} onRow={(r) => openRow(`会话 · ${r.session_id}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderMqtt = () => {
    const topics = R('topics'); const msgs = R('messages'); const edges = R('edge_nodes')
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="MQTT 主题" value={topics.length} sub={`消息记录 ${msgs.length} 条`} />
        <Kpi label="边缘节点" value={edges.length} sub={`在线 ${edges.filter((e) => e.status === '在线').length}`} tone="#3BA776" />
        <Kpi label="Shadow 生命周期" value={topics.filter((t) => /DBIRTH|DBIRTH|NDEATH|DDEATH/.test(String(t.message_type))).length} sub="Sparkplug B" tone="#7B61FF" />
      </div>
    )
    const isControlTopic = (t: any) => /DCMD|NCMD|CMD|CONTROL|WRITE/i.test(String(t.topic || '')) || /DCMD|NCMD|CMD/i.test(String(t.message_type || ''))
    const topicOpts = topics.filter((t) => !isControlTopic(t)).map((t) => ({ value: t.topic, label: `${t.topic}（${t.message_type}）` }))
    const publishFields = (topic?: string): FieldDef[] => [
      { name: 'topic', label: '发布 Topic', type: 'select', options: topicOpts, required: true, defaultValue: topic, full: true },
      { name: 'metric', label: 'Metric 名称', defaultValue: 'M101/Vibration/X' },
      { name: 'value', label: '消息值（数值或文本）', required: true, defaultValue: '6.82' },
      { name: 'unit', label: '单位', defaultValue: 'mm/s' },
      { name: 'quality', label: '质量', type: 'select', options: ['good', 'uncertain', 'bad'], defaultValue: 'good' }
    ]
    const topicCols: any[] = [
      { title: 'Topic', dataIndex: 'topic', key: 'topic', fixed: 'left' }, { title: '边缘节点', dataIndex: 'edge_node', key: 'edge_node' }, { title: '设备', dataIndex: 'device', key: 'device' }, { title: '消息类型', dataIndex: 'message_type', key: 'message_type' }, { title: 'QoS', dataIndex: 'qos', key: 'qos' }, { title: 'Retained', dataIndex: 'retained', key: 'retained' }, { title: '消息数', dataIndex: 'message_count', key: 'message_count' }, { title: '最近消息', dataIndex: 'last_message_at', key: 'last_message_at' },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => <div onClick={(e) => e.stopPropagation()}>{canWrite ? (isControlTopic(r) ? <Tag color="red">控制命令·禁发</Tag> : <Button size="small" icon={<SendOutlined />} loading={busy === 'mqtt.publish'} onClick={() => openForm({ title: `发布模拟消息 · ${r.topic}`, action: 'mqtt.publish', okText: '发布消息', fields: publishFields(r.topic), hint: '消息写入沙箱 MQTT 消息记录并更新主题统计；控制命令类 Topic（DCMD/NCMD）禁止发布。' })}>发布</Button>) : null}</div> }
    ]
    const msgCols: any[] = [
      { title: '消息ID', dataIndex: 'msg_id', key: 'msg_id' }, { title: 'Topic', dataIndex: 'topic', key: 'topic' }, { title: '时间', dataIndex: 'timestamp', key: 'timestamp' }, { title: 'Metric', dataIndex: 'metric', key: 'metric' }, { title: '值', dataIndex: 'value', key: 'value' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '质量', dataIndex: 'quality', key: 'quality' }
    ]
    const edgeCols: any[] = [
      { title: '节点ID', dataIndex: 'node_id', key: 'node_id' }, { title: '站点', dataIndex: 'site', key: 'site' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '协议', dataIndex: 'protocol', key: 'protocol' }, { title: '版本', dataIndex: 'version', key: 'version' }, { title: '设备数', dataIndex: 'devices', key: 'devices' }, { title: '最近 Birth', dataIndex: 'last_birth', key: 'last_birth' }, { title: '运行小时', dataIndex: 'uptime_hours', key: 'uptime_hours' }
    ]
    return (
      <>
        {kpis}
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          { key: 'topics', label: `主题订阅（${topics.length}）`, children: <TableCard title="MQTT / Sparkplug B 主题" rows={topics} columns={topicCols} onRow={(r) => openRow(`主题 · ${r.topic}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<SendOutlined />} onClick={() => openForm({ title: '发布模拟 MQTT 消息', action: 'mqtt.publish', okText: '发布消息', fields: publishFields(), hint: '模拟业务遥测/生命周报发布；禁止向 DCMD/NCMD 控制主题写入。' })}>发布模拟消息</Button> : null} /> },
          { key: 'messages', label: `消息记录（${msgs.length}）`, children: <TableCard title="MQTT 消息记录" rows={msgs} columns={msgCols} onRow={(r) => openRow(`消息 · ${r.msg_id}`, r)} /> },
          { key: 'edges', label: `边缘节点（${edges.length}）`, children: <TableCard title="MQTT 边缘节点" rows={edges} columns={edgeCols} onRow={(r) => openRow(`边缘节点 · ${r.node_id}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderTsdb = () => {
    const measurements = R('measurements'); const stats = R('series_stats'); const templates = R('query_templates'); const energy = R('energy_series')
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="时序测点" value={measurements.length} sub={`总采样点 ${fmtNum(sum(measurements, 'points'))}`} />
        <Kpi label="异常测点" value={stats.filter((s) => s.anomaly === '是').length} tone={stats.some((s) => s.anomaly === '是') ? '#E45757' : '#3BA776'} sub={`统计 ${stats.length} 项`} />
        <Kpi label="查询模板" value={templates.length} tone="#7B61FF" />
        <Kpi label="能耗序列" value={energy.length} sub={`累计 ${fmtNum(sum(energy, 'kwh'))} kWh`} tone="#F3AD48" />
      </div>
    )
    const statCols: any[] = [
      { title: '测点', dataIndex: 'measurement', key: 'measurement' }, { title: '传感器', dataIndex: 'sensor_name', key: 'sensor_name' }, { title: '窗口', dataIndex: 'window', key: 'window' }, { title: '最小', dataIndex: 'min', key: 'min' }, { title: '最大', dataIndex: 'max', key: 'max' }, { title: '均值', dataIndex: 'avg', key: 'avg' }, { title: '最新', dataIndex: 'latest', key: 'latest' }, { title: '标准差', dataIndex: 'std', key: 'std' }, { title: '趋势', dataIndex: 'trend', key: 'trend' }, { title: '异常', dataIndex: 'anomaly', key: 'anomaly', render: (v: any) => st(v === '是' ? '异常' : '正常') }
    ]
    const tplCols: any[] = [
      { title: '模板名称', dataIndex: 'name', key: 'name' }, { title: 'SQL', dataIndex: 'sql', key: 'sql' }, { title: '说明', dataIndex: 'description', key: 'description' }
    ]
    const energyCols: any[] = [
      { title: '日期', dataIndex: 'date', key: 'date' }, { title: '产线', dataIndex: 'line', key: 'line' }, { title: '区域', dataIndex: 'area', key: 'area' }, { title: '能耗 kWh', dataIndex: 'kwh', key: 'kwh' }, { title: '基线 kWh', dataIndex: 'baseline_kwh', key: 'baseline_kwh' }, { title: '偏差%', dataIndex: 'deviation_pct', key: 'deviation_pct' }, { title: '节能量 kWh', dataIndex: 'saving_kwh', key: 'saving_kwh' }, { title: '备注', dataIndex: 'remark', key: 'remark' }
    ]
    const measCols: any[] = [
      { title: '测点名称', dataIndex: 'name', key: 'name' }, { title: '设备', dataIndex: 'equipment_code', key: 'equipment_code' }, { title: '字段', dataIndex: 'field', key: 'field' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '采样间隔s', dataIndex: 'sampling_interval_s', key: 'sampling_interval_s' }, { title: '保留天数', dataIndex: 'retention_days', key: 'retention_days' }, { title: '点数', dataIndex: 'points', key: 'points' }, { title: '最新值', dataIndex: 'latest', key: 'latest' }, { title: '更新时间', dataIndex: 'updated_at', key: 'updated_at' },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => <div onClick={(e) => e.stopPropagation()}><Button size="small" icon={<ExperimentOutlined />} loading={seriesLoading && measurement === r.name} onClick={() => { setMeasurement(r.name); loadSeries(r.name); setTab('query') }}>查询趋势</Button></div> }
    ]
    const exportSeriesCsv = () => {
      if (!series?.series?.length) { message.info('当前没有可导出的时序数据'); return }
      exportCsv(`TSDB-${series.measurement || measurement}.csv`, series.series.map((p: any) => ({ timestamp: p.t, value: p.value })), [{ title: 'timestamp', dataIndex: 'timestamp' }, { title: 'value', dataIndex: 'value' }])
    }
    return (
      <>
        {kpis}
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          {
            key: 'query', label: '时序查询', children: (
              <div className="wb-card" style={{ marginBottom: 14 }}>
                <div className="wb-flex-between" style={{ flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <div className="wb-card-title" style={{ margin: 0 }}><span>TSDB 时序查询</span><span className="wb-subtle">只读查询 · 支持切换测点、查看统计与阈值并导出 CSV</span></div>
                  <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
                    <Select style={{ width: 300 }} size="small" showSearch optionFilterProp="label" value={measurement || undefined} options={measurements.map((m) => ({ value: m.name, label: `${m.name} · ${m.equipment_code}（${m.unit}）` }))} onChange={(v) => { setMeasurement(v); loadSeries(v) }} placeholder="选择测点" />
                    <Button size="small" type="primary" loading={seriesLoading} onClick={() => loadSeries()}>查询</Button>
                    <Button size="small" icon={<DownloadOutlined />} onClick={exportSeriesCsv}>导出 CSV</Button>
                  </div>
                </div>
                {series ? (
                  <>
                    <div className="wb-flex" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                      <Kpi label="最新值" value={`${series.latest ?? '—'} ${series.unit || ''}`} sub={series.name} />
                      <Kpi label="均值 / 区间" value={`${series.stats?.mean ?? '—'} ${series.unit || ''}`} sub={`${series.stats?.min} ~ ${series.stats?.max}`} tone="#7B61FF" />
                      <Kpi label="状态 / 趋势" value={series.status === 'alarm' ? '报警' : series.status === 'warning' ? '预警' : '正常'} sub={trendLabel(series.trend)} tone={series.status === 'alarm' ? '#E45757' : series.status === 'warning' ? '#F3AD48' : '#3BA776'} />
                    </div>
                    {tsChartOption ? <EChart option={tsChartOption} height={280} /> : <div className="wb-subtle">暂无时序点</div>}
                  </>
                ) : <div className="wb-subtle" style={{ padding: 20, textAlign: 'center' }}>{seriesLoading ? '正在查询时序数据…' : '请选择测点并点击查询'}</div>}
              </div>
            )
          },
          { key: 'measurements', label: `测点目录（${measurements.length}）`, children: <TableCard title="TSDB 测点目录" rows={measurements} columns={measCols} onRow={(r) => openRow(`测点 · ${r.name}`, r)} extra={<Button size="small" type="primary" onClick={() => { if (measurements[0]) { setMeasurement(measurements[0].name); loadSeries(measurements[0].name); setTab('query') } }}>前往查询</Button>} /> },
          { key: 'stats', label: `统计概览（${stats.length}）`, children: <TableCard title="测点统计（24h）" rows={stats} columns={statCols} onRow={(r) => openRow(`统计 · ${r.measurement}`, r)} /> },
          { key: 'templates', label: `查询模板（${templates.length}）`, children: <TableCard title="常用查询模板" rows={templates} columns={tplCols} onRow={(r) => openRow(`模板 · ${r.name}`, r)} /> },
          { key: 'energy', label: `能耗序列（${energy.length}）`, children: <TableCard title="能耗时序（kpi_daily 同源）" rows={energy} columns={energyCols} onRow={(r) => openRow(`能耗 · ${r.line} ${r.date}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderWms = () => {
    const stock = R('stock'); const inb = R('inbound_orders'); const outb = R('outbound_orders'); const moves = R('stock_movements'); const whs = R('warehouses')
    const frozen = stock.filter((s) => s.status === '冻结').length
    const kpis = (
      <div className="wb-flex" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Kpi label="库存批次" value={stock.length} sub={`库存总量 ${fmtNum(sum(stock, 'qty'))}`} />
        <Kpi label="冻结批次" value={frozen} tone={frozen ? '#E45757' : '#3BA776'} />
        <Kpi label="待收货入库单" value={inb.filter((i) => i.status !== '已完成').length} sub={`入库单 ${inb.length}`} tone="#F3AD48" />
        <Kpi label="待出库单" value={outb.filter((o) => o.status !== '已出库').length} sub={`出库单 ${outb.length}`} tone="#7B61FF" />
        <Kpi label="仓库" value={whs.length} sub={`流水 ${moves.length} 条`} tone="#2A80E9" />
      </div>
    )
    const stockOpts = stock.map((s) => ({ value: s.__key, label: `${s.name}（${s.sku}，${s.qty}${s.unit}，${s.warehouse}，${s.status}）` }))
    const inFields: FieldDef[] = [
      { name: 'type', label: '入库类型', type: 'select', options: ['采购入库', '生产入库', '其他入库'], defaultValue: '采购入库' },
      { name: 'material_code', label: '物料编码', required: true, placeholder: '如 SP-0101 / FG-1001' },
      { name: 'name', label: '物料名称（可选）', placeholder: '留空自动从主数据匹配' },
      { name: 'qty', label: '入库数量', type: 'number', min: 1, required: true, defaultValue: 100 },
      { name: 'unit', label: '单位', defaultValue: '件' },
      { name: 'warehouse', label: '目标仓库', type: 'select', options: whs.map((w) => w.name), defaultValue: whs[0]?.name || '原料库B' },
      { name: 'location', label: '库位', defaultValue: 'B-01-01' },
      { name: 'reference', label: '关联单号', defaultValue: '模拟手工入库' }
    ]
    const outFields: FieldDef[] = [
      { name: 'sku', label: '出库库存批次', type: 'select', options: stockOpts, required: true, full: true },
      { name: 'qty', label: '出库数量', type: 'number', min: 1, required: true, defaultValue: 10 },
      { name: 'type', label: '出库类型', type: 'select', options: ['销售出库', '生产领料', '其他出库'], defaultValue: '销售出库' },
      { name: 'reference', label: '关联单号', defaultValue: '模拟出库' },
      { name: 'operator', label: '操作人', defaultValue: '张丽' }
    ]
    const stockCols: any[] = [
      { title: 'SKU', dataIndex: 'sku', key: 'sku', fixed: 'left' }, { title: '物料编码', dataIndex: 'material_code', key: 'material_code' }, { title: '名称', dataIndex: 'name', key: 'name' }, { title: '批次', dataIndex: 'batch_no', key: 'batch_no' }, { title: '仓库', dataIndex: 'warehouse', key: 'warehouse' }, { title: '库位', dataIndex: 'location', key: 'location' }, { title: '数量', dataIndex: 'qty', key: 'qty' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '货主', dataIndex: 'owner', key: 'owner' },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => (
        <div onClick={(e) => e.stopPropagation()}>
          {canWrite && r.status !== '冻结' ? <Button size="small" danger loading={busy === 'wms.freeze_stock'} onClick={() => runAction('wms.freeze_stock', { sku: r.sku })}>冻结</Button> : null}
          {canWrite && r.status === '冻结' ? <Button size="small" loading={busy === 'wms.unfreeze_stock'} onClick={() => runAction('wms.unfreeze_stock', { sku: r.sku })}>解冻</Button> : null}
        </div>
      ) }
    ]
    const inCols: any[] = [
      { title: '入库单号', dataIndex: 'inbound_no', key: 'inbound_no' }, { title: '类型', dataIndex: 'type', key: 'type' }, { title: '关联单号', dataIndex: 'reference', key: 'reference' }, { title: '物料', dataIndex: 'name', key: 'name' }, { title: '数量', dataIndex: 'qty', key: 'qty' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '仓库', dataIndex: 'warehouse', key: 'warehouse' }, { title: '库位', dataIndex: 'location', key: 'location' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '创建时间', dataIndex: 'created_at', key: 'created_at' }, { title: '完成时间', dataIndex: 'completed_at', key: 'completed_at' },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => <div onClick={(e) => e.stopPropagation()}>{canWrite && r.status !== '已完成' ? <Button size="small" type="primary" icon={<InboxOutlined />} loading={busy === 'wms.confirm_inbound'} onClick={() => runAction('wms.confirm_inbound', { inbound_no: r.inbound_no })}>确认收货上架</Button> : null}</div> }
    ]
    const outCols: any[] = [
      { title: '出库单号', dataIndex: 'outbound_no', key: 'outbound_no' }, { title: '类型', dataIndex: 'type', key: 'type' }, { title: '关联单号', dataIndex: 'reference', key: 'reference' }, { title: '物料', dataIndex: 'name', key: 'name' }, { title: '数量', dataIndex: 'qty', key: 'qty' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '仓库', dataIndex: 'warehouse', key: 'warehouse' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '创建时间', dataIndex: 'created_at', key: 'created_at' },
      { title: '操作', key: 'actions', fixed: 'right', render: (_: any, r: any) => <div onClick={(e) => e.stopPropagation()}>{canWrite && r.status !== '已出库' ? <Button size="small" type="primary" loading={busy === 'wms.confirm_outbound'} onClick={() => runAction('wms.confirm_outbound', { outbound_no: r.outbound_no })}>确认拣货出库</Button> : null}</div> }
    ]
    const moveCols: any[] = [
      { title: '流水号', dataIndex: 'move_no', key: 'move_no' }, { title: '时间', dataIndex: 'time', key: 'time' }, { title: '类型', dataIndex: 'type', key: 'type' }, { title: '物料', dataIndex: 'material', key: 'material' }, { title: '数量', dataIndex: 'qty', key: 'qty' }, { title: '单位', dataIndex: 'unit', key: 'unit' }, { title: '仓库', dataIndex: 'warehouse', key: 'warehouse' }, { title: '关联单号', dataIndex: 'reference', key: 'reference' }, { title: '操作人', dataIndex: 'operator', key: 'operator' }, { title: '结存', dataIndex: 'balance_after', key: 'balance_after' }
    ]
    const whCols: any[] = [
      { title: '仓库编码', dataIndex: 'code', key: 'code' }, { title: '名称', dataIndex: 'name', key: 'name' }, { title: '类型', dataIndex: 'type', key: 'type' }, { title: '位置', dataIndex: 'location', key: 'location' }, { title: '容量占用', dataIndex: 'capacity_pct', key: 'capacity_pct', render: (v: any) => `${Math.round(Number(v || 0) * 100)}%` }, { title: '负责人', dataIndex: 'manager', key: 'manager' }, { title: '状态', dataIndex: 'status', key: 'status', render: (v: any) => st(v) }, { title: '库区数', dataIndex: 'zones', key: 'zones' }
    ]
    return (
      <>
        {kpis}
        <Tabs activeKey={activeTab} onChange={setTab} items={[
          { key: 'stock', label: `库存台账（${stock.length}）`, children: <TableCard title="WMS 库存台账" rows={stock} columns={stockCols} onRow={(r) => openRow(`库存 · ${r.name}（${r.sku}）`, r)} extra={canWrite ? <><Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建入库单', action: 'wms.create_inbound', okText: '创建入库单', fields: inFields })}>新建入库单</Button><Button size="small" onClick={() => openForm({ title: '新建出库单', action: 'wms.create_outbound', okText: '创建出库单', fields: outFields })}>新建出库单</Button></> : null} /> },
          { key: 'inbound', label: `入库单（${inb.length}）`, children: <TableCard title="入库单" rows={inb} columns={inCols} onRow={(r) => openRow(`入库单 · ${r.inbound_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建入库单', action: 'wms.create_inbound', okText: '创建入库单', fields: inFields })}>新建入库单</Button> : null} /> },
          { key: 'outbound', label: `出库单（${outb.length}）`, children: <TableCard title="出库单" rows={outb} columns={outCols} onRow={(r) => openRow(`出库单 · ${r.outbound_no}`, r)} extra={canWrite ? <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openForm({ title: '新建出库单', action: 'wms.create_outbound', okText: '创建出库单', fields: outFields })}>新建出库单</Button> : null} /> },
          { key: 'moves', label: `库存流水（${moves.length}）`, children: <TableCard title="库存流水" rows={moves} columns={moveCols} onRow={(r) => openRow(`流水 · ${r.move_no}`, r)} /> },
          { key: 'warehouses', label: `仓库（${whs.length}）`, children: <TableCard title="仓库主数据" rows={whs} columns={whCols} onRow={(r) => openRow(`仓库 · ${r.name}`, r)} /> }
        ]} />
      </>
    )
  }

  const renderSystem = () => {
    switch (sysId) {
      case 'conn_mes': return renderMes()
      case 'conn_erp': return renderErp()
      case 'conn_plm': return renderPlm()
      case 'conn_qms': return renderQms()
      case 'conn_cmms': return renderCmms()
      case 'conn_lims': return renderLims()
      case 'conn_scada': return renderScada()
      case 'conn_opcua': return renderOpcua()
      case 'conn_mqtt': return renderMqtt()
      case 'conn_tsdb': return renderTsdb()
      case 'conn_wms': return renderWms()
      default: return <Alert type="warning" showIcon message="该企业系统暂未实现业务工作台，可在「数据资源浏览」查看原始数据。" />
    }
  }

  const roleNames = (data.writeRoles || []).map((r: any) => r.label).join(' / ')

  return (
    <div>
      {readOnly ? (
        <Alert type="info" showIcon style={{ marginBottom: 12 }} message={<span style={{ fontSize: 13 }}>沙箱业务工作台 · 只读查询：当前系统为模拟只读系统，支持指标查询与数据导出，不提供写入操作。</span>} />
      ) : canWrite ? (
        <Alert type="success" showIcon style={{ marginBottom: 12 }} message={<span style={{ fontSize: 13 }}><b>沙箱业务工作台 · 可操作</b>：以下新建/流转/确认/发布等操作仅写入模拟企业系统数据（mock_resources），不会向真实 OT/ERP 系统或关键设备下发控制指令；每笔业务操作均写入平台审计日志。</span>} />
      ) : (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={<span style={{ fontSize: 13 }}>当前角色为只读查看：可查询、筛选、导出模拟企业系统数据；如需执行新建/流转等业务操作，请切换为具备权限的角色：{roleNames || '管理员 / IT-OT'}。</span>} />
      )}
      <div className="wb-card" style={{ padding: '10px 14px', marginBottom: 14 }}>
        <div className="wb-flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="wb-flex" style={{ flexWrap: 'wrap', gap: 8 }}>
            <Tag color="purple">沙箱模拟系统</Tag>
            <span className="wb-subtle" style={{ fontSize: 12.5 }}>业务功能：看板指标 · 查询筛选 · 新建单据 · 状态流转 · 详情抽屉 · CSV 导出；数据与「数据资源浏览」同源（mock_resources）。</span>
          </div>
          <div className="wb-flex">
            <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={() => load(true)}>刷新业务数据</Button>
            <span className="wb-subtle wb-mono" style={{ fontSize: 11 }}>{data.serverTime?.replace('T', ' ').slice(0, 19)}Z</span>
          </div>
        </div>
      </div>
      {renderSystem()}
      <FormModal state={modal} busy={Boolean(busy)} onCancel={() => setModal(null)} onSubmit={submitModal} />
      <Drawer open={!!drawer} onClose={() => setDrawer(null)} width={560} title={drawer?.title || '详情'}>
        {drawer ? (
          <>
            <Table size="small" columns={detailCols} dataSource={drawerItems} rowKey="k" pagination={false} bordered />
            <div className="wb-subtle" style={{ fontSize: 12, marginTop: 10 }}>以上为模拟企业系统记录字段，点击关闭返回业务列表。</div>
          </>
        ) : null}
      </Drawer>
    </div>
  )
}
