// Unit tests for the CI test planner (impact.mjs). Run: node --test tests/e2e/impact.test.mjs (no browser, no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { code, globToRegExp, modeFor, planImpact, planTarget, planFull, playwrightArgs, specPath } from './impact.mjs';

const MAP = JSON.parse(readFileSync(new URL('./impact.json', import.meta.url), 'utf8'));
const SPECS = ['booking', 'brand', 'cars', 'legal', 'links', 'live', 'pages', 'phone', 'quote', 'quote-calc'].map(specPath);
const impact = (changed, onlyChanged = []) => planImpact({ changed, rules: MAP.rules, specFiles: SPECS, onlyChangedSpecs: onlyChanged });
const files = (plan, repeat = 1) => (plan.runs.find((r) => r.repeat === repeat)?.files || []).slice().sort();

test('globs: * stays inside a folder, ** crosses folders (and matches none), ? is one character', () => {
  assert.ok(globToRegExp('backend/**').test('backend/test/simulate.js'));
  assert.ok(globToRegExp('docs/**/*.html').test('docs/index.html'));
  assert.ok(globToRegExp('docs/**/*.html').test('docs/pt/airports/heathrow/index.html'));
  assert.ok(!globToRegExp('docs/*.png').test('docs/brand/logo/x.png'));
  assert.ok(globToRegExp('tests/e2e/?ages.spec.mjs').test('tests/e2e/pages.spec.mjs'));
  assert.ok(!globToRegExp('data/prices.json').test('data/pricesXjson'), 'dots are literal');
  assert.ok(!globToRegExp('src/seo.py').test('old/src/seo.py'), 'anchored at the start');
});

test('mode: main, nightly and a bare manual run are full; branches and PRs are impact; inputs make a target run', () => {
  assert.equal(modeFor({ event: 'push', ref: 'refs/heads/main' }), 'full');
  assert.equal(modeFor({ event: 'schedule', ref: 'refs/heads/main' }), 'full');
  assert.equal(modeFor({ event: 'workflow_dispatch', ref: 'refs/heads/x', inputs: {} }), 'full');
  assert.equal(modeFor({ event: 'workflow_dispatch', ref: 'refs/heads/x', inputs: { project: 'iphone-se-webkit' } }), 'target');
  assert.equal(modeFor({ event: 'workflow_dispatch', ref: 'refs/heads/x', inputs: { grep: '  ' } }), 'full');
  assert.equal(modeFor({ event: 'push', ref: 'refs/heads/ci/fast-lanes' }), 'impact');
  assert.equal(modeFor({ event: 'pull_request', ref: 'refs/pull/3/merge' }), 'impact');
  assert.throws(() => modeFor({ event: 'release', ref: 'refs/tags/v1' }), /unknown event/);
});

test('an unmapped path runs every spec (a gap in the map never skips tests)', () => {
  const plan = impact(['somewhere/new.txt']);
  assert.deepEqual(files(plan), SPECS.slice().sort());
  assert.deepEqual(plan.unmapped, ['somewhere/new.txt']);
  assert.equal(plan.build, true);
  assert.equal(plan.backend, true, 'and the simulator');
});

test('backend: the simulator plus booking and pages (both read Code.gs), no build', () => {
  const plan = impact(['backend/Code.gs', 'backend/test/simulate.js']);
  assert.equal(plan.backend, true);
  assert.equal(plan.build, false);
  assert.deepEqual(files(plan), [specPath('booking'), specPath('pages')]);
});

test('prices: the build plus quote, quote-calc, booking and pages', () => {
  const plan = impact(['data/prices.json']);
  assert.equal(plan.build, true);
  assert.equal(plan.backend, false);
  assert.deepEqual(files(plan), ['booking', 'pages', 'quote-calc', 'quote'].map(specPath).sort());
});

test('seo: the build plus pages', () => {
  assert.deepEqual(files(impact(['data/seo.json', 'src/seo.py'])), [specPath('pages')]);
});

