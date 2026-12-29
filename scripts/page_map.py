# -*- coding: utf-8 -*-
import sys, json, re, argparse
import fitz

def norm(s):
    s = s.replace('\u3000','')
    s = re.sub(r'\s+', '', s)
    s = s.replace('：',':').replace('，',',').replace('’',"'").replace('“','"').replace('”','"')
    return s

def extract_lines(pdf):
    doc = fitz.open(pdf)
    pages=[]
    for p in doc:
        d = p.get_text('dict')
        lines=[]
        for block in d.get('blocks',[]):
            for line in block.get('lines',[]):
                spans=line.get('spans',[])
                text=''.join(sp.get('text','') for sp in spans)
                size=max([sp.get('size',0) for sp in spans] or [0])
                if text.strip():
                    lines.append((text, size))
        pages.append(lines)
    return pages

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--pdf', required=True)
    ap.add_argument('--toc', required=True)
    ap.add_argument('--out', required=True)
    args=ap.parse_args()
    headings=json.load(open(args.toc,encoding='utf-8'))
    pages=extract_lines(args.pdf)
    # body starts on the first page whose line "执行摘要" is set at H1 size (TOC entries are smaller)
    body_start=None
    for i,lines in enumerate(pages):
        if any(norm(t)=='执行摘要' and s>=16 for t,s in lines):
            body_start=i
            break
    if body_start is None:
        body_start=2
    result={}
    missing=[]
    for h in headings:
        nh=norm(h)
        found=None
        for pi in range(body_start, len(pages)):
            for text,size in pages[pi]:
                if norm(text)==nh and size>=11.5:
                    found=pi+1  # 1-based pdf
                    break
            if found: break
        if found is None:
            # fallback for headings that wrap across lines: search normalized page text after TOC
            for pi in range(body_start, len(pages)):
                ptxt=norm(''.join(l[0] for l in pages[pi]))
                if nh in ptxt:
                    found=pi+1
                    break
        if found:
            result[h]=found-1  # displayed page = pdf page - 1
        else:
            missing.append(h)
    json.dump(result, open(args.out,'w',encoding='utf-8'), ensure_ascii=False, indent=2)
    print('body starts pdf page', body_start+1, 'headings', len(headings), 'mapped', len(result), 'missing', missing)
    for h in headings:
        print(result.get(h,'?'), h)

if __name__=='__main__':
    main()
