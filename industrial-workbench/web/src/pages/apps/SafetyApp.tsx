import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Input, Radio, Select, Table, Tabs, Tag } from 'antd'
import { message } from '../../utils/feedback'
import { PlayCircleOutlined, SafetyOutlined, SendOutlined } from '@ant-design/icons'
import { api } from '../../api/client'
import { useWorkspace } from '../../api/hooks'
import { Loading, StatCard, StatusTag } from '../../components/common'
import MarkdownView from '../../components/MarkdownView'
import CitationList from '../../components/CitationList'
import ArtifactList from '../../components/ArtifactList'

const QUICK_QUESTIONS = ['进入高炉煤气区域作业有什么要求？', '受限空间作业的正确顺序是什么？', '高炉区域动火作业前必须做什么？', '设备检修时挂牌上锁（LOTO）要求是什么？']

export default function SafetyApp() {
  const navigate = useNavigate()
  const { ws, loading, reload } = useWorkspace('safety')
  const [tab, setTab] = useState('qa')
  const [question, setQuestion] = useState('进入高炉煤气区域作业有什么要求？')
  const [asking, setAsking] = useState(false)
  const [qaResult, setQaResult] = useState<any>(null)

  const [quizCount, setQuizCount] = useState(5)
  const [quiz, setQuiz] = useState<any>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [grade, setGrade] = useState<any>(null)
  const [quizLoading, setQuizLoading] = useState(false)

  if (loading && !ws) return <Loading />
  const analysis = ws?.hazardAnalysis || { byLevel: { 高: 0, 中: 0, 低: 0 }, hazards: [], actions: [] }

  const ask = async (q?: string) => {
    const text = (q ?? question).trim()
    if (!text) {
      message.warning('请输入问题')
      return
    }
    setQuestion(text)
    setAsking(true)
    try {
      const res = await api.post('/safety/ask', { question: text })
      setQaResult(res)
      reload()
    } catch (e: any) {
      message.error(e.message || '提问失败')
    } finally {
      setAsking(false)
    }
  }

  const startQuiz = async () => {
    setQuizLoading(true)
    setGrade(null)
    setAnswers({})
    try {
      const res = await api.post('/safety/quiz', { count: quizCount })
      const art = (res.artifacts || [])[0]
      setQuiz({ artifactId: art?.id, questions: art?.content?.questions || [], taskId: res.task?.id })
      message.success('试卷已生成，答案不下发，评分由后端完成')
      reload()
    } catch (e: any) {
      message.error(e.message || '组卷失败')
    } finally {
      setQuizLoading(false)
    }
  }

  const submitQuiz = async () => {
    if (!quiz) return
    if (Object.keys(answers).length < quiz.questions.length) {
      message.warning('还有题目未作答，请完成全部题目')
      return
    }
    setQuizLoading(true)
    try {
      const res = await api.post('/safety/grade', { artifactId: quiz.artifactId, answers })
      setGrade(res)
      message.success(res.passed ? '考核通过' : '未达 80 分，请学习引用条款后重新考核')
      reload()
    } catch (e: any) {
      message.error(e.message || '评分失败')
    } finally {
      setQuizLoading(false)
    }
  }

  return (
    <div className="wb-stack" style={{ gap: 16 }}>
      <div className="wb-grid wb-grid-4">
        <StatCard title="未关闭隐患" value={analysis.totalOpen} suffix="项" color="#E45757" icon={<SafetyOutlined />} hint={`逾期 ${(analysis.overdue || []).length} 项`} />
        <StatCard title="高风险隐患" value={analysis.byLevel?.高 || 0} suffix="项" color="#E45757" />
        <StatCard title="题库" value={(ws?.questions || []).length} suffix="题" color="#2A80E9" hint="组卷不下发答案" />
        <StatCard title="培训记录" value={(ws?.artifacts || []).length} suffix="条" color="#3CAD87" />
      </div>

      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: 'qa',
            label: '规程问答',
            children: (
              <div className="wb-stack">
                <div className="wb-card">
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Input.TextArea
                      rows={2}
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="请输入安全规程问题，例如：进入高炉煤气区域作业有什么要求？"
                    />
                    <Button type="primary" icon={<SendOutlined />} loading={asking} onClick={() => ask()} style={{ height: 'auto' }}>
                      提问
                    </Button>
                  </div>
                  <div className="wb-flex" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                    <span className="wb-subtle">快捷问题：</span>
                    {QUICK_QUESTIONS.map((q) => (
                      <Button key={q} size="small" onClick={() => ask(q)}>
                        {q}
                      </Button>
                    ))}
                  </div>
                </div>
                {qaResult ? (
                  <div className="wb-card">
                    <div className="wb-card-title">
                      <span>回答（附现行规程条款引用）</span>
                      <div className="wb-flex">
                        <Tag color="blue">{qaResult.task?.code}</Tag>
                        <Button size="small" type="link" onClick={() => navigate(`/tasks/${qaResult.task.id}`)}>
                          查看完整任务
                        </Button>
                      </div>
                    </div>
                    <Alert type="info" showIcon message={<span style={{ fontSize: 13 }}>{qaResult.task?.resultSummary}</span>} style={{ marginBottom: 10 }} />
                    <MarkdownView content={qaResult.message?.content} />
                    <div style={{ marginTop: 12 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>引用来源</div>
                      <CitationList citations={qaResult.message?.citations || []} />
                    </div>
                    <Alert
                      style={{ marginTop: 12 }}
                      type="warning"
                      showIcon
                      message={<span style={{ fontSize: 12.5 }}>本回答不替代正式培训、作业许可与审批；高风险作业必须现场确认并办理许可。</span>}
                    />
                  </div>
                ) : null}
                <div className="wb-card">
                  <div className="wb-card-title">现行安全规程文档</div>
                  {(ws?.docs || []).map((d: any) => (
                    <div key={d.id} style={{ padding: '8px 0', borderBottom: '1px dashed var(--border)' }}>
                      <div className="wb-flex-between">
                        <strong style={{ fontSize: 13 }}>{d.title}</strong>
                        <span className="wb-flex">
                          <Tag color="blue" style={{ marginInlineEnd: 0 }}>{d.version}</Tag>
                          <span className="wb-subtle">生效 {d.effectiveDate}</span>
                        </span>
                      </div>
                      <div className="wb-muted" style={{ fontSize: 12.5 }}>{d.summary}</div>
                    </div>
                  ))}
                </div>
              </div>
            )
          },
          {
            key: 'quiz',
            label: '安全考核',
            children: (
              <div className="wb-stack">
                <div className="wb-card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong>题数：</strong>
                  <Select
                    style={{ width: 100 }}
                    value={quizCount}
                    onChange={setQuizCount}
                    options={[5, 6, 8].map((n) => ({ value: n, label: `${n} 题` }))}
                  />
                  <Button type="primary" icon={<PlayCircleOutlined />} loading={quizLoading} onClick={startQuiz}>
                    生成安全考核试卷
                  </Button>
                  <span className="wb-subtle">组卷不下发答案；提交后由后端评分，80 分及格，并给出条款依据。</span>
                </div>

                {quiz ? (
                  <div className="wb-card">
                    <div className="wb-card-title">
                      <span>安全考核试卷（{quiz.questions.length} 题）</span>
                      {quiz.taskId ? (
                        <Button size="small" type="link" onClick={() => navigate(`/tasks/${quiz.taskId}`)}>
                          查看组卷任务 {quiz.taskId ? '' : ''}
                        </Button>
                      ) : null}
                    </div>
                    {quiz.questions.map((q: any, idx: number) => (
                      <div key={q.id} style={{ padding: '10px 0', borderBottom: '1px dashed var(--border)' }}>
                        <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                          {idx + 1}. [{q.category}] {q.question}
                        </div>
                        <Radio.Group
                          style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}
                          value={answers[q.id]}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          disabled={!!grade}
                        >
                          {(q.options || []).map((o: string) => (
                            <Radio key={o} value={o.trim().slice(0, 1)}>
                              {o}
                            </Radio>
                          ))}
                        </Radio.Group>
                        <div className="wb-subtle" style={{ marginTop: 2 }}>
                          难度：{q.difficulty} ｜ 依据：{q.refClause}
                        </div>
                      </div>
                    ))}
                    <div className="wb-flex" style={{ marginTop: 12 }}>
                      <Button type="primary" loading={quizLoading} onClick={submitQuiz} disabled={!!grade}>
                        提交答卷并评分
                      </Button>
                      <Button onClick={startQuiz} loading={quizLoading}>
                        重新组卷
                      </Button>
                    </div>
                  </div>
                ) : null}

                {grade ? (
                  <div className="wb-card">
                    <div className="wb-card-title">考核结果</div>
                    <div className="wb-flex" style={{ gap: 20 }}>
                      <div style={{ fontSize: 44, fontWeight: 750, color: grade.passed ? '#3CAD87' : '#E45757' }}>{grade.score} 分</div>
                      <div>
                        <div className="wb-flex">
                          <StatusTag status={grade.passed ? '已通过' : '未通过'} />
                          <span className="wb-muted">答对 {grade.correct} / {grade.total}</span>
                        </div>
                        <div className="wb-muted" style={{ marginTop: 4 }}>{grade.suggestion}</div>
                      </div>
                    </div>
                    <div style={{ marginTop: 12 }}>
                      {(grade.details || []).map((d: any, i: number) => (
                        <div key={i} style={{ padding: '8px 0', borderBottom: '1px dashed var(--border)', fontSize: 13 }}>
                          <div style={{ fontWeight: 600, color: d.isCorrect ? '#2f8f6a' : '#c0392b' }}>
                            {d.isCorrect ? '✓' : '✗'} {i + 1}. {d.question}
                          </div>
                          <div className="wb-muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                            你的作答：{d.userAnswer || '未作答'} ｜ 正确答案：{d.correctAnswer} ｜ {d.explanation}（{d.refClause}）
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )
          },
          {
            key: 'hazards',
            label: '隐患与整改',
            children: (
              <div className="wb-stack">
                <div className="wb-card">
                  <div className="wb-card-title">
                    <span>隐患分级与整改建议</span>
                    <span className="wb-subtle">等级与逾期由程序判定，EHS 确认</span>
                  </div>
                  <Alert type={analysis.byLevel?.高 ? 'error' : 'info'} showIcon message={<span style={{ fontSize: 13 }}>{analysis.summary}</span>} />
                  <Table
                    style={{ marginTop: 12 }}
                    size="small"
                    pagination={false}
                    rowKey="id"
                    dataSource={ws?.hazards || []}
                    columns={[
                      { title: '编号', dataIndex: 'id', width: 78 },
                      { title: '区域', dataIndex: 'area', width: 110 },
                      { title: '隐患', dataIndex: 'title' },
                      { title: '等级', dataIndex: 'level', width: 56, render: (v: string) => <Tag color={v === '高' ? 'red' : v === '中' ? 'orange' : 'default'} style={{ marginInlineEnd: 0 }}>{v}</Tag> },
                      { title: '状态', dataIndex: 'status', width: 76 },
                      { title: '责任人', dataIndex: 'owner', width: 96 },
                      { title: '期限', dataIndex: 'rectify_deadline', width: 96 },
                      { title: '整改建议', dataIndex: 'suggestion', render: (v: string) => <span className="wb-muted" style={{ fontSize: 12.5 }}>{v}</span> }
                    ]}
                  />
                </div>
                <div className="wb-card">
                  <div className="wb-card-title">优先整改动作</div>
                  {(analysis.actions || []).map((a: any, i: number) => (
                    <div key={i} style={{ padding: '6px 0', borderBottom: '1px dashed var(--border)', fontSize: 13 }}>
                      <Tag color={a.level === '高' ? 'red' : a.level === '中' ? 'orange' : 'default'} style={{ marginInlineEnd: 6 }}>{a.level}</Tag>
                      <strong>{a.title}</strong>
                      <div className="wb-muted" style={{ fontSize: 12.5 }}>
                        责任人 {a.owner} · 期限 {a.deadline} · {a.suggestion}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          }
        ]}
      />
    </div>
  )
}
