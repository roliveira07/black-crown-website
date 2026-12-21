// Unit tests for the branch sweeper: pure selection and the side-effect path with a fake git (no network, no repo).
// Run: node --test .github/branch-sweeper/sweep.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSweepList, selectDeletions, protectedReason, restoreCommand, deleteArgs, sweep } from './sweep.mjs';

const A = 'a'.repeat(40); const B = 'b'.repeat(40); const C = 'c'.repeat(40); const M = 'f'.repeat(40);
const merged = new Set([A, M]);
const pick = (branches, list = '') =>
  selectDeletions({ branches, defaultBranch: 'main', mainSha: M, isMerged: (s) => merged.has(s), sweepList: parseSweepList(list) });
const names = (xs) => xs.map((x) => x.name);

test('merged temporary branch is deleted', () => {
  const r = pick([{ name: 'feat/x', sha: A }]);
  assert.deepEqual(names(r.remove), ['feat/x']);
  assert.match(r.remove[0].why, /merged/);
});

test('every temporary prefix is swept when merged', () => {
  const r = pick(['feat/a', 'fix/a', 'ci/a', 'docs/a', 'debug/a'].map((name) => ({ name, sha: A })));
  assert.equal(r.remove.length, 5);
});

test('a fresh branch whose tip equals main (no commits yet) is kept, even when listed', () => {
  const r = pick([{ name: 'feat/new', sha: M }, { name: 'debug/new', sha: M }], `debug/new ${M}\n`);
  assert.deepEqual(names(r.remove), []);
  assert.ok(r.keep.every((k) => /no commits/.test(k.why)));
});

test('selection refuses to run without main\'s sha', () => {
  assert.throws(() => selectDeletions({ branches: [], defaultBranch: 'main', isMerged: () => true, sweepList: new Map() }), /main/);
});

test('sweep reads main\'s sha and keeps a branch sitting on it', () => {
  const { git, calls } = fakeGit([['main', M], ['ci/fresh', M], ['feat/done', A]]);
  sweep({ git, readList: () => '', defaultBranch: 'main', log: () => {} });
  assert.deepEqual(calls.filter((c) => c[0] === 'push').map((c) => c.at(-1)), [':refs/heads/feat/done']);
});

test('unmerged branch listed at its exact tip is deleted', () => {
  const r = pick([{ name: 'debug/y', sha: B }], `debug/y ${B}\n`);
  assert.deepEqual(names(r.remove), ['debug/y']);
});

test('unmerged branch listed but whose tip moved is kept', () => {
  const r = pick([{ name: 'fix/y', sha: C }], `fix/y ${B}\n`);
  assert.deepEqual(names(r.remove), []);
  assert.match(r.keep[0].why, /moved/);
});

test('unmerged unlisted branch is kept', () => {
  const r = pick([{ name: 'ci/z', sha: B }]);
  assert.deepEqual(names(r.remove), []);
  assert.match(r.keep[0].why, /not in branch-sweep/);
});

test('branch without a temporary prefix is kept even when merged or listed', () => {
  const r = pick([{ name: 'release', sha: A }, { name: 'feature/x', sha: B }, { name: 'feat/', sha: A }], `feature/x ${B}\n`);
  assert.deepEqual(names(r.remove), []);
  assert.ok(r.keep.every((k) => /prefix/.test(k.why)));
});

test('main and the default branch are never deleted', () => {
  assert.match(protectedReason('main', 'main'), /default/);
  assert.match(protectedReason('ci/default', 'ci/default'), /default/);
  const r = selectDeletions({ branches: [{ name: 'main', sha: M }, { name: 'ci/default', sha: M }], defaultBranch: 'ci/default', mainSha: M,
    isMerged: () => true, sweepList: parseSweepList(`ci/default ${M}\n`) });
  assert.deepEqual(names(r.remove), []);
});

