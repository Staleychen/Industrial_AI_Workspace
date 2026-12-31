import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Button, Segmented, Select, Table, Tag } from 'antd'
import { message } from '../../utils/feedback'
import { PlayCircleOutlined, WarningOutlined } from '@ant-design/icons'
import { api } from '../../api/client'
import { Loading, StatCard, StatusTag, formatDateTime, timeAgo } from '../../components/common'
import EChart from '../../components/Charts'
import ArtifactList from '../../components/ArtifactList'
import TaskCard from '../../components/TaskCard'

export default function EquipmentApp({ ws, loading = false, reload = () => undefined }: any = {}) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [equipmentCode, setEquipmentCode] = useState(() => searchParams.get('equipment') || 'M-101')
  const [seriesData, setSeriesData] = useState<any>(null)
  const [seriesLoading, setSeriesLoading] = useState(false)
  const [sensorId, setSensorId] = useState('')
  const [running, setRunning] = useState(false)

  useEffect(() => {
    let alive = true
    setSeriesData(null)
    setSensorId('')
    setSeriesLoading(true)
    api
      .get(`/equipment/${equipmentCode}/series`)
      .then((res) => {
        if (!alive) return
        setSeriesData(res)
        setSensorId(res.sensors?.[0]?.id || '')
      })
      .catch((e) => {
        if (alive) {
          setSeriesData(null)
          message.error(e.message || '加载时序失败')
        }
      })
      .finally(() => {
        if (alive) setSeriesLoading(false)
      })
    return () => {
      alive = false
    }
  }, [equipmentCode])

  const equipmentList = ws?.equipment || []
  const currentEquipment = equipmentList.find((e: any) => e.code === equipmentCode)
  useEffect(() => {
    const fromQuery = searchParams.get('equipment')
    if (fromQuery) setEquipmentCode(fromQuery)
  }, [searchParams])
  useEffect(() => {
    if (!equipmentList.length) return
    if (!equipmentList.some((e: any) => e.code === equipmentCode)) {
      setEquipmentCode(equipmentList.find((e: any) => e.code === 'M-101')?.code || equipmentList[0].code)
    }
  }, [equipmentList, equipmentCode])
  const sensors = seriesData?.sensors || []
  const activeSensor = sensors.find((s: any) => s.id === sensorId) || sensors[0]

  const analyze = async () => {
    setRunning(true)
    try {
      const res = await api.post('/apps/equipment/analyze', { equipmentCode })
      message.success('诊断完成，已生成诊断报告与工单草案审批单')
      reload()
      if (res.task?.id) navigate(`/tasks/${res.task.id}`)
    } catch (e: any) {
      message.error(e.message || '执行失败')
    } finally {
      setRunning(false)
    }
  }

  const chartOption = useMemo(() => {
    if (!activeSensor) return {}
    const times = activeSensor.series.map((p: any) => new Date(p.ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }))
    const values = activeSensor.series.map((p: any) => p.value)
    const markLines: any[] = []
    if (activeSensor.warnHigh !== null && activeSensor.warnHigh !== undefined) {
      markLines.push({ yAxis: activeSensor.warnHigh, name: '预警阈值', lineStyle: { color: '#F3AD48', type: 'dashed' }, label: { formatter: '预警 {c}', position: 'insideEndTop', fontSize: 11 } })
    }
    if (activeSensor.alarmHigh !== null && activeSensor.alarmHigh !== undefined) {
      markLines.push({ yAxis: activeSensor.alarmHigh, name: '报警阈值', lineStyle: { color: '#E45757', type: 'dashed' }, label: { formatter: '报警 {c}', position: 'insideEndTop', fontSize: 11 } })
    }
    if (activeSensor.warnLow !== null && activeSensor.warnLow !== undefined) {
      markLines.push({ yAxis: activeSensor.warnLow, name: '下限预警', lineStyle: { color: '#F3AD48', type: 'dotted' }, label: { formatter: '下限 {c}', position: 'insideEndBottom', fontSize: 11 } })
    }
    return {
      grid: { left: 48, right: 24, top: 36, bottom: 36, containLabel: true },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: times, axisLabel: { fontSize: 11 } },
      yAxis: { type: 'value', name: activeSensor.unit, scale: true, axisLabel: { fontSize: 11 } },
      series: [
        {
          name: activeSensor.name,
          type: 'line',
          smooth: true,
          showSymbol: false,
          data: values,
          lineStyle: { width: 2, color: activeSensor.evaluation?.status === 'alarm' ? '#E45757' : activeSensor.evaluation?.status === 'warning' ? '#F3AD48' : '#2A80E9' },
          areaStyle: { opacity: 0.08 },
          markLine: markLines.length ? { symbol: 'none', data: markLines } : undefined
        }
      ]
    }
  }, [activeSensor])

  if (loading && !ws) return <Loading />

  const alarms = ws?.alarms || []
  const openAlarms = alarms.filter((a: any) => a.status !== '已关闭')

  return (
    <div className="wb-stack" style={{ gap: 16 }}>
      <div className="wb-card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong>选择设备：</strong>
        <Select
          style={{ width: 280 }}
          value={equipmentCode}
          onChange={setEquipmentCode}
          options={equipmentList.map((e: any) => ({ value: e.code, label: `${e.code} ${e.name}（${e.line}）` }))}
        />
        <Button type="primary" icon={<PlayCircleOutlined />} loading={running} onClick={analyze}>
          AI 诊断并生成工单草案（进入审批）
        </Button>
        <span className="wb-subtle">只读设备数据；工单草案经设备主管审批后才会写回 CMMS，返回回执。</span>
      </div>

      <div className="wb-grid wb-grid-4">
        <StatCard title="当前设备" value={currentEquipment?.code || equipmentCode} hint={`${currentEquipment?.name || ''} · ${currentEquipment?.line || ''}`} icon={<WarningOutlined />} />
        <StatCard title="未关闭报警" value={openAlarms.length} suffix={`/ ${alarms.length}`} color="#E45757" hint="高/中/低分级" />
        <StatCard title="测点数量" value={sensors.length} suffix="个" hint="振动 / 温度 / 油液 / 电流" color="#3CAD87" />
        <StatCard title="历史工单" value={(ws?.workOrders || []).length} suffix="条" hint="含审批通过后写入的工单" color="#7C5CFC" />
      </div>

      {currentEquipment ? (
        <div className="wb-card">
          <div className="wb-card-title">
            <span>
              {currentEquipment.code} {currentEquipment.name}
            </span>
            <div className="wb-flex">
              <Tag color={currentEquipment.criticality === 'A' ? 'red' : 'default'}>关键度 {currentEquipment.criticality}</Tag>
              <StatusTag status={currentEquipment.status} />
            </div>
          </div>
          <div className="wb-grid wb-grid-4" style={{ gap: 10 }}>
            <div>
              <div className="wb-subtle">类型</div>
              <div>{currentEquipment.type}</div>
            </div>
            <div>
              <div className="wb-subtle">产线</div>
              <div>{currentEquipment.line}</div>
            </div>
            <div>
              <div className="wb-subtle">设备标签</div>
              <div>{(currentEquipment.tags || []).join(' / ')}</div>
            </div>
            <div>
              <div className="wb-subtle">设备元数据</div>
              <div>{JSON.stringify(currentEquipment.meta || {})}</div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>测点时序（近 24 小时 · 30 min 采样）</span>
            <span className="wb-subtle">阈值/趋势由程序判定</span>
          </div>
          {seriesLoading ? (
            <Loading text="加载时序…" />
          ) : sensors.length ? (
            <>
              <Segmented
                value={sensorId}
                onChange={(v) => setSensorId(String(v))}
                options={sensors.map((s: any) => ({ value: s.id, label: `${s.name}（${s.evaluation?.status === 'alarm' ? '报警' : s.evaluation?.status === 'warning' ? '预警' : '正常'}）` }))}
                style={{ marginBottom: 10 }}
              />
              {activeSensor ? (
                <>
                  <EChart option={chartOption} height={260} />
                  <div className="wb-flex" style={{ flexWrap: 'wrap', marginTop: 8 }}>
                    <Tag>位号 {activeSensor.tag}</Tag>
                    <Tag>最新 {activeSensor.evaluation?.lastValue} {activeSensor.unit}</Tag>
                    <Tag>均值 {activeSensor.evaluation?.stats?.mean}</Tag>
                    <Tag>峰值 {activeSensor.evaluation?.stats?.max}</Tag>
                    <Tag color={activeSensor.evaluation?.trend?.rising ? 'red' : 'default'}>趋势斜率 {activeSensor.evaluation?.trend?.slopePerStep}/点</Tag>
                    <Tag color={activeSensor.evaluation?.status === 'alarm' ? 'red' : activeSensor.evaluation?.status === 'warning' ? 'orange' : 'green'}>
                      {activeSensor.evaluation?.status === 'alarm' ? '报警' : activeSensor.evaluation?.status === 'warning' ? '预警' : '正常'}
                    </Tag>
                    <span className="wb-subtle">Z 分数 {activeSensor.evaluation?.zscore}</span>
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <div className="wb-muted">该设备暂无测点数据</div>
          )}
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <span>报警记录</span>
            <span className="wb-subtle">未关闭 {openAlarms.length} 条</span>
          </div>
          <Table
            size="small"
            pagination={false}
            scroll={{ y: 320 }}
            rowKey="id"
            dataSource={alarms}
            columns={[
              { title: '级别', dataIndex: 'level', width: 56, render: (v: string) => <Tag color={v === '高' ? 'red' : v === '中' ? 'orange' : 'default'} style={{ marginInlineEnd: 0 }}>{v}</Tag> },
              { title: '报警', render: (_: any, r: any) => <div><strong>{r.code}</strong><div className="wb-muted" style={{ fontSize: 12 }}>{r.message}</div></div> },
              { title: '状态', dataIndex: 'status', width: 72 },
              { title: '时间', dataIndex: 'occurred_at', width: 86, render: (v: string) => <span className="wb-subtle">{timeAgo(v)}</span> }
            ]}
          />
        </div>
      </div>

      <div className="wb-grid wb-grid-2" style={{ gap: 16 }}>
        <div className="wb-card">
          <div className="wb-card-title">工单记录（CMMS）</div>
          <Table
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={ws?.workOrders || []}
            columns={[
              { title: '工单号', dataIndex: 'code', width: 120 },
              { title: '设备', dataIndex: 'equipmentCode', width: 70 },
              { title: '标题', dataIndex: 'title' },
              { title: '优先级', dataIndex: 'priority', width: 64 },
              { title: '状态', dataIndex: 'status', width: 80, render: (v: string) => <StatusTag status={v === '已完成' ? '已完成' : v === '进行中' ? '执行中' : '待执行'} /> },
              { title: '负责人', dataIndex: 'assignee', width: 76 }
            ]}
          />
        </div>
        <div className="wb-card">
          <div className="wb-card-title">
            <span>最近诊断交付物</span>
            <span className="wb-subtle">可在交付中心统一管理</span>
          </div>
          <ArtifactList artifacts={ws?.artifacts || []} emptyText="暂无诊断报告，点击上方按钮生成" />
        </div>
      </div>

      {ws?.recentTasks?.length ? (
        <div className="wb-card">
          <div className="wb-card-title">最近任务</div>
          <div className="wb-grid wb-grid-2">
            {ws.recentTasks.map((t: any) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </div>
        </div>
      ) : null}

      <Alert
        type="warning"
        showIcon
        message={
          <span style={{ fontSize: 12.5 }}>
            护栏：只读设备与时序数据，不直接写 PLC / 安全联锁；检修前必须执行停机、断电、挂牌上锁（LOTO）；高风险动作强制人工复核。
          </span>
        }
      />
    </div>
  )
}
