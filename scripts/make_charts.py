# -*- coding: utf-8 -*-
import os, math
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Polygon, Circle, Rectangle, Wedge
from matplotlib.lines import Line2D
from matplotlib import font_manager

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(BASE, 'assets')
FONT_PATH = '/usr/share/fonts/opentype/source-han-cjk/SourceHanSansSC-Regular.otf'
font_manager.fontManager.addfont(FONT_PATH)
plt.rcParams['font.family'] = 'Source Han Sans SC'
plt.rcParams['axes.unicode_minus'] = False

NAVY='#0B2239'; NAVY2='#143A59'; BLUE='#1F5D8C'; MIDBLUE='#4C86B0'; CYAN='#1B8A9A'
ORANGE='#E07B39'; AMBER='#F2A33A'; LIGHT='#F2F6F9'; LIGHT2='#E8F0F5'; BORDER='#D9E2EA'
TEXT='#22303C'; MUTED='#5B6B7A'; GREEN='#2E806B'; LIGHT_ORANGE='#FBEEE4'; LIGHT_TEAL='#E6F3F2'

def newfig(w=6.8, h=3.7):
    fig = plt.figure(figsize=(w,h), facecolor='white')
    ax = fig.add_axes([0,0,1,1])
    ax.set_xlim(0,100); ax.set_ylim(0,100); ax.axis('off')
    return fig, ax

def box(ax, x, y, w, h, text, fc='white', ec=BORDER, tc=TEXT, fs=8.4, bold=False,
        radius=1.6, lw=0.9, align='center', pad_x=1.0, z=2, alpha=1.0):
    p = FancyBboxPatch((x,y), w, h, boxstyle=f'round,pad=0,rounding_size={radius}',
                       linewidth=lw, edgecolor=ec, facecolor=fc, zorder=z, alpha=alpha)
    ax.add_patch(p)
    if text:
        if align == 'center':
            ax.text(x+w/2, y+h/2, text, ha='center', va='center', color=tc,
                    fontsize=fs, fontweight='bold' if bold else 'normal', zorder=z+2, linespacing=1.35)
        else:
            ax.text(x+pad_x, y+h/2, text, ha='left', va='center', color=tc,
                    fontsize=fs, fontweight='bold' if bold else 'normal', zorder=z+2, linespacing=1.35)
    return p

def arrow(ax, x1,y1,x2,y2, color=ORANGE, lw=1.6, style='-|>', ms=9, ls='-', z=4, alpha=1.0, rad=0.0):
    a = FancyArrowPatch((x1,y1),(x2,y2), arrowstyle=style, mutation_scale=ms, linewidth=lw,
                        color=color, linestyle=ls, zorder=z, alpha=alpha,
                        connectionstyle=f'arc3,rad={rad}', shrinkA=1, shrinkB=1)
    ax.add_patch(a)

def save(fig, name):
    path = os.path.join(OUT, name)
    fig.savefig(path, dpi=300, facecolor='white', bbox_inches='tight', pad_inches=0.04)
    plt.close(fig)
    print('saved', path)