test('styles: brand, phone and pages (font layout shift)', () => {
  assert.deepEqual(files(impact(['docs/styles.css'])), [specPath('brand'), specPath('pages'), specPath('phone')]);
});

test('a rebuilt landing page: the build (docs/ must match it) plus every spec that visits such pages', () => {
  const plan = impact(['docs/pt/airports/heathrow/index.html']);
  assert.equal(plan.build, true);
  assert.deepEqual(files(plan), ['booking', 'brand', 'cars', 'legal', 'links', 'live', 'pages', 'phone'].map(specPath));
  assert.deepEqual(files(impact(['docs/es/index.html'])), SPECS.slice().sort(), 'home pages: every spec');
  assert.deepEqual(files(impact(['src/cruise.py'])), files(plan), 'a generator: the same specs as its pages');
});

test('content.json also runs brand', () => {
  assert.ok(files(impact(['data/content.json'])).includes(specPath('brand')));
});

test('a changed spec runs alone, three times; specs Playwright finds through a changed helper run once', () => {
  const one = impact(['tests/e2e/brand.spec.mjs'], [specPath('brand')]);
  assert.deepEqual(files(one, 3), [specPath('brand')]);
  assert.deepEqual(files(one, 1), []);
  assert.equal(one.build, false);
  const helper = impact(['tests/e2e/helpers.mjs'], [specPath('pages'), specPath('quote')]);
  assert.deepEqual(files(helper, 1), [specPath('pages'), specPath('quote')]);
  assert.deepEqual(files(helper, 3), []);
});

test('a deleted spec is not run', () => {
  const plan = impact(['tests/e2e/old.spec.mjs'], []);
  assert.deepEqual(plan.runs, []);
});

test('a spec in both lists runs only in the repeat run', () => {
  const plan = impact(['data/prices.json', 'tests/e2e/quote.spec.mjs'], [specPath('quote')]);
  assert.deepEqual(files(plan, 1), ['booking', 'pages', 'quote-calc'].map(specPath));
  assert.deepEqual(files(plan, 3), [specPath('quote')]);
});

test('if Playwright could not list changed specs, every spec runs', () => {
  const plan = impact(['tests/e2e/helpers.mjs'], null);
  assert.deepEqual(files(plan), SPECS.slice().sort());
});

test('test-runner files (config, server, planner, workflow) run everything', () => {
  for (const f of ['tests/e2e/playwright.config.mjs', 'tests/e2e/impact.json', 'tests/e2e/plan.mjs', '.github/workflows/e2e.yml', 'package-lock.json']) {
    assert.deepEqual(files(impact([f])), SPECS.slice().sort(), f);
    assert.equal(impact([f]).backend, true, `${f}: simulator too`);
  }
});

test('docs-only changes (markdown) run nothing', () => {
  const plan = impact(['README.md', 'brand/cars/README.md']);
  assert.deepEqual(plan.runs, []);
  assert.equal(plan.build, false);
  assert.equal(plan.backend, false);
});

test('every spec the map names exists (the map cannot point at a renamed spec)', () => {
  assert.throws(() => planImpact({ changed: ['x'], rules: [{ paths: ['x'], specs: ['nope'] }], specFiles: SPECS, onlyChangedSpecs: [] }), /nope/);
  for (const rule of MAP.rules) {
    if (Array.isArray(rule.specs)) for (const s of rule.specs) assert.ok(SPECS.includes(specPath(s)), `${s} in impact.json`);
  }
});

test('target: project, spec glob and grep pass through; an unmatched spec is an error', () => {
  const plan = planTarget({ project: 'iphone-se-webkit', spec: 'tests/e2e/b*.spec.mjs', grep: 'tokens', specFiles: SPECS });
  assert.deepEqual(plan.runs, [{ files: [specPath('booking'), specPath('brand')], repeat: 1, projects: ['iphone-se-webkit'], grep: 'tokens' }]);
  assert.equal(plan.build, false);
  assert.deepEqual(planTarget({ spec: 'brand.spec.mjs', specFiles: SPECS }).runs[0].files, [specPath('brand')]);
  assert.deepEqual(planTarget({ spec: 'brand', specFiles: SPECS }).runs[0].files, [specPath('brand')]);
  assert.deepEqual(planTarget({ project: 'desktop, phone', specFiles: SPECS }).runs[0], { files: null, repeat: 1, projects: ['desktop', 'phone'], grep: '' });
  assert.throws(() => planTarget({ spec: 'tests/e2e/nope.spec.mjs', specFiles: SPECS }), /no spec matches/);
});

