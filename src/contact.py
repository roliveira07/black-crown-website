"""How a visitor reaches us, from data/company.json. With a WhatsApp number the buttons open WhatsApp; with none they open
an email to co['email'] and WhatsApp is not mentioned anywhere. Setting the number later brings the buttons back."""
import html, json, pathlib, re
from urllib.parse import quote
R = pathlib.Path(__file__).resolve().parent.parent
co = json.load(open(R/'data/company.json')); ct = json.load(open(R/'data/content.json'))
WA = re.sub(r'\D', '', co['whatsapp'])  # wa.me takes digits only, so '+44 7700 900123' may be typed as people write it
EMAIL = co['email']

def label(text, L):
    """'Book {via}' -> 'Book on WhatsApp' or 'Book by email', in the page language."""
    return text.replace('{via}', ct[L]['via_whatsapp' if WA else 'via_email'])

def href(msg=''):
    """Link with msg pre-filled (plain text, one field per line), escaped for an href attribute. By email the first line is the
    subject and the rest the body, with the CRLF line breaks mailto needs (RFC 6068)."""
    if WA: return f'https://wa.me/{WA}' + (f'?text={quote(msg, safe="")}' if msg else '')
    if not msg: return f'mailto:{EMAIL}'
    head, _, body = msg.partition('\n')
    return html.escape(f"mailto:{EMAIL}?subject={quote(head.rstrip(':'), safe='')}&body={quote(body.replace(chr(10), chr(13) + chr(10)), safe='')}")

def address():
    """Email mode only: the address in plain sight under the button, for visitors whose device has no email app set up."""
    return '' if WA else f'<p class=alt><a href="mailto:{EMAIL}">{EMAIL}</a></p>'
