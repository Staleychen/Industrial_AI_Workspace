// 数字孪生厂区：以平台设备台账、测点、报警、隐患、KPI、能耗为基础，叠加模拟厂区空间与物联感知点
import { rows, one, parseJson } from '../db.js'
import { genSeries, evaluateSensorSeries, round } from '../domain/timeseries.js'

const SNAPSHOT_END = Date.parse('2026-12-29T09:00:00.000Z')
const SNAPSHOT_TEXT = '2026-12-29 09:00'

const CAMPUS = {
  id: 'site-1',
  name: '数智江海·苏州一号工厂数字孪生厂区',
  shortName: '苏州一号工厂',
  company: '华东智造集团',
  address: '江苏省苏州市工业园区江海智造大道 1 号',
  areaMu: 420,
  buildYear: 2018,
  coordinateUnit: 'm',
  mapSize: { width: 100, depth: 64 },
  description: '以 420 亩厂区为对象构建 3D 数字孪生：映射 6 大功能分区、22 栋精细建模建筑、道路/管廊、6 台平台真实设备与 17 个物联感知点，联动平台设备台账、实时测点、报警、隐患、能耗与 KPI 数据（演示环境为确定性模拟数据）。'
}

export const TWIN_ZONES = [
  { id: 'z-raw', name: '原料与喷煤区', code: 'A', color: '#2A80E9', x: 2, y: 2, w: 28, d: 22, description: '原料大棚、配煤室、喷煤制备车间与风机组，服务高炉喷煤与烧结配料。', lines: ['一号喷煤线'] },
  { id: 'z-iron', name: '烧结与炼铁区', code: 'B', color: '#F3AD48', x: 34, y: 2, w: 36, d: 26, description: '烧结车间、回转窑、三号高炉本体与热风炉组，是厂区核心冶炼单元。', lines: ['烧结线', '炼铁线'] },
  { id: 'z-machining', name: '机加与轧钢区', code: 'C', color: '#7C5CFC', x: 74, y: 2, w: 24, d: 22, description: '机加一车间、热处理与备件加工区，承担备件修复和机加件生产。', lines: ['机加一线'] },
  { id: 'z-utility', name: '公辅动力区', code: 'D', color: '#13A8A8', x: 2, y: 30, w: 26, d: 30, description: '空压站、煤气柜区、循环水泵房、除尘环保站与 1# 变电站等公辅动力设施。', lines: ['公辅'] },
  { id: 'z-warehouse', name: '仓储物流区', code: 'E', color: '#3CAD87', x: 32, y: 32, w: 30, d: 28, description: '原料库、成品库、危化品库、地磅与 AGV 接驳区，连接采购、生产与发运。', lines: ['仓储物流'] },
  { id: 'z-office', name: '中控与研发区', code: 'F', color: '#5B8FF9', x: 66, y: 30, w: 32, d: 30, description: '中控楼、研发中心、能源管理中心、气象站与厂区门岗。', lines: ['运营管理'] }
]

export const TWIN_BUILDINGS = [
  { id: 'bd-raw-yard', name: '原料大棚', zoneId: 'z-raw', kind: 'warehouse', x: 5, y: 4, w: 12, d: 7, h: 3.2, color: '#3E6D9C' },
  { id: 'bd-blend', name: '配煤室', zoneId: 'z-raw', kind: 'workshop', x: 19, y: 4, w: 8, d: 6, h: 2.8, color: '#2F5C87' },
  { id: 'bd-pulverize', name: '喷煤制备车间', zoneId: 'z-raw', kind: 'workshop', x: 6, y: 13, w: 17, d: 7, h: 3.8, color: '#2A80E9' },
  { id: 'bd-sinter', name: '烧结车间', zoneId: 'z-iron', kind: 'workshop', x: 37, y: 4, w: 14, d: 9, h: 4.2, color: '#B77B2E' },
  { id: 'bd-kiln', name: '回转窑厂房', zoneId: 'z-iron', kind: 'workshop', x: 53, y: 4, w: 12, d: 7, h: 3.2, color: '#C68A38' },
  { id: 'bd-blast', name: '三号高炉', zoneId: 'z-iron', kind: 'furnace', x: 55, y: 14, w: 9, d: 9, h: 6.4, color: '#E07A2F' },
  { id: 'bd-stove', name: '热风炉组', zoneId: 'z-iron', kind: 'utility', x: 37, y: 17, w: 10, d: 6, h: 3.6, color: '#8C6D4F' },
  { id: 'bd-machine', name: '机加一车间', zoneId: 'z-machining', kind: 'workshop', x: 77, y: 5, w: 17, d: 9, h: 3.6, color: '#5A4BB5' },
  { id: 'bd-spare', name: '备件库', zoneId: 'z-machining', kind: 'warehouse', x: 77, y: 17, w: 10, d: 5, h: 2.2, color: '#4D46A0' },
  { id: 'bd-air', name: '空压站', zoneId: 'z-utility', kind: 'utility', x: 5, y: 34, w: 10, d: 8, h: 2.8, color: '#127C7C' },
  { id: 'bd-gas', name: '煤气柜区', zoneId: 'z-utility', kind: 'tank', x: 18, y: 34, w: 8, d: 9, h: 3.6, color: '#0F8B8B' },
  { id: 'bd-water', name: '循环水泵房', zoneId: 'z-utility', kind: 'utility', x: 5, y: 46, w: 9, d: 6, h: 2.4, color: '#128A8A' },
  { id: 'bd-dust', name: '除尘环保站', zoneId: 'z-utility', kind: 'utility', x: 17, y: 47, w: 9, d: 7, h: 2.8, color: '#2F8F70' },
  { id: 'bd-power', name: '1# 变电站', zoneId: 'z-utility', kind: 'power', x: 6, y: 55, w: 9, d: 4.5, h: 2.3, color: '#7A5D1E' },
  { id: 'bd-raw-store', name: '原料库', zoneId: 'z-warehouse', kind: 'warehouse', x: 35, y: 35, w: 12, d: 9, h: 3.2, color: '#2C7D62' },
  { id: 'bd-fg-store', name: '成品库', zoneId: 'z-warehouse', kind: 'warehouse', x: 49, y: 35, w: 11, d: 10, h: 3.4, color: '#2F8F70' },
  { id: 'bd-haz-store', name: '危化品库', zoneId: 'z-warehouse', kind: 'warehouse', x: 35, y: 47, w: 9, d: 6, h: 2.3, color: '#B7751E' },
  { id: 'bd-weigh', name: '物流地磅', zoneId: 'z-warehouse', kind: 'gate', x: 49, y: 49, w: 8, d: 3, h: 0.8, color: '#4B7C6B' },
  { id: 'bd-control', name: '中控楼', zoneId: 'z-office', kind: 'office', x: 69, y: 34, w: 12, d: 8, h: 4.8, color: '#3C66A8' },
  { id: 'bd-rd', name: '研发中心', zoneId: 'z-office', kind: 'office', x: 84, y: 34, w: 11, d: 8, h: 4.2, color: '#435F9D' },
  { id: 'bd-energy', name: '能源管理中心', zoneId: 'z-office', kind: 'office', x: 69, y: 46, w: 10, d: 6, h: 3.2, color: '#2F7E92' },
  { id: 'bd-gate', name: '主门岗', zoneId: 'z-office', kind: 'gate', x: 82, y: 55, w: 7, d: 3, h: 1.5, color: '#3C66A8' }
]

