# Sloyd — hardware from holes, and hardware on the Plans sheet (fu 404, 406)

Date: 2026-11-01. Status: **APPROVED by the user 2026-11-01** ("approved, ship the Plans table now, no prices"): the inv 55 change (§7), the Plans table in this round (§5), no packs or prices on it. The user skipped the brainstorm questions ("skip the
questions, write the spec"), so every decision below not quoted from an earlier ruling is **Claude's call** and marked so.

## 1. Intent

Today every hardware count is typed by hand (hardware spec §1, inv 55: "Hardware is typed, never derived from holes"). A
part with a row of 8 countersunk screw holes needs `Screw: 8` typed into its Hardware section, and when the row goes to
10 holes the hardware count silently stays at 8. The holes already say how many there are; the hardware should follow.

Two halves, one round:

1. **Hardware from holes (fu 404).** A hole row can say what it *takes*: a hardware type and how many per hole. The
   part's hardware total includes `per hole × holes in the row`, recomputed on every read, so it follows every edit of
   the row's count.
2. **Hardware on the Plans sheet (fu 406).** The sheet ends with a Hardware table, so the printout carried to the bench
   says what to have on hand.

**Why a link, not a rule read off the hole's shape.** The hardware spec rejected deriving counts because no rule reads
them correctly: a 10-hole shelf-pin row takes 4 pins, a dowel joint is two holes for one dowel, a hinge cup is one hole
for one hinge. The user states the link, row by row. Sloyd only multiplies. (*Claude's call*, following that spec's
reasoning rather than overturning it.)

## 2. Goals, non-goals, anti-goals

**Goals**
- A hole row may take one or more hardware types, each at a whole count per hole (1..999).
- Totals (cut list Hardware section, Buying, Properties, `Used by`, the Plans table) include linked counts, and follow
  the row's `count` with no further action.
- Removing a row removes its links in the same undo entry; nothing ever points at a missing row.
- The Plans sheet carries a Hardware table when the project has any hardware.
- A project with no links is byte for byte as before everywhere. A project with no hardware also gets a byte-for-byte
  unchanged Plans sheet.

**Non-goals (follow-ups at ship)**
- Recognising hardware from a hole's shape (a hinge cup → Hinge). The user links it.
- Presets that link automatically (Hinge cup preset → Hinge, cam pair → Cam lock + Cam bolt, Add joint linking its rows).
  A good next step, but it needs a type to exist in the project first. Fu at ship.
- "One per N holes" (a dowel through two parts counted as half per hole). For a dowel joint, link ONE part's row (§4.4).
- Keyed balloons pointing from the Plans drawings to the hardware table. Fu 406 offered "a table, or keyed balloons";
  this round does the table. (Built as fu 667, DEPLOYED 2026-12-12 `a538faa5`.)
- Links on an assembly or on the project. Only parts have holes.
- fu 405 (cross-project library) and fu 407 (multi-selection).

**Anti-goals: the round has failed, even if the tests pass, if:**
- a stored count goes stale against its row, i.e. anything stores `per hole × holes` instead of computing it;
- a link groups or splits the cut list (inv 18, inv 55: hardware never groups the cut list);
- a linked count silently drops, or quietly reads as a different number, in an older build (§3.3).

## 3. Model

### 3.1 The stored field

`HardwareUse` gains one optional key:

```ts
interface HardwareUse {
  type: string;   // a HardwareType id
  count: number;  // 1..HARDWARE_COUNT_MAX. Without `row`: the holder's count. With `row`: PER HOLE of that row.
  row?: string;   // schema 36: a HoleRow id on THIS part (its Shape for a shaped part). Absent on a typed entry; never undefined.
}
```

*Claude's call:* the link lives in the part's `hardware` list, not on `HoleRow`. Reasons:
- `HOLE_FIELDS` (inv 40) stays every-field-but-id, and the cut list's "same hole" grouping is untouched. A field on the
  row would need an exclusion from that table with a written reason, and the cut list must never see hardware (inv 55).
- `hardware` is already SHARED (inv 45) and stored on the Shape, exactly where the Shape's rows live. A link and its row
  are stored on the same object by construction.
- `hardware.ts` stays the ONE counter. It already reads every holder's list.

Canonical order: by `type`, then entries without `row` before entries with one, then by `row`. The rule becomes **one
entry per (type, row)** (one typed entry per type, as before, plus at most one link per type per row).
`HARDWARE_FIELDS` gains `row: true`. `sameHardware` and `copyHardwareUse` carry it (absent stays absent).

**Every helper that assumes "one per type" changes.** These were found by grep on 2026-11-01. Re-grep before building.
- `canonicalHardware` dedupes on (type, row), not on type. Today it would drop every link that shares a type with an
  earlier entry, and it runs on every load.
- `withHardwareUse(uses, type, count)` (store.ts, the Properties count edit and Remove, ~2861/2867) touches ONLY the
  entry without `row` of that type, and keeps every link. Today it filters out the whole type, so editing a typed Screw
  count would delete the part's Screw links. A test pins this.
- A new `withHardwareLink(uses, type, row, count | null)` is the ONE writer of links, used by the Holes Takes block.
- `mergeHardware` (Ungroup, treeOps.ts ~191) sees only definition and project lists, which never hold links (§3.2). It
  asserts that no `row` is present, and does not handle one.
- `Hardware.tsx` renders only entries without `row` as editable. Its `Add type` select excludes types with a TYPED entry
  only, so a type that has a link can still be typed alongside it.
- `copyHardwareUse` call sites (shapes, links, generated, treeRepair, treeOps, treeEdit, featureCarry, store's Duplicate)
  copy `row` when present, through the helper and never by hand.
- `hardwareTotals`/`holdersOf` merge a holder's typed and linked entries of one type into ONE `HardwareUseLine` (§4.2).

### 3.2 Where a link may exist

Only on a **part's** list (a Board's, or its Shape's). A definition's (assembly's) or the project's list never carries
`row`.

### 3.3 Schema 36 and the harm argument

`CURRENT_VERSION` 35 → **36**, a document-level bump with no step (absent `row` = typed entry, as today).

**Harm a v35 build would do:** `validateHardware` rebuilds each entry as `{ type, count }`. A link `{ type: Screw,
count: 1, row: r }` would load as a TYPED `Screw: 1`, so the part claims 1 screw where it had 8, and no error shows.
Worse, the one-per-type rule keeps whichever entry comes first, so a typed `Screw: 2` beside the link could be replaced by
the link's per-hole `1`. That is a silent wrong count, which is the refusal gate's case. A v35 build must refuse a v36 file.
`docs/versioning.md` gains the row.

**Rollback cost:** rolling back past this round strands projects saved at 36 (export first), like every bump.

**The number:** fu 556 (stored glue-ups) also mentions "schema 36". Whichever round ships first takes 36, and the other
takes the next number.

### 3.4 Load (`validateHardware`)

On top of today's rules:
- `row` present but not a non-empty string → entry DROPPED.
- On a definition or the project: any entry with `row` is DROPPED.
- On a part or Shape: an entry whose `row` names no row in that holder's `holes` is DROPPED (a dangling link, e.g. a file
  edited by hand). This is a repair, not a refusal, the same as inv 33's dangling references.
- Duplicate hole ids are repaired first (inv 33: the first keeps its id), so a link names the FIRST row with that id. The
  validator must run after holes are validated. *Builder:* check this holds in `validateSharedFields`' order.
- One entry per (type, row), the first wins; canonical order.

### 3.5 The one prune

A link must never outlive its row. **`edit()` prunes**, the way `pruneMaterials` runs in `edit()` (inv 49). For every
part or Shape whose `holes` array changed object identity in the edit, entries naming a row no longer present are
dropped. *Claude's call:* doing this once in `edit()` covers every row-removing path (Remove, Level the ends, Bore leg
sockets' re-fit, Fit again, Stretch, joinery, Refine) without asking each to remember. **PROHIBITION (new): never store
a linked count's product. `per hole × row.count` is computed only in `hardware.ts`.**

The prune returns the SAME document object when nothing is pruned, and the same part, Shape and array objects too. That
is `edit()`'s no-op test (inv 4), the same as `withHardwareTypes`. Otherwise every edit would become a new snapshot.

**Row-id audit (grep, 2026-11-01).** These paths mint ids with `nextId()` only for NEW rows and keep every existing
row's id:
- `camJoint.ts` (Add joint's A rows and B's missing bores; Fit again moves B's loose rows through `fit.get(r.id)`, id kept);
- `legSockets.ts` (only `__socket` placeholders minted);
- `stretchers.ts` (new sockets minted; the re-fit keeps `old?.id`);
- `levelEnds.ts` (mints an angle-cut id, not a row's).

So none of them can break a link. The builder re-checks this with a test per path: link a row, run the path, and the
link survives. **Refine is the exception:** its holes come back through the design (`holeWorld.ts`), possibly under new
ids. See §6.

## 4. Counting (`hardware.ts`, inv 55 widened)

### 4.1 The rule

A holder's contribution of a type = its typed count (if any) + Σ over that type's links of
`link.count × row.count`. Placements multiply as today (`times`). A faulted row still counts its stored `count`: the
row is kept, and its faults are noted elsewhere (inv 50). Hidden parts count (inv 43).

### 4.2 Where-used text

`HardwareUseLine` gains `fromHoles: number`, the linked share of `each` (0 for a typed-only holder). `hardwareUseText`
appends ` (N from holes)` to a holder's segment only when `fromHoles > 0`:
`Side: 10 (8 from holes) × 2; Top: 4`. A holder with no links prints exactly as before.

### 4.3 Properties: the Hardware section

The typed entries stay as they are. Below them, read-only, one line per link:
`Screw — 1 per hole × 8 holes = 8 (row: <holeLine of the row>)`. These lines are edited from the hole row, not here.
`holderHardware` still returns the STORED array (inv 55's selector rule). The line text is built in a pure module
(`hardwareText.ts`, or wherever the existing hardware words live), never in the component (inv 19's spirit).

### 4.4 The Holes section: what a row takes

Each hole row's panel gains a **Takes** block, after the head controls and a countersink's `Depth` readout (the user's by-eye ruling 2026-11-02):
- One line per link on this row, shaped like Hardware's typed rows (`row hardware-row`): a `CountField` labelled
  `<type name> per hole` (e.g. `Screw per hole`; 1..999, refuses out-of-range, never clamps) and a text `Remove` button
  (aria-label `Remove <type> from this row`) (the user's by-eye ruling 2026-11-02).
- An `Add hardware…` select listing the project's hardware types not already linked to this row. With no types in the
  project, a note instead: `Add a hardware type in Hardware first.` (*Claude's call:* no "create a type here" shortcut
  this round.)
- A one-line total under the block: `Takes 8 Screw in all` (per hole × count, per type, joined by `, `; the type name as typed, never pluralised — names are never parsed, and Hardware's `3 Pull, 6 Hinge in all` is the precedent, fu 412).

Each add, count edit or remove is ONE `edit()` (one undo entry), writing the part's `hardware` (the Shape's for a shaped
part, through the existing hardware write path: links' shared-field rules, inv 45/46).

**Dowel joints:** link the row on ONE of the two parts. The panel does not explain this. The per-hole wording makes it
plain, and the hardware spec's Dowel preset already says "Dowel".

**Cam pairs:** the cam row and the bolt row are separate rows. Link each to its own type.

## 5. The Plans sheet (fu 406)

**The user's ruling 2026-11-01: ships in THIS round**, ahead of the Plans refining session.

A final `plans-section` titled **Hardware**, after the last assembly trio, present only when `hardwareTotals(doc)` is
non-empty. A table, one row per type in `doc.hardwareTypes` order:

| Hardware | Count | Used by |
|---|---|---|
| Screw | 40 | Side: 10 (8 from holes) × 2; Top: 4; … |

- Columns read `hardwareTotals` and `hardwareUseText` only (inv 55: nothing else counts).
- No packs or prices (the user's ruling 2026-11-01). That is buying, not building.
- Prints on its own lines, breaking across pages like the rest of the sheet. A hardware-free project's sheet is byte for
  byte as before (a test pins it).
- Hidden parts' hardware is in it (inv 43).

## 6. Everything else that reads or writes hardware

- **Cut list Hardware section, Buying:** unchanged code paths. Totals include links through `hardwareTotals`.
- **Duplicate / copy in a row / Definition copies:** *Amended at build (Task 4, controller ruling):* a plain part's copy
  (`copyBoard`) re-mints every hole id on purpose, so the copy's links are rewritten through the old→new id map. The copy
  takes the same hardware as the original, and the original is untouched. A shaped copy shares the Shape, and Definition
  copies keep their parts' ids, so the links in both stay valid as they are. Inv 55's "every Definition copy carries
  hardware" already covers parts inside definitions.
- **Ungroup's `mergeHardware`:** merges definition lists only, which never hold links (§3.2). It must not see a part's
  list. Assert it.
- **Mirrors (inv 44), reorient (inv 2), lean, turn:** a link has no position, so nothing changes.
- **Links / Shapes (inv 45):** `hardware` is SHARED, and a link names a row on the same Shape. Two parts differing only in
  a link do not link (as with any hardware difference).
- **Joinery / Repair:** changed-fields-only write-back keeps `hardware` (inv 46). A path that removes a row loses its link
  through §3.5.
- **Refine:** carries a part's hardware by flat name (`featureCarry.ts`, inv 55/56), and the carry lands BEFORE
  `migrateDocument`. So a link must be re-keyed before the loader runs, or the loader's dangling-row drop (§3.4) removes
  it. The rule (*Claude's call*):
  - A link moves to the returned row on the same part that is EXACTLY equal to the linked original row on every
    `HOLE_FIELDS` key (inv 40). Untouched rows come back exact (inv 50).
  - If there is no such row, or more than one, the link is dropped, and Refine's result notes say so, naming the part
    and the type. A link must never vanish without notice in an AI round.
  - *Builder:* find the existing carried-features note site and measure whether returned rows keep their ids. If they
    do, the rule is a no-op that costs nothing.
- **Generate:** never writes hardware (`DESIGN_SCHEMA` byte-identical, fu 322).
- **Export/import, autosave:** through the storage seam as today. The field is plain JSON.

## 7. Invariant 55: the change

Replace the sentence "Hardware is typed, never derived from holes" (CLAUDE.md inv 55 condensed; `docs/invariants.md`
full text) with:

> **A hole row's hardware is LINKED, never recognised:** a part's entry may name one of its own rows (`row`, schema 36),
> its `count` then PER HOLE; `hardware.ts` multiplies by the row's `count` at read time and nothing stores the product
> (PROHIBITION). `edit()` prunes a link whose row is gone; links exist only on parts.

And in the full text (`docs/invariants.md`) the clause "Entries are at most one per type per holder in canonical order
(ascending `type` id) and carry no id" becomes "Entries are at most one per (type, row) per holder in canonical order
(ascending `type`, typed before linked, then `row`) and carry no id of their own". "Hardware is typed, never derived
from holes" is replaced as above in both files.

*This changes a stated rule, so it is the user's to approve* (CLAUDE.md: "A review finding that conflicts with a plan or
spec is a human decision").

## 8. Tests the builder owes (minimum)

- Count: a row of 8, link 1 per hole → 8; set the row's count to 10 → 10 with no hardware write. **Mutate:** make the
  counter read a stored product and watch the test fail.
- Typed + linked of one type on one part sums; the where-used text shows `(N from holes)`; placements multiply both.
- Remove the row → the link is gone in the same undo entry; undo restores both.
- Every row-replacing path from §3.5's audit: the link survives or is carried to the new id.
- Load: a dangling `row`, a `row` on a definition or the project, a non-string `row`, a duplicate (type, row) → each
  dropped as §3.4 says. A v36 file refused by the v35 gate (`CURRENT_VERSION` test).
- Byte for byte: a link-free project's hardware totals, text, cut list and Buying; a hardware-free Plans sheet.
- Cut list grouping: two otherwise identical parts, one with a link → ONE cut-list row (inv 55: never groups).
- Shaped part: the link is stored on the Shape; both users count it.

## 9. Verification (deployment rule)

Dev server in the user's Chrome over the tunnel: link a countersink row to Screw, change the row count, check that
Properties, the cut list, Buying and the Plans table follow. Undo. Remove the row. Plans print preview by eye (the user's).
Production: bundle hash and CSP header only.

## 10. Left to the builder

- Exact file for the line and table wording (follow the existing hardware text home).
- The Takes block's layout within the row (match Head's controls).
- The §3.5 audit's findings, reported back before the store work starts if any path needs more than "keep the id".

## Amended (build) — APPROVED by the user 2026-11-02 ("approve A1–A5")

Decisions taken at build (controller and builder rulings, not the user's), each to be approved or reversed:

- **A1 (Task 4):** §6's `copyBoard` remap: a plain part's copy re-mints every hole id, so its links are rewritten through
  the old→new id map (the copy takes the same hardware; the original is untouched).
- **A2:** the per-hole count field refuses 0 with the shared field's `Must be at least 1` (as Hardware's existing count
  field does), not `Enter a whole number, 1 to 999`; that text shows for non-numeric or fractional input.
- **A3:** `takesText` is one line (already §4.4).
- **A4:** link lines are shown only for part targets (an assembly or the project holds no link, §3.2).
- **A5 (final review I1):** Refine's role linking (`linkByRole`) follows a link's ROW through `alignedTo`: a turned
  candidate's links are moved onto its re-stored form of the same row (`followRows`, by geometry, since its hole ids are
  positional), and `alignedTo` re-keys them through the same index pairing as the hole ids, re-sorted canonically.
  `sameShared` is unchanged (inv 45), so twins each linked to their own equal row become one Shape; twins linked to
  different rows, or with different per-hole counts, do not.