# ---------------- Doc 1: value logic ----------------
def fig_value_logic():
    fig, ax = newfig(6.9, 3.75)
    # top labels
    ax.text(2, 96.5, '能力供给', fontsize=8.4, color=ORANGE, fontweight='bold', va='top')
    ax.text(37.5, 96.5, '场景执行', fontsize=8.4, color=ORANGE, fontweight='bold', va='top')
    ax.text(73, 96.5, '经营结果', fontsize=8.4, color=ORANGE, fontweight='bold', va='top')
    ax.plot([2,98],[93.5,93.5], color=BORDER, lw=0.8)
    cols = [
        (2, 23, '工业数据与知识', '设备 · 工艺 · 质量 · 供应链\nSOP · 图纸 · 手册 · 案例\n专家经验与隐性知识', '#EFF5F9', NAVY),
        (27, 22, '工业智能体与技能', '检索 · 诊断 · 计算 · 生成\n多智能体工作流编排\n工具 / API / 模型调用', '#E8F1F8', BLUE),
        (51, 23, '场景工作流', '点检检修 · 质量 8D\n工艺优化 · 排产跟单\n安全合规 · 研发设计', '#FDF1E8', ORANGE),
        (76, 22, '经营结果', '提效 · 提质 · 降本\n交付 · 安全 · 知识沉淀\n可量化、可复盘、可复制', '#0B2239', NAVY),
    ]
    for i,(x,w,title,body,fc,ec) in enumerate(cols):
        dark = (i==3)
        box(ax,x,35,w,53,'',fc=fc, ec=ec if not dark else fc, lw=1.0, radius=2.2)
        ax.text(x+2.2, 80.5, f'0{i+1}', fontsize=15, color=(AMBER if dark else ORANGE), fontweight='bold', va='center')
        ax.text(x+2.2, 71.5, title, fontsize=10.2, color=('white' if dark else NAVY), fontweight='bold', va='center')
        ax.text(x+2.2, 52, body, fontsize=7.6, color=('#D6E3ED' if dark else TEXT), va='center', linespacing=1.6)
        if i < 3:
            arrow(ax, x+w+0.6, 61.5, x+w+3.8, 61.5, lw=1.8, ms=10)
    # foundation
    box(ax,2,6,96,19,'',fc=LIGHT2, ec=BORDER, lw=0.8, radius=1.8)
    ax.text(4, 17.4, '可信底座', fontsize=8.8, color=NAVY, fontweight='bold', va='center')
    ax.text(18, 17.4, '统一身份  ·  角色权限  ·  数据分类分级  ·  全链路审计  ·  模型评测  ·  人工审批  ·  结果可追溯',
            fontsize=7.6, color=TEXT, va='center')
    ax.text(4, 10.2, '反馈闭环', fontsize=8.8, color=ORANGE, fontweight='bold', va='center')
    ax.text(18, 10.2, '每次执行结果、人工修订与异常处置回流为数据与知识资产，推动下一次任务更准确、更可复用。',
            fontsize=7.6, color=MUTED, va='center')
    save(fig, 'fig1_value_logic.png')

# ---------------- Doc 1: evolution stages ----------------
def fig_stages():
    fig, ax = newfig(6.9, 3.55)
    stages = [
        (3, 22, '工具化', '问答、写作、翻译', '个人效率', '#E9F1F7', BLUE, 25),
        (27, 22, '场景化', '质量、设备、工艺闭环', '团队效率', '#DDECF6', BLUE, 39),
        (51, 22, '平台化', '知识、技能、连接器复用', '组织能力', '#FCE9DA', ORANGE, 53),
        (75, 22, '生态化', '行业模型、应用市场、伙伴', '产业协同', '#F7D9BF', ORANGE, 67),
    ]
    # ascending step outline
    pts=[]
    for i,(x,w,*_) in enumerate(stages):
        y0 = 20 + i*10
        pts += [(x-1.5, y0), (x-1.5, y0+27), (x+w+1.5, y0+27), (x+w+1.5, y0+17)]
    base_y = 20
    ax.plot([2,98],[18,18], color=BORDER, lw=0.8)
    for i,(x,w,title,body,outcome,fc,ec,val) in enumerate(stages):
        y = 21 + i*10
        box(ax, x, y, w, 25, '', fc=fc, ec='white', lw=1.2, radius=2.0)
        ax.text(x+2, y+19, f'0{i+1}', fontsize=10.5, color=ec, fontweight='bold', va='center')
        ax.text(x+2, y+12.5, title, fontsize=12.3, color=NAVY, fontweight='bold', va='center')
        ax.text(x+2, y+5.6, body, fontsize=7.1, color=TEXT, va='center')
        # outcome labels above each platform
        ax.text(x+w/2, y+29.5, outcome, fontsize=7.3, color=ec, ha='center', va='bottom', fontweight='bold')
    # arrow progression
    arrow(ax, 4, 12, 96, 12, color=ORANGE, lw=1.3, ms=8)
    ax.text(50, 6.6, '价值释放范围：从“一个人更快”走向“一个组织更聪明”',
            fontsize=8.2, color=MUTED, ha='center', va='center')
    ax.text(2, 96, '工业AI应用的四个阶段', fontsize=7.5, color=MUTED, va='top')
    save(fig, 'fig1_stages.png')

