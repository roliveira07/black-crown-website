"""The one menu every page has: Quote, Airports, Cruise, Events, Book, in the page's language (labels: data/content.json
"menu"). "Quote" and "Book" go to those sections of that language's homepage. The section you are in is marked with
aria-current: "page" on its own page (/airports/), "true" on the pages under it. The EN/PT/ES switch is added by postbuild.py."""
import html, json, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
ct = json.load(open(R/'data/content.json')); LANGS = json.load(open(R/'data/company.json'))['languages']
SECTIONS = ('airports', 'cruise', 'events')

def links(L, path, root=False):
    """[(text, href, aria-current or None)] for the page at path ('/pt/cruise/dover/'). Links are relative, so they work under
    any folder; root=True makes them start with '/' (the 404 page is served at any address)."""
    parts = path.strip('/').split('/') if path.strip('/') else []
    if parts and parts[0] in LANGS[1:]: parts = parts[1:]
    prefix = '' if L == 'en' else f'{L}/'
    up = '/' if root else '../' * path.strip('/').count('/') + ('../' if path.strip('/') else '')
    home = up + prefix + ('' if root else 'index.html')
    if path == '/' + prefix and not root: home = ''  # on that homepage: jump to the section, don't reload
    def current(section):
        if parts[:1] != [section]: return None
        return 'page' if len(parts) == 1 else 'true'
    t = ct[L]['menu']
    return ([(t['quote'], f'{home}#quote', None)]
            + [(t[s], f'{up}{prefix}{s}/' + ('' if root else 'index.html'), current(s)) for s in SECTIONS]
            + [(t['book'], f'{home}#book', None)])

def menu(L, path, root=False):
    a = ''.join(f'<a href="{href}"' + (f' aria-current="{cur}"' if cur else '') + f'>{html.escape(text)}</a>'
                for text, href, cur in links(L, path, root))
    return f'<nav class=menu aria-label="{html.escape(ct[L]["menu_label"])}">{a}</nav>'
