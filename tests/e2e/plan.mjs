// CI test planner: decides what this push needs (impact.mjs), then runs it. Run from the site repo root.
//   node tests/e2e/plan.mjs              plan: in GitHub Actions reads the event and the dispatch inputs, writes step outputs
//   node tests/e2e/plan.mjs --saved      CI only: run the plan the step above wrote (same plan, no second git/Playwright pass)
//   node tests/e2e/plan.mjs --base origin/main [--run]    locally: what would a branch push run (and run it)
//   GITHUB_EVENT_NAME=workflow_dispatch INPUT_SPEC=brand node tests/e2e/plan.mjs --run    locally: a manual slice
// Dispatch inputs arrive as environment variables (INPUT_PROJECT, INPUT_SPEC, INPUT_GREP), never pasted into a shell.
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { code, modeFor, planFull, planImpact, planTarget, playwrightArgs } from './impact.mjs';

const CONFIG = 'tests/e2e/playwright.config.mjs';
const PLAYWRIGHT = 'node_modules/@playwright/test/cli.js';
const PLAN_FILE = process.env.E2E_PLAN || path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'e2e-plan.json');
const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(name); return i < 0 ? undefined : argv[i + 1]; };
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);

/** Playwright's own list of tests for these arguments: files, projects and a count. Throws if Playwright fails. */
function list(args) {
  let out;
  try {
    out = execFileSync(process.execPath, [PLAYWRIGHT, 'test', '--config', CONFIG, '--list', '--reporter=json', ...args],
      { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    // The JSON reporter puts config errors (unknown project, no tests) in its stdout report; show those, then stderr.
    let errors = '';
    try { errors = (JSON.parse(err.stdout).errors || []).map((e) => e.message).join('\n'); } catch { /* not JSON */ }
    throw new Error(`Playwright could not list tests for: playwright test ${args.join(' ')}\n${[errors, err.stderr].filter(Boolean).join('\n').trim()}`);
  }
  const files = new Set(); const projects = new Set(); let count = 0;
  const walk = (s) => {
    for (const sp of s.specs || []) for (const t of sp.tests) { files.add(`tests/e2e/${sp.file}`); projects.add(t.projectName); count++; }
    (s.suites || []).forEach(walk);
  };
  JSON.parse(out).suites.forEach(walk);
  return { files: [...files].sort(), projects: [...projects], count };
}

async function makePlan() {
  const event = process.env.GITHUB_EVENT_NAME || 'push';
  const ref = process.env.GITHUB_REF || 'refs/heads/local';
  const inputs = { project: process.env.INPUT_PROJECT, spec: process.env.INPUT_SPEC, grep: process.env.INPUT_GREP };
  const specFiles = readdirSync('tests/e2e').filter((f) => f.endsWith('.spec.mjs')).map((f) => `tests/e2e/${f}`).sort();
  const mode = flag('--base') ? 'impact' : modeFor({ event, ref, inputs });
  let plan;
  if (mode === 'full') plan = planFull();
  else if (mode === 'target') plan = planTarget({ ...inputs, specFiles });
  else {
    const base = git('merge-base', flag('--base') || 'origin/main', 'HEAD');
    // Working tree against the base (CI's tree is HEAD), plus new files: the same view as Playwright's --only-changed.
    const changed = [...new Set([...lines(git('diff', '--name-only', '--no-renames', base)), ...lines(git('ls-files', '--others', '--exclude-standard'))])].sort();
    let onlyChangedSpecs = null;
    try { onlyChangedSpecs = list([`--only-changed=${base}`]).files; } catch { console.log('Playwright could not list changed specs: running every spec they could touch.'); }
    plan = { ...planImpact({ changed, rules: JSON.parse(readFileSync('tests/e2e/impact.json', 'utf8')).rules, specFiles, onlyChangedSpecs }), base, changed };
  }
  // Ask Playwright which projects (so which browsers) each run touches: install only those.
  const { default: config } = await import(path.resolve(CONFIG));
  const browserOf = Object.fromEntries(config.projects.map((p) => [p.name, p.use?.browserName || config.use.browserName]));
  const browsers = new Set();
  for (const run of plan.runs) {
    run.args = playwrightArgs(run);
    const l = list(run.args);
    if (!l.count) throw new Error(`no tests match ${run.args.join(' ')}`);
    run.tests = l.count; run.listedProjects = l.projects;
    l.projects.forEach((p) => browsers.add(browserOf[p]));
  }
  plan.browsers = [...browsers].sort();
  return plan;
}

function report(plan) {
  const text = [
    `### E2E plan: ${plan.mode}`,
    ...(plan.base ? [`Base: ${plan.base.slice(0, 7)} · ${plan.changed.length} changed file(s)`] : []),
    ...plan.why.map((w) => `- ${w}`),
    `Build + docs/ check: ${plan.build ? 'yes' : 'no'} · booking simulator: ${plan.backend ? 'yes' : 'no'} · browsers: ${plan.browsers.join(' ') || 'none'}`,
    ...plan.runs.map((r) => `- ${code(`playwright test ${r.args.join(' ')}`)} (${r.tests} tests)`),
    ...(plan.runs.length ? [] : ['- no Playwright run needed']),
  ].join('\n');
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `build=${plan.build}\nbackend=${plan.backend}\nbrowsers=${plan.browsers.join(' ')}\nplaywright=${plan.runs.length > 0}\n`);
  }
}

function runAll(plan) {
  for (const run of plan.runs) {
    console.log(`\n> playwright test ${run.args.join(' ')}`);
    const r = spawnSync(process.execPath, [PLAYWRIGHT, 'test', '--config', CONFIG, ...run.args], { stdio: 'inherit' });
    if (r.status !== 0) process.exit(r.status || 1); // stop at the first failing run: its report and traces stay on disk
  }
}

if (argv.includes('--saved')) runAll(JSON.parse(readFileSync(PLAN_FILE, 'utf8')));
else {
  let plan;
  try { plan = await makePlan(); } catch (err) { console.error(`E2E plan failed: ${err.message}`); process.exit(1); }
  writeFileSync(PLAN_FILE, JSON.stringify(plan, null, 2));
  report(plan);
  if (argv.includes('--run')) runAll(plan);
}