# ---------------- Doc 2: architecture ----------------
def fig_architecture():
    fig, ax = newfig(6.9, 5.25)
    ax.text(2, 98.0, '工业AI工作台参考架构', fontsize=10.3, color=NAVY, fontweight='bold', va='top')
    ax.text(2, 93.6, '一个统一入口  ·  五类能力中心  ·  N 个工业场景', fontsize=7.8, color=MUTED, va='top')
    layers = [
        (68.0, 15.0, '体验层', '#FDF1E8', ORANGE, [
            '统一工作台门户\n任务 · 消息 · 待办', '角色工作空间\n岗位视图与驾驶舱', '应用中心\n场景应用与技能', '多端协同\n桌面 · 移动 · 大屏']),
        (50.5, 15.0, '智能体层', '#E8F1F8', BLUE, [
            '对话式任务助理\n理解意图 · 调用工具', '多智能体协同\n规划 · 执行 · 校验', '技能工厂\nSOP / 分析 / 文档', '流程与审批\nHuman-in-the-loop']),
        (33.0, 15.0, '知识数据层', '#E6F3F2', CYAN, [
            '工业知识库\n手册 · 图纸 · 案例', '数据语义与指标\n设备 · 物料 · 工艺', '主数据与质量\n对象 · 关系 · 口径', '检索与推理\n向量 · 图谱 · SQL']),
        (17.5, 13.0, '模型层', '#E9EDF3', BLUE, [
            '多模型网关\n路由 · 配额 · 审计', '通用大模型\n推理 · 生成 · 多模态', '工业小模型\n视觉 · 时序 · 预测', '边缘推理\n低时延 · 数据不出厂']),
        (0.8, 14.0, '连接层', '#EEF2F5', NAVY, [
            '业务系统\nPLM · ERP · MES', '质量与资产\nQMS · EAM · WMS', '现场与设备\nSCADA · PLC · 传感器', '协议与接口\nOPC UA · MQTT · MCP']),
    ]
    left=15.0; right=98.0; gap=2.2; w=19.1
    for (y,h,label,fc,accent,items) in layers:
        # layer label
        box(ax, 1.5, y, 11.3, h, label, fc=accent, ec=accent, tc='white', fs=8.5, bold=True, radius=1.4)
        # row band
        box(ax, left-0.6, y, right-left+1.2, h, '', fc='#F8FAFC', ec=BORDER, lw=0.7, radius=1.3)
        for i,item in enumerate(items):
            x=left+i*(w+gap)
            box(ax,x,y+1.3,w,h-2.6,item,fc=fc,ec='white',lw=1.0,radius=1.1,fs=7.1,tc=TEXT)
        # vertical double arrow at right edge
        if y>3:
            arrow(ax, 99.1, y-0.5, 99.1, y-3.2, color=accent, lw=0.7, ms=5, style='<|-|>', alpha=0.65)
    # governance band (below subtitle)
    box(ax, 1.5, 86.4, 96.5, 5.0, '', fc=NAVY, ec=NAVY, radius=1.2, z=3)
    ax.text(4.0, 88.9, '横向治理', fontsize=7.0, color=AMBER, fontweight='bold', va='center', zorder=6)
    ax.text(13.0, 88.9, '统一身份  ·  角色权限  ·  全链路审计  ·  数据分类分级  ·  模型评测  ·  安全与合规',
            fontsize=6.9, color='white', va='center', zorder=6)
    save(fig, 'fig2_architecture.png')

