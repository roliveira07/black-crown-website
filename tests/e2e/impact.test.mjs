// Unit tests for the CI test planner (impact.mjs). Run: node --test tests/e2e/impact.test.mjs (no browser, no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { globToRegExp, modeFor, planImpact, planTarget, planFull, playwrightArgs, specPath } from './impact.mjs';

const MAP = JSON.parse(readFileSync(new URL('./impact.json', import.meta.url), 'utf8'));
const SPECS = ['booking', 'brand', 'cars', 'legal', 'links', 'pages', 'phone', 'quote'].map(specPath);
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
});

test('backend: the simulator plus pages (pages.spec reads Code.gs for response-time promises), no build', () => {
  const plan = impact(['backend/Code.gs', 'backend/test/simulate.js']);
  assert.equal(plan.backend, true);
  assert.equal(plan.build, false);
  assert.deepEqual(files(plan), [specPath('pages')]);
});

test('prices: the build plus quote and pages', () => {
  const plan = impact(['data/prices.json']);
  assert.equal(plan.build, true);
  assert.equal(plan.backend, false);
  assert.deepEqual(files(plan), [specPath('pages'), specPath('quote')]);
});

test('seo: the build plus pages', () => {
  assert.deepEqual(files(impact(['data/seo.json', 'src/seo.py'])), [specPath('pages')]);
});

test('styles: brand, phone and pages (font layout shift)', () => {
  assert.deepEqual(files(impact(['docs/styles.css'])), [specPath('brand'), specPath('pages'), specPath('phone')]);
});

test('a rebuilt page is checked by the build (docs/ must match it) plus pages and links', () => {
  const plan = impact(['docs/pt/airports/heathrow/index.html']);
  assert.equal(plan.build, true);
  assert.deepEqual(files(plan), [specPath('links'), specPath('pages')]);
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
  assert.deepEqual(files(plan, 1), [specPath('pages')]);
  assert.deepEqual(files(plan, 3), [specPath('quote')]);
});

test('if Playwright could not list changed specs, every spec runs', () => {
  const plan = impact(['tests/e2e/helpers.mjs'], null);
  assert.deepEqual(files(plan), SPECS.slice().sort());
});

test('test-runner files (config, server, planner, workflow) run everything', () => {
  for (const f of ['tests/e2e/playwright.config.mjs', 'tests/e2e/impact.json', 'tests/e2e/plan.mjs', '.github/workflows/e2e.yml', 'package-lock.json']) {
    assert.deepEqual(files(impact([f])), SPECS.slice().sort(), f);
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

