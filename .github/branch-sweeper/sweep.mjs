// Branch sweeper: deletes temporary branches on GitHub's side, after a push to main (see .github/workflows/branch-sweeper.yml).
//   (a) merged: a feat/ fix/ ci/ docs/ debug/ branch whose tip is an ancestor of origin/main. Nothing is lost.
//   (b) unmerged: only if .github/branch-sweep.txt lists "<branch> <full sha>" and the live tip is still that sha.
//       That file changes only through a reviewed commit, so an unmerged delete always has a review behind it.
//   (c) never: main, the default branch, tags (only refs/heads are read), or a name without one of those prefixes;
//       nor a branch still sitting on main's tip (fresh, no commits yet: it is about to be worked on).
//   (d) every delete is logged with its branch, sha and the command that restores it.
// Usage (in CI): node .github/branch-sweeper/sweep.mjs   env: DEFAULT_BRANCH, SWEEP_DRY_RUN=1 to only log.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const PREFIXES = ['feat/', 'fix/', 'ci/', 'docs/', 'debug/'];
const SAFE_NAME = /^[a-z0-9][a-z0-9._/-]*$/; // anything else is never touched (and never reaches a command line)
const SHA = /^[0-9a-f]{40}$/;

/** Parse branch-sweep.txt: "<branch> <40-hex sha>" per line; blank lines and # comments ignored. Any other line throws (fail closed). */
export function parseSweepList(text) {
  const list = new Map();
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const parts = line.split(/\s+/);
    if (parts.length !== 2 || !SAFE_NAME.test(parts[0]) || !SHA.test(parts[1])) {
      throw new Error(`branch-sweep.txt line ${i + 1}: expected "<branch> <full 40-character sha>"`);
    }
    if (list.has(parts[0])) throw new Error(`branch-sweep.txt line ${i + 1}: ${parts[0]} is listed twice`);
    list.set(parts[0], parts[1]);
  });
  return list;
}

/** Why a branch may never be swept, or null if it is a candidate. */
export function protectedReason(name, defaultBranch) {
  if (name === 'main' || name === defaultBranch) return 'main or the default branch';
  if (!SAFE_NAME.test(name)) return 'name outside the safe character set';
  if (!PREFIXES.some((p) => name.startsWith(p) && name.length > p.length)) return 'not a temporary prefix';
  return null;
}

/**
 * Pure selection. branches: [{ name, sha }] (refs/heads only); mainSha: origin/main's tip; isMerged(sha) -> bool
 * (ancestor of origin/main); sweepList: Map name -> sha. Returns { remove: [{ name, sha, why }], keep: [{ name, sha, why }] }.
 */
export function selectDeletions({ branches, defaultBranch, mainSha, isMerged, sweepList }) {
  if (!SHA.test(mainSha || '')) throw new Error("origin/main's sha is missing");
  const remove = []; const keep = [];
  for (const { name, sha } of branches) {
    const no = protectedReason(name, defaultBranch);
    if (no) { keep.push({ name, sha, why: no }); continue; }
    if (sha === mainSha) { keep.push({ name, sha, why: 'on main\'s tip with no commits yet' }); continue; }
    if (isMerged(sha)) { remove.push({ name, sha, why: 'merged: tip is in main' }); continue; }
    const listed = sweepList.get(name);
    if (!listed) { keep.push({ name, sha, why: 'unmerged and not in branch-sweep.txt' }); continue; }
    if (listed !== sha) { keep.push({ name, sha, why: `unmerged; listed at ${listed} but the tip has moved` }); continue; }
    remove.push({ name, sha, why: 'unmerged; listed in branch-sweep.txt at this exact tip' });
  }
  return { remove, keep };
}

export const restoreCommand = ({ name, sha }) => `git push origin ${sha}:refs/heads/${name}`;

/** The delete itself: refused by the server unless the branch still points at sha (lease), so a branch that moved is kept. */
export const deleteArgs = ({ name, sha }) => ['push', '--porcelain', `--force-with-lease=refs/heads/${name}:${sha}`, 'origin', `:refs/heads/${name}`];

/** After a failed delete: true only if the remote positively has no such branch. A failed lookup counts as still there. */
function goneFromRemote(git, name) {
  try { return git(['ls-remote', '--heads', 'origin', `refs/heads/${name}`]).trim() === ''; } catch { return false; }
}

/** Side effects through injected functions so tests use fakes. Returns the number of failed deletes. */
export function sweep({ git, readList, defaultBranch, dryRun = false, log = console.log }) {
  if (!defaultBranch) throw new Error('DEFAULT_BRANCH is not set');
  git(['fetch', '--prune', '--no-tags', 'origin', '+refs/heads/*:refs/remotes/origin/*']);
  const branches = git(['for-each-ref', '--format=%(refname:strip=3) %(objectname)', 'refs/remotes/origin/'])
    .split('\n').filter(Boolean).map((l) => { const [name, sha] = l.split(' '); return { name, sha }; })
    .filter((b) => b.name !== 'HEAD');
  const mainSha = git(['rev-parse', '--verify', 'refs/remotes/origin/main^{commit}']).trim();
  const isMerged = (sha) => { try { git(['merge-base', '--is-ancestor', sha, 'refs/remotes/origin/main']); return true; } catch { return false; } };
  const { remove, keep } = selectDeletions({ branches, defaultBranch, mainSha, isMerged, sweepList: parseSweepList(readList()) });
  for (const b of keep) log(`keep   ${b.name} ${b.sha} (${b.why})`);
  let failed = 0;
  for (const b of remove) {
    if (dryRun) { log(`would delete ${b.name} ${b.sha} (${b.why}); restore: ${restoreCommand(b)}`); continue; }
    try {
      git(deleteArgs(b));
      log(`deleted ${b.name} ${b.sha} (${b.why}); restore: ${restoreCommand(b)}`);
    } catch {
      if (goneFromRemote(git, b.name)) {
        log(`already gone ${b.name} ${b.sha} (deleted before this run reached it); restore: ${restoreCommand(b)}`);
        continue;
      }
      failed += 1;
      log(`FAILED to delete ${b.name} ${b.sha} (it may have moved; kept)`);
    }
  }
  if (!remove.length) log('nothing to sweep');
  return failed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const git = (args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const listPath = fileURLToPath(new URL('../branch-sweep.txt', import.meta.url));
  const failed = sweep({
    git, readList: () => readFileSync(listPath, 'utf8'),
    defaultBranch: process.env.DEFAULT_BRANCH, dryRun: process.env.SWEEP_DRY_RUN === '1',
  });
  process.exitCode = failed ? 1 : 0;
}