# ---------------- Doc 2: capability readiness matrix ----------------
def fig_capability_matrix():
    fig, ax = newfig(6.9, 5.0)
    ax.text(2, 98.6, '现有能力就绪度（规划口径）', fontsize=9.8, color=NAVY, fontweight='bold', va='top')
    rows = [
        ('统一对话与任务执行', 0, '安装包/代码'),
        ('多模型接入与路由', 0, '安装包/代码'),
        ('知识与文件工作区', 0, '安装包/代码'),
        ('技能 / 应用中心', 0, '安装包/代码'),
        ('服务连接器 / MCP', 0, '安装包/代码'),
        ('多格式交付与预览', 0, '安装包/代码'),
        ('过程可观测与人工审批', 0, '安装包/代码'),
        ('本地执行与工作区', 0, '安装包/代码'),
        ('工业连接与边缘', 2, '需重点建设'),
        ('知识与语义资产', 1, '需轻量适配'),
        ('模型与技能', 1, '需轻量适配'),
        ('工程验证与受控执行', 2, '需重点建设'),
        ('治理、审计与成本', 2, '需重点建设'),
        ('场景资产与交付方法论', 3, '规划中'),
        ('行业模型与生态协同', 3, '规划中'),
    ]
    # colored legend
    legend = [('已实现','#2E806B'),('轻量适配','#1F5D8C'),('重点建设','#E07B39'),('规划中','#9FB0BF')]
    lx = 2.0
    for label, color in legend:
        ax.add_patch(Circle((lx+0.6, 93.2), 0.95, facecolor=color, edgecolor='none', zorder=5))
        ax.text(lx+2.2, 93.2, label, fontsize=6.6, color=MUTED, va='center')
        lx += 14.0
    start_y = 83.0; row_h = 4.75
    cols = ['已实现', '轻量适配', '重点建设', '规划中']
    col_x = [54, 66.5, 79, 91.5]
    for j,c in enumerate(cols):
        ax.text(col_x[j], 86.7, c, fontsize=6.9, color=MUTED, ha='center', va='bottom')
    ax.plot([2,98],[85.4,85.4], color=BORDER, lw=0.8)
    colors = ['#2E806B', '#1F5D8C', '#E07B39', '#9FB0BF']
    for i,(name,stage,note) in enumerate(rows):
        y = start_y - i*row_h
        if i % 2 == 1:
            ax.add_patch(Rectangle((2,y-1.95),96,4.35,facecolor='#F7F9FB',edgecolor='none',zorder=1))
        ax.text(3.3, y, name, fontsize=6.9, color=TEXT, va='center', zorder=3)
        ax.text(35.0, y, note, fontsize=6.0, color=MUTED, va='center', zorder=3)
        for j in range(4):
            if j == stage:
                ax.add_patch(Circle((col_x[j],y), 0.95, facecolor=colors[j], edgecolor='none', zorder=4))
            else:
                ax.add_patch(Circle((col_x[j],y), 0.48, facecolor='#DCE4EB', edgecolor='none', zorder=4))
    for x in [47.5, 60.8, 73.3, 85.8]:
        ax.plot([x,x],[9,85], color='#EEF2F5', lw=0.5, zorder=1)
    ax.text(2, 3.0, '注：基于现有AI教育工作台1.3.0安装包的产品分析与工业场景差距评估；"安装包/代码"表示功能已在构建物中确认，非生产环境端到端验证。',
            fontsize=5.5, color=MUTED, va='bottom')
    save(fig, 'fig2_capability_matrix.png')

