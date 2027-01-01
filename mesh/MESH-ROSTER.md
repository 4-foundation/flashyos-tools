# The mesh roster — every repository as a five-agent organisation

`mesh-roster/1` is the contract the estate's claim *"every repository is a
five-agent FlashyOS organisation"* is measured against: one row per repository,
its AAO org slug, its kind, and whether it carries a **valid charter** —
measured from a sibling checkout, never assumed.

**The population does not live here.** A roster names repositories, and most of
this estate's are private; several are client work. A built roster and the
population list it is built from were committed in this public repository from
2026-09-29 until 2026-12-19, which published 96 repository names, 18 of them
private and 11 of them client engagements. They were removed. The instruments
below take the population as an argument and write the roster wherever the
operator says, inside a private checkout. A tool that reads a population is
publishable; the population is not.

## The three tools

| Tool | Does |
|---|---|
| `estate-charter.mjs` | Generates an `aao/0.1` charter with **exactly five roles** (five agents) for a repository by kind, plus its `directory/1` fragment and a `MESH.md` note. Refuses to overwrite an existing charter, and never reduces one. Validated against the vendored AAO checker before it writes. |
| `vendor-mesh-roster.mjs` | The dependency-free checker for `mesh-roster/1` (`check` / `list`). |
| `build-roster.mjs` | Builds a roster by **measuring** each repo's charter in a checkout root. A repo not checked out is `present:false, roles:null, valid:null` — unread, never counted as zero. A row's optional fourth TSV column is **why a repository carries no charter on purpose**; it is emitted as the org's `x-note` only where the charter is absent, and the build refuses a reason set on a repository that does carry one. |
| `estate-provision.mjs` | Turns the roster into a provisioning plan: the exact `provision-org-from-charter` command and tier per ready org. `--commit` refuses without `DATABASE_URL`. |

```bash
node mesh/estate-charter.mjs <repo-dir> <owner/name> <kind>   # spec|platform|site|library|tooling|client|vault
node mesh/build-roster.mjs <population.tsv> <checkout-root> mesh/vendor-aao-check.mjs > <roster.json>
node mesh/vendor-mesh-roster.mjs list <roster.json>
node mesh/estate-provision.mjs <roster.json>              # the plan
```

## Five roles = five agents, and why not always five

A charter declares standing **roles**; the mesh mints one **agent** per role.
Five roles is the target because the FREE tier allows five agents. The generator
writes exactly five for a repository that has none.

It **never trims an existing charter to hit five.** A property that legitimately
declares more roles (or fewer, like Rites Protocol's three-rung ladder) keeps
them — cutting a governance charter to fit a plan cap is the metric gamed rather
than met, the estate's recorded rule. So a roster reports the *measured* role
count, and `mesh-roster/1` counts "five agents" and "chartered" separately.

## Becoming live is a person's write

Committing a charter is the half a repository can hold. A **live** organisation
is provisioned from the charter into the FlashyOS database:

```bash
npx tsx packages/api/scripts/provision-org-from-charter.ts \
  --charter flashyos.roles.json --tier FREE
```

That is a `DATABASE_URL` write run by whoever holds it, never by a workflow
without the secret — a live org is a decision a person signs. `estate-provision.mjs`
prints the plan; it will not run it for you.

## What is deliberately out, and why it is named

Not every repository carries a charter, and a gap and a decision look identical
from a count. So the population list carries a fourth column: **why a repository
carries no charter on purpose**, emitted as the org's `x-note` only where the
charter is absent, and the build refuses a reason set on a repository that does
carry one. The reasons fall into three families:

- **Client work** — the organisation is a client's or another shareholder's, and
  the grant to list it in *our* mesh is theirs to make, not ours.
- **Dormant imports** — archives that are not operated; a charter would declare
  a governing organisation that does no work.
- **Empty placeholders and profile repositories** — a repository with no
  property behind it has no organisation to make conforming, and each enters the
  mesh the day it ships something, not before.

Which repository sits in which family is a fact about repositories that are
mostly private, so it stays in the private population list with the rest of
them. Fabricating a charter for an empty or a client repository to raise the
number would be the dishonest figure the mesh exists to refuse.

## Repo-only, not part of the published package

These tools are **estate instruments that run in a checkout of this
repository — not exports of `@flashyos/tools`**. The published package's `files`
list is `["src", "README.md", "LICENSE"]`, so nothing under `mesh/` is packed
into the npm tarball, and nothing in `src/` (the shipped library, the CLI, or
the type declarations) imports from `mesh/`. That is deliberate: `build-roster`,
`estate-charter` and `estate-provision` only mean anything against this estate's
own population (a private population list, sibling checkouts, the FlashyOS
provisioning API),
so they are run as `node mesh/<tool>.mjs …` from here, never `import`ed by a
consumer of the package. `mesh/packaging.test.mjs` asserts the boundary — `mesh`
absent from `files`, `src/` free of any `mesh/` reference — so a future change
cannot quietly ship the instruments under a README that documents only the
library.

## Re-vendoring

`vendor-aao-check.mjs` is byte-identical to `aao/vendor-aao-check.mjs`. The test
compares them when the sibling is checked out beside this repository and reports
**UNKNOWN**, never passed, when it is not. Re-vendor from `aao`; never edit here.
