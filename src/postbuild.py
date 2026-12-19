"""Cross-cutting finish: self-hosted fonts, legal links in every footer, form consent line. Run last."""
import pathlib, re, shutil, json
R=pathlib.Path(__file__).resolve().parent.parent; D=R/'docs'
co=json.load(open(R/'data/company.json'))
FS=pathlib.Path('/home/claude/fonts/node_modules/@fontsource')
fonts=[('Syncopate','syncopate',[400,700]),('Inter','inter',[400,600])]
(D/'fonts').mkdir(exist_ok=True); face=''
for name,pkg,ws in fonts:
    for w in ws:
        src=FS/pkg/'files'/f'{pkg}-latin-{w}-normal.woff2'
        if src.exists(): shutil.copy(src,D/'fonts'/src.name)
        face+=f"@font-face{{font-family:'{name}';font-weight:{w};font-display:swap;src:url(fonts/{src.name}) format('woff2')}}\n"
css=(D/'styles.css').read_text()
extra='h1,h2,.logo{font-weight:700!important;text-transform:uppercase;letter-spacing:.02em}\n' if co['brand'].get('display')=='Syncopate' else ''
if '@font-face' not in css: (D/'styles.css').write_text(face+css+extra)
n=0
for f in D.rglob('*.html'):
    h=f.read_text(); depth=len(f.relative_to(D).parts)-1; up='../'*depth
    h=re.sub(r'<link rel="preconnect" href="https://fonts.googleapis.com">','',h)
    h=re.sub(r'<link href="https://fonts.googleapis.com/css2[^"]*" rel="?stylesheet"?>','',h)
    if 'legal/privacy' not in h:
        h=h.replace('</footer>',f' · <a href="{up}legal/privacy/index.html">Privacy</a> · <a href="{up}legal/terms/index.html">Booking terms</a></footer>',1)
    if 'id=bf' in h and 'bfconsent' not in h:
        h=h.replace('<button class=btn type=submit>',f'<p id=bfconsent style="grid-column:1/-1;font-size:13px;opacity:.75;margin:0">By sending this request you agree to our <a href="{up}legal/terms/index.html">booking terms</a>. See how we use your details in our <a href="{up}legal/privacy/index.html">privacy notice</a>.</p><button class=btn type=submit>',1)
    f.write_text(h); n+=1
sm=(D/'sitemap.xml').read_text(); base=co['domain'].rstrip('/')
if '/legal/' not in sm: (D/'sitemap.xml').write_text(sm.replace('</urlset>',f'<url><loc>{base}/legal/privacy/</loc></url><url><loc>{base}/legal/terms/</loc></url></urlset>'))
print('postbuild:',n,'pages')