# ---------------- Doc 3: scenario matrix ----------------
def fig_scenario_matrix():
    fig = plt.figure(figsize=(6.9, 4.3), facecolor='white')
    ax = fig.add_axes([0.07,0.15,0.61,0.82])
    ax.set_xlim(0,100); ax.set_ylim(0,100)
    ax.add_patch(Rectangle((62,55),38,45, facecolor='#EEF7F2', edgecolor='none', zorder=0))
    ax.add_patch(Rectangle((62,0),38,55, facecolor='#F4F8FC', edgecolor='none', zorder=0))
    ax.add_patch(Rectangle((0,0),62,55, facecolor='#F7F9FB', edgecolor='none', zorder=0))
    ax.set_xticks([0,20,40,60,80,100]); ax.set_yticks([0,20,40,60,80,100])
    ax.tick_params(labelsize=6.2, colors=MUTED, length=0, pad=2)
    for sp in ['top','right']: ax.spines[sp].set_visible(False)
    for sp in ['left','bottom']: ax.spines[sp].set_color('#C9D4DE')
    ax.grid(color='#E7EDF2', lw=0.5, zorder=1)
    ax.axvline(62, color='#B9C7D3', lw=0.8, ls=(0,(4,3)), zorder=2)
    ax.axhline(55, color='#B9C7D3', lw=0.8, ls=(0,(4,3)), zorder=2)
    ax.set_xlabel('业务价值 / 痛点强度  →', fontsize=6.8, color=MUTED, labelpad=4)
    ax.set_ylabel('落地可行性  →\n（数据就绪 × 集成可控 × 风险可控）', fontsize=6.8, color=MUTED, labelpad=4)
    ax.text(98, 98, '立即启动', fontsize=7.4, color=GREEN, fontweight='bold', ha='right', va='top', zorder=5)
    ax.text(2, 98, '快速试点', fontsize=7.4, color=ORANGE, fontweight='bold', ha='left', va='top', zorder=5)
    ax.text(98, 2, '重点培育', fontsize=7.4, color=BLUE, fontweight='bold', ha='right', va='bottom', zorder=5)
    ax.text(2, 2, '观察储备', fontsize=7.4, color='#7B8B99', fontweight='bold', ha='left', va='bottom', zorder=5)
    pts = [
        (91, 78, 620, '1', ORANGE),
        (86, 64, 680, '2', ORANGE),
        (74, 88, 540, '3', ORANGE),
        (67, 93, 440, '4', ORANGE),
        (81, 82, 480, '5', ORANGE),
        (82, 46, 520, '6', BLUE),
        (72, 38, 400, '7', BLUE),
        (43, 22, 340, '8', '#8FA0AF'),
    ]
    for x,y,sz,num,color in pts:
        ax.scatter([x],[y], s=sz, color=color, alpha=0.92, edgecolor='white', linewidth=1.3, zorder=4)
        ax.text(x, y-0.5, num, fontsize=7.2, color='white', fontweight='bold', ha='center', va='center', zorder=6)
    # legend panel
    lax = fig.add_axes([0.71,0.13,0.275,0.80]); lax.set_xlim(0,100); lax.set_ylim(0,100); lax.axis('off')
    lax.add_patch(FancyBboxPatch((1,1),98,97,boxstyle='round,pad=0,rounding_size=2.5',facecolor='#F7F9FB',edgecolor='#D9E2EA',lw=0.7))
    lax.text(8,92,'场景清单',fontsize=7.8,color=NAVY,fontweight='bold',va='center')
    lax.text(8,84,'编号 / 场景',fontsize=6.0,color=MUTED,va='center')
    lax.text(93,84,'优先级',fontsize=6.0,color=MUTED,va='center',ha='right')
    legend = [
        ('1','设备点检与检修','P0',ORANGE),
        ('2','质量分析与 8D','P0',ORANGE),
        ('3','工艺 SOP 助手','P0',ORANGE),
        ('4','生产报表 / 班前会','P0',ORANGE),
        ('5','安全培训与合规','P0',ORANGE),
        ('6','供应链齐套跟单','P1',BLUE),
        ('7','能耗优化','P1',BLUE),
        ('8','研发设计辅助','P2','#8FA0AF'),
    ]
    for i,(num,name,pri,color) in enumerate(legend):
        y = 73 - i*8.2
        lax.add_patch(Circle((11,y),2.5,facecolor=color,edgecolor='none'))
        lax.text(11,y-0.3,num,fontsize=5.8,color='white',ha='center',va='center',fontweight='bold')
        lax.text(17,y,name,fontsize=6.5,color=TEXT,va='center')
        lax.text(93,y,pri,fontsize=6.2,color=color,va='center',ha='right',fontweight='bold')
    lax.text(8,8,'P0 立即启动 · P1 重点培育 · P2 观察储备',fontsize=5.2,color=MUTED,va='center')
    path=os.path.join(OUT,'fig3_scenario_matrix.png')
    fig.savefig(path,dpi=300,facecolor='white',bbox_inches='tight',pad_inches=0.04); plt.close(fig); print('saved',path)

