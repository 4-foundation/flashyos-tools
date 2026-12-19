#!/usr/bin/env node
// Build a mesh-roster/1 document by MEASURING each repo's charter in a sibling
// checkout under a root, from a population list the operator supplies. A repo
// not checked out is reported present:false, roles:null, valid:null — unread,
// never counted as zero.
//
//   node build-roster.mjs <population.tsv> <checkout-root> <aao-check.mjs> > <roster.json>
//
// The population list and the roster it builds BOTH name repositories, and most
// of this estate's are private. Neither belongs in this public repository: a
// built roster and its population were committed here from 2026-09-29 until
// 2026-12-19 and published 96 repository names, 18 private and 11 client
// engagements. Keep both in a private checkout; this file is the instrument,
// not the data.
//
// Rows are `owner/name \t kind \t dir [\t reason [\t listing]]`. The optional
// fourth column is WHY a repository carries no charter on purpose — client work
// whose grant is not ours to make, an empty placeholder awaiting its first
// push, a dormant archive, the org profile. It is recorded as the org's
// `x-note` and surfaces only when the charter is genuinely absent, so the
// register names its exclusions rather than leaving a reader to guess whether a
// gap is "deliberately out" or "nobody looked" — the estate's own rule for
// every register it keeps.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const [tsvPath, root, aaoCheck] = process.argv.slice(2);
const rows = readFileSync(tsvPath, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
const PRIVATE_KINDS = new Set(['client']);
// Which repositories are private is a fact about the population, so it is read
// from the population file's own fifth column and never hardcoded here. Eight
// private repository names sat in this constant in a PUBLIC repository until
// 2026-12-19: a denylist of private names published to say that those names are
// private is the exposure it was written to prevent, inverted. An unreadable or
// absent column means the row is NOT asserted public: `listing` is then omitted
// rather than guessed, because the schema makes it optional and an unread fact
// must never render as a claim.
const LISTINGS = new Set(['public', 'private']);
const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const orgs = rows.map(([full, kind, dir, reason, listingCol]) => {
  const [, name] = full.split('/');
  const d = join(root, dir === 'dot-github' ? '.github' : dir);
  const cp = join(d, 'flashyos.roles.json');
  let present = false, roles = null, valid = null;
  if (existsSync(cp)) {
    present = true;
    try {
      const c = JSON.parse(readFileSync(cp, 'utf8'));
      roles = Array.isArray(c.roles) ? c.roles.length : 0;
    } catch { roles = 0; }
    try { execFileSync('node', [aaoCheck, 'validate', cp], { stdio: 'pipe' }); valid = true; }
    catch { valid = false; }
  }
  const declared = (listingCol || '').trim();
  if (declared && !LISTINGS.has(declared)) throw new Error(`${full}: listing "${declared}" is neither public nor private`);
  const listing = PRIVATE_KINDS.has(kind) ? 'private' : declared || null;
  const org = {
    repo: full,
    org: slug(name),
    kind,
    charter: { present, roles, valid },
    ...(listing ? { listing } : {}),
    served: { domain: null, handshake: null },
    provision: 'pending',
  };
  // A charter that is genuinely absent is either deliberately out (the reason
  // column says why) or simply not checked out here. The two look identical
  // from a gap list and need opposite answers, so a reason, when given, is
  // carried only where the charter is absent — and a reason on a repo that DOES
  // carry a charter is a contradiction the build refuses rather than prints.
  if (reason) {
    if (present) throw new Error(`${full}: a reason-for-absence is set, but this repository carries a charter`);
    org['x-note'] = reason;
  }
  return org;
});

const doc = {
  $schema: './mesh-roster-1.schema.json',
  contract: 'mesh-roster/1',
  generated: new Date().toISOString().slice(0, 10),
  'x-note': 'Charter present/roles/valid are MEASURED from a sibling checkout when present, null when the repo is not checked out (unread, never zero). served.handshake is null everywhere: proving a domain serves the handshake needs a live fetch this survey does not make. provision is pending for all until a person runs provision-org-from-charter with DATABASE_URL.',
  orgs,
};
process.stdout.write(JSON.stringify(doc, null, 2) + '\n');
