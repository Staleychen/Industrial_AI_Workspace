# -*- coding: utf-8 -*-
"""Reusable report toolkit for the Industrial AI Workbench document series."""
import os, re, json
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.enum.section import WD_SECTION_START
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.text import WD_BREAK

# ---------- palette ----------
NAVY = "0B2239"
NAVY_2 = "143A59"
BLUE = "1F5D8C"
CYAN = "1B8A9A"
ORANGE = "E07B39"
AMBER = "F2A33A"
TEXT = "22303C"
MUTED = "5B6B7A"
LIGHT = "F2F6F9"
LIGHT_2 = "E8F0F5"
BORDER = "D9E2EA"
WHITE = "FFFFFF"

BODY_FONT = "宋体"
HEAD_FONT = "微软雅黑"
LATIN_FONT = "Calibri"

def _rgb(hexstr):
    return RGBColor.from_string(hexstr.replace('#',''))

def _set_run_font(run, name=None, east=None, size=None, bold=None, color=None, italic=None):
    if name:
        run.font.name = name
        run._element.get_or_add_rPr().rFonts.set(qn('w:ascii'), name)
        run._element.get_or_add_rPr().rFonts.set(qn('w:hAnsi'), name)
    if east:
        run._element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'), east)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if color:
        run.font.color.rgb = _rgb(color)
    if italic is not None:
        run.italic = italic

TCPR_AFTER_SHD = ('w:noWrap','w:tcMar','w:textDirection','w:tcFitText','w:vAlign','w:hideMark','w:headers','w:cellIns','w:cellDel','w:cellMerge','w:tcPrChange')
TCPR_AFTER_BORDERS = ('w:shd',) + TCPR_AFTER_SHD
TCPR_AFTER_MAR = ('w:textDirection','w:tcFitText','w:vAlign','w:hideMark','w:headers','w:cellIns','w:cellDel','w:cellMerge','w:tcPrChange')
PPR_AFTER_PBDR = ('w:shd','w:tabs','w:suppressAutoHyphens','w:kinsoku','w:wordWrap','w:overflowPunct','w:topLinePunct','w:autoSpaceDE','w:autoSpaceDN','w:bidi','w:adjustRightInd','w:snapToGrid','w:spacing','w:ind','w:contextualSpacing','w:mirrorIndents','w:suppressOverlap','w:jc','w:textDirection','w:textAlignment','w:textboxTightWrap','w:outlineLvl','w:divId','w:cnfStyle','w:rPr','w:sectPr','w:pPrChange')


def _set_table_grid(table, widths):
    """Make tblGrid and tblW agree with per-cell widths (needed for Word/LibreOffice layout)."""
    grid = table._tbl.tblGrid
    cols = grid.gridCol_lst
    for i, w in enumerate(widths[:len(cols)]):
        cols[i].set(qn('w:w'), str(int(Cm(w).twips)))
    tblPr = table._tbl.tblPr
    tblW = tblPr.find(qn('w:tblW'))
    if tblW is None:
        tblW = OxmlElement('w:tblW')
        tblPr.insert_element_before(tblW, 'w:jc','w:tblCellSpacing','w:tblInd','w:tblBorders','w:shd','w:tblLayout','w:tblCellMar','w:tblLook','w:tblCaption','w:tblDescription','w:tblPrChange')
    tblW.set(qn('w:w'), str(int(sum(Cm(w).twips for w in widths))))
    tblW.set(qn('w:type'), 'dxa')

