"""One self-contained file: each brand card is a <details> that expands to its full site. No JS, no iframes, no page navigation."""
import json, re, pathlib, sys, html as H
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import build
B = json.load(open('/home/claude/brand/brands.json'))
base_css = build.css(dict(bg='#000', fg='#fff', accent='#c00', muted='#333', display='X', body='Inter'))
base_css = base_css.split('\n', 1)[1]  # drop :root line
rules = []
for line in base_css.splitlines():
    if line.startswith('@media'):
        rules.append(line.replace('nav>a', '.site nav>a')); continue
    for r in re.findall(r'([^{}]+)\{([^{}]*)\}', line):
        sel = ','.join('.site' if s.strip() in ('body', '*') else '.site ' + s.strip() for s in r[0].split(','))
        rules.append(f'{sel}{{{r[1]}}}')
site_css = '\n'.join(rules).replace('.site{margin:0;', '.site .inner{margin:0;')
co = build.co; wa = co['whatsapp']
fonts = '&'.join('family=' + b['font'] for b in B)
items = ''
for b in B:
    pg = build.page('en', brand=dict(bg=b['bg'], fg=b['fg'], accent=b['acc'], muted=b['muted'], display='X', body='Inter'),
                    mark=b['mark'].replace('width="120" height="120"', ''), word=b['word'], fonts=b['font'], inline=True)
    body = pg.split('<div class=wrap>', 1)[1].rsplit('<script>', 1)[0]
    body = re.sub(r'<nav>.*?</nav>', '', body, flags=re.S)
    body = re.sub(r'<form id=bf>.*?</form>', f'<p><a class=btn href="https://wa.me/{wa}">Book on WhatsApp</a></p>', body, flags=re.S)
    body = re.sub(r'<a class="btn ghost"[^>]*>[^<]*</a>', '', body).replace('href="./"', 'href="#"').replace('href="#prices"', 'href="#"')
    v = f"--bg:{b['bg']};--fg:{b['fg']};--accent:{b['acc']};--muted:{b['muted']};--display:{b['ff']};--body:'Inter',system-ui,sans-serif"
    sw = ''.join(f'<i style="background:{h}"></i>' for _, h in b['sw'])
    items += f'''<details class=card style="{v}"><summary><div class=mk>{b["mark"].replace('width="120" height="120"','width="72" height="72"')}</div>
<div class=wm>{b["word"]}</div><div class=t>{b["title"]}</div><div class=sw>{sw}</div>
<p>{b["mean"]}</p><p><b>Speaks to:</b> {b["who"]}</p><p>+ {b["good"]}<br>– {b["bad"]}</p>
<span class="o open">Tap to open the website ▾</span><span class="o close">Close website ▴</span></summary>
<div class=site><div class=inner><div class=wrap>{body}</div></div></div></details>'''
out = f'''<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Black Crown — 12 brand website options</title>
<link href="https://fonts.googleapis.com/css2?{fonts}&family=Inter:wght@400;600&display=swap" rel=stylesheet>
<style>
body{{margin:0;font:15px/1.5 Inter,system-ui,sans-serif;background:#f4f3f0;color:#111}}.w{{max-width:1100px;margin:0 auto;padding:28px 16px}}h1{{margin:0 0 6px;font-size:26px}}
.card{{margin:16px 0;border-radius:14px;overflow:hidden;background:var(--bg);color:var(--fg)}}
.card>summary{{list-style:none;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:10px;padding:24px 18px;text-align:center}}.card>summary::-webkit-details-marker{{display:none}}
.wm{{font:600 20px var(--display);letter-spacing:3px}}.t{{font-size:12px;opacity:.8}}.sw{{display:flex;gap:4px}}.sw i{{width:18px;height:18px;border-radius:4px;border:1px solid #0003}}
.card>summary p{{margin:0;max-width:640px;font-size:13px;line-height:1.45;opacity:.9;text-align:left;align-self:center}}
.o{{margin-top:6px;font-weight:600;font-size:14px;border:1px solid var(--accent);color:var(--accent);border-radius:999px;padding:8px 18px}}.close{{display:none}}.card[open]>summary .open{{display:none}}.card[open]>summary .close{{display:inline-block}}
.site{{border-top:1px solid var(--muted)}}.site .inner{{font:16px/1.6 var(--body)}}
{site_css}
</style></head><body><div class=w><h1>Black Crown — the website in 12 brand skins</h1>
<p>Same site, prices and wording — only the logo, colours and typeface change. Tap a card to open its website underneath; tap the card again to close it.</p>
{items}</div></body></html>'''
pathlib.Path('/home/claude/Black Crown brand website options.html').write_text(out)
pathlib.Path('/home/claude/skins/index.html').write_text(out)
print(len(out)//1024, 'KB')
