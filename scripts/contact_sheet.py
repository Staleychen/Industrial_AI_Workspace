# -*- coding: utf-8 -*-
import fitz, sys, os, argparse
from PIL import Image, ImageDraw, ImageFont
ap=argparse.ArgumentParser()
ap.add_argument('--pdf', required=True); ap.add_argument('--out', required=True)
ap.add_argument('--zoom', type=float, default=0.55); ap.add_argument('--cols', type=int, default=4); ap.add_argument('--rows', type=int, default=3)
a=ap.parse_args()
doc=fitz.open(a.pdf)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
thumbs=[]
for i,p in enumerate(doc):
    pix=p.get_pixmap(matrix=fitz.Matrix(a.zoom,a.zoom))
    img=Image.frombytes('RGB',(pix.width,pix.height),pix.samples)
    canvas=Image.new('RGB',(img.width,img.height+28),'white'); canvas.paste(img,(0,28))
    d=ImageDraw.Draw(canvas); d.text((8,4),f'PDF {i+1}  |  page {max(i,1)}',fill=(120,40,20),font=font)
    thumbs.append(canvas)
cols=a.cols; rows=a.rows; per=cols*rows
for s in range(0,len(thumbs),per):
    batch=thumbs[s:s+per]
    w=max(t.width for t in batch); h=max(t.height for t in batch)
    sheet=Image.new('RGB',(cols*w,rows*h),(215,220,225))
    for j,t in enumerate(batch):
        x=(j%cols)*w; y=(j//cols)*h
        sheet.paste(t,(x,y))
    out=a.out if len(thumbs)<=per else a.out.replace('.png',f'_{s//per+1}.png')
    sheet.save(out)
    print('saved',out, sheet.size)