const ROADS = [
  { id: 'road-main-h', name: '中央大道', points: [[0, 27], [100, 27]], width: 2.2 },
  { id: 'road-main-v', name: '经一路', points: [[31, 0], [31, 64]], width: 2 },
  { id: 'road-east-v', name: '经二路', points: [[66, 0], [66, 64]], width: 1.8 },
  { id: 'road-south', name: '滨河路', points: [[0, 62], [100, 62]], width: 2.4 },
  { id: 'road-ring', name: '环形物流通道', points: [[34, 30], [63, 30], [63, 60], [34, 60], [34, 30]], width: 1.4 }
]

const PIPELINES = [
  { id: 'pipe-gas', name: '高炉煤气管廊', color: '#F3AD48', points: [[22, 40], [31, 40], [31, 24], [58, 24]] },
  { id: 'pipe-steam', name: '蒸汽管廊', color: '#E45757', points: [[10, 38], [31, 38], [31, 27], [62, 27], [62, 18]] },
  { id: 'pipe-air', name: '压缩空气管廊', color: '#13A8A8', points: [[10, 40], [28, 40], [28, 18], [42, 18]] },
  { id: 'pipe-water', name: '循环水管廊', color: '#2A80E9', points: [[10, 49], [31, 49], [31, 44], [55, 44]] }
]

const GATES = [
  { id: 'gate-main', name: '主入口（人行/访客）', x: 16, y: 62, direction: 'south' },
  { id: 'gate-logistics', name: '物流门（货运/地磅）', x: 88, y: 62, direction: 'south' }
]

// 真实设备在孪生厂区中的空间映射与辅助展示指标（没有传感器台账的设备使用确定性模拟指标）
const EQUIPMENT_PLACEMENT = {
  'M-101': { zoneId: 'z-raw', buildingId: 'bd-pulverize', x: 12.5, y: 17, extraMetrics: [] },
  'F-101': { zoneId: 'z-raw', buildingId: 'bd-pulverize', x: 20, y: 17, extraMetrics: [] },
  'K-201': { zoneId: 'z-iron', buildingId: 'bd-kiln', x: 56, y: 8, extraMetrics: [] },
  'H-301': {
    zoneId: 'z-iron', buildingId: 'bd-blast', x: 59.5, y: 19,
    extraMetrics: [
      { key: 'hot_metal_temp', label: '铁水温度', base: 1482, unit: '℃', amplitude: 6, noise: 2.5, warnHigh: 1520, alarmHigh: 1545, status: '正常' },
      { key: 'top_pressure', label: '炉顶压力', base: 0.21, unit: 'MPa', amplitude: 0.012, noise: 0.004, warnHigh: 0.24, alarmHigh: 0.26, status: '正常' },
      { key: 'util_coef', label: '利用系数', base: 2.26, unit: 't/(m³·d)', amplitude: 0.05, noise: 0.02, warnHigh: 2.6, alarmHigh: 2.8, status: '正常' }
    ]
  },
  'V-201': { zoneId: 'z-iron', buildingId: 'bd-stove', x: 42, y: 20, extraMetrics: [{ key: 'stove_temp', label: '热风温度', base: 1186, unit: '℃', amplitude: 5, noise: 2, warnHigh: 1240, alarmHigh: 1270, status: '正常' }] },
  'C-201': { zoneId: 'z-utility', buildingId: 'bd-air', x: 10, y: 38, extraMetrics: [] }
}

