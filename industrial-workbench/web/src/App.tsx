import React, { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Spin } from 'antd'
import { useAppDispatch, useAppSelector, setBootstrap, setUser } from './store'
import { api } from './api/client'
import AppLayout from './layouts/AppLayout'
import LoginPage from './pages/LoginPage'
import WorkbenchPage from './pages/WorkbenchPage'
import HubPage from './pages/HubPage'
import ChatPage from './pages/ChatPage'
import TasksPage from './pages/TasksPage'
import TaskNewPage from './pages/TaskNewPage'
import TaskDetailPage from './pages/TaskDetailPage'
import AppsPage from './pages/AppsPage'
import AppWorkspacePage from './pages/AppWorkspacePage'
import KnowledgePage from './pages/KnowledgePage'
import SkillsPage from './pages/SkillsPage'
import AgentsPage from './pages/AgentsPage'
import ConnectionsPage from './pages/ConnectionsPage'
import SystemsPage from './pages/SystemsPage'
import SystemWorkspacePage from './pages/SystemWorkspacePage'
import ArtifactsPage from './pages/ArtifactsPage'
import ApprovalsPage from './pages/ApprovalsPage'
import OperationsPage from './pages/OperationsPage'
import GovernancePage from './pages/GovernancePage'
import ScenariosPage from './pages/ScenariosPage'
import AccountsPage from './pages/AccountsPage'
import SettingsPage from './pages/SettingsPage'
import TwinCampusPage from './pages/TwinCampusPage'

function Protected({ children }: { children: React.ReactElement }) {
  const user = useAppSelector((s) => s.session.user)
  const location = useLocation()
  if (!user || user.status === '停用') {
    try {
      const loggingOut = sessionStorage.getItem('wb_logging_out') === '1'
      const target = `${location.pathname}${location.search || ''}`
      if (!loggingOut && target && target !== '/login') sessionStorage.setItem('wb_login_redirect', target)
    } catch {
      // ignore
    }
    return <Navigate to="/login" replace />
  }
  return children
}

export default function App() {
  const dispatch = useAppDispatch()
  const bootstrap = useAppSelector((s) => s.session.bootstrap)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    api
      .get('/bootstrap')
      .then((b) => {
        if (mounted) dispatch(setBootstrap(b))
      })
      .catch((e) => {
        if (mounted) setError(e.message || '无法连接后端服务')
      })
    const onExpired = () => {
      dispatch(setUser(null))
    }
    window.addEventListener('wb-auth-expired', onExpired)
    return () => {
      mounted = false
      window.removeEventListener('wb-auth-expired', onExpired)
    }
  }, [dispatch])

  if (error) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div className="wb-card" style={{ maxWidth: 560 }}>
          <h2 style={{ marginTop: 0 }}>无法连接数智江海·工业工作台服务</h2>
          <div className="wb-muted">{error}</div>
          <div className="wb-muted" style={{ marginTop: 8 }}>
            请确认后端已启动：在 <span className="wb-mono">industrial-workbench/server</span> 运行 <span className="wb-mono">npm run dev</span>（默认 127.0.0.1:8787），前端开发服务器请通过 Vite 代理访问 /api。
          </div>
          <button style={{ marginTop: 12 }} onClick={() => window.location.reload()}>
            重新加载
          </button>
        </div>
      </div>
    )
  }

  if (!bootstrap) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
        <Spin size="large" />
        <div className="wb-muted">正在加载数智江海·工业工作台…</div>
      </div>
    )
  }

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <Protected>
            <AppLayout />
          </Protected>
        }
      >
        <Route index element={<WorkbenchPage />} />
        <Route path="hub" element={<HubPage />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="twin" element={<TwinCampusPage />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="tasks/new" element={<TaskNewPage />} />
        <Route path="tasks/:id" element={<TaskDetailPage />} />
        <Route path="apps" element={<AppsPage />} />
        <Route path="apps/:key" element={<AppWorkspacePage />} />
        <Route path="knowledge" element={<KnowledgePage />} />
        <Route path="skills" element={<SkillsPage />} />
        <Route path="agents" element={<AgentsPage />} />
        <Route path="connections" element={<ConnectionsPage />} />
        <Route path="systems" element={<SystemsPage />} />
        <Route path="systems/:id" element={<SystemWorkspacePage />} />
        <Route path="artifacts" element={<ArtifactsPage />} />
        <Route path="approvals" element={<ApprovalsPage />} />
        <Route path="operations" element={<OperationsPage />} />
        <Route path="governance" element={<GovernancePage />} />
        <Route path="scenarios" element={<ScenariosPage />} />
        <Route path="accounts" element={<AccountsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