def _shade_cell(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = tcPr.find(qn('w:shd'))
    if shd is None:
        shd = OxmlElement('w:shd'); tcPr.insert_element_before(shd, *TCPR_AFTER_SHD)
    shd.set(qn('w:fill'), fill)
    shd.set(qn('w:val'), 'clear')

def _set_cell_width(cell, cm):
    tcPr = cell._tc.get_or_add_tcPr()
    tcW = tcPr.find(qn('w:tcW'))
    if tcW is None:
        tcW = OxmlElement('w:tcW'); tcPr.append(tcW)
    tcW.set(qn('w:w'), str(int(Cm(cm).twips)))
    tcW.set(qn('w:type'), 'dxa')

def _set_table_borders(table, color=BORDER, size='4'):
    tbl = table._tbl
    tblPr = tbl.tblPr
    borders = tblPr.find(qn('w:tblBorders'))
    if borders is None:
        borders = OxmlElement('w:tblBorders')
        tblPr.insert_element_before(borders, 'w:shd','w:tblLayout','w:tblCellMar','w:tblLook','w:tblCaption','w:tblDescription','w:tblPrChange')
    for edge in ['top','left','bottom','right','insideH','insideV']:
        el = borders.find(qn('w:'+edge))
        if el is None:
            el = OxmlElement('w:'+edge); borders.append(el)
        if edge in ['left','right']:
            el.set(qn('w:val'), 'nil')
        else:
            el.set(qn('w:val'), 'single'); el.set(qn('w:sz'), size); el.set(qn('w:space'), '0'); el.set(qn('w:color'), color)

def _set_cell_borders(cell, **kwargs):
    """kwargs: top/bottom/left/right=(val, sz, color). Rebuilds edges in schema order."""
    tcPr = cell._tc.get_or_add_tcPr()
    old = tcPr.find(qn('w:tcBorders'))
    existing = {}
    if old is not None:
        for edge in ['top','left','bottom','right','insideH','insideV','tl2br','tr2bl']:
            el = old.find(qn('w:'+edge))
            if el is not None:
                existing[edge] = (el.get(qn('w:val')), el.get(qn('w:sz')), el.get(qn('w:color')))
        tcPr.remove(old)
    existing.update(kwargs)
    borders = OxmlElement('w:tcBorders')
    for edge in ['top','left','bottom','right','insideH','insideV','tl2br','tr2bl']:
        if edge not in existing:
            continue
        spec = existing[edge]
        val, sz, color = spec
        el = OxmlElement('w:'+edge)
        el.set(qn('w:val'), str(val)); el.set(qn('w:sz'), str(sz)); el.set(qn('w:space'), '0'); el.set(qn('w:color'), str(color))
        borders.append(el)
    tcPr.insert_element_before(borders, *TCPR_AFTER_BORDERS)

def _set_cell_margins(cell, top=90, bottom=90, left=130, right=130):
    tcPr = cell._tc.get_or_add_tcPr()
    mar = tcPr.find(qn('w:tcMar'))
    if mar is None:
        mar = OxmlElement('w:tcMar'); tcPr.insert_element_before(mar, *TCPR_AFTER_MAR)
    for k, v in [('top',top),('left',left),('bottom',bottom),('right',right)]:
        el = mar.find(qn('w:'+k))
        if el is None:
            el = OxmlElement('w:'+k); mar.append(el)
        el.set(qn('w:w'), str(v)); el.set(qn('w:type'), 'dxa')

def _set_row_cant_split(row):
    trPr = row._tr.get_or_add_trPr()
    if trPr.find(qn('w:cantSplit')) is None:
        el = OxmlElement('w:cantSplit')
        trPr.insert_element_before(el, 'w:trHeight','w:tblHeader','w:tblCellSpacing','w:jc','w:hidden','w:ins','w:del','w:trPrChange')

def _set_repeat_header(row):
    trPr = row._tr.get_or_add_trPr()
    if trPr.find(qn('w:tblHeader')) is None:
        el = OxmlElement('w:tblHeader')
        trPr.insert_element_before(el, 'w:tblCellSpacing','w:jc','w:hidden','w:ins','w:del','w:trPrChange')

def _para_border_bottom(paragraph, color=BORDER, sz=8, space=6):
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = pPr.find(qn('w:pBdr'))
    if pBdr is None:
        pBdr = OxmlElement('w:pBdr'); pPr.insert_element_before(pBdr, *PPR_AFTER_PBDR)
    bottom = pBdr.find(qn('w:bottom'))
    if bottom is None:
        bottom = OxmlElement('w:bottom'); pBdr.append(bottom)
    bottom.set(qn('w:val'), 'single'); bottom.set(qn('w:sz'), str(sz)); bottom.set(qn('w:space'), str(space)); bottom.set(qn('w:color'), color)

def _add_field(paragraph, instr, placeholder="1", font="微软雅黑", size=8.2, color=MUTED):
    run = paragraph.add_run()
    fldChar1 = OxmlElement('w:fldChar'); fldChar1.set(qn('w:fldCharType'), 'begin')
    instrText = OxmlElement('w:instrText'); instrText.set(qn('xml:space'), 'preserve'); instrText.text = f' {instr} '
    fldChar2 = OxmlElement('w:fldChar'); fldChar2.set(qn('w:fldCharType'), 'separate')
    t = OxmlElement('w:t'); t.text = placeholder
    fldChar3 = OxmlElement('w:fldChar'); fldChar3.set(qn('w:fldCharType'), 'end')
    run._r.append(fldChar1); run._r.append(instrText); run._r.append(fldChar2); run._r.append(t); run._r.append(fldChar3)
    _set_run_font(run, name=font, east=font, size=size, color=color)
    return run

def add_rich(paragraph, text, font=BODY_FONT, east=None, size=11, color=TEXT, bold_color=None):
    """Add text supporting **bold** inline markup."""
    east = east or font
    parts = re.split(r'(\*\*.+?\*\*)', text)
    for part in parts:
        if not part:
            continue
        is_bold = part.startswith('**') and part.endswith('**') and len(part) > 4
        content = part[2:-2] if is_bold else part
        run = paragraph.add_run(content)
        _set_run_font(run, name=font, east=east, size=size, bold=is_bold or None,
                      color=(bold_color or color) if is_bold else color)
    return paragraph

def add_inline(paragraph, text, **kw):
    return add_rich(paragraph, text, **kw)

class ReportBuilder:
    def __init__(self, meta, toc_entries, page_map, cover_image, out_path):
        self.meta = meta
        self.toc_entries = toc_entries
        self.page_map = page_map or {}
        self.cover_image = cover_image
        self.out_path = out_path
        self.doc = Document()
        self._setup_styles()
        self._setup_properties()
        self._build_cover()
        self._start_body()
        self._build_header_footer()
        self._build_toc()

    # ---------- setup ----------
    def _setup_properties(self):
        cp = self.doc.core_properties
        cp.title = self.meta['title']
        cp.subject = self.meta.get('subtitle','')
        cp.author = '工业AI工作台规划组'
        cp.last_modified_by = '工业AI工作台规划组'
        cp.keywords = '工业AI, 工业智能体, 工作台, 制造业, 数字化转型'
        cp.comments = self.meta.get('description','')
        cp.category = '规划方案'
        cp.version = self.meta.get('version','V1.0')

    def _setup_styles(self):
        styles = self.doc.styles
        normal = styles['Normal']
        normal.font.name = BODY_FONT
        normal.font.size = Pt(10.8)
        normal.font.color.rgb = _rgb(TEXT)
        normal.element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'), BODY_FONT)
        pf = normal.paragraph_format
        pf.line_spacing = 1.55
        pf.space_before = Pt(0); pf.space_after = Pt(3)
        pf.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        pf.widow_control = True

        self._add_style('WB Kicker', 8.2, ORANGE, bold=True, before=0, after=2, line=1.0, keep_next=True)
        self._add_style('WB H1', 18.5, NAVY, bold=True, before=0, after=12, line=1.15, keep_next=True)
        self._add_style('WB H2', 13.2, NAVY, bold=True, before=14, after=6, line=1.2, keep_next=True)
        self._add_style('WB H3', 11.2, BLUE, bold=True, before=10, after=4, line=1.25, keep_next=True)

    def _add_style(self, name, size, color, bold=False, font=HEAD_FONT, before=0, after=4, line=1.2,
                   align=WD_ALIGN_PARAGRAPH.LEFT, keep_next=False, base='Normal'):
        styles = self.doc.styles
        if name in [s.name for s in styles]:
            st = styles[name]
        else:
            st = styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
            st.base_style = styles[base]
        st.font.name = font
        st.font.size = Pt(size)
        st.font.bold = bold
        st.font.color.rgb = _rgb(color)
        st.element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'), font)
        st.paragraph_format.space_before = Pt(before)
        st.paragraph_format.space_after = Pt(after)
        st.paragraph_format.line_spacing = line
        st.paragraph_format.alignment = align
        st.paragraph_format.keep_with_next = keep_next
        return st

    # ---------- cover / sections ----------
    def _build_cover(self):
        sec = self.doc.sections[0]
        sec.page_width = Cm(21.0); sec.page_height = Cm(29.7)
        sec.left_margin = Cm(0.35); sec.right_margin = Cm(0.35)
        sec.top_margin = Cm(0.2); sec.bottom_margin = Cm(0.2)
        sec.header_distance = Cm(0); sec.footer_distance = Cm(0)
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(0); p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.0
        run = p.add_run()
        run.add_picture(self.cover_image, width=Cm(20.0), height=Cm(29.0))
        # add alt text
        docPr = run._r.xpath('.//wp:docPr')
        if docPr:
            docPr[0].set('descr', self.meta.get('cover_alt','工业AI工作台规划系列封面'))

    def _start_body(self):
        sec = self.doc.add_section(WD_SECTION_START.NEW_PAGE)
        sec.page_width = Cm(21.0); sec.page_height = Cm(29.7)
        sec.left_margin = Cm(2.15); sec.right_margin = Cm(2.15)
        sec.top_margin = Cm(2.35); sec.bottom_margin = Cm(2.1)
        sec.header_distance = Cm(1.15); sec.footer_distance = Cm(1.05)
        self.sec = sec
        # page numbering starts at 1 in body
        sectPr = sec._sectPr
        pgNum = sectPr.find(qn('w:pgNumType'))
        if pgNum is None:
            pgNum = OxmlElement('w:pgNumType')
            # insert before cols / docGrid if present
            cols = sectPr.find(qn('w:cols'))
            if cols is not None:
                cols.addprevious(pgNum)
            else:
                sectPr.append(pgNum)
        pgNum.set(qn('w:start'), '1')
        sec.header.is_linked_to_previous = False
        sec.footer.is_linked_to_previous = False

    def _build_header_footer(self):
        sec = self.sec
        # remove inherited center/right tab stops from default Header/Footer styles
        for style_name in ('Header', 'Footer'):
            try:
                self.doc.styles[style_name].paragraph_format.tab_stops.clear_all()
            except Exception:
                pass
        header = sec.header
        p = header.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.tab_stops.add_tab_stop(Cm(16.7), WD_TAB_ALIGNMENT.RIGHT)
        r = p.add_run(self.meta.get('header_left', self.meta['title']))
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=8.2, color=MUTED)
        r = p.add_run('\t工业AI工作台规划系列')
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=8.2, color=MUTED)
        _para_border_bottom(p, color=BORDER, sz=6, space=4)

        footer = sec.footer
        p = footer.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.tab_stops.add_tab_stop(Cm(16.7), WD_TAB_ALIGNMENT.RIGHT)
        r = p.add_run('2026年12月  ·  内部讨论稿')
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=8.0, color=MUTED)
        p.add_run('\t')
        r = p.add_run('第 '); _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=8.0, color=MUTED)
        _add_field(p, 'PAGE')
        r = p.add_run(' 页'); _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=8.0, color=MUTED)

    def _build_toc(self):
        doc = self.doc
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(6); p.paragraph_format.space_after = Pt(2)
        r = p.add_run('CONTENTS  /  目录')
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=8.5, bold=True, color=ORANGE)
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0); p.paragraph_format.space_after = Pt(6)
        r = p.add_run('目 录')
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=25, bold=True, color=NAVY)
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0); p.paragraph_format.space_after = Pt(14)
        r = p.add_run(self.meta.get('toc_intro', '从判断到蓝图，再到行动路线。'))
        _set_run_font(r, name=BODY_FONT, east=BODY_FONT, size=10, color=MUTED)
        _para_border_bottom(p, color=ORANGE, sz=12, space=8)

        for idx, entry in enumerate(self.toc_entries):
            level, text = entry[0], entry[1]
            page = self.page_map.get(text, '—')
            p = doc.add_paragraph()
            pf = p.paragraph_format
            pf.tab_stops.add_tab_stop(Cm(16.62), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
            pf.space_before = Pt(5 if level == 1 else 0)
            pf.space_after = Pt(0.5)
            pf.line_spacing = 1.06
            pf.left_indent = Cm(0 if level == 1 else 0.62)
            pf.right_indent = Cm(0.05)
            if level == 1:
                r = p.add_run(text)
                _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=11.0, bold=True, color=NAVY)
            else:
                r = p.add_run(text)
                _set_run_font(r, name=BODY_FONT, east=BODY_FONT, size=10.0, color=TEXT)
            r = p.add_run('\t' + str(page))
            _set_run_font(r, name=LATIN_FONT if level == 2 else HEAD_FONT,
                          east=HEAD_FONT, size=9.5 if level == 1 else 9.0,
                          bold=(level == 1), color=ORANGE if level == 1 else MUTED)

        # optional footer note (omitted when empty to keep the TOC on the minimum pages)
        txt = self.meta.get('toc_note', '')
        if txt:
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(8)
            _para_border_bottom(p, color=BORDER, sz=4, space=8)
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.left_indent = Cm(0)
            p.paragraph_format.line_spacing = 1.3
            r = p.add_run(txt)
            _set_run_font(r, name=BODY_FONT, east=BODY_FONT, size=8.8, color=MUTED)

    # ---------- typography ----------
    def kicker(self, text):
        p = self.doc.add_paragraph(style='WB Kicker')
        r = p.add_run(text)
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=8.2, bold=True, color=ORANGE)
        return p

    def h1(self, number, title, kicker=None, page_break=True):
        if kicker:
            p = self.kicker(kicker)
            p.paragraph_format.page_break_before = page_break
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.keep_with_next = True
        p = self.doc.add_paragraph(style='WB H1')
        if not kicker and page_break:
            p.paragraph_format.page_break_before = True
        text = f'{number}、{title}' if number else title
        r = p.add_run(text)
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=18.5, bold=True, color=NAVY)
        _para_border_bottom(p, color=BORDER, sz=10, space=7)
        return p

    def h2(self, num, title):
        p = self.doc.add_paragraph(style='WB H2')
        r = p.add_run(f'{num}  {title}')
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=13.2, bold=True, color=NAVY)
        # left accent bar via left border
        pPr = p._p.get_or_add_pPr()
        pBdr = pPr.find(qn('w:pBdr'))
        if pBdr is None:
            pBdr = OxmlElement('w:pBdr'); pPr.insert_element_before(pBdr, *PPR_AFTER_PBDR)
        left = OxmlElement('w:left'); left.set(qn('w:val'),'single'); left.set(qn('w:sz'),'18'); left.set(qn('w:space'),'7'); left.set(qn('w:color'),ORANGE)
        pBdr.append(left)
        p.paragraph_format.left_indent = Cm(0.25)
        return p

    def h3(self, title):
        p = self.doc.add_paragraph(style='WB H3')
        r = p.add_run(title)
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=11.2, bold=True, color=BLUE)
        return p

    def body(self, text, indent=True, size=10.8, color=TEXT, after=3, before=0, align=WD_ALIGN_PARAGRAPH.JUSTIFY, italic=False):
        p = self.doc.add_paragraph()
        pf = p.paragraph_format
        pf.first_line_indent = Cm(0.75) if indent else Cm(0)
        pf.space_after = Pt(after); pf.space_before = Pt(before)
        pf.alignment = align
        add_rich(p, text, font=BODY_FONT, east=BODY_FONT, size=size, color=color)
        if italic:
            for r in p.runs: r.italic = True
        return p

    def small(self, text, color=MUTED, size=8.8, before=0, after=4, align=WD_ALIGN_PARAGRAPH.LEFT):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(before); p.paragraph_format.space_after = Pt(after)
        p.paragraph_format.alignment = align
        add_rich(p, text, font=BODY_FONT, east=BODY_FONT, size=size, color=color)
        return p

    def bullet(self, text, level=0, size=10.5):
        p = self.doc.add_paragraph()
        pf = p.paragraph_format
        pf.left_indent = Cm(0.48 + 0.6 * level)
        pf.first_line_indent = Cm(-0.34)
        pf.space_before = Pt(0); pf.space_after = Pt(2)
        pf.line_spacing = 1.45
        pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
        mark = '•' if level == 0 else '–'
        r = p.add_run(mark + '  ')
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=size + (0.5 if level == 0 else 0), bold=(level == 0), color=ORANGE if level == 0 else MUTED)
        add_rich(p, text, font=BODY_FONT, east=BODY_FONT, size=size, color=TEXT, bold_color=NAVY)
        return p

    def steps(self, items, size=10.4):
        for i, text in enumerate(items, 1):
            p = self.doc.add_paragraph()
            pf = p.paragraph_format
            pf.left_indent = Cm(1.0); pf.first_line_indent = Cm(-1.0)
            pf.space_before = Pt(0); pf.space_after = Pt(4)
            pf.line_spacing = 1.45
            pf.tab_stops.add_tab_stop(Cm(1.0))
            pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
            r = p.add_run(f'{i:02d}')
            _set_run_font(r, name=LATIN_FONT, east=HEAD_FONT, size=size+1.2, bold=True, color=ORANGE)
            r = p.add_run('\t')
            add_rich(p, text, font=BODY_FONT, east=BODY_FONT, size=size, color=TEXT, bold_color=NAVY)
        return

    # ---------- blocks ----------
    def callout(self, label, text, dark=False):
        tbl = self.doc.add_table(rows=1, cols=1)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        cell = tbl.cell(0, 0)
        _set_cell_width(cell, 16.55)
        _set_table_grid(tbl, [16.55])
        fill = NAVY if dark else "F4F8FB"
        _shade_cell(cell, fill)
        _set_cell_margins(cell, top=170, bottom=170, left=240, right=240)
        _set_cell_borders(cell, left=('single', 28, ORANGE), top=('nil',0,fill), bottom=('nil',0,fill), right=('nil',0,fill))
        _set_cell_borders(cell, top=('single', 2, fill), bottom=('single', 2, fill))
        row = tbl.rows[0]; _set_row_cant_split(row)
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0); p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.0
        r = p.add_run(label.upper() if re.fullmatch(r'[A-Za-z0-9 /&-]+', label) else label)
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=8.1, bold=True, color=AMBER if dark else ORANGE)
        p2 = cell.add_paragraph()
        p2.paragraph_format.space_before = Pt(0); p2.paragraph_format.space_after = Pt(0)
        p2.paragraph_format.line_spacing = 1.5
        p2.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
        add_rich(p2, text, font=BODY_FONT, east=BODY_FONT, size=10.8, color=WHITE if dark else TEXT, bold_color=AMBER if dark else NAVY)
        return tbl

    def stats(self, items, source=None):
        """items: list of (big, label, sub) max 3-4"""
        n = len(items)
        tbl = self.doc.add_table(rows=1, cols=n)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        width = 16.55 / n
        _set_table_grid(tbl, [width]*n)
        for i, (big, label, sub) in enumerate(items):
            cell = tbl.cell(0, i)
            _set_cell_width(cell, width)
            _shade_cell(cell, "F4F8FB")
            _set_cell_margins(cell, top=150, bottom=140, left=180, right=140)
            _set_cell_borders(cell, top=('single', 22, ORANGE if i == 0 else CYAN), bottom=('single', 2, "F4F8FB"), left=('single', 2, "FFFFFF"), right=('single', 2, "FFFFFF"))
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0); p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.0
            r = p.add_run(big)
            _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=22 if len(big) < 8 else 18, bold=True, color=NAVY)
            p2 = cell.add_paragraph()
            p2.paragraph_format.space_before = Pt(0); p2.paragraph_format.space_after = Pt(2)
            p2.paragraph_format.line_spacing = 1.1
            r = p2.add_run(label)
            _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=9.0, bold=True, color=TEXT)
            if sub:
                p3 = cell.add_paragraph()
                p3.paragraph_format.space_before = Pt(0); p3.paragraph_format.space_after = Pt(0)
                p3.paragraph_format.line_spacing = 1.15
                r = p3.add_run(sub)
                _set_run_font(r, name=BODY_FONT, east=BODY_FONT, size=8.0, color=MUTED)
        _set_row_cant_split(tbl.rows[0])
        if source:
            self.small('资料来源：' + source, size=7.8, before=3, after=6)
        else:
            self._spacer(5)
        return tbl

    def _spacer(self, pts=6):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0); p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.0
        r = p.add_run(''); r.font.size = Pt(pts)
        return p

    def caption(self, text, above=True, source=None):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(7 if above else 3)
        p.paragraph_format.space_after = Pt(4 if above else 2)
        p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT if above else WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.keep_with_next = above
        r = p.add_run(text)
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=8.6, bold=above, color=NAVY if above else MUTED)
        if not above and source:
            p2 = self.doc.add_paragraph()
            p2.paragraph_format.space_before = Pt(0); p2.paragraph_format.space_after = Pt(8)
            p2.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
            add_rich(p2, '资料来源：' + source, font=BODY_FONT, east=BODY_FONT, size=7.8, color=MUTED)
        elif source:
            self.small('资料来源：' + source, size=7.8, before=0, after=8)
        return p

    def table(self, headers, rows, widths, caption=None, source=None, font_size=8.6, header_font_size=8.6,
              align_center=None, first_col_bold=True, zebra=True, caption_text_above=True, keep_together=True):
        if caption:
            self.caption(caption, above=True)
        ncols = len(headers)
        tbl = self.doc.add_table(rows=1, cols=ncols)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        _set_table_grid(tbl, widths)
        _set_table_borders(tbl)
        align_center = align_center or []
        # header
        hdr = tbl.rows[0]
        _set_repeat_header(hdr); _set_row_cant_split(hdr)
        for j, h in enumerate(headers):
            cell = hdr.cells[j]
            _set_cell_width(cell, widths[j])
            _shade_cell(cell, NAVY)
            _set_cell_margins(cell, top=95, bottom=90, left=120, right=110)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0); p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.12
            p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT if j not in align_center else WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run(h)
            _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=header_font_size, bold=True, color=WHITE)
        for i, rowdata in enumerate(rows):
            row = tbl.add_row(); _set_row_cant_split(row)
            for j, val in enumerate(rowdata):
                cell = row.cells[j]
                _set_cell_width(cell, widths[j])
                if zebra and i % 2 == 1:
                    _shade_cell(cell, "F4F7FA")
                _set_cell_margins(cell, top=85, bottom=80, left=120, right=110)
                cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
                p = cell.paragraphs[0]
                p.paragraph_format.space_before = Pt(0); p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.22
                p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT if j not in align_center else WD_ALIGN_PARAGRAPH.CENTER
                text = str(val)
                lines = text.split('\n')
                for k, line in enumerate(lines):
                    if k > 0:
                        p = cell.add_paragraph()
                        p.paragraph_format.space_before = Pt(0); p.paragraph_format.space_after = Pt(0)
                        p.paragraph_format.line_spacing = 1.22
                        p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT if j not in align_center else WD_ALIGN_PARAGRAPH.CENTER
                    add_rich(p, line, font=BODY_FONT, east=BODY_FONT, size=font_size,
                             color=NAVY if (first_col_bold and j == 0) else TEXT,
                             bold_color=NAVY)
                    if first_col_bold and j == 0:
                        for r in p.runs: r.bold = True
        # keep the whole table on one page when requested
        if keep_together:
            for row in tbl.rows[:-1]:
                for cell in row.cells:
                    for para in cell.paragraphs:
                        para.paragraph_format.keep_with_next = True
        if source:
            self.small('资料来源：' + source, size=7.8, before=3, after=8)
        else:
            self._spacer(6)
        return tbl

    def figure(self, image_path, caption, source=None, width=16.3, before=4):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(before); p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.keep_with_next = True
        run = p.add_run(); run.add_picture(image_path, width=Cm(width))
        self.caption(caption, above=False, source=source)
        return p

    def quote(self, text, source=None):
        p = self.doc.add_paragraph()
        pf = p.paragraph_format
        pf.left_indent = Cm(0.75); pf.right_indent = Cm(0.55)
        pf.space_before = Pt(6); pf.space_after = Pt(8)
        pf.line_spacing = 1.55
        r = p.add_run('“')
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=20, bold=True, color=ORANGE)
        add_rich(p, text, font=BODY_FONT, east=BODY_FONT, size=11.2, color=NAVY, bold_color=NAVY)
        r = p.add_run('”')
        _set_run_font(r, name=HEAD_FONT, east=HEAD_FONT, size=20, bold=True, color=ORANGE)
        if source:
            p2 = self.doc.add_paragraph()
            p2.paragraph_format.left_indent = Cm(0.75)
            p2.paragraph_format.space_after = Pt(8)
            add_rich(p2, '— ' + source, font=BODY_FONT, east=BODY_FONT, size=8.8, color=MUTED)
        return p

    def divider(self):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(4); p.paragraph_format.space_after = Pt(4)
        _para_border_bottom(p, color=BORDER, sz=4, space=2)

    def references(self, items):
        for i, item in enumerate(items, 1):
            p = self.doc.add_paragraph()
            pf = p.paragraph_format
            pf.left_indent = Cm(0.7); pf.first_line_indent = Cm(-0.7)
            pf.space_before = Pt(0); pf.space_after = Pt(2.5)
            pf.line_spacing = 1.15
            pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
            r = p.add_run(f'[{i}]  ')
            _set_run_font(r, name=LATIN_FONT, east=HEAD_FONT, size=8.0, bold=True, color=ORANGE)
            add_rich(p, item, font=BODY_FONT, east=BODY_FONT, size=8.0, color=TEXT)

    def save(self):
        os.makedirs(os.path.dirname(self.out_path), exist_ok=True)
        self.doc.save(self.out_path)