// 模拟物联感知点/智能终端（厂区数字孪生演示数据；与平台告警/隐患和业务场景对应）
const IOT_DEVICES = [
  {
    id: 'iot-env-01', code: 'ENV-01', name: '厂界 VOCs 监测站', type: '环境监测', zoneId: 'z-office', buildingId: 'bd-energy', x: 94, y: 59, status: '运行', criticality: 'B',
    description: '实时监测厂界非甲烷总烃、VOCs 与气象参数，数据接入环保监管平台。',
    metrics: [
      { key: 'voc', label: '非甲烷总烃', value: 0.62, unit: 'mg/m³', status: '正常', base: 0.62, amplitude: 0.08, noise: 0.03, warnHigh: 2.0, alarmHigh: 4.0 },
      { key: 'pm25', label: 'PM2.5', value: 31, unit: 'μg/m³', status: '正常', base: 31, amplitude: 3, noise: 1.2, warnHigh: 75, alarmHigh: 115 }
    ]
  },
  {
    id: 'iot-env-02', code: 'ENV-02', name: '厂界噪声/颗粒物监测点', type: '环境监测', zoneId: 'z-office', buildingId: 'bd-gate', x: 86, y: 57, status: '运行', criticality: 'C',
    description: '厂界南侧环境噪声与颗粒物在线监测。',
    metrics: [
      { key: 'noise', label: '厂界噪声', value: 56.2, unit: 'dB(A)', status: '正常', base: 56.2, amplitude: 1.4, noise: 0.6, warnHigh: 65, alarmHigh: 70 },
      { key: 'tsp', label: 'TSP', value: 0.18, unit: 'mg/m³', status: '正常', base: 0.18, amplitude: 0.02, noise: 0.01, warnHigh: 0.5, alarmHigh: 1.0 }
    ]
  },
  {
    id: 'iot-water-01', code: 'WTR-01', name: '污水站在线监测', type: '环保监测', zoneId: 'z-utility', buildingId: 'bd-water', x: 8, y: 49, status: '运行', criticality: 'B',
    description: '监测 COD、氨氮、pH 与排水流量，超标自动联动截断并通知环保员。',
    metrics: [
      { key: 'cod', label: 'COD', value: 38, unit: 'mg/L', status: '正常', base: 38, amplitude: 3, noise: 1.5, warnHigh: 50, alarmHigh: 60 },
      { key: 'nh3n', label: '氨氮', value: 3.6, unit: 'mg/L', status: '正常', base: 3.6, amplitude: 0.3, noise: 0.15, warnHigh: 5, alarmHigh: 8 },
      { key: 'ph', label: 'pH', value: 7.32, unit: '', status: '正常', base: 7.32, amplitude: 0.08, noise: 0.04, warnHigh: 9, alarmHigh: 9.5 }
    ]
  },
  { id: 'iot-met-01', code: 'MET-01', name: '厂区微气象站', type: '环境监测', zoneId: 'z-office', buildingId: 'bd-control', x: 73, y: 55, status: '运行', criticality: 'C', description: '风速、风向、温湿度与降雨量监测，为煤气扩散与高空作业提供气象依据。', metrics: [{ key: 'temp', label: '环境温度', value: 12.6, unit: '℃', status: '正常', base: 12.6, amplitude: 0.4, noise: 0.2 }, { key: 'wind', label: '风速', value: 2.4, unit: 'm/s', status: '正常', base: 2.4, amplitude: 0.3, noise: 0.15, warnHigh: 10, alarmHigh: 13.8 }, { key: 'humid', label: '相对湿度', value: 58, unit: '%RH', status: '正常', base: 58, amplitude: 2, noise: 1 }] },
  {
    id: 'iot-ele-01', code: 'ELE-01', name: '1# 变电站智能电表', type: '能源计量', zoneId: 'z-utility', buildingId: 'bd-power', x: 10.5, y: 57, status: '运行', criticality: 'A',
    description: '全厂总进线电能量采集与需量监测，支撑峰谷用电优化与能耗基线对比。',
    metrics: [
      { key: 'power', label: '实时有功功率', value: 1362, unit: 'kW', status: '正常', base: 1362, amplitude: 20, noise: 8, warnHigh: 1650, alarmHigh: 1800 },
      { key: 'pf', label: '功率因数', value: 0.94, unit: '', status: '正常', base: 0.94, amplitude: 0.01, noise: 0.004, warnLow: 0.9, alarmLow: 0.85 }
    ]
  },
  {
    id: 'iot-gas-01', code: 'GAS-01', name: '高炉煤气柜监测站', type: '安全监测', zoneId: 'z-utility', buildingId: 'bd-gas', x: 22, y: 41, status: '预警', criticality: 'A',
    description: '煤气柜柜位、压力、CO 浓度监测；CO 报警仪 #3 故障待更换，现场已挂牌并使用便携式检测仪加密巡检。',
    metrics: [
      { key: 'level', label: '柜位', value: 72, unit: '%', status: '正常', base: 72, amplitude: 1.5, noise: 0.6, warnHigh: 88, alarmHigh: 92 },
      { key: 'co', label: 'CO 浓度', value: 18, unit: 'ppm', status: '正常', base: 18, amplitude: 2, noise: 0.8, warnHigh: 24, alarmHigh: 50 },
      { key: 'pressure', label: '柜内压力', value: 6.8, unit: 'kPa', status: '正常', base: 6.8, amplitude: 0.2, noise: 0.08, warnHigh: 8, alarmHigh: 10 }
    ]
  },
  { id: 'iot-air-01', code: 'AIR-01', name: '空压站流量计', type: '能源计量', zoneId: 'z-utility', buildingId: 'bd-air', x: 13.5, y: 36.5, status: '运行', criticality: 'B', description: '压缩空气总流量与压力监测，识别管网泄漏。', metrics: [{ key: 'flow', label: '瞬时流量', value: 82.4, unit: 'Nm³/min', status: '正常', base: 82.4, amplitude: 2, noise: 1, warnHigh: 105, alarmHigh: 115 }, { key: 'press', label: '管网压力', value: 0.68, unit: 'MPa', status: '正常', base: 0.68, amplitude: 0.01, noise: 0.005, warnLow: 0.55, warnHigh: 0.8 }] },
  { id: 'iot-steam-01', code: 'STM-01', name: '蒸汽计量柜', type: '能源计量', zoneId: 'z-iron', buildingId: 'bd-sinter', x: 46, y: 25, status: '运行', criticality: 'B', description: '烧结余热锅炉外供蒸汽流量/温度/压力计量。', metrics: [{ key: 'flow', label: '蒸汽流量', value: 12.8, unit: 't/h', status: '正常', base: 12.8, amplitude: 0.4, noise: 0.2, warnHigh: 18, alarmHigh: 20 }, { key: 'temp', label: '蒸汽温度', value: 248, unit: '℃', status: '正常', base: 248, amplitude: 4, noise: 1.5, warnHigh: 300, alarmHigh: 320 }] },
  { id: 'iot-fire-01', code: 'FIRE-01', name: '消防泵房压力监测', type: '安全监测', zoneId: 'z-utility', buildingId: 'bd-water', x: 11.5, y: 49.5, status: '运行', criticality: 'A', description: '消防主管网压力与消防水池液位监测。', metrics: [{ key: 'pressure', label: '消防管网压力', value: 0.86, unit: 'MPa', status: '正常', base: 0.86, amplitude: 0.02, noise: 0.008, warnLow: 0.65, alarmLow: 0.55 }, { key: 'level', label: '消防水池液位', value: 87, unit: '%', status: '正常', base: 87, amplitude: 1, noise: 0.4, warnLow: 60, alarmLow: 50 }] },
  { id: 'iot-haz-01', code: 'HAZ-01', name: '危化品库温湿度监测', type: '安全监测', zoneId: 'z-warehouse', buildingId: 'bd-haz-store', x: 39.5, y: 50, status: '预警', criticality: 'A', description: '危化品库房温湿度与可燃气体浓度监测，湿度过高需开启除湿并核查包装密封。', metrics: [{ key: 'temp', label: '库内温度', value: 24.8, unit: '℃', status: '正常', base: 24.8, amplitude: 0.6, noise: 0.3, warnHigh: 32, alarmHigh: 35 }, { key: 'humid', label: '库内湿度', value: 68, unit: '%RH', status: '预警', base: 68, amplitude: 1.5, noise: 0.6, warnHigh: 65, alarmHigh: 75 }] },
  { id: 'iot-agv-01', code: 'AGV-01', name: '智能搬运 AGV-01', type: '智能物流', zoneId: 'z-warehouse', buildingId: 'bd-fg-store', x: 53, y: 48, status: '运行', criticality: 'C', description: '成品库至物流门接驳 AGV，电量低于 20% 自动回充。', metrics: [{ key: 'battery', label: '电量', value: 76, unit: '%', status: '正常', base: 76, amplitude: 3, noise: 1, warnLow: 25, alarmLow: 15 }, { key: 'speed', label: '当前速度', value: 0.9, unit: 'm/s', status: '正常', base: 0.9, amplitude: 0.1, noise: 0.05 }] },
  { id: 'iot-agv-02', code: 'AGV-02', name: '智能搬运 AGV-02', type: '智能物流', zoneId: 'z-warehouse', buildingId: 'bd-raw-store', x: 44, y: 44, status: '待机', criticality: 'C', description: '原料库至喷煤制备车间 AGV，当前在充电位待机。', metrics: [{ key: 'battery', label: '电量', value: 98, unit: '%', status: '正常', base: 98, amplitude: 1, noise: 0.3 }, { key: 'speed', label: '当前速度', value: 0, unit: 'm/s', status: '正常', base: 0, amplitude: 0, noise: 0 }] },
  { id: 'iot-weigh-01', code: 'WGT-01', name: '物流地磅', type: '智能物流', zoneId: 'z-warehouse', buildingId: 'bd-weigh', x: 53, y: 50, status: '运行', criticality: 'C', description: '进出厂车辆称重与车牌识别联动，数据回传 ERP 与 WMS。', metrics: [{ key: 'load', label: '当前载重', value: 32.6, unit: 't', status: '正常', base: 32.6, amplitude: 1, noise: 0.5, warnHigh: 80, alarmHigh: 100 }] },
  { id: 'iot-access-01', code: 'ACS-01', name: '东门门禁控制器', type: '安防门禁', zoneId: 'z-office', buildingId: 'bd-gate', x: 89, y: 57, status: '离线', criticality: 'B', description: '东门人行闸机控制器离线，已通知弱电运维；不影响主入口通行。', metrics: [{ key: 'online', label: '在线状态', value: 0, unit: '', status: '离线', base: 0, amplitude: 0, noise: 0 }, { key: 'temp', label: '控制器温度', value: 36, unit: '℃', status: '正常', base: 36, amplitude: 0.5, noise: 0.2, warnHigh: 60, alarmHigh: 70 }] },
  { id: 'iot-tower-01', code: 'CLG-01', name: '2# 冷却塔风机', type: '公辅设备', zoneId: 'z-utility', buildingId: 'bd-water', x: 16, y: 52, status: '检修', criticality: 'B', description: '2# 冷却塔风机按计划停机检修（更换皮带与轴承润滑），1# 塔与 3# 塔正常运行。', metrics: [{ key: 'vib', label: '振动', value: 0.6, unit: 'mm/s', status: '停机', base: 0.6, amplitude: 0, noise: 0 }, { key: 'current', label: '运行电流', value: 0, unit: 'A', status: '停机', base: 0, amplitude: 0, noise: 0 }] },
  { id: 'iot-wms-01', code: 'WMS-ENV-01', name: '成品库温湿度监测', type: '仓储环境', zoneId: 'z-warehouse', buildingId: 'bd-fg-store', x: 57, y: 40, status: '运行', criticality: 'C', description: '成品库环境温湿度监测，保障金属制品防潮防锈。', metrics: [{ key: 'temp', label: '库内温度', value: 18.4, unit: '℃', status: '正常', base: 18.4, amplitude: 0.4, noise: 0.2, warnHigh: 35, alarmHigh: 40 }, { key: 'humid', label: '库内湿度', value: 52, unit: '%RH', status: '正常', base: 52, amplitude: 1.2, noise: 0.5, warnHigh: 70, alarmHigh: 80 }] },
  { id: 'iot-robot-01', code: 'ROB-01', name: '机加上下料机器人', type: '智能装备', zoneId: 'z-machining', buildingId: 'bd-machine', x: 87, y: 10.5, status: '运行', criticality: 'B', description: '机加一车间自动上下料单元，与 MES 工单节拍联动。', metrics: [{ key: 'cycle', label: '节拍', value: 42, unit: 's/件', status: '正常', base: 42, amplitude: 1.2, noise: 0.5, warnHigh: 55, alarmHigh: 65 }, { key: 'alarms', label: '本班报警', value: 0, unit: '次', status: '正常', base: 0, amplitude: 0, noise: 0 }] }
]