# ---------------- Doc 3: roadmap ----------------
def fig_roadmap():
    fig = plt.figure(figsize=(6.9,3.95), facecolor='white')
    ax = fig.add_axes([0.155,0.16,0.825,0.74])
    ax.set_xlim(0,36); ax.set_ylim(0,5.6); ax.invert_yaxis()
    for s in ['top','right','left']: ax.spines[s].set_visible(False)
    ax.spines['bottom'].set_color('#C9D4DE')
    ax.tick_params(axis='x', labelsize=6.5, colors=MUTED, length=0)
    ax.set_xticks([0,6,12,18,24,30,36]); ax.set_xticklabels(['T0','M6','M12','M18','M24','M30','M36'])
    ax.set_yticks([0.7,1.6,2.5,3.4,4.3]); ax.set_yticklabels(['平台底座','数据与知识','场景应用','生态与商业','组织与治理'], fontsize=7.4, color=TEXT)
    # phase bands
    ax.axvspan(0,6,color='#FBEEE4',alpha=0.8,zorder=0)
    ax.axvspan(6,18,color='#EEF5FB',alpha=0.9,zorder=0)
    ax.axvspan(18,36,color='#F2F5F8',alpha=0.9,zorder=0)
    ax.text(3,5.35,'阶段一  验证',ha='center',fontsize=7.8,color=ORANGE,fontweight='bold')
    ax.text(12,5.35,'阶段二  复制',ha='center',fontsize=7.8,color=BLUE,fontweight='bold')
    ax.text(27,5.35,'阶段三  规模化',ha='center',fontsize=7.8,color=NAVY,fontweight='bold')
    rows = {
        0.7: [(0,6,'多租户 · 权限 · 审计','#F5C7A8',NAVY),(6,12,'工业连接器与知识引擎','#F6D5BC',TEXT),(18,18,'边缘 · 多工厂 · SLA','#F8E4D4',TEXT)],
        1.6: [(0,6,'试点数据治理','#BFD8EA',TEXT),(6,12,'语义模型与知识运营','#9CC2DD',TEXT),(18,18,'数据飞轮 · 行业数据集','#C9DDEA',TEXT)],
        2.5: [(0,6,'2 个灯塔场景 MVP','#F5C7A8',NAVY),(6,12,'5–8 个可复制场景包','#F6D5BC',TEXT),(18,18,'场景工厂 · 批量复制','#F8E4D4',TEXT)],
        3.4: [(0,6,'标杆客户 · 价值基线','#BFD8EA',TEXT),(6,12,'伙伴 · 交付体系','#9CC2DD',TEXT),(18,18,'应用市场 · 订阅','#C9DDEA',TEXT)],
        4.3: [(0,6,'CoE · 流程 · 指标','#D9E2EA',TEXT),(6,12,'运营机制 · 认证','#C6D3DE',TEXT),(18,18,'规模化组织 · 标准','#B5C5D2',TEXT)],
    }
    for y,segs in rows.items():
        for x,w,label,fc,tc in segs:
            ax.add_patch(FancyBboxPatch((x+0.25,y-0.28),w-0.5,0.56,boxstyle='round,pad=0,rounding_size=0.12',
                                        facecolor=fc,edgecolor='white',lw=1.0,zorder=3))
            ax.text(x+w/2,y,label,ha='center',va='center',fontsize=5.4,color=tc,zorder=4,fontweight='bold')
    # milestones
    milestones=[(6,'M1 场景验证'),(12,'M2 复制手册'),(18,'M3 规模拐点'),(30,'M4 生态收益')]
    for x,label in milestones:
        ax.axvline(x,color='#9FB0BF',lw=0.7,ls=(0,(3,3)),zorder=1)
        ax.scatter([x],[5.6],marker='D',s=22,color=ORANGE,zorder=6,clip_on=False)
        ax.text(x,5.86,label,ha='center',va='bottom',fontsize=5.8,color=ORANGE,fontweight='bold')
    ax.set_ylim(5.95,-0.2)
    # gate labels at top
    ax.text(0,5.9,'T0 = 项目启动',fontsize=5.7,color=MUTED,va='bottom')
    fig.subplots_adjust(left=0.13,right=0.98,top=0.82,bottom=0.16)
    path=os.path.join(OUT,'fig3_roadmap.png')
    fig.savefig(path,dpi=300,facecolor='white',bbox_inches='tight',pad_inches=0.04); plt.close(fig); print('saved',path)

