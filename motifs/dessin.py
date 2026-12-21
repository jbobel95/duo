# python motifs/dessin.py <chrome.exe> <dossier vide>
# Dessine les motifs des thèmes : une tuile transparente (Android) et des fonds complets (iPhone et aperçu dans Duo).
import subprocess,sys,os
from PIL import Image
chrome,out=sys.argv[1],os.path.abspath(sys.argv[2]); K='#1b1530'
I={
'coeurs':'<path fill="#fff" d="M50 88C10 58 8 30 28 20 40 14 50 24 50 32 50 24 60 14 72 20 92 30 90 58 50 88Z"/>',
'chats':f'<path fill="#fff" d="M17 14 37 31Q50 27 63 31L83 14 86 58Q83 88 50 88 17 88 14 58Z"/><g fill="{K}"><ellipse cx="35" cy="54" rx="5.5" ry="7.5"/><ellipse cx="65" cy="54" rx="5.5" ry="7.5"/><path d="M44 66h12l-6 7z"/></g><g stroke="{K}" stroke-width="3" fill="none" stroke-linecap="round"><path d="M50 73q-6 8-12 3M50 73q6 8 12 3M4 60l18 3M4 74l18-3M96 60l-18 3M96 74l-18-3"/></g>',
'canards':f'<path fill="#ffd83d" d="M24 52Q14 88 52 88 90 88 94 46 80 58 62 50 54 44 56 32A19 19 0 1 0 22 44Z"/><path fill="#ff8a1f" d="M20 30Q2 30 3 39 10 46 22 42Z"/><circle cx="34" cy="29" r="4" fill="{K}"/><path d="M48 66q14 12 28-3" stroke="#d99a00" stroke-width="4" fill="none" stroke-linecap="round"/>',
'dinos':f'<g fill="#c8f56a"><path d="M8 26Q8 14 22 14 36 15 37 34 38 46 58 44 78 43 84 60 88 70 98 70 92 82 78 76V90H66V78H46V90H34V74Q26 62 26 36 8 37 8 26Z"/></g><g fill="#5bb52a"><path d="M36 22l9 4-7 6zM40 36l10-1-5 8zM56 43l6-10 6 11zM72 46l9-7 1 13z"/></g><circle cx="19" cy="22" r="3" fill="{K}"/>',
'pizza':'<path fill="#ffd257" d="M15 30Q50 12 85 30L50 94Z"/><path d="M13 28Q50 8 87 28" stroke="#d98a3a" stroke-width="12" fill="none" stroke-linecap="round"/><g fill="#d9382e"><circle cx="38" cy="43" r="7.5"/><circle cx="60" cy="40" r="7.5"/><circle cx="50" cy="63" r="7.5"/></g>',
'fantomes':f'<path fill="#fff" d="M20 90V46Q20 12 50 12 80 12 80 46V90L70 79 60 90 50 79 40 90 30 79Z"/><g fill="{K}"><ellipse cx="39" cy="43" rx="5" ry="7.5"/><ellipse cx="61" cy="43" rx="5" ry="7.5"/><ellipse cx="50" cy="61" rx="6" ry="8"/></g>',
'peches':'<path fill="#ffb27a" d="M50 28C22 12 6 36 12 60 18 84 40 92 50 82 60 92 82 84 88 60 94 36 78 12 50 28Z"/><path d="M50 30Q42 58 50 81" stroke="#e8653f" stroke-width="5" fill="none" stroke-linecap="round"/><path fill="#8fd45a" d="M50 28Q52 8 76 8 74 26 50 28Z"/>',
'crottes':f'<path fill="#c98a55" d="M46 8Q62 14 60 27 76 32 70 47 88 52 83 67 96 74 88 86 84 92 74 92H26Q16 92 12 86 4 74 17 67 12 52 30 47 26 34 40 30 50 24 46 8Z"/><g fill="#fff"><circle cx="38" cy="57" r="8"/><circle cx="62" cy="57" r="8"/></g><g fill="{K}"><circle cx="40" cy="58" r="4"/><circle cx="60" cy="58" r="4"/><path d="M34 73h32q-4 13-16 13T34 73z"/></g>',
}
T={ # couleurs du dégradé, opacité du motif
'coeurs':(['#b3175a','#e2447f','#ff8a7a'],.23),'chats':(['#4b2fae','#7a4fe0','#b06ad9'],.23),'canards':(['#0f5fa8','#1583c4','#22a6b8'],.38),
'dinos':(['#0d4a3a','#18735a','#3a9468'],.36),'pizza':(['#7c1420','#b52a2a','#d9582f'],.38),'fantomes':(['#0c0a18','#231c46','#4a3587'],.2),
'peches':(['#a8285e','#d94f6b','#ef7f63'],.42),'crottes':(['#3b2216','#5e3823','#8a5a35'],.42)}
P=[(8,10,-14,.44),(66,2,12,.36),(38,52,10,.46),(86,58,-16,.38),(2,84,18,.34),(66,96,-8,.30)] # x, y, angle, taille dans une tuile de 130
def tile(n): # le motif déborde proprement : chaque dessin est répété de l'autre côté
    s=''
    for x,y,a,z in P:
        for dx in (-130,0,130):
            for dy in (-130,0,130): s+=f'<g transform="translate({x+dx} {y+dy}) scale({z}) rotate({a} 50 50)">{I[n]}</g>'
    return s
def shot(svg,w,h,to,scale=1):
    f=out+'/_t.html'; open(f,'w',encoding='utf-8').write(f'<!doctype html><meta charset=utf-8><style>*{{margin:0}}body{{overflow:hidden}}svg{{display:block}}</style>{svg}')
    if os.path.exists(to): os.remove(to)
    subprocess.run([chrome,'--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run','--user-data-dir='+out+'/_p','--default-background-color=00000000',f'--force-device-scale-factor={scale}',f'--window-size={w},{h}','--screenshot='+to,'file:///'+f.replace('\\','/')],check=True,capture_output=True,timeout=60)
for n,(c,o) in T.items():
    g=f'<g opacity="{o}">{tile(n)}</g>'
    shot(f'<svg width="130" height="130" viewBox="0 0 130 130">{g}</svg>',500,500,out+f'/{n}.png',3)
    im=Image.open(out+f'/{n}.png').convert('RGBA').crop((0,0,390,390)); im.save(out+f'/{n}.png')
    for suf,pt in (('',360),('-petit',180)): # taille en points, ×3
        # dégradé en diagonale puis la tuile par-dessus
        shot(f'<svg width="{pt}" height="{pt}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="{c[0]}"/><stop offset=".6" stop-color="{c[1]}"/><stop offset="1" stop-color="{c[2]}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>',500,500,out+'/_g.png',3)
        b=Image.open(out+'/_g.png').convert('RGBA').crop((0,0,pt*3,pt*3))
        lay=Image.new('RGBA',b.size)
        for x in range(0,b.width,390):
            for y in range(0,b.height,390): lay.paste(im,(x,y))
        Image.alpha_composite(b,lay).convert('RGB').save(out+f'/{n}{suf}.jpg',quality=86,optimize=True)