const HAZARD_ZONE_MAP = [
  { match: /高炉|炉前/, zoneId: 'z-iron', x: 58, y: 22 },
  { match: /喷煤/, zoneId: 'z-raw', x: 15, y: 17 },
  { match: /空压|煤气/, zoneId: 'z-utility', x: 20, y: 41 },
  { match: /烧结/, zoneId: 'z-iron', x: 46, y: 22 },
  { match: /成品库/, zoneId: 'z-warehouse', x: 54, y: 40 }
]

function placementFor(zoneId) {
  return TWIN_ZONES.find((z) => z.id === zoneId) || TWIN_ZONES[0]
}

function buildSensorSeries(sensor) {
  const meta = parseJson(sensor.meta_json, {})
  const series = genSeries({
    seed: sensor.tag + sensor.id,
    points: 48,
    base: meta.base ?? (sensor.warn_high ? sensor.warn_high * 0.55 : 10),
    amplitude: meta.amplitude ?? 0.3,
    trendPerStep: meta.trendPerStep ?? 0,
    noise: meta.noise ?? 0.2,
    anomalyFrom: meta.anomalyFrom ?? null,
    anomalyDelta: meta.anomalyDelta ?? 0,
    endTs: SNAPSHOT_END
  })
  const evalRes = evaluateSensorSeries(series, sensor)
  return { series, evalRes, meta }
}