test('names outside the safe character set are never deleted', () => {
  const r = pick([{ name: 'feat/$(x)', sha: A }, { name: 'feat/X', sha: A }, { name: 'feat/a b', sha: A }]);
  assert.deepEqual(names(r.remove), []);
});

test('sweep list: comments and blanks ignored; malformed, short sha or duplicate lines throw', () => {
  assert.equal(parseSweepList(`# note\n\n  debug/y ${B}  \n`).get('debug/y'), B);
  assert.throws(() => parseSweepList('debug/y abc123\n'), /line 1/);
  assert.throws(() => parseSweepList(`debug/y ${B} extra\n`), /line 1/);
  assert.throws(() => parseSweepList(`debug/y ${B.toUpperCase()}\n`), /line 1/);
  assert.throws(() => parseSweepList(`debug/y ${B}\ndebug/y ${C}\n`), /twice/);
});

test('restore command and delete arguments name the exact sha (lease: a moved branch is not deleted)', () => {
  assert.equal(restoreCommand({ name: 'ci/a', sha: A }), `git push origin ${A}:refs/heads/ci/a`);
  assert.deepEqual(deleteArgs({ name: 'ci/a', sha: A }),
    ['push', '--porcelain', `--force-with-lease=refs/heads/ci/a:${A}`, 'origin', ':refs/heads/ci/a']);
});

function fakeGit(refs, { failDelete = [], gone = [], lsRemoteFails = false } = {}) {
  const calls = [];
  const git = (args) => {
    calls.push(args);
    if (args[0] === 'rev-parse') return `${M}\n`;
    if (args[0] === 'for-each-ref') return refs.map(([n, s]) => `${n} ${s}`).join('\n') + '\n';
    if (args[0] === 'merge-base') { if (!merged.has(args[2])) throw new Error('not ancestor'); return ''; }
    if (args[0] === 'ls-remote') {
      if (lsRemoteFails) throw new Error('network');
      const n = args.at(-1).replace('refs/heads/', '');
      return gone.includes(n) ? '' : `${A}\t${args.at(-1)}\n`;
    }
    if (args[0] === 'push' && failDelete.some((n) => args.at(-1) === `:refs/heads/${n}`)) throw new Error('stale info');
    return '';
  };
  return { git, calls };
}

test('sweep deletes only the selected branches, logs branch, sha and restore, and skips origin/HEAD', () => {
  const { git, calls } = fakeGit([['HEAD', M], ['main', M], ['feat/done', A], ['debug/old', B], ['ci/open', C]]);
  const lines = [];
  const failed = sweep({ git, readList: () => `debug/old ${B}\n`, defaultBranch: 'main', log: (l) => lines.push(l) });
  assert.equal(failed, 0);
  const pushes = calls.filter((c) => c[0] === 'push').map((c) => c.at(-1));
  assert.deepEqual(pushes, [':refs/heads/feat/done', ':refs/heads/debug/old']);
  assert.ok(lines.some((l) => l.startsWith('deleted feat/done') && l.includes(A) && l.includes(restoreCommand({ name: 'feat/done', sha: A }))));
  assert.ok(lines.some((l) => l.startsWith('keep   ci/open')));
  assert.ok(!lines.some((l) => l.includes('HEAD ')));
});

test('dry run deletes nothing; a failed delete is counted and the rest continue', () => {
  const dry = fakeGit([['feat/done', A]]);
  sweep({ git: dry.git, readList: () => '', defaultBranch: 'main', dryRun: true, log: () => {} });
  assert.equal(dry.calls.filter((c) => c[0] === 'push').length, 0);
  const f = fakeGit([['feat/done', A], ['fix/done', A]], { failDelete: ['feat/done'] });
  const failed = sweep({ git: f.git, readList: () => '', defaultBranch: 'main', log: () => {} });
  assert.equal(failed, 1);
  assert.equal(f.calls.filter((c) => c[0] === 'push').length, 2);
});