# ---------------- Doc 3: 90-day plan ----------------
def fig_90day():
    fig, ax = newfig(6.9, 2.95)
    ax.text(2, 97, '90 天启动冲刺：从立项到可复盘的首批闭环', fontsize=9.6, color=NAVY, fontweight='bold', va='top')
    steps=[
        ('S1', '第 1–2 周', '定基线', '场景立项\n数据盘点\n价值基线', '#E8F1F8', BLUE),
        ('S2', '第 3–6 周', '搭底座', '环境与权限\n系统对接\n知识与技能', '#DDECF6', BLUE),
        ('S3', '第 7–10 周', '跑闭环', '2 个场景 MVP\n人工审批\n试点用户', '#FCE9DA', ORANGE),
        ('S4', '第 11–13 周', '评效果', '指标复盘\nROI 测算\n规模化方案', '#F7D9BF', ORANGE),
    ]
    x0=2; w=22.6; gap=2.0
    for i,(sid,weeks,title,body,fc,ec) in enumerate(steps):
        x=x0+i*(w+gap)
        # card
        box(ax,x,20,w,64,'',fc=fc,ec='white',lw=1.2,radius=2.2)
        ax.text(x+2.2,76.5,sid,fontsize=13,color=ec,fontweight='bold',va='center')
        ax.text(x+w-2.2,76.5,weeks,fontsize=7.0,color=MUTED,ha='right',va='center')
        ax.text(x+2.2,65,title,fontsize=12.5,color=NAVY,fontweight='bold',va='center')
        ax.text(x+2.2,44,body,fontsize=7.5,color=TEXT,va='center',linespacing=1.55)
        if i<3:
            arrow(ax,x+w+0.4,52,x+w+gap-0.4,52,color=ORANGE,lw=1.4,ms=7)
    # gate strip
    ax.plot([2,98],[13,13],color=BORDER,lw=0.8)
    ax.text(2,7,'阶段门',fontsize=7.3,color=ORANGE,fontweight='bold',va='center')
    ax.text(11.5,7,'Go / No-Go 依据：价值基线是否清晰 · 数据是否可用 · 场景负责人是否到位 · 安全与权限是否过关',
            fontsize=6.8,color=MUTED,va='center')
    save(fig, 'fig3_90day.png')

if __name__ == '__main__':
    fig_value_logic()
    fig_stages()
    fig_architecture()
    fig_capability_matrix()
    fig_scenario_matrix()
    fig_roadmap()
    fig_90day()

