import React from 'react'
import ReactECharts from 'echarts-for-react'

export default function EChart({
  option,
  height = 260,
  style,
  onEvents
}: {
  option: any
  height?: number
  style?: React.CSSProperties
  onEvents?: Record<string, (...args: any[]) => void>
}) {
  return (
    <ReactECharts
      option={{
        color: ['#2A80E9', '#3CAD87', '#F3AD48', '#E45757', '#7C5CFC', '#13A8A8'],
        textStyle: { fontFamily: 'inherit' },
        grid: { left: 48, right: 20, top: 36, bottom: 36, containLabel: true },
        tooltip: { trigger: 'axis' },
        ...option
      }}
      style={{ height, width: '100%', ...style }}
      onEvents={onEvents}
      notMerge
      lazyUpdate
      opts={{ renderer: 'canvas' }}
    />
  )
}