test('full: build, simulator and every spec, with flaky tests reported as failures', () => {
  const plan = planFull();
  assert.equal(plan.build, true);
  assert.equal(plan.backend, true);
  assert.deepEqual(playwrightArgs(plan.runs[0]), ['--retries=1', '--fail-on-flaky-tests']);
});

test('fast lanes never retry; repeat runs repeat; files are exact-match filters', () => {
  assert.deepEqual(playwrightArgs({ files: [specPath('brand')], repeat: 3 }),
    ['--retries=0', '--repeat-each=3', 'tests/e2e/brand\\.spec\\.mjs$']);
  assert.deepEqual(playwrightArgs({ files: null, repeat: 1, projects: ['iphone-se-webkit'], grep: 'a b' }),
    ['--retries=0', '--project=iphone-se-webkit', '--grep=a b']);
});

// Coverage check: read each spec for the pages it visits and the files it loads, and fail if impact.json would skip
// that spec when one of those files changes. Static and approximate (string literals, helper imports), but cheap.
const SITE = new URL('../../', import.meta.url);
const DOMAIN = JSON.parse(readFileSync(new URL('data/company.json', SITE), 'utf8')).domain.replace(/\/$/, '') + '/';
const SITEMAP = [...readFileSync(new URL('docs/sitemap.xml', SITE), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].slice(DOMAIN.length));
const HELPER_FILES = {
  company: ['data/company.json'], LIVE_BASE: ['data/company.json'], prices: ['data/prices.json'], expectedQuote: ['data/prices.json'],
  usd: ['data/prices.json'], content: ['data/content.json'], quoteData: ['data/quote.json'], quoteRules: ['data/quote.json', 'data/prices.json'], seo: ['data/seo.json'], renderSeo: ['data/seo.json', 'data/prices.json'],
  sitemapPaths: ['docs/sitemap.xml'], buildVariant: ['data/company.json', 'data/content.json'],
};
const generatorOf = (p) => (/^(pt|es)\/(cruise|events|airports)\//.test(p) ? 'src/landing_i18n.py'
  : /^(cruise|events|airports|legal)\//.test(p) ? `src/${{ cruise: 'cruise', events: 'events', airports: 'airports', legal: 'legal' }[p.split('/')[0]]}.py`
  : 'src/build.py');

