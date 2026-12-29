# -*- coding: utf-8 -*-
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1654, 2339
S = 2
C_BG1 = (5, 20, 32)
C_BG2 = (11, 41, 59)
C_ORANGE = (224, 123, 57)
C_AMBER = (242, 163, 58)
C_WHITE = (244, 248, 251)
C_MUTED = (148, 169, 184)
C_LINE = (87, 120, 141)

FONT_BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
FONT_REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
FONT_LATIN = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_LATIN_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

def f(size, bold=True, latin=False):
    path = (FONT_LATIN if bold else FONT_LATIN_REG) if latin else (FONT_BOLD if bold else FONT_REG)
    return ImageFont.truetype(path, int(size*S), index=0)

def t(draw, xy, text, font, fill, anchor="la", spacing=0):
    x, y = xy[0]*S, xy[1]*S
    draw.text((x, y), text, font=font, fill=fill, anchor=anchor)

def gear_points(cx, cy, r_outer, r_inner, teeth=18, tooth_ratio=0.42, phase=0):
    pts=[]
    step=2*math.pi/teeth
    for i in range(teeth):
        a0=phase+i*step
        a1=a0+step*tooth_ratio/2
        a2=a0+step*tooth_ratio
        a3=a0+step*tooth_ratio*1.45
        a4=a0+step*tooth_ratio*1.9
        a5=a0+step
        pts += [(cx+r_outer*math.cos(a0), cy+r_outer*math.sin(a0)),
                (cx+r_inner*math.cos(a1), cy+r_inner*math.sin(a1)),
                (cx+r_inner*math.cos(a2), cy+r_inner*math.sin(a2))]
    return pts