function buildVirtualSeries(metric, deviceCode) {
  const points = 48
  const raw = genSeries({
    seed: `${deviceCode}-${metric.key}`,
    points,
    base: metric.base ?? metric.value ?? 0,
    amplitude: metric.amplitude ?? Math.abs(metric.value || 1) * 0.03,
    noise: metric.noise ?? Math.max(0.01, Math.abs(metric.value || 1) * 0.01),
    endTs: SNAPSHOT_END
  })
  if (typeof metric.value === 'number' && raw.length) {
    const delta = metric.value - raw[raw.length - 1].value
    return raw.map((p) => ({ ts: p.ts, value: round(Math.max(0, p.value + delta), 3) }))
  }
  return raw
}

function statusOfMetric(evalRes) {
  if (evalRes.status === 'alarm') return '报警'
  if (evalRes.status === 'warning') return '预警'
  return '正常'
}

function deviceStatusFrom(equipmentStatus, alarms, metrics) {
  const openAlarms = alarms.filter((a) => a.status !== '已关闭')
  // 台账状态优先：停用/离线/检修不因历史或关联报警被抬升为预警
  if (equipmentStatus === '停用' || equipmentStatus === '离线') return '离线'
  if (equipmentStatus === '检修') return '检修'
  if (openAlarms.some((a) => a.level === '高')) return '预警'
  if (equipmentStatus === '预警') return '预警'
  if (openAlarms.length) return '预警'
  if (metrics.some((m) => m.status === '报警' || m.status === '预警')) return '预警'
  return '运行'
}

function metricHealthPenalty(metrics, openAlarms) {
  let penalty = 0
  metrics.forEach((m) => {
    if (m.status === '报警') penalty += 16
    else if (m.status === '预警') penalty += 7
    else if (m.status === '离线' || m.status === '停机') penalty += 10
  })
  openAlarms.forEach((a) => {
    penalty += a.level === '高' ? 10 : 4
  })
  return penalty
}

function mapAlarm(row, device, eqName) {
  return {
    id: row.id,
    code: row.code,
    level: row.level,
    status: row.status,
    message: row.message,
    occurredAt: row.occurred_at,
    ackBy: row.ack_by || null,
    rootCause: row.root_cause || null,
    equipmentId: row.equipment_id,
    equipmentCode: device?.code || device?.equipmentCode || '',
    equipmentName: eqName || device?.name || '',
    deviceId: device?.id || '',
    zoneId: device?.zoneId || 'z-utility',
    x: device?.x ?? 20,
    y: device?.y ?? 42
  }
}