function specLoads(source) {
  const imported = (/import \{([^}]*)\} from '\.\/helpers\.mjs'/.exec(source)?.[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
  const files = new Set(imported.flatMap((n) => HELPER_FILES[n] || []));
  for (const m of source.matchAll(/readFileSync\(new URL\('\.\.\/\.\.\/([^']+)'/g)) files.add(m[1]);
  const pages = new Set(imported.includes('sitemapPaths') ? SITEMAP : []);
  for (const m of source.matchAll(/['`]((?:\$\{\w+\}\/|pt\/|es\/)?(?:cruise|events|airports|legal)\/[a-z0-9/-]*)['`]/g)) {
    for (const p of m[1].startsWith('${') ? ['pt/', 'es/'].map((l) => m[1].replace(/^\$\{\w+\}\//, l)) : [m[1]]) pages.add(p);
  }
  if (/'\.\/'/.test(source)) pages.add('');
  if (/`\$\{\w+\}\/`/.test(source)) ['pt/', 'es/'].forEach((p) => pages.add(p));
  for (const p of pages) { files.add(generatorOf(p)); files.add(`docs/${p}index.html`); }
  return [...files];
}

test('the spec scanner finds what the specs load (guards the check below)', () => {
  const pages = specLoads(readFileSync(new URL('pages.spec.mjs', import.meta.url), 'utf8'));
  for (const f of ['backend/Code.gs', 'data/seo.json', 'data/content.json', 'docs/sitemap.xml', 'src/cruise.py', 'src/landing_i18n.py', 'src/legal.py', 'docs/pt/cruise/dover/index.html']) assert.ok(pages.includes(f), f);
  const booking = specLoads(readFileSync(new URL('booking.spec.mjs', import.meta.url), 'utf8'));
  assert.ok(booking.includes('docs/pt/cruise/southampton/index.html') && booking.includes('src/landing_i18n.py'), 'template-literal pages');
  const quote = specLoads(readFileSync(new URL('quote.spec.mjs', import.meta.url), 'utf8'));
  for (const f of ['docs/index.html', 'docs/pt/index.html', 'docs/es/index.html', 'data/prices.json']) assert.ok(quote.includes(f), `quote: ${f}`);
});

test('impact.json never skips a spec for a file that spec loads or a page it visits', () => {
  const misses = [];
  for (const spec of SPECS) {
    const name = spec.split('/').pop().replace('.spec.mjs', '');
    for (const file of specLoads(readFileSync(new URL(spec.split('/').pop(), import.meta.url), 'utf8'))) {
      const rule = MAP.rules.find((r) => r.paths.some((g) => globToRegExp(g).test(file)));
      if (rule && rule.specs !== 'all' && !(Array.isArray(rule.specs) && rule.specs.includes(name))) misses.push(`${file} -> ${name}`);
    }
  }
  assert.deepEqual(misses, []);
});

test('plan.mjs: when Playwright cannot list the tests, it says which command and why, and exits non-zero', async () => {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['tests/e2e/plan.mjs'], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8',
    env: { ...process.env, GITHUB_EVENT_NAME: 'workflow_dispatch', INPUT_PROJECT: 'no-such-project', INPUT_SPEC: '', INPUT_GREP: '', GITHUB_OUTPUT: '', GITHUB_STEP_SUMMARY: '', E2E_PLAN: '/dev/null' },
  });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Playwright could not list tests for: playwright test --retries=0 --project=no-such-project/);
  assert.match(r.stderr, /Project\(s\) "no-such-project" not found/);
  assert.doesNotMatch(r.stderr, /at .*plan\.mjs:\d+/, 'a message, not a stack trace');
});

test('workflow: a pull request from this repo is not tested twice (its branch push already runs); fork PRs still run', () => {
  const yml = readFileSync(new URL('../../.github/workflows/e2e.yml', import.meta.url), 'utf8');
  assert.match(yml, /^ {2}pull_request:/m);
  assert.match(yml, /^ {4}if: github\.event_name != 'pull_request' \|\| github\.event\.pull_request\.head\.repo\.full_name != github\.repository$/m);
});

test('workflow: the skipped pull_request job and the push job have different check names on the same commit', () => {
  const yml = readFileSync(new URL('../../.github/workflows/e2e.yml', import.meta.url), 'utf8');
  const m = yml.match(/^ {4}name: \$\{\{ github\.event_name == 'pull_request' && '([^']+)' \|\| '([^']+)' \}\}$/m);
  assert.ok(m, 'the e2e job name depends on the event');
  const [, prName, otherName] = m;
  assert.equal(otherName, 'e2e', 'push, schedule and dispatch runs keep the check name e2e');
  assert.notEqual(prName, otherName);
});

test('step summary: names and commands are code spans, with backticks and line breaks stripped', () => {
  assert.equal(code('a`b\n# c\r'), '`ab# c`');
  assert.equal(code('tests/e2e/brand.spec.mjs'), '`tests/e2e/brand.spec.mjs`');
  assert.ok(impact(['data/prices.json']).why[0].startsWith('`data/prices.json`: '));
  assert.ok(impact(['x`y.txt']).why[0].startsWith('`xy.txt`: '));
});
