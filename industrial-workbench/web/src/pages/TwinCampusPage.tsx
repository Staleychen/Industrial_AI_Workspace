import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Drawer, Input, Modal, Progress, Spin, Tag } from 'antd'
import { message } from '../utils/feedback'
import {
  AimOutlined,
  AlertOutlined,
  ApartmentOutlined,
  CheckCircleOutlined,
  ClusterOutlined,
  DeploymentUnitOutlined,
  EnvironmentOutlined,
  ExpandOutlined,
  FundOutlined,
  GlobalOutlined,
  ReloadOutlined,
  SearchOutlined,
  ThunderboltOutlined,
  WarningOutlined,
  ZoomInOutlined,
  ZoomOutOutlined
} from '@ant-design/icons'
import { api } from '../api/client'
import EChart from '../components/Charts'
import { formatDateTime } from '../components/common'
import '../styles/twin.css'
import { buildScene, project3, DEFAULT_CAMERA, CAMERA_PITCH_MIN, CAMERA_PITCH_MAX, clampCamera, type Camera, type V3 } from './twin3d'

const VIEW_W = 1120
const VIEW_H = 760
const STATUS_COLOR: Record<string, string> = {
  运行: '#3CAD87',
  预警: '#F3AD48',
  报警: '#E45757',
  检修: '#9CA3AF',
  离线: '#6B7280',
  待机: '#2A80E9'
}
const STATUS_TAG_CLASS: Record<string, string> = {
  运行: 'ok',
  待机: 'low',
  预警: 'mid',
  报警: 'high',
  检修: 'muted',
  离线: 'muted'
}
const LEVEL_CLASS: Record<string, string> = { 高: 'high', 中: 'mid', 低: 'low' }

type LayerKey = 'buildings' | 'roads' | 'pipelines' | 'devices' | 'iot' | 'alarmPulse'
const LAYERS: { key: LayerKey; label: string }[] = [
  { key: 'buildings', label: '建筑' },
  { key: 'roads', label: '道路' },
  { key: 'pipelines', label: '管廊' },
  { key: 'devices', label: '设备点位' },
  { key: 'iot', label: '物联感知' },
  { key: 'alarmPulse', label: '报警脉冲' }
]

function flatPoly(points: number[][], z: number, camera: Camera) {
  return points
    .map(([x, y]) => {
      const p = project3([x, y, z], camera)
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
    })
    .join(' ')
}

function line3D(points: number[][], z: number, camera: Camera) {
  return points
    .map(([x, y]) => {
      const p = project3([x, y, z], camera)
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
    })
    .join(' ')
}

function fmtNum(v: any, digits = 1) {
  const n = Number(v)
  if (!Number.isFinite(n)) return '-'
  return n.toLocaleString('zh-CN', { maximumFractionDigits: digits })
}

