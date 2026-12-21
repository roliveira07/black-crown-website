// CI test planner, pure part: which lane runs which specs. No git, no Playwright, no file system (see plan.mjs).
// Tests: node --test tests/e2e/impact.test.mjs

export const specPath = (name) => `tests/e2e/${name}.spec.mjs`;
const escapeRe = (s) => s.replace(/[.+^${}()|[\]\\]/g, '\\$&');
/** A Markdown code span for the job summary: file names and dispatch inputs can't add formatting or links. */
export const code = (s) => `\`${String(s).replace(/[`\r\n]/g, '')}\``;

/** Glob to an anchored RegExp: `**\/` any folders (or none), `**` anything, `*` anything but `/`, `?` one character. */
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } else { re += '.*'; i += 1; }
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += escapeRe(c);
  }
  return new RegExp(`^${re}$`);
}

/** full: main, the nightly run and a manual run with no inputs. target: a manual run with inputs. impact: branches, PRs. */
export function modeFor({ event, ref, inputs = {} }) {
  if (event === 'schedule') return 'full';
  if (event === 'workflow_dispatch') return Object.values(inputs).some((v) => String(v || '').trim()) ? 'target' : 'full';
  if (event === 'push') return ref === 'refs/heads/main' ? 'full' : 'impact';
  if (event === 'pull_request') return 'impact';
  throw new Error(`unknown event ${event}`);
}

export const planFull = () => ({ mode: 'full', build: true, backend: true, runs: [{ files: null, repeat: 1, full: true }], why: ['full run'] });

/** Fast lane for a branch: the first impact.json rule matching each changed file decides; unmapped files run everything. */
export function planImpact({ changed, rules, specFiles, onlyChangedSpecs }) {
  const compiled = rules.map((r) => ({ ...r, res: r.paths.map(globToRegExp) }));
  for (const r of rules) {
    if (Array.isArray(r.specs)) for (const s of r.specs) if (!specFiles.includes(specPath(s))) throw new Error(`impact.json names spec "${s}", which does not exist`);
  }
  const once = new Set(); const why = []; const unmapped = [];
  let build = false; let backend = false;
  const all = () => { backend = true; specFiles.forEach((f) => once.add(f)); }; // everything includes the simulator
  for (const file of changed) {
    const rule = compiled.find((r) => r.res.some((re) => re.test(file)));
    if (!rule) { unmapped.push(file); build = true; all(); why.push(`${code(file)}: not in impact.json, so every spec`); continue; }
    build ||= !!rule.build; backend ||= !!rule.backend;
    if (rule.specs === 'all') all();
    else if (rule.specs === 'only-changed') (onlyChangedSpecs ?? specFiles).forEach((f) => once.add(f));
    else rule.specs.forEach((s) => once.add(specPath(s)));
    why.push(`${code(file)}: ${rule.specs === 'only-changed' && !onlyChangedSpecs ? 'all (changed specs unknown)' : JSON.stringify(rule.specs)}${rule.build ? ' + build' : ''}${rule.backend ? ' + simulator' : ''}`);
  }
  // A spec whose own file changed (and still exists) runs 3 times, so a flaky new test fails here, not on main.
  const repeat = changed.filter((f) => specFiles.includes(f));
  repeat.forEach((f) => once.delete(f));
  const runs = [];
  if (once.size) runs.push({ files: [...once].sort(), repeat: 1 });
  if (repeat.length) runs.push({ files: [...repeat].sort(), repeat: 3 });
  return { mode: 'impact', build, backend, runs, why, unmapped };
}

/** Manual slice (workflow_dispatch): project (comma-separated), spec (path, file name, short name or glob), grep. */
export function planTarget({ project = '', spec = '', grep = '', specFiles }) {
  const projects = project.split(',').map((s) => s.trim()).filter(Boolean);
  let files = null;
  if (spec.trim()) {
    const re = globToRegExp(spec.trim());
    const names = (f) => { const base = f.split('/').pop(); return [f, base, base.replace(/\.spec\.mjs$/, '')]; };
    files = specFiles.filter((f) => names(f).some((n) => re.test(n)));
    if (!files.length) throw new Error(`no spec matches "${spec}" (specs: ${specFiles.join(', ')})`);
  }
  const run = projects.length ? { files, repeat: 1, projects, grep: grep.trim() } : { files, repeat: 1, grep: grep.trim() };
  return { mode: 'target', build: false, backend: false, runs: [run], why: ['manual slice'] };
}

/** Playwright CLI arguments for one run. Fast lanes never retry; the full run retries once only to name flaky tests, and fails on them. */
export function playwrightArgs(run) {
  const args = run.full ? ['--retries=1', '--fail-on-flaky-tests'] : ['--retries=0'];
  if (run.repeat > 1) args.push(`--repeat-each=${run.repeat}`);
  for (const p of run.projects || []) args.push(`--project=${p}`);
  if (run.grep) args.push(`--grep=${run.grep}`);
  for (const f of run.files || []) args.push(`${escapeRe(f)}$`);
  return args;
}
