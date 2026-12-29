import React from 'react'
import ReactDOM from 'react-dom/client'
import { Provider } from 'react-redux'
import { ConfigProvider, App as AntApp } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { store } from './store'
import { antdTheme } from './theme/antdTheme'
import { FeedbackBridge } from './utils/feedback'
import './styles/global.css'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Provider store={store}>
      <ConfigProvider locale={zhCN} theme={antdTheme}>
        <AntApp>
          <FeedbackBridge />
          <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <App />
          </HashRouter>
        </AntApp>
      </ConfigProvider>
    </Provider>
  </React.StrictMode>
)