export default function TwinCampusPage() {
  const navigate = useNavigate()
  const [overview, setOverview] = useState<any>(null)
  const [layout, setLayout] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState('')
  const [selectedZoneId, setSelectedZoneId] = useState('all')
  const [keyword, setKeyword] = useState('')
  const [rightTab, setRightTab] = useState<'alarms' | 'hazards'>('alarms')
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    buildings: true,
    roads: true,
    pipelines: true,
    devices: true,
    iot: true,
    alarmPulse: true
  })
  const [camera, setCamera] = useState<Camera>(DEFAULT_CAMERA)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [autoRotate, setAutoRotate] = useState(false)
  const dragRef = useRef<{ mode: 'pan' | 'rotate'; x: number; y: number; panX: number; panY: number; yaw: number; pitch: number } | null>(null)
  const mapWrapRef = useRef<HTMLElement | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [immersive, setImmersive] = useState(false)
  const [selectedCode, setSelectedCode] = useState('')
  const [detail, setDetail] = useState<any>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [selectedTrendSensor, setSelectedTrendSensor] = useState('')
  const [trendData, setTrendData] = useState<any>(null)
  const [trendLoading, setTrendLoading] = useState(false)
  const [hazardModal, setHazardModal] = useState<any>(null)
  const seqRef = useRef(0)
  const detailSeqRef = useRef(0)
  const trendSeqRef = useRef(0)

  const loadData = useCallback(async (silent = false) => {
    const seq = ++seqRef.current
    if (!silent) setLoading(true)
    else setRefreshing(true)
    setError('')
    try {
      const [ov, lay] = await Promise.all([api.get('/twin/overview'), api.get('/twin/layout')])
      if (seq !== seqRef.current) return
      setOverview(ov)
      setLayout(lay)
      setLastUpdated(new Date().toLocaleTimeString('zh-CN', { hour12: false }))
    } catch (e: any) {
      if (seq === seqRef.current) setError(e?.message || '数字孪生厂区数据加载失败')
    } finally {
      if (seq === seqRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    loadData()
    return () => {
      seqRef.current += 1
      detailSeqRef.current += 1
      trendSeqRef.current += 1
    }
  }, [loadData])

  useEffect(() => {
    if (!autoRefresh) return
    const timer = setInterval(() => loadData(true), 30000)
    return () => clearInterval(timer)
  }, [autoRefresh, loadData])

  const loadTrend = useCallback(async (code: string, sensorId: string) => {
    const seq = ++trendSeqRef.current
    setTrendLoading(true)
    try {
      const res = await api.get(`/twin/trend/${encodeURIComponent(code)}`, { metric: sensorId || undefined })
      if (seq === trendSeqRef.current) setTrendData(res)
    } catch {
      if (seq === trendSeqRef.current) setTrendData(null)
    } finally {
      if (seq === trendSeqRef.current) setTrendLoading(false)
    }
  }, [])

  const openDevice = useCallback(
    async (code: string) => {
      if (!code) return
      const seq = ++detailSeqRef.current
      trendSeqRef.current += 1
      setSelectedCode(code)
      setDetail(null)
      setTrendData(null)
      setTrendLoading(false)
      setSelectedTrendSensor('')
      setDetailError('')
      setDetailLoading(true)
      try {
        const res = await api.get(`/twin/devices/${encodeURIComponent(code)}`)
        if (seq !== detailSeqRef.current) return
        setDetail(res)
        const first = res.trends?.[0]
        if (first) {
          setSelectedTrendSensor(first.sensorId)
          loadTrend(code, first.sensorId)
        } else {
          setSelectedTrendSensor('')
        }
      } catch (e: any) {
        if (seq === detailSeqRef.current) setDetailError(e?.message || '设备孪生详情加载失败')
      } finally {
        if (seq === detailSeqRef.current) setDetailLoading(false)
      }
    },
    [loadTrend]
  )

  const closeDrawer = () => {
    detailSeqRef.current += 1
    trendSeqRef.current += 1
    setSelectedCode('')
    setDetail(null)
    setTrendData(null)
    setSelectedTrendSensor('')
    setDetailError('')
    setDetailLoading(false)
    setTrendLoading(false)
  }

  const selectMetric = (sensorId: string) => {
    if (!selectedCode) return
    setSelectedTrendSensor(sensorId)
    loadTrend(selectedCode, sensorId)
  }

  const focusZone = (zoneId: string) => {
    setSelectedZoneId((prev) => (prev === zoneId ? 'all' : zoneId))
  }

  const zones = overview?.zones || []
  const allDevices: any[] = layout?.devices || []
  const filteredDevices = useMemo(() => {
    const k = keyword.trim().toLowerCase()
    return allDevices.filter((d) => {
      if (selectedZoneId !== 'all' && d.zoneId !== selectedZoneId) return false
      if (!k) return true
      return `${d.code} ${d.name} ${d.type} ${d.zoneName} ${d.line}`.toLowerCase().includes(k)
    })
  }, [allDevices, selectedZoneId, keyword])

  const selectedZone = zones.find((z: any) => z.id === selectedZoneId)
  const mapDevices = allDevices.filter((d) => {
    if (!layers.devices) return false
    if (d.source === 'iot' && !layers.iot) return false
    if (selectedZoneId !== 'all' && d.zoneId !== selectedZoneId) return false
    if (keyword.trim()) return filteredDevices.some((x) => x.code === d.code)
    return true
  })

  const alarms: any[] = overview?.openAlarms || []
  const hazards: any[] = overview?.hazardsOpen || []

  const sceneFaces = useMemo(() => (layout ? buildScene(layout) : []), [layout])
  const projectedFaces = useMemo(() => {
    if (!sceneFaces.length) return []
    return sceneFaces
      .map((f, idx) => {
        const pts = f.pts.map((p) => project3(p, camera))
        const depth = pts.reduce((sum, p) => sum + p.depth, 0) / pts.length + (f.bias || 0)
        return {
          key: idx,
          points: pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
          color: f.color,
          opacity: f.opacity,
          stroke: f.stroke,
          strokeWidth: f.strokeWidth,
          depth
        }
      })
      .sort((a, b) => a.depth - b.depth)
  }, [sceneFaces, camera])

  // 滚轮缩放（仅地图区域内阻止页面滚动）
  useEffect(() => {
    const el = mapWrapRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!el.contains(e.target as Node)) return
      e.preventDefault()
      const factor = e.deltaY < 0 ? 1.09 : 0.92
      setZoom((z) => Math.max(0.55, Math.min(3.2, Number((z * factor).toFixed(3)))))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [layout])

  // 自动环绕
  useEffect(() => {
    if (!autoRotate) return
    const timer = setInterval(() => {
      setCamera((c) => clampCamera({ ...c, yaw: c.yaw + 1.4 }))
    }, 140)
    return () => clearInterval(timer)
  }, [autoRotate])

  const onContextMenu = (e: React.MouseEvent) => e.preventDefault()

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const allowPan = e.button === 1 || e.button === 2 || e.shiftKey || !immersive
    const mode: 'pan' | 'rotate' | null = e.button === 0 && immersive && !e.shiftKey ? 'rotate' : allowPan ? 'pan' : null
    if (!mode) return
    dragRef.current = { mode, x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y, yaw: camera.yaw, pitch: camera.pitch }
    setDragging(true)
    setAutoRotate(false)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }
  }
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current
    if (!d) return
    if (d.mode === 'rotate') {
      const yaw = (d.yaw + (e.clientX - d.x) * 0.38 + 360) % 360
      const pitch = Math.max(CAMERA_PITCH_MIN, Math.min(CAMERA_PITCH_MAX, d.pitch - (e.clientY - d.y) * 0.25))
      setCamera(clampCamera({ yaw, pitch }))
    } else {
      const rect = e.currentTarget.getBoundingClientRect()
      const ratio = VIEW_W / Math.max(1, rect.width)
      setPan({
        x: d.panX + (e.clientX - d.x) * ratio,
        y: d.panY + (e.clientY - d.y) * ratio
      })
    }
  }
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current = null
    setDragging(false)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // ignore
    }
  }
  const rotateBy = (deg: number) => {
    setAutoRotate(false)
    setCamera((c) => clampCamera({ ...c, yaw: c.yaw + deg }))
  }
  const pitchBy = (deg: number) => {
    setAutoRotate(false)
    setCamera((c) => clampCamera({ ...c, pitch: c.pitch + deg }))
  }
  const resetView = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setCamera(DEFAULT_CAMERA)
    setAutoRotate(false)
  }

  const trendOption = useMemo(() => {
    const points = trendData?.points || []
    const sel = trendData?.selected || {}
    const seriesColor = sel.status === '报警' ? '#E45757' : sel.status === '预警' ? '#F3AD48' : sel.status === '离线' || sel.status === '停机' ? '#8a94a6' : '#2A80E9'
    const marks: any[] = []
    if (sel.alarmHigh !== null && sel.alarmHigh !== undefined) marks.push({ yAxis: sel.alarmHigh, name: '报警', lineStyle: { color: '#E45757', type: 'dashed' } })
    if (sel.warnHigh !== null && sel.warnHigh !== undefined) marks.push({ yAxis: sel.warnHigh, name: '预警', lineStyle: { color: '#F3AD48', type: 'dashed' } })
    if (sel.alarmLow !== null && sel.alarmLow !== undefined) marks.push({ yAxis: sel.alarmLow, name: '低限报警', lineStyle: { color: '#E45757', type: 'dashed' } })
    return {
      grid: { left: 46, right: 16, top: 28, bottom: 28, containLabel: true },
      tooltip: { trigger: 'axis', valueFormatter: (v: any) => `${v}${sel.unit || ''}` },
      xAxis: {
        type: 'category',
        data: points.map((p: any) => String(p.ts).slice(5, 16).replace('T', ' ')),
        axisLabel: { fontSize: 10, color: '#7b90ab', interval: Math.max(0, Math.floor(points.length / 5) - 1) },
        axisLine: { lineStyle: { color: '#dbe5f2' } }
      },
      yAxis: {
        type: 'value',
        scale: true,
        name: sel.unit || '',
        nameTextStyle: { color: '#7b90ab', fontSize: 10 },
        axisLabel: { fontSize: 10, color: '#7b90ab' },
        splitLine: { lineStyle: { color: '#eef3fa' } }
      },
      series: [
        {
          name: sel.name || '趋势',
          type: 'line',
          smooth: true,
          symbol: 'none',
          data: points.map((p: any) => p.value),
          lineStyle: { width: 2, color: seriesColor },
          areaStyle: { color: seriesColor, opacity: 0.12 },
          markLine: marks.length ? { symbol: 'none', label: { fontSize: 9, color: '#7b90ab' }, data: marks } : undefined
        }
      ]
    }
  }, [trendData])

  if (loading && !overview) {
    return (
      <div className="page-wrap">
        <div className="wb-card" style={{ padding: 48, textAlign: 'center' }}>
          <Spin size="large" />
          <div className="wb-muted" style={{ marginTop: 12 }}>正在装载数字孪生厂区模型与实时数据…</div>
        </div>
      </div>
    )
  }
  if (error && !overview) {
    return (
      <div className="page-wrap">
        <div className="wb-card" style={{ padding: 24 }}>
          <div style={{ fontWeight: 650 }}>数字孪生厂区加载失败</div>
          <div className="wb-muted" style={{ marginTop: 6 }}>{error}</div>
          <Button style={{ marginTop: 12 }} icon={<ReloadOutlined />} onClick={() => loadData()}>重试</Button>
        </div>
      </div>
    )
  }
  if (!overview || !layout) return null
  const kpi = {
    devicesTotal: 0, devicesOnline: 0, onlineRate: 0, devicesWarning: 0, alarmsOpen: 0, alarmsHigh: 0,
    hazardsOpen: 0, hazardsHigh: 0, oee: 0, fpy: 0, outputQty: 0, energyKwh: 0, energyBaselineKwh: 0, co2: 0,
    connectedSystems: 0, healthyConnectors: 0,
    ...(overview.kpi || {})
  }
  const campus = { ...(overview.campus || {}), ...(layout.campus || {}) }
  const safeLayout = {
    zones: layout.zones || [],
    buildings: layout.buildings || [],
    roads: layout.roads || [],
    pipelines: layout.pipelines || [],
    gates: layout.gates || [],
    devices: layout.devices || []
  }

  const statusTag = (status: string) => <span className={`twin-tag ${STATUS_TAG_CLASS[status] || 'muted'}`}>{status}</span>

  return (
    <div className={`twin-page ${immersive ? 'twin-immersive' : ''}`} data-testid="twin-page">
      <div className="twin-hero">
        <div>
          <div className="twin-title">
            <span className="twin-title-dot" />
            <GlobalOutlined />
            <span>数字孪生厂区 · {campus.shortName || campus.name}</span>
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>3D 实时映射</Tag>
          </div>
          <div className="twin-sub">{campus.description}</div>
        </div>
        <div>
          <div className="twin-live">
            <span className="twin-live-dot" /> 数据快照 {overview.snapshotAt} · 每 30 秒可自动刷新 · 最近刷新 {lastUpdated || '--:--:--'}
          </div>
          <div className="twin-toolbar" style={{ justifyContent: 'flex-end' }}>
            <button className="twin-chip-btn primary" data-testid="twin-refresh" onClick={() => loadData(true)} disabled={refreshing}>
              <ReloadOutlined spin={refreshing} /> {refreshing ? '刷新中…' : '刷新数据'}
            </button>
            <button
              className={`twin-chip-btn ${autoRefresh ? 'active' : ''}`}
              data-testid="twin-auto-refresh"
              onClick={() => {
                setAutoRefresh((v) => !v)
                message.success(!autoRefresh ? '已开启自动刷新（30 秒）' : '已关闭自动刷新')
              }}
            >
              {autoRefresh ? '自动刷新：开' : '自动刷新：关'}
            </button>
            <button className={`twin-chip-btn ${immersive ? 'active' : ''}`} data-testid="twin-immersive-btn" onClick={() => setImmersive((v) => !v)}>
              <ExpandOutlined /> {immersive ? '退出沉浸模式' : '沉浸模式'}
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <div className="twin-error-bar" data-testid="twin-error-bar">
          <WarningOutlined /> 数据刷新失败：{error}
          <button className="twin-chip-btn" style={{ marginLeft: 8 }} onClick={() => loadData(true)}>重试</button>
        </div>
      ) : null}

      <div className="twin-kpi-row">
        <div className="twin-kpi ok" data-testid="twin-kpi-online">
          <div className="k-label"><ClusterOutlined /> 设备在线率</div>
          <div className="k-value">{kpi.onlineRate}<small>%</small></div>
          <div className="k-sub">{kpi.devicesOnline}/{kpi.devicesTotal} 台在线 · {kpi.devicesWarning} 台预警</div>
        </div>
        <div className={`twin-kpi ${kpi.alarmsOpen > 0 ? 'danger' : 'ok'}`} data-testid="twin-kpi-alarms">
          <div className="k-label"><AlertOutlined /> 未关闭实时报警</div>
          <div className="k-value">{kpi.alarmsOpen}<small>项</small></div>
          <div className="k-sub">高等级 {kpi.alarmsHigh} 项 · 待整改隐患 {kpi.hazardsOpen} 项</div>
        </div>
        <div className="twin-kpi" data-testid="twin-kpi-oee">
          <div className="k-label"><FundOutlined /> 最新日 OEE / 产量</div>
          <div className="k-value">{(Number(kpi.oee) * 100).toFixed(1)}<small>%</small></div>
          <div className="k-sub">FPY {(Number(kpi.fpy) * 100).toFixed(1)}% · 产量 {fmtNum(kpi.outputQty, 0)} 件</div>
        </div>
        <div className="twin-kpi" data-testid="twin-kpi-energy">
          <div className="k-label"><ThunderboltOutlined /> 当日综合能耗</div>
          <div className="k-value">{fmtNum(kpi.energyKwh, 0)}<small>kWh</small></div>
          <div className="k-sub">基线 {fmtNum(kpi.energyBaselineKwh, 0)} kWh · CO₂ {fmtNum(kpi.co2 / 1000, 1)} t</div>
        </div>
        <div className={`twin-kpi ${kpi.hazardsHigh > 0 ? 'warn' : 'ok'}`} data-testid="twin-kpi-hazards">
          <div className="k-label"><WarningOutlined /> 待整改安全隐患</div>
          <div className="k-value">{kpi.hazardsOpen}<small>项</small></div>
          <div className="k-sub">其中高等级 {kpi.hazardsHigh} 项 · 已映射到属地分区</div>
        </div>
        <div className="twin-kpi ok" data-testid="twin-kpi-systems">
          <div className="k-label"><ApartmentOutlined /> 企业系统映射</div>
          <div className="k-value">{kpi.healthyConnectors}<small>/{kpi.connectedSystems} 套</small></div>
          <div className="k-sub">真实设备 {overview.campus.realEquipmentCount} 台 · 物联感知点 {overview.campus.iotCount} 个</div>
        </div>
      </div>

      <div className="twin-layout">
        <aside className="twin-panel">
          <div className="twin-panel-title">
            <span>厂区分区</span>
            <span className="sub">{zones.length} 个功能分区 · {overview.campus.areaMu} 亩</span>
          </div>
          <div className="twin-scroll" style={{ maxHeight: 194, marginBottom: 8 }}>
            <div className={`twin-zone-card ${selectedZoneId === 'all' ? 'active' : ''}`} data-testid="twin-zone-all" onClick={() => setSelectedZoneId('all')}>
              <div className="z-name"><span className="twin-dot" style={{ background: '#4aa3ff' }} /> 全厂总览</div>
              <div className="z-meta"><span>{kpi.devicesTotal} 个点位</span><span>报警 {kpi.alarmsOpen}</span></div>
            </div>
            {zones.map((z: any) => (
              <div
                key={z.id}
                className={`twin-zone-card ${selectedZoneId === z.id ? 'active' : ''}`}
                data-testid={`twin-zone-${z.id}`}
                onClick={() => focusZone(z.id)}
              >
                <div className="z-name">
                  <span className="twin-dot" style={{ background: z.color }} />
                  {z.code} · {z.name}
                  {statusTag(z.status)}
                </div>
                <div className="z-meta">
                  <span>设备 {z.deviceCount} · 报警 {z.alarmCount} · 隐患 {z.hazardCount}</span>
                  <span>健康 {z.avgHealth}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="twin-panel-title" style={{ marginTop: 4 }}>
            <span>设备与感知点</span>
            <span className="sub">{filteredDevices.length} 个匹配</span>
          </div>
          <Input
            className="twin-search"
            data-testid="twin-search-input"
            allowClear
            prefix={<SearchOutlined />}
            placeholder="搜索设备编码 / 名称 / 类型"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <div className="twin-scroll" style={{ maxHeight: 300 }}>
            {filteredDevices.length === 0 ? (
              <div className="twin-empty">没有匹配的设备，请调整分区或搜索关键字。</div>
            ) : (
              filteredDevices.map((d: any) => (
                <div key={d.id} className="twin-device-item" data-testid={`twin-device-item-${d.code}`} onClick={() => openDevice(d.code)}>
                  <div style={{ minWidth: 0 }}>
                    <div className="d-name">{d.name}</div>
                    <div className="d-code">{d.code} · {d.zoneName} · {d.source === 'platform' ? '平台台账' : '物联感知'}</div>
                  </div>
                  {statusTag(d.status)}
                </div>
              ))
            )}
          </div>
        </aside>

        <section className="twin-map-wrap" ref={mapWrapRef as any}>
          <div className="twin-map-overlay twin-map-top">
            <div className="twin-chip-btn" style={{ cursor: 'default' }}>
              <AimOutlined /> 当前视图：{selectedZone?.name || '全厂总览'}
            </div>
            {LAYERS.map((L) => (
              <button
                key={L.key}
                className={`twin-chip-btn ${layers[L.key] ? 'active' : ''}`}
                data-testid={`twin-layer-${L.key}`}
                onClick={() => setLayers((prev) => ({ ...prev, [L.key]: !prev[L.key] }))}
              >
                {L.label}
              </button>
            ))}
            {immersive ? (
              <div className="twin-chip-btn" style={{ cursor: 'default', borderColor: 'rgba(74,163,255,.65)' }}>
                拖拽旋转 · Shift/右键拖拽平移 · 滚轮缩放
              </div>
            ) : null}
          </div>
          <div className="twin-map-overlay twin-map-compass">
            <div className="twin-compass">
              <span className="twin-compass-needle" style={{ transform: `rotate(${-camera.yaw}deg)` }}>
                <i />
              </span>
              <b>N</b>
            </div>
            <div className="twin-view-meta" data-testid="twin-view-status">
              <div>方位 {Math.round(camera.yaw)}°</div>
              <div>俯仰 {Math.round(camera.pitch)}°</div>
              <div>缩放 {zoom.toFixed(2)}×</div>
            </div>
          </div>
          <svg
            className={`twin-map-svg ${dragging ? 'dragging' : ''}`}
            data-testid="twin-map-svg"
            data-yaw={Math.round(camera.yaw * 10) / 10}
            data-pitch={Math.round(camera.pitch * 10) / 10}
            data-zoom={zoom}
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onContextMenu={onContextMenu}
          >
            <defs>
              <linearGradient id="twinGround" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#143e69" stopOpacity="0.86" />
                <stop offset="52%" stopColor="#0d2947" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#091c33" stopOpacity="0.98" />
              </linearGradient>
              <radialGradient id="twinGlow" cx="50%" cy="45%" r="60%">
                <stop offset="0%" stopColor="#3a8fdb" stopOpacity="0.26" />
                <stop offset="100%" stopColor="#0a1b31" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="twinSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#07182d" />
                <stop offset="100%" stopColor="#0a223d" />
              </linearGradient>
              <filter id="twinShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="3" stdDeviation="2.4" floodColor="#020b16" floodOpacity="0.38" />
              </filter>
            </defs>
            <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#twinSky)" />
            <ellipse cx="600" cy="350" rx="570" ry="330" fill="url(#twinGlow)" />
            <g transform={`translate(${560 * (1 - zoom) + pan.x}, ${380 * (1 - zoom) + pan.y}) scale(${zoom})`}>
              {/* 厂区地面与透视网格 */}
              <polygon
                points={flatPoly([[0, 0], [100, 0], [100, 64], [0, 64]], 0, camera)}
                fill="url(#twinGround)"
                stroke="rgba(108,172,246,.62)"
                strokeWidth="1.6"
              />
              {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((gx) => (
                <polyline
                  key={`gx-${gx}`}
                  points={line3D([[gx, 0], [gx, 64]], 0.015, camera)}
                  fill="none"
                  stroke="rgba(134,184,244,.09)"
                  strokeWidth="0.7"
                />
              ))}
              {[8, 16, 24, 32, 40, 48, 56].map((gy) => (
                <polyline
                  key={`gy-${gy}`}
                  points={line3D([[0, gy], [100, gy]], 0.015, camera)}
                  fill="none"
                  stroke="rgba(134,184,244,.09)"
                  strokeWidth="0.7"
                />
              ))}
              {/* 绿化带 */}
              {[
                [3, 58, 20, 4],
                [32, 60, 16, 3],
                [66, 60, 10, 3],
                [75, 30.2, 20, 1.6],
                [2, 28.8, 26, 1.2]
              ].map(([x, y, w, d], i) => (
                <polygon
                  key={`green-${i}`}
                  points={flatPoly([[x, y], [x + w, y], [x + w, y + d], [x, y + d]], 0.025, camera)}
                  fill="rgba(52,155,122,.2)"
                  stroke="rgba(70,190,150,.35)"
                  strokeWidth="0.7"
                />
              ))}

              {/* 分区地面 */}
              {safeLayout.zones.map((z: any) => {
                const active = selectedZoneId === z.id
                const lp = project3([z.x + 0.8, z.y + 1.6, 0.08], camera)
                return (
                  <g key={z.id} data-testid={`twin-svg-zone-${z.id}`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); focusZone(z.id) }} style={{ cursor: 'pointer' }}>
                    <polygon
                      points={flatPoly([[z.x, z.y], [z.x + z.w, z.y], [z.x + z.w, z.y + z.d], [z.x, z.y + z.d]], 0.03, camera)}
                      fill={z.color}
                      fillOpacity={active ? 0.2 : 0.075}
                      stroke={active ? '#9bd0ff' : z.color}
                      strokeOpacity={active ? 0.95 : 0.5}
                      strokeWidth={active ? 2.2 : 1}
                    />
                    <text x={lp.x} y={lp.y} fill={z.color} fontSize="11.5" fontWeight="700" opacity="0.95" stroke="#061426" strokeWidth="2.4" paintOrder="stroke">
                      {z.code} · {z.name}
                    </text>
                  </g>
                )
              })}

              {/* 道路（带路缘、中心线） */}
              {layers.roads && (
                <g data-testid="twin-svg-roads">
                  {safeLayout.roads.map((r: any) => (
                    <polyline
                      key={`${r.id}-case`}
                      points={line3D(r.points, 0.035, camera)}
                      fill="none"
                      stroke="rgba(5,16,30,.72)"
                      strokeWidth={r.width * 1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                  {safeLayout.roads.map((r: any) => (
                    <polyline
                      key={`${r.id}-road`}
                      points={line3D(r.points, 0.04, camera)}
                      fill="none"
                      stroke="rgba(112,140,172,.78)"
                      strokeWidth={r.width * 1.25}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                  {safeLayout.roads.map((r: any) => (
                    <polyline
                      key={`${r.id}-center`}
                      points={line3D(r.points, 0.045, camera)}
                      fill="none"
                      stroke="rgba(245,249,255,.55)"
                      strokeWidth="0.75"
                      strokeDasharray="5 6"
                    />
                  ))}
                </g>
              )}

              {/* 管廊（地面投影 + 架空双层管线 + 支撑） */}
              {layers.pipelines && (
                <g data-testid="twin-svg-pipelines">
                  {safeLayout.pipelines.map((p: any) => (
                    <polyline
                      key={`${p.id}-shadow`}
                      points={line3D(p.points, 0.05, camera)}
                      fill="none"
                      stroke="rgba(4,14,26,.42)"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                  {safeLayout.pipelines.map((p: any) => (
                    <polyline
                      key={`${p.id}-outer`}
                      points={line3D(p.points, 1.9, camera)}
                      fill="none"
                      stroke="#0b1d31"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.95"
                    />
                  ))}
                  {safeLayout.pipelines.map((p: any) => (
                    <polyline
                      key={`${p.id}-pipe`}
                      points={line3D(p.points, 1.95, camera)}
                      fill="none"
                      stroke={p.color}
                      strokeWidth="1.85"
                      strokeDasharray="11 3"
                      strokeLinecap="round"
                      opacity="0.95"
                    />
                  ))}
                  {safeLayout.pipelines.flatMap((p: any) =>
                    p.points.slice(1).map((pt: number[], idx: number) => {
                      const sp = project3([pt[0], pt[1], 0], camera)
                      const tp = project3([pt[0], pt[1], 1.75], camera)
                      return <line key={`${p.id}-post-${idx}`} x1={sp.x} y1={sp.y} x2={tp.x} y2={tp.y} stroke="rgba(154,178,206,.55)" strokeWidth="1.5" />
                    })
                  )}
                </g>
              )}

              {/* 3D 建筑群/设备/树木/车辆（按相机深度排序） */}
              {layers.buildings && (
                <g data-testid="twin-svg-buildings" filter="url(#twinShadow)">
                  {projectedFaces.map((f) => (
                    <polygon
                      key={`face-${f.key}`}
                      points={f.points}
                      fill={f.color}
                      opacity={f.opacity ?? 1}
                      stroke={f.stroke}
                      strokeWidth={f.strokeWidth}
                      strokeLinejoin="round"
                    />
                  ))}
                  {layout.buildings
                    .filter((b: any) => ['bd-raw-yard', 'bd-pulverize', 'bd-sinter', 'bd-blast', 'bd-machine', 'bd-raw-store', 'bd-fg-store', 'bd-control', 'bd-rd', 'bd-gas', 'bd-haz-store', 'bd-spare'].includes(b.id) || (b.zoneId === selectedZoneId && b.w * b.d >= 60))
                    .map((b: any) => {
                      const p = project3([b.x + b.w / 2, b.y + b.d / 2, b.h + 1.15], camera)
                      return (
                        <text key={`label-${b.id}`} x={p.x} y={p.y} textAnchor="middle" fill="#f1f8ff" fontSize="8.7" fontWeight="600" stroke="#07182a" strokeWidth="2.2" paintOrder="stroke" opacity="0.92">
                          {b.name}
                        </text>
                      )
                    })}
                </g>
              )}

              {/* 大门 */}
              {safeLayout.gates.map((g: any) => {
                const p = project3([g.x, g.y, 0.6], camera)
                return (
                  <g key={g.id}>
                    <circle cx={p.x} cy={p.y} r="4.6" fill="#0b1f38" stroke="#8dc6ff" strokeWidth="1.4" />
                    <text x={p.x} y={p.y + 16} textAnchor="middle" fill="#a9c8ef" fontSize="9" stroke="#07182a" strokeWidth="2" paintOrder="stroke">
                      {g.name.replace(/（.*）/, '')}
                    </text>
                  </g>
                )
              })}

              {/* 设备/物联感知点位 */}
              {mapDevices.map((d: any) => {
                const p = project3([d.x, d.y, 1.7], camera)
                const color = STATUS_COLOR[d.status] || '#3CAD87'
                const hasAlarm = d.openAlarmCount > 0 || d.status === '预警' || d.status === '报警'
                const active = selectedCode === d.code
                return (
                  <g
                    key={d.id}
                    className="twin-svg-marker"
                    data-testid={`twin-device-${d.code}`}
                    data-device-code={d.code}
                    transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      openDevice(d.code)
                    }}
                  >
                    <circle r="20" fill="transparent" />
                    {layers.alarmPulse && hasAlarm && (
                      <circle className={`twin-svg-pulse ${d.status === '预警' ? 'amber' : ''}`} r="10" fill="none" stroke={color} strokeWidth="2" opacity="0.85" />
                    )}
                    {active && <circle r="17" fill="none" stroke="#8dc6ff" strokeWidth="1.6" strokeDasharray="4 3" />}
                    <circle r="8.5" fill="#0a1b31" stroke={color} strokeWidth={active ? 3 : 2.2} />
                    <circle r="3.4" fill={color} />
                    {(zoom >= 1.2 || active || d.source === 'platform' || d.status === '预警' || d.status === '离线') && (
                      <text x="0" y="-15" textAnchor="middle" fill="#e8f3ff" fontSize="9.2" fontWeight="600" stroke="#071628" strokeWidth="2.6" paintOrder="stroke">
                        {d.code}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
          </svg>
          <div className="twin-map-overlay twin-map-bottom">
            <div className="twin-map-legend">
              {Object.entries(STATUS_COLOR).map(([status, color]) => (
                <span key={status} className="lg">
                  <i className="twin-dot" style={{ background: color }} />
                  {status}
                </span>
              ))}
              <span className="lg">· {immersive ? '沉浸模式：拖拽旋转 / Shift 或右键平移 / 滚轮缩放' : '点击分区/设备/报警联动查看 · 滚轮缩放'}</span>
            </div>
          </div>
          <div className="twin-view-controls">
            <div className="twin-view-row">
              <button className="twin-chip-btn" data-testid="twin-rotate-left" title="向左旋转视角" onClick={() => rotateBy(-15)}>↺</button>
              <button className="twin-chip-btn" data-testid="twin-rotate-right" title="向右旋转视角" onClick={() => rotateBy(15)}>↻</button>
              <button className="twin-chip-btn" data-testid="twin-pitch-up" title="提高俯视角度" onClick={() => pitchBy(-8)}>▲</button>
              <button className="twin-chip-btn" data-testid="twin-pitch-down" title="降低俯视角度" onClick={() => pitchBy(8)}>▼</button>
              <button className={`twin-chip-btn ${autoRotate ? 'active' : ''}`} data-testid="twin-auto-rotate" title="自动环绕" onClick={() => setAutoRotate((v) => !v)}>⟳</button>
            </div>
            <div className="twin-view-row">
              <button className="twin-chip-btn" data-testid="twin-zoom-in" title="放大" onClick={() => setZoom((z) => Math.min(3.2, Number((z + 0.2).toFixed(2))))}>
                <ZoomInOutlined />
              </button>
              <button className="twin-chip-btn" data-testid="twin-zoom-out" title="缩小" onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.2).toFixed(2))))}>
                <ZoomOutOutlined />
              </button>
              <button className="twin-chip-btn" data-testid="twin-zoom-reset" title="重置视角（方位/俯仰/缩放）" onClick={resetView}>
                <AimOutlined />
              </button>
            </div>
          </div>
        </section>

        <aside className="twin-panel">
          <div className="twin-panel-title">
            <span>实时告警与隐患</span>
            <span className="sub">点击联动定位设备/分区</span>
          </div>
          <div className="twin-tab-row">
            <button className={`twin-tab ${rightTab === 'alarms' ? 'active' : ''}`} data-testid="twin-tab-alarms" onClick={() => setRightTab('alarms')}>
              实时报警（{alarms.length}）
            </button>
            <button className={`twin-tab ${rightTab === 'hazards' ? 'active' : ''}`} data-testid="twin-tab-hazards" onClick={() => setRightTab('hazards')}>
              安全隐患（{hazards.length}）
            </button>
          </div>
          <div className="twin-scroll" style={{ maxHeight: 520 }}>
            {rightTab === 'alarms' ? (
              alarms.length === 0 ? (
                <div className="twin-empty">当前没有未关闭的实时报警。</div>
              ) : (
                alarms.map((a: any) => (
                  <div
                    key={a.id}
                    className="twin-alarm-item"
                    data-testid={`twin-alarm-${a.id}`}
                    onClick={() => {
                      if (a.equipmentCode) openDevice(a.equipmentCode)
                      else setSelectedZoneId(a.zoneId)
                    }}
                  >
                    <div className="a-top">
                      <span className="a-title">{a.equipmentCode} · {a.equipmentName}</span>
                      <span className={`twin-tag ${LEVEL_CLASS[a.level] || 'mid'}`}>{a.level}级</span>
                    </div>
                    <div className="a-desc">{a.message}</div>
                    <div className="a-desc" style={{ marginTop: 4 }}>
                      {a.code} · {a.status} · {String(a.occurredAt || '').slice(5, 16).replace('T', ' ')}
                    </div>
                  </div>
                ))
              )
            ) : hazards.length === 0 ? (
              <div className="twin-empty">当前没有待整改的安全隐患。</div>
            ) : (
              hazards.map((h: any) => (
                <div key={h.id} className="twin-alarm-item" data-testid={`twin-hazard-${h.id}`} onClick={() => setHazardModal(h)}>
                  <div className="a-top">
                    <span className="a-title">{h.id} · {h.area}</span>
                    <span className={`twin-tag ${LEVEL_CLASS[h.level] || 'mid'}`}>{h.level}级</span>
                  </div>
                  <div className="a-desc">{h.title}</div>
                  <div className="a-desc" style={{ marginTop: 4 }}>
                    {h.status} · 责任人 {h.owner} · 期限 {h.deadline}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      <div className="twin-footer">
        <span>模型说明：厂区围栏、建筑、道路、管廊与物联感知点为可复现模拟场景；6 台平台真实设备同步台账、测点与报警；指标口径与 KPI / 能耗 / 隐患模块一致。</span>
        <span>数据口径：快照 {overview.snapshotAt} · 生成时间 {formatDateTime(overview.generatedAt)}</span>
      </div>

      <Drawer
        open={!!selectedCode}
        onClose={closeDrawer}
        width={600}
        rootClassName="twin-drawer"
        title="设备数字孪生详情"
        destroyOnClose
      >
        <div data-testid="twin-device-drawer">
          {detailLoading ? (
            <div style={{ padding: 40, textAlign: 'center' }}>
              <Spin />
              <div className="wb-muted" style={{ marginTop: 10 }}>正在读取设备孪生详情…</div>
            </div>
          ) : detailError ? (
            <div style={{ padding: 20 }}>
              <div style={{ color: '#cf1322', fontWeight: 600 }}>{detailError}</div>
              <Button style={{ marginTop: 10 }} onClick={() => selectedCode && openDevice(selectedCode)}>重试</Button>
            </div>
          ) : detail ? (
            <>
              <div className="twin-detail-header">
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ fontSize: 18, fontWeight: 700, color: '#132b4b' }}>
                    {detail.device.name} <span style={{ fontSize: 12, color: '#7b90ab', fontFamily: 'monospace' }}>{detail.device.code}</span>
                  </div>
                  <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 3 }}>
                    {detail.device.zoneName} · {detail.device.buildingName || '厂区直连'} · {detail.device.source === 'platform' ? '平台真实设备台账' : '模拟物联感知点'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  {statusTag(detail.device.status)}
                  <Tag color={detail.device.source === 'platform' ? 'blue' : 'cyan'}>{detail.device.source === 'platform' ? '平台台账' : '物联感知'}</Tag>
                  <Tag color={detail.device.criticality === 'A' ? 'red' : detail.device.criticality === 'B' ? 'orange' : 'default'}>关键度 {detail.device.criticality}</Tag>
                </div>
              </div>
              <div className="wb-flex" style={{ gap: 10, alignItems: 'center', marginTop: 10 }}>
                <div className="twin-health-bar">
                  <div className="wb-subtle">设备健康度 {detail.device.health}%</div>
                  <Progress percent={detail.device.health} showInfo={false} strokeColor={detail.device.health >= 85 ? '#3CAD87' : detail.device.health >= 65 ? '#F3AD48' : '#E45757'} size="small" />
                </div>
                <div style={{ flex: 1, display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  {detail.device.source === 'platform' && detail.device.diagnoseUrl ? (
                    <Button
                      type="primary"
                      data-testid="twin-diagnose-btn"
                      icon={<ThunderboltOutlined />}
                      onClick={() => {
                        const url = detail.device.diagnoseUrl
                        closeDrawer()
                        navigate(url)
                      }}
                    >
                      发起 AI 设备诊断
                    </Button>
                  ) : (
                    <Button
                      type="primary"
                      data-testid="twin-iot-conn-btn"
                      onClick={() => {
                        closeDrawer()
                        navigate('/connections')
                      }}
                    >
                      查看连接与模型
                    </Button>
                  )}
                  <Button
                    data-testid="twin-focus-zone-btn"
                    onClick={() => {
                      setSelectedZoneId(detail.device.zoneId)
                      closeDrawer()
                      message.success(`已定位到「${detail.device.zoneName}」`)
                    }}
                  >
                    定位所属分区
                  </Button>
                </div>
              </div>
              <div className="wb-muted" style={{ fontSize: 12.8, marginTop: 10, lineHeight: 1.75 }}>
                {detail.device.description}
              </div>

              <div className="twin-section-title">
                <span>关键指标（点击切换趋势）</span>
                <span style={{ fontSize: 11, color: '#7b90ab', fontWeight: 400 }}>快照 {detail.snapshotAt}</span>
              </div>
              <div className="twin-metric-grid">
                {detail.device.metrics.map((m: any) => {
                  const trendMatch = (detail.trends || []).find((t: any) => t.sensorId === m.sensorId || t.sensorId === m.key || t.tag === m.tag)
                  const sensorKey = trendMatch?.sensorId || m.sensorId
                  const isActive = selectedTrendSensor === sensorKey || selectedTrendSensor === m.key
                  return (
                    <div
                      key={m.key}
                      className={`twin-metric-card ${isActive ? 'active' : ''}`}
                      data-testid={`twin-metric-${m.key}`}
                      onClick={() => selectMetric(sensorKey)}
                    >
                      <div className="m-label">{m.label}</div>
                      <div className="m-value">
                        {fmtNum(m.value, 3)}<small>{m.unit}</small>
                      </div>
                      <div style={{ marginTop: 3 }}>{statusTag(m.status)}</div>
                    </div>
                  )
                })}
              </div>

              <div className="twin-section-title">
                <span>实时趋势 · {trendData?.selected?.name || detail.trends?.[0]?.name || '测点'}</span>
                <span style={{ fontSize: 11, color: '#7b90ab', fontWeight: 400 }}>
                  {trendData?.selected?.latest !== undefined ? `最新 ${fmtNum(trendData.selected.latest, 3)} ${trendData.selected.unit || ''}` : ''}
                </span>
              </div>
              <div data-testid="twin-trend-box" style={{ border: '1px solid #e4ecf7', borderRadius: 10, background: '#fff', padding: 4, minHeight: 220 }}>
                {trendLoading ? (
                  <div style={{ height: 212, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Spin /></div>
                ) : trendData?.points?.length ? (
                  <EChart option={trendOption} height={212} />
                ) : (
                  <div style={{ height: 212, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#7b90ab' }}>暂无趋势数据</div>
                )}
              </div>

              <div className="twin-section-title">
                <span>设备信息</span>
              </div>
              <div className="twin-kv-list">
                <div className="twin-kv-row"><span className="k">设备编码</span><span className="v">{detail.device.code}</span></div>
                <div className="twin-kv-row"><span className="k">设备类型</span><span className="v">{detail.device.type}</span></div>
                <div className="twin-kv-row"><span className="k">所属分区 / 建筑</span><span className="v">{detail.device.zoneName} / {detail.device.buildingName || '-'}</span></div>
                <div className="twin-kv-row"><span className="k">所属产线</span><span className="v">{detail.device.line || '-'}</span></div>
                <div className="twin-kv-row"><span className="k">接入测点</span><span className="v">{detail.device.sensorCount ? `${detail.device.sensorCount} 个平台测点` : `${(detail.trends || []).length} 个模拟感知指标`}</span></div>
                <div className="twin-kv-row"><span className="k">空间坐标</span><span className="v">X {detail.device.x} · Y {detail.device.y}（厂区平面坐标系，单位 m）</span></div>
                {detail.device.meta?.design_capacity ? <div className="twin-kv-row"><span className="k">设计能力</span><span className="v">{detail.device.meta.design_capacity}</span></div> : null}
              </div>

              <div className="twin-section-title">
                <span>关联实时报警</span>
                <span style={{ fontSize: 11, color: '#7b90ab', fontWeight: 400 }}>{detail.alarms?.length || 0} 条</span>
              </div>
              <div className="twin-small-list" data-testid="twin-drawer-alarms">
                {detail.alarms?.length ? (
                  detail.alarms.map((a: any) => (
                    <div key={a.id} className="twin-small-row">
                      <span className={`twin-tag ${LEVEL_CLASS[a.level] || 'mid'}`}>{a.level}级</span>{' '}
                      <strong>{a.code}</strong> · {a.message}
                      <div className="wb-subtle" style={{ marginTop: 3 }}>{a.status} · {String(a.occurredAt || '').replace('T', ' ').slice(0, 16)}</div>
                    </div>
                  ))
                ) : (
                  <div className="twin-small-row" style={{ color: '#7b90ab' }}>该设备当前无关联报警记录。</div>
                )}
              </div>

              {detail.hazards?.length ? (
                <>
                  <div className="twin-section-title"><span>同分区安全隐患</span><span style={{ fontSize: 11, color: '#7b90ab', fontWeight: 400 }}>{detail.hazards.length} 项</span></div>
                  <div className="twin-small-list">
                    {detail.hazards.map((h: any) => (
                      <div key={h.id} className="twin-small-row">
                        <span className={`twin-tag ${LEVEL_CLASS[h.level] || 'mid'}`}>{h.level}级</span> {h.id} · {h.title}
                        <div className="wb-subtle" style={{ marginTop: 3 }}>{h.area} · {h.status} · 责任人 {h.owner}</div>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}

              {detail.workOrders?.length ? (
                <>
                  <div className="twin-section-title"><span>最近维修工单</span></div>
                  <div className="twin-small-list">
                    {detail.workOrders.map((w: any) => (
                      <div key={w.code} className="twin-small-row">
                        <strong>{w.code}</strong> · {w.title} <span className="twin-tag muted">{w.status}</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}
            </>
          ) : null}
        </div>
      </Drawer>

      <Modal
        open={!!hazardModal}
        onCancel={() => setHazardModal(null)}
        title={hazardModal ? `安全隐患 ${hazardModal.id} · ${hazardModal.area}` : ''}
        footer={[
          <Button key="close" onClick={() => setHazardModal(null)}>关闭</Button>,
          <Button
            key="locate"
            type="primary"
            data-testid="twin-hazard-locate"
            onClick={() => {
              if (hazardModal) {
                setSelectedZoneId(hazardModal.zoneId)
                message.success(`已定位到「${zones.find((z: any) => z.id === hazardModal.zoneId)?.name || '所属分区'}」`)
              }
              setHazardModal(null)
            }}
          >
            定位到所属分区
          </Button>
        ]}
      >
        {hazardModal ? (
          <div className="wb-stack" style={{ gap: 8 }}>
            <div><span className={`twin-tag ${LEVEL_CLASS[hazardModal.level] || 'mid'}`}>{hazardModal.level}级</span> <span className="twin-tag muted">{hazardModal.status}</span></div>
            <div style={{ fontWeight: 600, fontSize: 15 }}>{hazardModal.title}</div>
            <div className="wb-muted">责任人：{hazardModal.owner} · 整改期限：{hazardModal.deadline} · 来源：{hazardModal.source}</div>
            <div style={{ color: '#30506f', fontSize: 13 }}>整改建议：{hazardModal.suggestion}</div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
