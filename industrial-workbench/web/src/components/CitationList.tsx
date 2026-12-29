import React from 'react'
import { Tag } from 'antd'

export default function CitationList({ citations }: { citations?: any[] }) {
  if (!citations || !citations.length) {
    return <div className="wb-subtle">本回答基于程序计算数据，无外部知识引用</div>
  }
  return (
    <div className="wb-stack" style={{ gap: 8 }}>
      {citations.map((c, i) => (
        <div key={`${c.assetId || 'c'}-${c.clause || i}`} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', background: '#fbfcfe' }}>
          <div className="wb-flex" style={{ flexWrap: 'wrap' }}>
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              来源 {c.index ?? i + 1}
            </Tag>
            <strong style={{ fontSize: 13 }}>
              {c.assetTitle} {c.clause ? `· ${c.clause}` : ''} {c.section ? `· ${c.section}` : ''}
            </strong>
            {c.version ? <span className="wb-subtle">{c.version}</span> : null}
            {c.effectiveDate ? <span className="wb-subtle">生效 {String(c.effectiveDate).slice(0, 10)}</span> : null}
          </div>
          <div className="wb-muted" style={{ marginTop: 4, fontSize: 12.5 }}>
            {c.snippet || c.content}
          </div>
        </div>
      ))}
    </div>
  )
}
