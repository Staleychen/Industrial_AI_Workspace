import React from 'react'

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function inline(s: string): string {
  let out = escapeHtml(s)
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>')
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  return out
}

// 轻量 Markdown 渲染（标题/加粗/行内代码/有序与无序列表/换行），所有内容先转义
export function renderMarkdown(md: string): string {
  const lines = String(md || '').split('\n')
  let html = ''
  let inUl = false
  let inOl = false
  const closeLists = () => {
    if (inUl) {
      html += '</ul>'
      inUl = false
    }
    if (inOl) {
      html += '</ol>'
      inOl = false
    }
  }
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '')
    if (!line.trim()) {
      closeLists()
      html += '<div style="height:6px"></div>'
      continue
    }
    const h4 = line.match(/^#{3,4}\s+(.*)$/)
    if (h4) {
      closeLists()
      html += `<h4>${inline(h4[1])}</h4>`
      continue
    }
    const ul = line.match(/^\s*[-*]\s+(.*)$/)
    if (ul) {
      if (inOl) {
        html += '</ol>'
        inOl = false
      }
      if (!inUl) {
        html += '<ul>'
        inUl = true
      }
      html += `<li>${inline(ul[1])}</li>`
      continue
    }
    const ol = line.match(/^\s*\d+[.、]\s+(.*)$/)
    if (ol) {
      if (inUl) {
        html += '</ul>'
        inUl = false
      }
      if (!inOl) {
        html += '<ol>'
        inOl = true
      }
      html += `<li>${inline(ol[1])}</li>`
      continue
    }
    closeLists()
    html += `<p>${inline(line)}</p>`
  }
  closeLists()
  return html
}

export default function MarkdownView({ content, className }: { content?: string; className?: string }) {
  if (!content) return null
  return <div className={`wb-markdown ${className || ''}`} dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }} />
}
