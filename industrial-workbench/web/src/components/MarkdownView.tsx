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

function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())
}

function isTableSeparator(line: string): boolean {
  const s = line.trim()
  if (!s.includes('-')) return false
  if (!/^[\s|:-]+$/.test(s)) return false
  return /-/.test(s)
}

// 轻量 Markdown 渲染（标题/加粗/行内代码/有序与无序列表/表格/分隔线/换行），所有内容先转义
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
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    const line = raw.replace(/\s+$/, '')
    if (!line.trim()) {
      closeLists()
      html += '<div style="height:6px"></div>'
      continue
    }
    // 水平分隔线 --- / *** / ___
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      closeLists()
      html += '<hr />'
      continue
    }
    // Markdown 表格：表头行 + 分隔行 + 数据行
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      closeLists()
      const headers = tableCells(line)
      const rows: string[][] = []
      let j = i + 2
      while (j < lines.length && /^\s*\|.*\|\s*$/.test(lines[j].trim())) {
        rows.push(tableCells(lines[j]))
        j++
      }
      html += '<table><thead><tr>' + headers.map((h) => `<th>${inline(h)}</th>`).join('') + '</tr></thead><tbody>'
      html += rows
        .map((cells) => '<tr>' + headers.map((_, idx) => `<td>${inline(cells[idx] || '')}</td>`).join('') + '</tr>')
        .join('')
      html += '</tbody></table>'
      i = j - 1
      continue
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/)
    if (heading) {
      closeLists()
      const level = heading[1].length <= 1 ? 3 : 4
      html += `<h${level}>${inline(heading[2])}</h${level}>`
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
