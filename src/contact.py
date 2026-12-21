"""How a visitor reaches us: by email, to co['email'] in data/company.json, so every job arrives where it can be registered."""
import html, json, pathlib
from urllib.parse import quote
R = pathlib.Path(__file__).resolve().parent.parent
EMAIL = json.load(open(R/'data/company.json'))['email']

def href(msg=''):
    """mailto link with msg pre-filled (plain text, one field per line), escaped for an href attribute. The first line is the
    subject and the rest the body, with the CRLF line breaks mailto needs (RFC 6068)."""
    if not msg: return f'mailto:{EMAIL}'
    head, _, body = msg.partition('\n')
    return html.escape(f"mailto:{EMAIL}?subject={quote(head.rstrip(':'), safe='')}&body={quote(body.replace(chr(10), chr(13) + chr(10)), safe='')}")

def address():
    """The address in plain sight under the button, for visitors whose device has no email app set up."""
    return f'<p class=alt><a href="mailto:{EMAIL}">{EMAIL}</a></p>'