def make_cover(no, kicker, title1, title2, desc, center, nodes, outpath, en_title):
    # base gradient
    y = np.linspace(0, 1, H*S)[:, None]
    x = np.linspace(0, 1, W*S)[None, :]
    base = np.zeros((H*S, W*S, 3), dtype=np.float32)
    for i in range(3):
        base[:,:,i] = C_BG1[i]*(1-y) + C_BG2[i]*y
    # radial glow upper right
    xx, yy = np.meshgrid(np.linspace(-1, 1, W*S), np.linspace(-1, 1, H*S))
    glow = np.exp(-(((xx-0.4)/0.75)**2 + ((yy+0.35)/0.55)**2))
    for i in range(3):
        base[:,:,i] += glow * np.array([8, 22, 30])[i]
    img = Image.fromarray(np.clip(base,0,255).astype(np.uint8), 'RGB').convert('RGBA')

    layer = Image.new('RGBA', img.size, (0,0,0,0))
    d = ImageDraw.Draw(layer)

    # blueprint grid
    for gx in range(0, W+1, 78):
        d.line([(gx*S,0),(gx*S,H*S)], fill=(125,160,185,10), width=1*S)
    for gy in range(0, H+1, 78):
        d.line([(0,gy*S),(W*S,gy*S)], fill=(125,160,185,10), width=1*S)
    # diagonal fine lines
    for k in range(-H, W+H, 390):
        d.line([(k*S,0),((k+H)*S,H*S)], fill=(125,160,185,7), width=1*S)

    # big faint circle
    d.ellipse([(W-540)*S,(360)*S,(W+560)*S,(1460)*S], outline=(140,175,200,16), width=2*S)
    d.ellipse([(W-360)*S,(540)*S,(W+380)*S,(1280)*S], outline=(140,175,200,12), width=1*S)

    # top-left brand
    d.rounded_rectangle([(86)*S,(84)*S,(148)*S,(146)*S], radius=14*S, fill=C_ORANGE)
    t(d, (117,116), "AI", f(27,True), (8,25,37), anchor="mm")
    t(d, (168,88), "工业AI工作台", f(27,True), C_WHITE)
    t(d, (169,126), "INDUSTRIAL AI WORKBENCH", f(11.5,False,True), (137,161,178))
    # top-right series
    t(d, (W-88,94), f"PLANNING SERIES  0{no} / 03", f(13,True,True), C_ORANGE, anchor="ra")
    t(d, (W-88,124), "2026.12", f(13,False,True), (137,161,178), anchor="ra")

    # left accent line
    d.rectangle([(88)*S,(432)*S,(94)*S,(804)*S], fill=C_ORANGE)

    # kicker and title
    t(d, (120,438), kicker, f(21,True), C_AMBER)
    # title in two lines
    t(d, (116,500), title1, f(106,True), C_WHITE)
    t(d, (116,636), title2, f(112,True), C_WHITE)
    # thin line
    d.line([(120*S,824*S),(460*S,824*S)], fill=C_ORANGE, width=4*S)
    t(d, (120,850), desc, f(24,False), (188,205,216))
    # english
    t(d, (120,900), en_title, f(12,False,True), (116,143,162))

    # --- lower illustration: gear + nodes ---
    cx, cy, r = 1130, 1540, 265
    # connection lines to nodes
    node_positions = [(255,1280),(600,1200),(1400,1210),(1480,1530),(1280,1900),(620,1900)]
    for (nx, ny) in node_positions:
        d.line([(cx*S,cy*S),(nx*S,ny*S)], fill=(124,162,187,85), width=2*S)
        # midpoint glow dot
        mx,my=(cx+nx)/2,(cy+ny)/2
        d.ellipse([(mx-3)*S,(my-3)*S,(mx+3)*S,(my+3)*S], fill=(224,123,57,150))

    # outer gear
    pts = gear_points(cx*S, cy*S, r*S, (r-30)*S, teeth=18, tooth_ratio=0.48)
    d.polygon(pts, fill=(9,29,44,235))
    d.line(pts+[pts[0]], fill=(164,190,208,92), width=3*S)
    # inner rings
    d.ellipse([(cx-r+58)*S,(cy-r+58)*S,(cx+r-58)*S,(cy+r-58)*S], outline=(224,123,57,190), width=3*S)
    d.ellipse([(cx-r+82)*S,(cy-r+82)*S,(cx+r-82)*S,(cy+r-82)*S], outline=(150,180,200,60), width=2*S)
    # dashed ring
    for a in range(0, 360, 12):
        a0=math.radians(a); a1=math.radians(a+5)
        rr=r-110
        d.line([((cx+rr*math.cos(a0))*S,(cy+rr*math.sin(a0))*S),((cx+rr*math.cos(a1))*S,(cy+rr*math.sin(a1))*S)], fill=(180,205,220,80), width=2*S)
    # center label
    if len(center)<=2:
        t(d, (cx,cy-4), center, f(92,True), C_WHITE, anchor="mm")
    else:
        t(d, (cx,cy-6), center, f(54,True), C_WHITE, anchor="mm")
    t(d, (cx,cy+70), "INDUSTRIAL INTELLIGENCE", f(9,False,True), (145,172,190), anchor="mm")

    # node cards
    for (nx, ny), label in zip(node_positions, nodes):
        w, h = 184, 62
        d.rounded_rectangle([(nx-w/2)*S,(ny-h/2)*S,(nx+w/2)*S,(ny+h/2)*S], radius=12*S, fill=(10,31,47,245), outline=(60,96,119,255), width=2*S)
        d.ellipse([(nx-w/2+20)*S,(ny-6)*S,(nx-w/2+32)*S,(ny+6)*S], fill=C_ORANGE)
        t(d, (nx-w/2+46,ny-1), label, f(21,True), C_WHITE, anchor="lm")

    # bottom line and metadata
    d.line([(88*S,2140*S),((W-88)*S,2140*S)], fill=(90,122,143,110), width=2*S)
    t(d, (88,2176), "工业AI工作台规划组", f(19,True), C_WHITE)
    t(d, (88,2212), "2026年12月  ·  V1.0  ·  内部讨论稿", f(13,False), (130,154,171))
    current = {1:'01  建设意义', 2:'02  整体规划与能力', 3:'03  下一步拓展规划'}[no]
    t(d, (W-88,2176), current, f(13,True), C_ORANGE, anchor="ra")
    t(d, (W-88,2212), "三册系列  /  从判断到蓝图，再到行动路线", f(12,False), (130,154,171), anchor="ra")

    img = Image.alpha_composite(img, layer).convert("RGB")
    img = img.resize((W, H), Image.LANCZOS)
    os.makedirs(os.path.dirname(outpath), exist_ok=True)
    img.save(outpath, quality=95)
    print('saved', outpath)

if __name__ == '__main__':
    base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    assets = os.path.join(base, 'assets')
    make_cover(1, "规划系列  /  第 1 册", "工业AI工作台", "建设意义",
               "从单点工具试点，走向可复用、可治理、可规模化的工业智能底座",
               "价值", ["提效", "提质", "降本", "控险", "传承", "创新"],
               os.path.join(assets,'cover_01.png'),
               "THE CASE FOR AN INDUSTRIAL AI WORKBENCH")
    make_cover(2, "规划系列  /  第 2 册", "工业AI工作台", "整体规划与能力",
               "一个入口、一套底座、五类中心、N 个场景：把能力做成可交付的系统",
               "平台", ["模型", "知识", "智能体", "连接", "应用", "治理"],
               os.path.join(assets,'cover_02.png'),
               "BLUEPRINT & CURRENT CAPABILITIES")
    make_cover(3, "规划系列  /  第 3 册", "工业AI工作台", "下一步拓展规划",
               "以场景为牵引，以数据与智能体为飞轮，分三阶段走向规模化复制",
               "拓展", ["场景", "数据", "模型", "生态", "组织", "规模化"],
               os.path.join(assets,'cover_03.png'),
               "THE NEXT-STAGE EXPANSION ROADMAP")