function buildContext(db) {
  const zoneMap = Object.fromEntries(TWIN_ZONES.map((z) => [z.id, z]))
  const buildings = TWIN_BUILDINGS
  const equipments = rows(db, 'SELECT * FROM equipment ORDER BY rowid ASC').filter((e) => (e.site_id || 'site-1') === 'site-1')
  const allSensors = rows(db, 'SELECT * FROM sensors ORDER BY rowid ASC')
  const sensorsByEquipment = {}
  allSensors.forEach((s) => {
    if (!sensorsByEquipment[s.equipment_id]) sensorsByEquipment[s.equipment_id] = []
    sensorsByEquipment[s.equipment_id].push(s)
  })
  const equipmentIds = new Set(equipments.map((e) => e.id))
  const alarmsRaw = rows(db, 'SELECT * FROM alarms ORDER BY CASE level WHEN \'高\' THEN 0 WHEN \'中\' THEN 1 ELSE 2 END, occurred_at DESC').filter((a) => equipmentIds.has(a.equipment_id))
  const hazardsRaw = rows(db, 'SELECT * FROM safety_hazards ORDER BY CASE level WHEN \'高\' THEN 0 WHEN \'中\' THEN 1 ELSE 2 END, found_at DESC')

  const devices = []
  // 平台真实设备台账
  for (const e of equipments) {
    const place = EQUIPMENT_PLACEMENT[e.code] || { zoneId: 'z-raw', buildingId: 'bd-pulverize', x: 20, y: 20, extraMetrics: [] }
    const zone = zoneMap[place.zoneId] || TWIN_ZONES[0]
    const eqSensors = sensorsByEquipment[e.id] || []
    const sensorCalc = eqSensors.map((s) => ({ sensor: s, ...buildSensorSeries(s) }))
    const metrics = []
    sensorCalc.forEach(({ sensor, series, evalRes }) => {
      metrics.push({
        key: sensor.id,
        sensorId: sensor.id,
        tag: sensor.tag,
        label: sensor.name,
        value: evalRes.lastValue,
        unit: sensor.unit,
        status: statusOfMetric(evalRes),
        warnHigh: sensor.warn_high,
        alarmHigh: sensor.alarm_high,
        warnLow: sensor.warn_low,
        alarmLow: sensor.alarm_low,
        trend: { slopePerStep: evalRes.trend.slopePerStep, rising: evalRes.trend.rising },
        points: series
      })
    })
    for (const em of place.extraMetrics || []) {
      const metricLike = { ...em, key: em.key }
      const series = buildVirtualSeries(metricLike, e.code)
      const evalRes = evaluateSensorSeries(series, { id: em.key, name: em.label, tag: em.key, unit: em.unit, warn_high: em.warnHigh ?? null, alarm_high: em.alarmHigh ?? null, warn_low: em.warnLow ?? null, alarm_low: em.alarmLow ?? null })
      metrics.push({
        key: em.key,
        sensorId: `sim-${e.code}-${em.key}`,
        tag: em.key,
        label: em.label,
        value: evalRes.lastValue,
        unit: em.unit,
        status: statusOfMetric(evalRes),
        warnHigh: em.warnHigh ?? null,
        alarmHigh: em.alarmHigh ?? null,
        trend: { slopePerStep: evalRes.trend.slopePerStep, rising: evalRes.trend.rising },
        points: series
      })
    }
    const devForAlarm = { id: e.id, code: e.code, name: e.name, zoneId: place.zoneId, x: place.x, y: place.y }
    const eqAlarms = alarmsRaw.filter((a) => a.equipment_id === e.id).map((a) => mapAlarm(a, devForAlarm, e.name))
    const status = deviceStatusFrom(e.status, eqAlarms, metrics)
    const openAlarms = eqAlarms.filter((a) => a.status !== '已关闭')
    devices.push({
      id: e.id,
      code: e.code,
      name: e.name,
      type: e.type || '设备',
      source: 'platform',
      zoneId: place.zoneId,
      zoneName: zone.name,
      buildingId: place.buildingId,
      buildingName: buildings.find((b) => b.id === place.buildingId)?.name || '',
      line: e.line || '',
      status,
      criticality: e.criticality || 'B',
      x: place.x,
      y: place.y,
      z: 0,
      health: Math.max(32, Math.round(100 - metricHealthPenalty(metrics, openAlarms))),
      metrics: metrics.map(({ points, ...m }) => m),
      alarms: eqAlarms,
      meta: parseJson(e.meta_json, {}),
      description: `${e.line || ''}核心设备${e.type ? ' · ' + e.type : ''}${e.criticality ? ' · 关键度 ' + e.criticality : ''}，台账编码 ${e.code}。`,
      diagnoseUrl: `/apps/equipment?equipment=${encodeURIComponent(e.code)}`
    })
  }
  // 模拟物联感知点
  for (const d of IOT_DEVICES) {
    const zone = zoneMap[d.zoneId] || TWIN_ZONES[0]
    const metrics = d.metrics.map((m) => ({
      key: m.key,
      sensorId: `sim-${d.code}-${m.key}`,
      tag: `${d.code}-${m.key}`,
      label: m.label,
      value: m.value,
      unit: m.unit || '',
      status: m.status || '正常',
      warnHigh: m.warnHigh ?? null,
      alarmHigh: m.alarmHigh ?? null,
      warnLow: m.warnLow ?? null,
      alarmLow: m.alarmLow ?? null,
      trend: { slopePerStep: 0, rising: false },
      points: buildVirtualSeries(m, d.code)
    }))
    const health = Math.max(30, Math.round(100 - metricHealthPenalty(metrics, [])))
    devices.push({
      id: d.id,
      code: d.code,
      name: d.name,
      type: d.type,
      source: 'iot',
      zoneId: d.zoneId,
      zoneName: zone.name,
      buildingId: d.buildingId,
      buildingName: buildings.find((b) => b.id === d.buildingId)?.name || '',
      line: zone.lines?.[0] || '公辅',
      status: d.status,
      criticality: d.criticality || 'C',
      x: d.x,
      y: d.y,
      z: 0,
      health,
      metrics: metrics.map(({ points, ...m }) => m),
      alarms: [],
      meta: {},
      description: d.description,
      diagnoseUrl: null
    })
  }
  const deviceByCode = {}
  devices.forEach((d) => {
    deviceByCode[d.code] = d
  })
  // 报警映射到设备
  const alarms = alarmsRaw.map((a) => {
    const eq = equipments.find((e) => e.id === a.equipment_id)
    const dev = eq ? devices.find((d) => d.id === eq.id) : null
    return mapAlarm(a, dev, eq?.name || '')
  })
  // 隐患映射到分区与坐标
  const hazards = hazardsRaw.map((h) => {
    const hit = HAZARD_ZONE_MAP.find((x) => x.match.test(h.area || '') || x.match.test(h.title || ''))
    const zoneId = hit?.zoneId || 'z-office'
    return {
      id: h.id,
      title: h.title,
      level: h.level,
      status: h.status,
      area: h.area,
      owner: h.owner,
      deadline: h.rectify_deadline,
      suggestion: h.suggestion,
      foundAt: h.found_at,
      source: h.source,
      zoneId,
      x: hit?.x ?? 80,
      y: hit?.y ?? 40
    }
  })
  return { zoneMap, buildings, equipments, devices, deviceByCode, alarms, hazards }
}

