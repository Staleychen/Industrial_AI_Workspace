import React from 'react'
import { Button } from 'antd'
import { ApartmentOutlined, MessageOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/common'
import SystemsCluster from './SystemsCluster'

export default function SystemsPage() {
  const navigate = useNavigate()
  return (
    <div className="page-wrap">
      <PageHeader
        title="企业系统集群"
        description="MES、ERP、PLM、QMS、CMMS、LIMS、SCADA、OPC UA、MQTT、TSDB、WMS 共 11 套业务系统实例，连接器已逐一对接。进入任一系统可浏览资源、检索记录、查看时序与发起受控写草案；模型在综合调度中跨系统取数、关联分析并生成调度报告。跨系统数据问答已统一放在「AI 对话」中，请从问答界面使用。"
        extra={
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Button type="primary" icon={<MessageOutlined />} onClick={() => navigate('/chat?qa=1')}>
              前往 AI 对话 · 跨系统问答
            </Button>
            <Button icon={<ApartmentOutlined />} onClick={() => navigate('/connections')}>
              连接与模型 / 综合调度
            </Button>
          </div>
        }
      />
      <SystemsCluster />
    </div>
  )
}
