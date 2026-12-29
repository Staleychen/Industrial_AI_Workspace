import type { ThemeConfig } from 'antd'

// 与晓伴 plugin-platform 的 createAntdTheme 保持一致的 token 与圆角/主色语义
export const DEFAULT_PRIMARY = '#2A80E9'

export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: DEFAULT_PRIMARY,
    colorInfo: DEFAULT_PRIMARY,
    colorSuccess: '#3CAD87',
    colorWarning: '#F3AD48',
    colorError: '#E45757',
    colorTextBase: '#14233b',
    colorBgLayout: '#f5f8fd',
    colorBorder: '#e9edf4',
    colorBorderSecondary: '#eef1f6',
    borderRadius: 8,
    fontSize: 14,
    fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
  },
  components: {
    Button: {
      boxShadow: 'none',
      boxShadowSecondary: 'none',
      defaultShadow: 'none',
      primaryShadow: 'none',
      dangerShadow: 'none'
    },
    Menu: {
      activeBarBorderWidth: 0,
      itemBg: 'transparent',
      itemHeight: 40,
      itemMarginInline: 4,
      itemSelectedBg: '#e7f0ff',
      itemSelectedColor: '#2a80e9',
      itemBorderRadius: 8
    },
    Card: {
      borderRadiusLG: 10
    },
    Segmented: {
      itemSelectedBg: '#ffffff'
    }
  }
}