export function getTwinOverview(db) {
  const ctx = buildContext(db)
  const kpiRow = one(db, 'SELECT * FROM kpi_daily ORDER BY date DESC LIMIT 1')
  const energyDate = one(db, 'SELECT MAX(date) AS d FROM energy_records')?.d
  const energy = energyDate
    ? one(db, 'SELECT COALESCE(SUM(kwh),0) AS kwh, COALESCE(SUM(cost),0) AS cost, COALESCE(SUM(co2),0) AS co2, COALESCE(SUM(baseline_kwh),0) AS baseline FROM energy_records WHERE date = ?', energyDate)
    : { kwh: 0, cost: 0, co2: 0, baseline: 0 }
  const alarmRows = ctx.alarms
  const openAlarms = alarmRows.filter((a) => a.status !== '已关闭')
  const hazardsOpen = ctx.hazards.filter((h) => h.status !== '已关闭')
  const devicesOnline = ctx.devices.filter((d) => !['离线'].includes(d.status)).length
  const devicesWarning = ctx.devices.filter((d) => d.status === '预警').length
  const connectors = rows(db, "SELECT status FROM connectors")
  const connectorsNormal = connectors.filter((c) => c.status === '正常' || c.status === '健康' || !c.status).length
  const zones = TWIN_ZONES.map((z) => {
    const zDevices = ctx.devices.filter((d) => d.zoneId === z.id)
    const zAlarms = openAlarms.filter((a) => a.zoneId === z.id)
    const zHazards = hazardsOpen.filter((h) => h.zoneId === z.id)
    const zWarn = zDevices.some((d) => d.status === '预警') || zAlarms.length > 0 || zHazards.some((h) => h.level === '高')
    return {
      ...z,
      deviceCount: zDevices.length,
      alarmCount: zAlarms.length,
      hazardCount: zHazards.length,
      onlineCount: zDevices.filter((d) => d.status !== '离线').length,
      status: zWarn ? '预警' : '正常',
      avgHealth: zDevices.length ? Math.round(zDevices.reduce((s, d) => s + d.health, 0) / zDevices.length) : 100
    }
  })
  return {
    campus: { ...CAMPUS, buildingCount: ctx.buildings.length, zoneCount: TWIN_ZONES.length, realEquipmentCount: ctx.equipments.length, iotCount: ctx.devices.filter((d) => d.source === 'iot').length },
    generatedAt: new Date().toISOString(),
    snapshotAt: SNAPSHOT_TEXT,
    kpi: {
      devicesTotal: ctx.devices.length,
      devicesOnline,
      onlineRate: ctx.devices.length ? round((devicesOnline / ctx.devices.length) * 100, 1) : 0,
      devicesWarning,
      alarmsOpen: openAlarms.length,
      alarmsHigh: openAlarms.filter((a) => a.level === '高').length,
      hazardsOpen: hazardsOpen.length,
      hazardsHigh: hazardsOpen.filter((h) => h.level === '高').length,
      oee: kpiRow?.oee ?? 0,
      fpy: kpiRow?.fpy ?? 0,
      outputQty: kpiRow?.output_qty ?? 0,
      downtimeMin: kpiRow?.downtime_min ?? 0,
      // 综合能耗与 OEE/产量同源使用 kpi_daily（运营看板/班前会口径）；分线计量值单独提供
      energyKwh: kpiRow && Number.isFinite(Number(kpiRow.energy_kwh)) ? round(Number(kpiRow.energy_kwh), 1) : round(energy.kwh, 1),
      meteredEnergyKwh: round(energy.kwh, 1),
      energyBaselineKwh: round(energy.baseline, 1),
      energySource: 'kpi_daily',
      energyCost: round(energy.cost, 1),
      co2: round(energy.co2, 1),
      energyDate,
      kpiDate: kpiRow?.date || null,
      connectedSystems: connectors.length,
      healthyConnectors: connectorsNormal
    },
    zones,
    openAlarms: openAlarms.slice(0, 8),
    hazardsOpen: hazardsOpen.slice(0, 8),
    environment: { weather: '多云', tempC: 12.6, wind: '东北风 2.4 m/s', humidity: 58, shift: '白班' }
  }
}

