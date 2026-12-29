import { App } from 'antd'

// 通过 antd App 上下文获取 message 实例，避免 ConfigProvider 主题下静态方法告警
let messageApi: any = null

export function FeedbackBridge() {
  const app = App.useApp()
  messageApi = app.message
  return null
}

export const message: any = new Proxy(
  {},
  {
    get(_target, prop: string) {
      return (...args: any[]) => {
        if (messageApi && typeof messageApi[prop] === 'function') {
          return messageApi[prop](...args)
        }
        return undefined
      }
    }
  }
)