# ---------------- Doc 2: 1+1+5+N operating architecture ----------------
def fig_1plus1plus5():
    fig, ax = newfig(6.9, 4.55)
    ax.text(2, 98.5, '工业AI工作台总体架构：1 + 1 + 5 + N', fontsize=10.4, color=NAVY, fontweight='bold', va='top')
    ax.text(2, 93.5, '一个统一入口 · 一套可信底座 · 五类能力中心 · N 个工业场景', fontsize=7.6, color=MUTED, va='top')

    # 1 unified entrance
    box(ax, 2, 73.5, 96, 13.0, '', fc=NAVY, ec=NAVY, radius=2.0)
    ax.text(4.2, 83.0, '1', fontsize=19, color=AMBER, fontweight='bold', va='center')
    ax.text(8.2, 83.4, '个统一入口', fontsize=8.8, color='white', fontweight='bold', va='center')
    ax.text(30, 83.4, '任务工作台  ·  角色空间  ·  应用中心  ·  多端协同', fontsize=7.2, color='#D5E3ED', va='center')
    ax.text(4.2, 77.2, '以任务单为主线，按岗位组织任务、待办、知识与交付物', fontsize=6.6, color='#9EB7C9', va='center')

    # 5 capability centers
    ax.text(2, 68.8, '5 类能力中心', fontsize=7.6, color=ORANGE, fontweight='bold', va='center')
    centers = [
        ('任务与对话中心', '任务单 · 对话\n审批 · 回执', '#FDF1E8', ORANGE),
        ('知识与数据中心', '知识库 · 语义\n指标 · 数据血缘', '#E6F3F2', CYAN),
        ('智能体与技能中心', '技能包 · 编排\n工具 · 评测', '#E8F1F8', BLUE),
        ('应用中心', '角色应用 · 场景包\n待办 · 看板', '#E8F1F8', BLUE),
        ('交付与运营中心', '报告 · 表单\n价值 · 审计', '#FDF1E8', ORANGE),
    ]
    x0=2; w=18.2; gap=1.75; y=38.0; h=26.5
    for i,(title,body,fc,accent) in enumerate(centers):
        x=x0+i*(w+gap)
        box(ax, x, y, w, h, '', fc='white', ec=BORDER, lw=0.8, radius=1.4)
        # top accent strip
        ax.add_patch(FancyBboxPatch((x+0.4,y+h-2.2),w-0.8,1.7,boxstyle='round,pad=0,rounding_size=0.8',facecolor=accent,edgecolor='none',zorder=4))
        ax.text(x+w/2, y+h-7.0, title, fontsize=7.6, color=NAVY, fontweight='bold', ha='center', va='center', zorder=5)
        ax.text(x+w/2, y+8.0, body, fontsize=6.3, color=TEXT, ha='center', va='center', linespacing=1.5, zorder=5)
        # arrow from entrance to center
        arrow(ax, x+w/2, 73.2, x+w/2, 65.2, color='#B7C6D3', lw=0.8, ms=5, alpha=0.9)
        # arrow from center to base
        arrow(ax, x+w/2, 37.5, x+w/2, 34.8, color='#B7C6D3', lw=0.8, ms=5, alpha=0.9)

    # 1 trusted base
    box(ax, 2, 20.0, 96, 17.0, '', fc=LIGHT2, ec=BORDER, lw=0.8, radius=1.6)
    ax.text(4.2, 31.6, '1', fontsize=17, color=BLUE, fontweight='bold', va='center')
    ax.text(7.4, 31.9, '套可信底座', fontsize=8.4, color=NAVY, fontweight='bold', va='center')
    ax.text(4.2, 24.8, '模型 · 知识 · 连接 · 治理', fontsize=6.4, color=MUTED, va='center')
    modules = [('模型网关', '路由 / 评测 / 配额'), ('知识数据', '语义 / 指标 / 检索'), ('连接器', '系统 / 协议 / MCP'), ('治理与安全', '权限 / 审计 / 成本')]
    mx=24.5; mw=17.0; mg=1.6
    for i,(title,sub) in enumerate(modules):
        x=mx+i*(mw+mg)
        box(ax, x, 22.0, mw, 10.7, '', fc='white', ec='white', lw=0.8, radius=1.1)
        ax.text(x+mw/2, 28.0, title, fontsize=6.9, color=NAVY, fontweight='bold', ha='center', va='center')
        ax.text(x+mw/2, 24.7, sub, fontsize=5.6, color=MUTED, ha='center', va='center')

    # N scenarios
    box(ax, 2, 2.0, 96, 13.5, '', fc='#FDF1E8', ec='#F0D8C7', lw=0.8, radius=1.5)
    ax.text(4.2, 9.4, 'N', fontsize=17, color=ORANGE, fontweight='bold', va='center')
    ax.text(7.8, 9.7, '个工业场景', fontsize=8.4, color=NAVY, fontweight='bold', va='center')
    scenarios=['设备点检','质量 8D','工艺 SOP','生产报表','安全培训','供应链','能耗优化','研发辅助']
    sx=27.0; sw=8.0; sg=0.65
    for i,s in enumerate(scenarios):
        x=sx+i*(sw+sg)
        box(ax, x, 5.5, sw, 7.4, '', fc='white', ec='white', lw=0.6, radius=0.9)
        ax.text(x+sw/2, 9.2, s, fontsize=5.8, color=TEXT, ha='center', va='center')
    arrow(ax, 50, 19.6, 50, 16.2, color='#B7C6D3', lw=0.8, ms=5, alpha=0.9)
    save(fig, 'fig2_operating_architecture.png')

if __name__ == '__main__':
    fig_1plus1plus5()