export function getTwinLayout(db) {
  const ctx = buildContext(db)
  return {
    campus: CAMPUS,
    snapshotAt: SNAPSHOT_TEXT,
    zones: TWIN_ZONES,
    buildings: ctx.buildings,
    roads: ROADS,
    pipelines: PIPELINES,
    gates: GATES,
    devices: ctx.devices.map(({ metrics, alarms, ...d }) => ({
      ...d,
      metrics: metrics.map(({ points, ...m }) => m),
      openAlarmCount: alarms.filter((a) => a.status !== '已关闭').length
    }))
  }
}

export function getTwinDevice(db, code) {
  const key = String(code || '').trim()
  const ctx = buildContext(db)
  const device = ctx.deviceByCode[key] || ctx.devices.find((d) => d.id === key)
  if (!device) return null
  const eq = device.source === 'platform' ? ctx.equipments.find((e) => e.id === device.id) : null
  const sensors = eq ? rows(db, 'SELECT * FROM sensors WHERE equipment_id = ?', eq.id) : []
  const trends = []
  sensors.forEach((s) => {
    const { series, evalRes } = buildSensorSeries(s)
    trends.push({
      sensorId: s.id,
      tag: s.tag,
      name: s.name,
      unit: s.unit || '',
      status: statusOfMetric(evalRes),
      latest: evalRes.lastValue,
      stats: evalRes.stats,
      trend: evalRes.trend,
      warnHigh: s.warn_high,
      alarmHigh: s.alarm_high,
      warnLow: s.warn_low,
      alarmLow: s.alarm_low,
      points: series
    })
  })
  // 对无台账传感器或模拟感知点，提供基于指标值的模拟时序
  if (!trends.length) {
    device.metrics.forEach((m) => {
      const iotDef = (IOT_DEVICES.find((d) => d.id === device.id)?.metrics || []).find((x) => x.key === m.key)
      const extraDef = (EQUIPMENT_PLACEMENT[device.code]?.extraMetrics || []).find((x) => x.key === m.key)
      const metricDef = { ...(iotDef || extraDef || {}), value: m.value, key: m.key }
      const series = buildVirtualSeries(metricDef, device.code)
      const evalRes = evaluateSensorSeries(series, { id: m.sensorId, name: m.label, tag: m.tag, unit: m.unit, warn_high: m.warnHigh, alarm_high: m.alarmHigh, warn_low: m.warnLow, alarm_low: m.alarmLow })
      trends.push({
        sensorId: m.sensorId,
        tag: m.tag,
        name: m.label,
        unit: m.unit,
        status: m.status || statusOfMetric(evalRes),
        latest: m.value,
        stats: evalRes.stats,
        trend: evalRes.trend,
        warnHigh: m.warnHigh,
        alarmHigh: m.alarmHigh,
        warnLow: m.warnLow,
        alarmLow: m.alarmLow,
        points: series
      })
    })
  }
  const equipmentAlarms = eq ? ctx.alarms.filter((a) => a.equipmentId === eq.id) : []
  const zoneHazards = ctx.hazards.filter((h) => h.zoneId === device.zoneId)
  const workOrders = eq
    ? rows(db, 'SELECT code, title, status, priority, created_at FROM work_orders WHERE equipment_id = ? ORDER BY created_at DESC LIMIT 5', eq.id).map((w) => ({ code: w.code, title: w.title, status: w.status, priority: w.priority, createdAt: w.created_at }))
    : []
  const { metrics, alarms, ...basic } = device
  return {
    device: {
      ...basic,
      metrics,
      alarms: equipmentAlarms,
      sensorCount: sensors.length,
      relatedWorkOrders: workOrders,
      meta: eq ? parseJson(eq.meta_json, {}) : {},
      tags: eq ? parseJson(eq.tags_json, []) : []
    },
    trends,
    alarms: equipmentAlarms,
    hazards: zoneHazards,
    workOrders,
    snapshotAt: SNAPSHOT_TEXT
  }
}

export function getTwinAlarms(db, { level = '', status = '', zoneId = '' } = {}) {
  const ctx = buildContext(db)
  let alarms = ctx.alarms
  let hazards = ctx.hazards
  if (level) {
    alarms = alarms.filter((a) => a.level === level)
    hazards = hazards.filter((h) => h.level === level)
  }
  if (status) {
    alarms = alarms.filter((a) => a.status === status)
    hazards = hazards.filter((h) => h.status === status)
  }
  if (zoneId) {
    alarms = alarms.filter((a) => a.zoneId === zoneId)
    hazards = hazards.filter((h) => h.zoneId === zoneId)
  }
  return { alarms, hazards, totalAlarms: alarms.length, totalHazards: hazards.length, snapshotAt: SNAPSHOT_TEXT }
}

export function getTwinTrend(db, code, { metric = '', points = 48 } = {}) {
  const detail = getTwinDevice(db, code)
  if (!detail) return null
  const n = Math.max(12, Math.min(96, Number(points) || 48))
  const wanted = String(metric || '').trim()
  const list = detail.trends || []
  if (!list.length) return { device: { code: detail.device.code, name: detail.device.name }, series: [], sensors: [] }
  const selected = list.find((t) => t.sensorId === wanted || t.tag === wanted || t.name === wanted) || list[0]
  return {
    device: { code: detail.device.code, name: detail.device.name },
    selected: { sensorId: selected.sensorId, tag: selected.tag, name: selected.name, unit: selected.unit, status: selected.status, latest: selected.latest, stats: selected.stats, trend: selected.trend },
    sensors: list.map((t) => ({ sensorId: t.sensorId, tag: t.tag, name: t.name, unit: t.unit, status: t.status, latest: t.latest })),
    points: selected.points.slice(-n),
    snapshotAt: SNAPSHOT_TEXT
  }
}
