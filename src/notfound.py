"""docs/404.html, which GitHub Pages serves for any missing address, and docs/CNAME, the custom domain. Run before postbuild.py.
The page can be served at any depth, so every path in it is root-absolute (postbuild.py does the same for the parts it adds)."""
import html, pathlib, sys
from urllib.parse import urlsplit
sys.path.insert(0, str(pathlib.Path(__file__).parent)); import build
D=build.R/'docs'; co=build.co; e=html.escape
# Old links: https://roliveira07.github.io/black-crown-website/docs/x is redirected by GitHub to <domain>/docs/x, now at /x.
# The target always starts with this site's own origin and a single slash, so an address like /docs//other.site stays here.
REDIRECT=r"""(function(){var l=location,m=/^\/docs(\/.*)?$/.exec(l.pathname);if(m)l.replace(l.origin+'/'+(m[1]||'').replace(/^[\/\\]+/,'')+l.search+l.hash)})()"""
LINKS=[('/#prices','Prices'),('/airports/','Airports'),('/cruise/','Cruise'),('/events/','Events'),('/#book','Book')]
PAGE=f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><script>{REDIRECT}</script><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found | Black Crown</title><meta name="robots" content="noindex">
<link rel="stylesheet" href="/styles.css"></head><body>
<div class=wrap><header><a class=logo href="/"></a><nav>{''.join(f'<a href="{h}">{t}</a>' for h,t in LINKS)}</nav></header>
<div class=hero><div class=kicker>Page not found</div><h1>We can’t find that page</h1><p class=sub>The address may have changed, or the link may be incomplete.</p>
<div class=btns><a class=btn href="/">Go to the homepage</a></div></div>
<section><h2>Looking for one of these?</h2><div class=btns>{''.join(f'<a class="btn ghost" href="{h}">{t}</a>' for h,t in LINKS)}</div></section>
<footer>© {co['name']} · {e(co['licence'])} · <a href="/legal/privacy/">Privacy</a> · <a href="/legal/terms/">Booking terms</a></footer></div></body></html>"""
(D/'404.html').write_text(PAGE)
# No newline at the end: exactly what GitHub writes when the domain is set in Settings, so its commit and our build agree.
(D/'CNAME').write_text(urlsplit(co['domain']).hostname)
print('404.html and CNAME ok')
