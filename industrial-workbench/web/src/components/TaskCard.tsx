import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar } from 'antd'
import { PriorityTag, StatusTag, LevelTag, timeAgo } from './common'
import AppIcon from './AppIcon'

const APP_ICON: Record<string, string> = {
  equipment: 'tool',
  quality: 'safety',
  sop: 'sop',
  shift: 'shift',
  safety: 'safetyApp',
  energy: 'energy',
  kitting: 'kitting',
  design: 'design'
}

export default function TaskCard({ task, showUser = true }: { task: any; showUser?: boolean }) {
  const navigate = useNavigate()
  const go = () => navigate(`/tasks/${task.id}`)
  return (
    <div className="wb-card wb-hover-card wb-clickable" onClick={go} style={{ padding: 14 }}>
      <div className="wb-flex-between" style={{ alignItems: 'flex-start' }}>
        <div className="wb-flex" style={{ alignItems: 'flex-start', flex: 1, minWidth: 0 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              background: '#eaf2fd',
              color: '#2a80e9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              fontSize: 16,
              marginTop: 1
            }}
          >
            <AppIcon name={APP_ICON[task.scenarioKey] || 'apps'} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--openwork-heading-color)' }}>{task.title}</div>
            <div className="wb-subtle" style={{ marginTop: 3 }}>
              {task.code} · {task.scenarioName || task.scenarioKey}
              {showUser && task.userName ? ` · ${task.userName}` : ''} · {timeAgo(task.updatedAt || task.createdAt)}
            </div>
          </div>
        </div>
        <div className="wb-flex" style={{ flexShrink: 0 }}>
          <PriorityTag priority={task.priority || task.scenarioPriority} />
          <StatusTag status={task.status} />
        </div>
      </div>
      {task.resultSummary ? (
        <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 8, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {task.resultSummary}
        </div>
      ) : task.goal ? (
        <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 8, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {task.goal}
        </div>
      ) : null}
      <div className="wb-flex" style={{ marginTop: 10, justifyContent: 'space-between' }}>
        <div className="wb-flex">
          <LevelTag level={task.agentLevel} />
          {task.artifactIds?.length ? <span className="wb-subtle">交付物 {task.artifactIds.length} 项</span> : null}
        </div>
        {showUser && task.userName ? (
          <div className="wb-flex" style={{ gap: 4 }}>
            <Avatar size={18} style={{ background: '#e7f0ff', color: '#2a80e9', fontSize: 11 }}>
              {task.userName.slice(0, 1)}
            </Avatar>
            <span className="wb-subtle">{task.roleName}</span>
          </div>
        ) : null}
      </div>
    </div>
  )
}
