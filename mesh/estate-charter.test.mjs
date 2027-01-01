// The estate charter generator and the mesh roster, held to their contracts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// fileURLToPath, never .pathname: on Windows a file URL's pathname is
// `/D:/a/...` (a leading slash before the drive), and joining that with
// backslashes yields `\D:\a\...`, which `node <script>` then resolves against
// the current drive as `D:\D:\a\...` — "Cannot find module". The real CI break.
const here = fileURLToPath(new URL('.', import.meta.url));
const GEN = join(here, 'estate-charter.mjs');
const ROSTER = join(here, 'vendor-mesh-roster.mjs');
const PROVISION = join(here, 'estate-provision.mjs');
const AAO = join(here, 'vendor-aao-check.mjs');
const KINDS = ['spec', 'platform', 'site', 'library', 'tooling', 'client', 'vault'];

function gen(dir, full, kind) {
  return execFileSync('node', [GEN, dir, full, kind], { encoding: 'utf8' });
}

test('every kind generates a valid five-role charter (five agents)', () => {
  for (const kind of KINDS) {
    const dir = mkdtempSync(join(tmpdir(), `charter-${kind}-`));
    const out = gen(dir, `FlashyLabs/probe-${kind}`, kind);
    assert.match(out, /charter\(5 roles\) valid/, `${kind}: ${out}`);
    const c = JSON.parse(readFileSync(join(dir, 'flashyos.roles.json'), 'utf8'));
    assert.equal(c.aao, '0.1');
    assert.equal(c.roles.length, 5, `${kind}: five roles = five agents`);
    // the real AAO checker, not a paraphrase of it
    execFileSync('node', [AAO, 'validate', join(dir, 'flashyos.roles.json')], { stdio: 'pipe' });
    // a role name is a job, within the naming bounds
    for (const r of c.roles) {
      assert.ok(r.name.length >= 3 && r.name.length <= 24, `${kind}: role "${r.name}" length`);
      assert.ok(r.family && r.purpose && r.measure && r.capabilities.length, `${kind}: role "${r.name}" is fully declared`);
      assert.ok(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(r.humanApprovalAtOrAbove));
      assert.deepEqual(r.worksIn, [`probe-${kind}`]);
    }
    // the handshake capabilities are a subset of what a role carries (x-capability)
    const advertised = new Set(c.roles.flatMap((r) => r['x-capability'] || []));
    assert.ok(advertised.size >= 1, `${kind}: at least one mesh capability`);
  }
});

test('the generator refuses to overwrite an existing charter', () => {
  const dir = mkdtempSync(join(tmpdir(), 'charter-skip-'));
  gen(dir, 'FlashyLabs/probe-spec', 'spec');
  const before = readFileSync(join(dir, 'flashyos.roles.json'), 'utf8');
  let out = '';
  try { out = gen(dir, 'FlashyLabs/probe-spec', 'platform'); }
  catch (e) { out = (e.stdout || '') + (e.stderr || ''); } // exit 3 on skip
  assert.match(out.toString(), /SKIP/);
  assert.equal(readFileSync(join(dir, 'flashyos.roles.json'), 'utf8'), before, 'charter unchanged');
});

// These three tests drove the roster that used to be committed here as
// `mesh/orgs.json`, built from a population list `mesh/repos.tsv`. Both were
// removed on 2026-12-19: a PUBLIC repository was naming 96 of the estate's
// repositories, 18 of which that generated file itself marked private, and 11
// of which were client work naming outside parties in plain text. The
// instruments stay, because they answer a real question; the population does
// not travel with them, and a checkout root supplies it.
//
// They are stronger for the change. A test over a committed data file can only
// ever assert what is true of that file; these drive the checker and the
// planner with a roster built here, so they assert that the RULES hold for any
// roster, which is what the instruments promise. The estate's own rule, one
// field over: assert on behaviour, never on a file's contents.
function roster(orgs, extra = {}) {
  return { contract: 'mesh-roster/1', generated: '2026-12-19', orgs, ...extra };
}
const ORG = (repo, org, over = {}) => ({
  repo, org, kind: 'tooling',
  charter: { present: true, roles: 5, valid: true },
  provision: 'pending', ...over,
});
function rosterFile(doc) {
  const dir = mkdtempSync(join(tmpdir(), 'roster-'));
  const file = join(dir, 'orgs.json');
  writeFileSync(file, JSON.stringify(doc, null, 2));
  return file;
}

test('a well-formed roster validates against its checker', () => {
  const file = rosterFile(roster([
    ORG('FlashyLabs/one', 'one'),
    ORG('FlashyLabs/two', 'two', { charter: { present: false, roles: null, valid: null } }),
  ]));
  const out = execFileSync('node', [ROSTER, 'check', file], { encoding: 'utf8' });
  assert.match(out, /mesh-roster\/1/);
});

test('the checker refuses a duplicate repo, a duplicate slug and a slug that is not kebab', () => {
  const cases = [
    [[ORG('FlashyLabs/one', 'one'), ORG('FlashyLabs/one', 'two')], /duplicate repo/],
    [[ORG('FlashyLabs/one', 'one'), ORG('FlashyLabs/two', 'one')], /duplicate org slug/],
    [[ORG('FlashyLabs/one', 'One_Org')], /org/],
  ];
  for (const [orgs, expected] of cases) {
    const file = rosterFile(roster(orgs));
    let failed = false, output = '';
    try { execFileSync('node', [ROSTER, 'check', file], { encoding: 'utf8', stdio: 'pipe' }); }
    catch (e) { failed = true; output = `${e.stdout || ''}${e.stderr || ''}`; }
    assert.ok(failed, `expected a refusal for ${JSON.stringify(orgs)}`);
    assert.match(output, expected);
  }
});

test('the provision planner names a tier per ready org and refuses --commit without DATABASE_URL', () => {
  const file = rosterFile(roster([
    ORG('FlashyLabs/five', 'five'),
    ORG('FlashyLabs/ten', 'ten', { charter: { present: true, roles: 10, valid: true } }),
    ORG('FlashyLabs/none', 'none', { charter: { present: false, roles: null, valid: null } }),
  ]));
  const plan = execFileSync('node', [PROVISION, file, '--json'], { encoding: 'utf8' });
  const doc = JSON.parse(plan);
  assert.equal(doc.contract, 'provision-plan/1');
  for (const p of doc.plan) {
    assert.ok(p.command.includes('provision-org-from-charter'), 'names the real provisioning script');
    assert.ok(['FREE', 'GROWTH', 'ENTERPRISE'].includes(p.tier));
    if (p.roles <= 5) assert.equal(p.tier, 'FREE', 'five agents fit the FREE tier');
  }
  // --commit refuses without DATABASE_URL (a live org is a person's write)
  const env = { ...process.env }; delete env.DATABASE_URL;
  let failed = false;
  try { execFileSync('node', [PROVISION, file, '--commit'], { env, stdio: 'pipe' }); }
  catch { failed = true; }
  assert.ok(failed, '--commit must refuse without DATABASE_URL');
});

test('the vendored AAO checker is byte-identical to canon when the sibling is present', () => {
  const sibling = join(here, '..', '..', 'aao', 'vendor-aao-check.mjs');
  if (!existsSync(sibling)) { console.log('# aao sibling absent — drift UNKNOWN, not passed'); return; }
  assert.equal(readFileSync(join(here, 'vendor-aao-check.mjs'), 'utf8'), readFileSync(sibling, 'utf8'), 're-vendor mesh/vendor-aao-check.mjs from ../aao');
});