test('missing default branch or a malformed list stops before any delete', () => {
  const g = fakeGit([['feat/done', A]]);
  assert.throws(() => sweep({ git: g.git, readList: () => '', defaultBranch: '', log: () => {} }), /DEFAULT_BRANCH/);
  assert.throws(() => sweep({ git: g.git, readList: () => 'junk\n', defaultBranch: 'main', log: () => {} }), /line 1/);
  assert.equal(g.calls.filter((c) => c[0] === 'push').length, 0);
});

test('the committed sweep list parses and every line is a temporary branch', () => {
  const list = parseSweepList(readFileSync(new URL('../branch-sweep.txt', import.meta.url), 'utf8'));
  for (const name of list.keys()) assert.equal(protectedReason(name, 'main'), null, name);
});

test('workflow: main pushes and manual runs only, never pull_request, contents: write only, events via env only', () => {
  const yml = readFileSync(new URL('../workflows/branch-sweeper.yml', import.meta.url), 'utf8')
    .split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  assert.doesNotMatch(yml, /pull_request/);
  assert.match(yml, /push:\n\s+branches: \[main\]/);
  assert.match(yml, /workflow_dispatch/);
  assert.match(yml, /permissions:\n\s+contents: write\n(?![ \t]+\w+:)/);
  assert.match(yml, /github\.ref == 'refs\/heads\/main'/);
  for (const line of yml.split('\n').filter((l) => l.includes('${{'))) {
    assert.match(line, /^\s+(if:|[A-Z_]+:)/, `expression outside env/if: ${line.trim()}`);
  }
});

test('branch CI (e2e.yml) runs these sweeper tests straight after the planner unit tests', () => {
  const yml = readFileSync(new URL('../workflows/e2e.yml', import.meta.url), 'utf8');
  assert.match(yml, /- name: Planner unit tests\n\s+run: node --test tests\/e2e\/impact\.test\.mjs\n\s+- name: Sweeper unit tests\n\s+run: node --test \.github\/branch-sweeper\/sweep\.test\.mjs\n/);
});

test('a failed delete of a branch already gone from the remote is logged and counts as success', () => {
  const g = fakeGit([['feat/done', A]], { failDelete: ['feat/done'], gone: ['feat/done'] });
  const lines = [];
  const failed = sweep({ git: g.git, readList: () => '', defaultBranch: 'main', log: (l) => lines.push(l) });
  assert.equal(failed, 0);
  assert.deepEqual(g.calls.find((c) => c[0] === 'ls-remote'), ['ls-remote', '--heads', 'origin', 'refs/heads/feat/done']);
  assert.ok(lines.some((l) => l.startsWith('already gone feat/done') && l.includes(restoreCommand({ name: 'feat/done', sha: A }))));
});

test('a failed delete of a branch that still exists (or whose state cannot be read) fails the run', () => {
  const still = fakeGit([['feat/done', A]], { failDelete: ['feat/done'] });
  assert.equal(sweep({ git: still.git, readList: () => '', defaultBranch: 'main', log: () => {} }), 1);
  const unknown = fakeGit([['feat/done', A]], { failDelete: ['feat/done'], lsRemoteFails: true });
  assert.equal(sweep({ git: unknown.git, readList: () => '', defaultBranch: 'main', log: () => {} }), 1);
});

test('sweep list: # comment lines (also indented) and blank or whitespace-only lines are skipped', () => {
  const list = parseSweepList(`# Before restoring a branch, remove its line here.\n   # indented note\n\n \t \nci/a ${A}\n`);
  assert.deepEqual([...list], [['ci/a', A]]);
});

test('the committed sweep list tells you to remove a line before restoring that branch', () => {
  const text = readFileSync(new URL('../branch-sweep.txt', import.meta.url), 'utf8');
  assert.match(text, /^# Before restoring a branch, remove its line here\.$/m);
});
