# -*- coding: utf-8 -*-
import os, sys, json, subprocess, shutil, tempfile
BASE=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K='/home/user/.local/share/pnpm/global/v11/3-18f3230722f3985b-0/node_modules/@deepseek-ai'
CLI=os.path.join(K,'libreoffice-kit/lib/cli.js')
VENV=os.path.join(BASE,'.venv/bin/python')
DOCS=os.path.join(BASE,'docs')
os.makedirs(DOCS,exist_ok=True)

DOCS_META=[
    ('build_doc1.py','工业AI工作台建设意义','/tmp/doc1_pages5.json'),
    ('build_doc2.py','工业AI工作台整体规划与目前具备的能力','/tmp/doc2_pages3.json'),
    ('build_doc3.py','工业AI工作台下一步拓展规划','/tmp/doc3_pages4.json'),
]

for script,name,initmap in DOCS_META:
    docx=os.path.join(DOCS,name+'.docx'); pdf=os.path.join(DOCS,name+'.pdf'); toc='/tmp/'+name+'_toc.json'
    pages=initmap if os.path.exists(initmap) else '/tmp/'+name+'_pages_init.json'
    if not os.path.exists(pages):
        json.dump({},open(pages,'w'))
    stable=False
    for iteration in range(1,5):
        subprocess.run([VENV,os.path.join(BASE,'scripts',script),'--pages',pages,'--out',docx,'--toc-json',toc],check=True)
        if os.path.exists(pdf): os.remove(pdf)
        subprocess.run(['node',CLI,'convert','--input',docx,'--output',pdf],check=True,stdout=subprocess.DEVNULL)
        newmap='/tmp/'+name+'_pages_new.json'
        r=subprocess.run([VENV,os.path.join(BASE,'scripts','page_map.py'),'--pdf',pdf,'--toc',toc,'--out',newmap],capture_output=True,text=True,check=True)
        m=json.load(open(pages,encoding='utf-8')); n=json.load(open(newmap,encoding='utf-8'))
        print(f'{name} iter{iteration}: pages={len(json.load(open(newmap,encoding="utf-8")))} / toc_numbers', end=' ')
        # print concise
        print(' '.join(f'{k.split(" ")[0]}={v}' for k,v in list(n.items())[:4]))
        if m==n:
            stable=True
            # rebuild with new map and convert once final to ensure exact
            subprocess.run([VENV,os.path.join(BASE,'scripts',script),'--pages',newmap,'--out',docx,'--toc-json',toc],check=True)
            if os.path.exists(pdf): os.remove(pdf)
            subprocess.run(['node',CLI,'convert','--input',docx,'--output',pdf],check=True,stdout=subprocess.DEVNULL)
            break
        shutil.copyfile(newmap,pages)
    if not stable:
        print('WARNING: TOC page map did not stabilize for', name)
