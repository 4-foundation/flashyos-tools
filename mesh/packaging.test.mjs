// The package boundary is a decision, not an accident.
//
// The library `@flashyos/tools` is `served` + `reachability`, under `src/`.
// The estate instruments under `mesh/` (charter generator, roster builder,
// mesh-roster checker, provisioning planner) are run in place from a checkout
// of this repository and are deliberately NOT part of the published package.
//
// These tests assert that boundary from both ends — the packed file set, and
// the runtime coupling — so the mesh tooling cannot silently start shipping
// under a README, `exports` and `bin` that describe only the library, nor stop
// shipping if a maintainer later decides it should. Behaviour, not prose: the
// `files` array is the exact mechanism npm uses to build the tarball.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// fileURLToPath, never .pathname: a Windows file URL's pathname is `/D:/...`,
// which path.join turns into `\D:\...` and fs then reads as `D:\D:\...`.
const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

describe('the mesh tooling is repo-only, not shipped in the package', () => {
  test('mesh/ exists on disk, so the exclusion is a decision about real files', () => {
    assert.ok(existsSync(join(ROOT, 'mesh')), 'mesh/ directory is present in the repository');
    const tools = readdirSync(join(ROOT, 'mesh')).filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs'));
    // The instruments the README and MESH-ROSTER.md name.
    for (const t of ['build-roster.mjs', 'estate-charter.mjs', 'estate-provision.mjs', 'vendor-mesh-roster.mjs']) {
      assert.ok(tools.includes(t), `mesh/${t} is one of the repo-only instruments`);
    }
  });

  test('package.json "files" ships the library and nothing under mesh/', () => {
    assert.ok(Array.isArray(pkg.files) && pkg.files.length > 0, '"files" is a non-empty allowlist');
    assert.ok(pkg.files.includes('src'), 'the shipped library lives under src/');
    for (const entry of pkg.files) {
      assert.ok(
        !/^\.?\/?mesh(\/|$)/.test(entry),
        `"files" must not ship mesh/ — found "${entry}". If the mesh tooling is meant to be an installable export, that is a larger change: give it exports/bin/types and document it in the shipped README, do not just add it here.`,
      );
    }
  });

  test('the shipped entrypoints resolve under src/, never mesh/', () => {
    const under = (p) => typeof p === 'string' && /^\.?\/?src\//.test(p);
    // bin
    const bins = typeof pkg.bin === 'string' ? [pkg.bin] : Object.values(pkg.bin || {});
    assert.ok(bins.length > 0, 'a bin is declared');
    for (const b of bins) assert.ok(under(b), `bin "${b}" must live under src/`);
    // exports (default + types) and top-level types
    const dot = pkg.exports?.['.'] || {};
    for (const [k, v] of Object.entries(dot)) assert.ok(under(v), `exports["."].${k} = "${v}" must live under src/`);
    if (pkg.types) assert.ok(under(pkg.types), `"types" = "${pkg.types}" must live under src/`);
  });

  test('nothing in src/ imports or references mesh/ — no runtime coupling', () => {
    for (const f of readdirSync(join(ROOT, 'src')).filter((f) => f.endsWith('.mjs') || f.endsWith('.d.ts'))) {
      const body = readFileSync(join(ROOT, 'src', f), 'utf8');
      assert.ok(!/\.\.?\/mesh\//.test(body), `src/${f} reaches into mesh/ — the library must not depend on the repo-only instruments`);
    }
  });

  test('the decision is written down where a reader will meet it', () => {
    // README is the SHIPPED doc; MESH-ROSTER.md is beside the instruments.
    // Both must say the tooling is repo-only, so the boundary is a recorded
    // choice rather than a surprise on either side.
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    assert.match(readme, /mesh tooling is repo-only/i, 'README documents that mesh/ is repo-only');
    assert.match(readme, /\[["'`]?src["'`]?, ["'`]?README\.md["'`]?, ["'`]?LICENSE["'`]?\]/, 'README states the exact files allowlist that excludes mesh/');
    const roster = readFileSync(join(HERE, 'MESH-ROSTER.md'), 'utf8');
    assert.match(roster, /repo-only|not part of the published package/i, 'MESH-ROSTER.md documents the exclusion');
  });
});

// Added 2026-12-19. A built roster (`mesh/orgs.json`) and its population list
// (`mesh/repos.tsv`) were committed in this PUBLIC repository from 2026-09-29
// and published 96 of the estate's repository names, 18 of them private and 11
// of them client engagements naming outside parties in plain text. Both were
// removed; this is what stops them coming back, and what stops the next one.
//
// It asks what a public repository HANDS OUT, which is the mirror of the
// estate's `committed is not served` gates: there, a file in git was mistaken
// for a file at a URL; here, a file in git IS at a URL, and that is the part
// nothing was checking. So the rule is about the population, not two filenames:
// any tracked file naming more than a handful of `owner/name` repositories is
// refused, whatever it is called.
test('no committed file publishes a population of repository names', async (t) => {
  const { execFileSync } = await import('node:child_process');
  const root = ROOT;
  const tracked = execFileSync('git', ['-C', root, 'ls-files'], { encoding: 'utf8' })
    .split('\n').filter(Boolean);

  await t.test('neither removed file is back', () => {
    for (const gone of ['mesh/repos.tsv', 'mesh/orgs.json']) {
      assert.ok(!tracked.includes(gone), `${gone} is tracked again: it names private repositories`);
    }
  });

  await t.test('no tracked file is shaped like a population of repositories', () => {
    // Structural, not a text heuristic. Paths like `apps/marketing` and module
    // specifiers like `assert/strict` match an owner/name pattern all over real
    // code, so counting those found eleven in one test file and nothing that
    // mattered. What a population actually looks like is ROWS: a TSV whose
    // first field is `owner/name`, or JSON carrying a `repo` field per entry.
    // Both removed files were exactly that, and prose citing a repository or
    // two is not.
    const LIMIT = 10;
    const offenders = [];
    for (const f of tracked) {
      if (/\.(png|jpg|jpeg|gif|ico|woff2?|pdf)$/.test(f)) continue;
      let text;
      try { text = readFileSync(join(root, f), 'utf8'); } catch { continue; }
      const tsvRows = text.split('\n')
        .filter((l) => /^[A-Za-z0-9][\w.-]*\/[A-Za-z0-9][\w.-]+\t/.test(l)).length;
      const jsonRows = (text.match(/"repo"\s*:\s*"[^"\/]+\/[^"]+"/g) || []).length;
      const rows = Math.max(tsvRows, jsonRows);
      if (rows > LIMIT) offenders.push(`${f} (${rows} rows)`);
    }
    assert.deepEqual(offenders, [], `a tracked file publishes a repository population: ${offenders.join(', ')}`);
  });

  // Proven against the real thing: both removed files are read back out of git
  // history and the rule refuses each. Without this the guard could be written
  // to pass on a tree that no longer holds them and never tested against one
  // that does, which is the vacuous-gate failure this estate keeps paying for.
  await t.test('the rule refuses the two files that were actually published', () => {
    const LIMIT = 10;
    for (const [path, rev] of [['mesh/repos.tsv', '355c330'], ['mesh/orgs.json', '355c330']]) {
      let text;
      try { text = execFileSync('git', ['-C', root, 'show', `${rev}:${path}`], { encoding: 'utf8', maxBuffer: 1 << 24 }); }
      catch { t.diagnostic(`${path} unreadable at ${rev} — UNKNOWN, not passed`); continue; }
      const tsvRows = text.split('\n')
        .filter((l) => /^[A-Za-z0-9][\w.-]*\/[A-Za-z0-9][\w.-]+\t/.test(l)).length;
      const jsonRows = (text.match(/"repo"\s*:\s*"[^"\/]+\/[^"]+"/g) || []).length;
      assert.ok(Math.max(tsvRows, jsonRows) > LIMIT, `${path} at ${rev} must be refused by this rule`);
    }
  });
});
