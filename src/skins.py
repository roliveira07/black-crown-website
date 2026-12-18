"""Renders the English site once per brand prototype into ../skins/ for comparison."""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import build
B = json.load(open('/home/claude/brand/brands.json')); out = pathlib.Path('/home/claude/skins'); out.mkdir(exist_ok=True)
cards = ''
for b in B:
    brand = dict(bg=b['bg'], fg=b['fg'], accent=b['acc'], muted=b['muted'], display=b['ff'].split(',')[0].strip("'"), body='Inter')
    html = build.page('en', brand=brand, mark=b['mark'].replace('width="120" height="120"', ''), word=b['word'], fonts=b['font'], inline=True)
    import re; html = re.sub(r'<span class=lang>.*?</span>', '', html)
    nav = f'<div style="position:fixed;bottom:16px;left:16px;z-index:9;background:#fff;color:#111;border-radius:999px;padding:8px 14px;font:600 13px Inter,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.3)"><a href="index.html" style="color:#111">← All 12 skins</a> · {b["title"]}</div>'
    (out/(('A-Monogram' if b['id']=='Main' else b['id'])+'.html')).write_text(html.replace('</body>', nav + '</body>'))
    sw = ''.join(f'<span style="width:18px;height:18px;border-radius:4px;background:{h};display:inline-block;border:1px solid #0002"></span>' for _, h in b['sw'])
    cards += f'<a class=c href="{"A-Monogram" if b["id"]=="Main" else b["id"]}.html" style="background:{b["bg"]};color:{b["fg"]}"><div style="width:72px;height:72px">{b["mark"].replace(chr(34)+"120"+chr(34), chr(34)+"72"+chr(34))}</div><div style="font:600 18px {b["ff"]};letter-spacing:3px">{b["word"]}</div><div class=t>{b["title"]}</div><div style="display:flex;gap:4px">{sw}</div><p class=d>{b["mean"]}</p><p class=d><b>Speaks to:</b> {b["who"]}</p><p class=d>+ {b["good"]}<br>– {b["bad"]}</p><span class=o>Open website →</span></a>'
fonts = '&'.join('family=' + b['font'] for b in B)
(out/'index.html').write_text(f'''<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Black Crown — website skins</title>
<link href="https://fonts.googleapis.com/css2?{fonts}&family=Inter:wght@400;600&display=swap" rel=stylesheet>
<style>body{{margin:0;font:15px/1.5 Inter,sans-serif;background:#f4f3f0;color:#111}}.w{{max-width:1100px;margin:0 auto;padding:32px 20px}}h1{{margin:0 0 6px;font-size:28px}}.g{{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;margin-top:24px}}.c{{display:flex;flex-direction:column;align-items:center;gap:12px;padding:26px 16px;border-radius:12px;text-decoration:none;text-align:center;transition:transform .15s}}.c:hover{{transform:translateY(-3px)}}.t{{font-size:12px;opacity:.8}}.d{{margin:0;font:12.5px/1.45 Inter,sans-serif;text-align:left;opacity:.88;align-self:stretch}}.o{{margin-top:auto;font:600 13px Inter,sans-serif;border:1px solid currentColor;border-radius:999px;padding:6px 14px;opacity:.9}}</style></head>
<body><div class=w><h1>Black Crown — the website in 12 brand skins</h1><p>Same site, same prices and copy — only the logo, colours and typeface change. Click a card to open the full page; use the button bottom-left to come back.</p><div class=g>{cards}</div></div></body></html>''')
print(sorted(p.name for p in out.iterdir()))

import html as H
secs=''; cards2=''
for b in B:
    fid='A-Monogram' if b['id']=='Main' else b['id']
    page=(out/f'{fid}.html').read_text()
    page=page.split('<div style="position:fixed;bottom:16px')[0]+'</body></html>'
    secs+=f'<section id="v-{fid}" class=v><a class=x href="#top">← Back to all 12</a><iframe loading=lazy title="{b["title"]}" srcdoc="{H.escape(page,quote=True)}"></iframe></section>'
idx=(out/'index.html').read_text()
for b in B:
    fid='A-Monogram' if b['id']=='Main' else b['id']
    idx=idx.replace(f'href="{fid}.html"',f'href="#v-{fid}"')
idx=idx.replace('use the button bottom-left to come back','use “Back to all 12” to return').replace('<body>','<body id=top>')
idx=idx.replace('</style>','.v{{display:none}}.v:target{{display:block;position:fixed;inset:0;z-index:20;background:#000}}.v iframe{{width:100%;height:100%;border:0}}.x{{position:fixed;bottom:14px;left:14px;z-index:21;background:#fff;color:#111;border-radius:999px;padding:8px 14px;font:600 13px Inter,sans-serif;text-decoration:none;box-shadow:0 2px 12px #0006}}</style>'.replace('{{','{').replace('}}','}'))
idx=idx.replace('</body>',secs+'</body>')
pathlib.Path('/home/claude/Black Crown brand website options.html').write_text(idx)
print('single file KB', len(idx)//1024)
