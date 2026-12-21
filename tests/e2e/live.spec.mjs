// The site as it goes live: the contact details it shows (and the ones it must not), on the domain in data/company.json.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { company, buildVariant, EMAIL_ONLY, WITH_NUMBERS } from './helpers.mjs';

const DOCS = fileURLToPath(new URL('../../docs/', import.meta.url));
/** Every text file of a built site: {'pt/index.html': '...', 'llms.txt': '...'}. */
const textFiles = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true }).map(String)
  .filter((f) => /\.(html|css|txt|xml|webmanifest|svg)$|CNAME$/.test(f)).sort().map((f) => [f, readFileSync(path.join(dir, f), 'utf8')]));
const hits = (files, re) => Object.entries(files).flatMap(([f, s]) => (s.match(re) ? [`${f}: ${s.match(re)[0]}`] : []));
const count = (s, re) => (s.match(re) || []).length;
const PLACEHOLDER = /example\.(com|org)|0000\s?000000|github\.io/i;
const ANY_WHATSAPP = /whatsapp|wa\.me/i;
const ANY_PHONE = /href="tel:|"telephone"/i;

test.describe('contact details', () => {
  test.skip(({ viewport }) => viewport.width < 1000, 'file checks, not layout');

  test('docs/ has no placeholder contact details and no github.io address', () => {
    const files = textFiles(DOCS);
    expect(Object.keys(files).length).toBeGreaterThan(62);
    expect(hits(files, PLACEHOLDER)).toEqual([]);
  });

  test('docs/ mentions WhatsApp and a phone number only if data/company.json has them', () => {
    const files = textFiles(DOCS);
    if (!company.whatsapp) expect(hits(files, ANY_WHATSAPP)).toEqual([]);
    if (!company.phone) expect(hits(files, ANY_PHONE)).toEqual([]);
    expect(files['index.html']).toContain(`"email": "${company.email}"`);
    expect(files['llms.txt']).toContain(`- Email: ${company.email}`);
  });

  test('without numbers every contact button is an email; adding the numbers brings the same buttons back as WhatsApp', () => {
    const none = textFiles(buildVariant(EMAIL_ONLY)); const set = textFiles(buildVariant(WITH_NUMBERS));
    expect(hits(none, ANY_WHATSAPP)).toEqual([]);
    expect(hits(none, ANY_PHONE)).toEqual([]);
    expect(Object.keys(set)).toEqual(Object.keys(none));
    const waButton = new RegExp(`<a class=btn href="https://wa\\.me/${WITH_NUMBERS.whatsapp}["?]`, 'g');
    const mailButton = new RegExp(`<a class=btn href="mailto:${company.email.replaceAll('.', '\\.')}["?]`, 'g');
    let buttons = 0;
    for (const f of Object.keys(none)) {
      buttons += count(none[f], mailButton);
      expect(count(set[f], waButton), f).toBe(count(none[f], mailButton));
      expect(count(set[f], mailButton), f).toBe(0);
    }
    expect(buttons, '3 home pages with one button, 48 landing pages with two').toBe(3 + 48 * 2);
    for (const f of ['index.html', 'pt/index.html', 'es/index.html']) expect(set[f]).toContain(`"telephone": "${WITH_NUMBERS.phone}"`);
    expect(set['llms.txt']).toContain(`- WhatsApp: https://wa.me/${WITH_NUMBERS.whatsapp}`);
    for (const f of ['legal/privacy/index.html', 'legal/terms/index.html']) expect(set[f]).toMatch(ANY_WHATSAPP);
  });

  test('the privacy notice says what the booking form really does', () => {
    const notice = (o) => textFiles(buildVariant(o))['legal/privacy/index.html'];
    expect(notice(EMAIL_ONLY)).toContain('opens your own email app');
    expect(notice(WITH_NUMBERS)).toContain('opens WhatsApp');
    expect(notice({ ...EMAIL_ONLY, booking_endpoint: 'https://booking.invalid/exec' })).toContain('only to our booking system');
  });
});
