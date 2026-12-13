# Sloyd — two drawbore pins per tenon (fu 1063)

> 2026-12-13. The user: "go ahead with 1063" (the ask-first mark is answered; every call below is Claude's, recorded with its
> reason, per the standing "just dive in"). Builds on the drawbore pins spec (fu 711, D1–D11) and the stopped pin spec (fu 1058,
> S1–S9), and on fu 1062 (`carryDrawbore`). Read those first.

## 1. Purpose

A wide tenon is drawbored with two pins, not one. Today a joint carries at most one pin bore per half. This adds a second, laid out
as a PAIR across the tenon's width (the mortise's long span), at the same distance from the shoulder, with one diameter, one draw,
one side, one depth.

## 2. Approaches

- **A. One optional key, `pinSpacing`, on both halves (CHOSEN).** Present means two bores, centre to centre `pinSpacing` apart,
  symmetric about the existing `pinOffset` centre. Absent means one pin, so every schema-57 file reads unchanged. A symmetric pair
  has no sign, so the mirror rule (inv 44's flag flips), `tenonPinOffsetFor`/`mortisePinOffsetFor` and D11's axis check still
  align only the pair's centre, unchanged. One draw, one `from`, one `depth` stay single values, so the closure walk, the
  one-writer rule and fu 1062's spec copy stay one record. Additive: every existing reader keeps working on a one-pin joint.
- **B. A pin list (`pins: {diameter, at, offset}[]`) (REJECTED).** It is what fu 1063's text names, but a named remedy is a
  hypothesis. It would replace the pin group on both halves, break ~70 readers across 12 files, need a migration step, and need a
  frame rule for every entry's offset (each list entry would carry its own sign under a mirror). It buys independent diameters
  and per-pin distances from the shoulder that no one asked for.
- **C. Two pins at different distances from the shoulder (a diagonal stagger, to keep both off one grain line) (DEFERRED).** Real
  shop practice, but a second number per pin. Recorded as a follow-up; A's key does not foreclose it (a later optional
  `pinStagger` along the axis).

## 3. Calls (all Claude's)

**T1. Stored: `pinSpacing?: number` on `RectTenon` and on `Mortise`.** Finite, > 0, centre to centre, along the tenon's WIDTH
(the mortise's LONG span), the same direction `pinOffset` measures. Present only beside the pin group. The pair's bores sit at
`pinOffset − pinSpacing/2` and `pinOffset + pinSpacing/2`. Both halves of a drawbored joint carry the same spacing. No sign, so no
mirror rule is needed (state that in the type's comment, as D11's comments do for `pinOffset`).

**T2. Schema 58.** 57 has shipped (production `c40d4f2f`), so fu 1058's "unshipped, no bump" does not apply. The harm, argued for
this field: a 57 build reading a two-pin joint would draw one pin, read the joint drawbored, and save the file without the second
pin: a silent loss. The bump makes a 57 build refuse the file instead. `CURRENT_VERSION` 58; the step is the no-op version
step (absent fields default); a `docs/versioning.md` row. The loader drops a malformed `pinSpacing` (not a finite number > 0, or
without the pin group) with the rest of the pin group's malformed-key rules (`document.ts`, beside `pinOffsetOk`); a faulted but
well-formed one is KEPT. **Rollback cost from the deploy of this: every build before it REFUSES projects saved at 58 (nearest
`c40d4f2f`, `index-B7fTXMt2.js`, schema 57): export first.**

**T3. The bores.** `tenonPinHole`/`mortisePinHole` (their ONE homes) give two `Hole`s for a pair: row `pin:<feature id>`, index 0
(the `−` side) and 1 (the `+` side); a single pin stays index 0 alone. If returning an array changes those homes' signatures, rename
them so no caller compiles against the old shape by accident (`tenonPinHoles`, `mortisePinHoles`). `pinHoles` emits every bore.
**Before choosing, grep every reader of a `pin:` row and of a hole's `index`** (snaps, caps, the section, the drawings, the mesh,
`bodies.ts`' pairing comment at ~1455) and confirm index 1 is read as a second instance of one row, never a mate.

**T4. Faults (the pins' own deciders, never a tenon or mortise fault; inv 67's separation stands).**
- Each of `leaves-tenon`/`leaves-mortise`, `stops-short`, `breaks-out`, `tilted` is judged on EACH bore; either fails, the kind is
  reported once.
- `too-wide` for a pair: `pinSpacing + pinDiameter ≥` the flat run (the pair does not fit even centred). The single-pin rule is
  unchanged.
- `off-centre` for a pair: not too wide, but `|pinOffset| + pinSpacing/2 + r ≥` half the flat run.
- **New kind `crowded`** (both deciders): `pinSpacing < pinDiameter + MIN_PIN_SKIN` (1/16″, the existing constant): the two bores
  meet or leave less than the skin between them. Order: after `too-wide`/`off-centre`.
- `meets`: each bore against another mortise's pieces, any hole, and EVERY bore of every OTHER pinned feature (a pair's two bores
  both count); never its own sibling (that is `crowded`).
- Words for `crowded` in `rectTenonText.ts` (`tenonPinFaultText`, `mortisePinFaultText`), plain shop words (e.g. "the two pins are
  too close together"); refusals go through `drawboreRefused` as today.

**T5. The recogniser.** `drawbore(a,t,b,m)`: halves whose spacings disagree (one absent and one present, or two values more than
1e-9 apart) read `misaligned`, never drawbored. Otherwise unchanged (the axis check on the pair's centre covers both bores, since
the spacing is along parallel directions).

**T6. The plan and the store.** `DrawboreSpec` gains `spacing?: number` (absent = one pin). `drawborePlan` writes it to every
closure member's both halves (`halvesOf`, `pinTenon`, `pinMortise`, `unpinTenon`, `unpinMortise`; a re-pin never keeps a stale
spacing; `sameRectTenon`/`sameMortise` must see it, check their field tables). Offsets: unchanged (the pair's centre).
`stoppedPinDepth` is unchanged (one `at`, one across); `pinMouthCover` reports a mouth covered when EITHER bore's mouth is.
Every other carrier of the pin group carries the key: `aprons.ts`' `keepMortisePin`, the store's `keepPin` on `updateRectTenon`,
fu 1062's `carryDrawbore` (copies `spacing` into its spec) and `keepsEveryPin` (compares it exactly). **Grep every
`hasTenonPin`/`hasMortisePin`/`pinDiameter` reader** and decide each; list the result in the build report.

**T7. Defaults.** The panel's default stays ONE pin (nothing changes for a user who never asks for two). Choosing Two pins sets the
spacing to half the flat run, rounded to the document's grid (units-aware, as fu 711's metric defaults are), and the offset by
`defaultPinOffset` extended to a pair: candidates `k · flat/16` for k = 0, +1, −1, +2, −2, +3, −3, +4, −4 at that spacing, the
first wholly clean (no pin fault at all), none clean keeps 0 and the store refuses with its words. **Measure, don't assume**: on a
corner leg with two aprons of realistic size (a 4″ apron, 3/8″ pins; and a metric one), pin the first joint with two pins at its
defaults, then the second. Record whether a clean candidate exists. If none does, this is a documented LIMIT (the note says to
move the first pair along its mortise), with a follow-up, not a redesign in this round. `defaultDrawborePlace` already judges
through `drawborePlan` and `pinMouthCover`, so it judges both bores once T6 is in.

*Amended in the build, Claude's call (fu 1063, 2026-12-13):* the candidates are `k · flat/16` ROUNDED TO THE DOCUMENT'S GRID
(`snapToGrid`: 1/16″, or 1 mm), not exact. The reason: the Along the mortise field shows the grid's precision, so an exact
candidate (9/32″) would be stored as one number and displayed as another (5/16″); the stored number must be the displayed one, and
the bench mark then matches the field. The pair's default is its own function, `defaultPairOffset` (one judge shared with the
single pin's `defaultPinOffset`, which is unchanged: 0, then ±long/4 exact). Measured with the rounding (`store.twoPins.test.ts`, linked
and unlinked alike): a 4″ × 1″ apron on 1-3/4″ legs with 3/8″ pins, long 3-1/4″, spacing 1-5/8″: the first pair centred, the second
at k = +2, 7/16″ (13/32″ exact), clean; a 100 × 20 mm apron on 45 mm legs with 10 mm pins, spacing 41 mm: the second pair at
k = +3, 15 mm (k = +2 rounds to 10 mm and touches the first pair; exact, 10.25 mm, was clean). The 1/4″-pin corner of 3″ × 3/4″
aprons: k = +2, 5/16″. The LIMIT (fu 1065): 3″ × 3/4″ aprons with 3/8″ pins, unlinked, have no clean candidate for the second pair;
moving the first pair one step (k = −1, −1/8″ on the grid; −9/64″ exact) lets the second default to 5/16″.

**T8. Panel (`RectTenons.tsx`, the Drawbore pin block).** A `Pins` choice, `One` / `Two`, after `Pin`; when Two, a `Spacing`
field (a length, the existing draft-field rules, inv 5). One undo entry per change through `setDrawbore`. The suggested pin list,
draw and at defaults are unchanged.

**T9. Words.** `rectTenonText.ts`: a pair reads e.g. "bored for two 3/8″ pins 1 1/2″ apart, 1″ from the shoulder" (mortise and
tenon lines alike). Grep for every other place a pin is named (the fu 714 Plans joint line, the cut list, notes) and give each a
pair's words. Add every new string to fu 1061's copy-review list.

**T10. Docs.** inv 50 and inv 67: one clause each that a pin may be a pair (`pinSpacing`), in full (`docs/invariants.md`),
condensed, and the CLAUDE.md line only if it stops being true. `docs/module-map.md`, `docs/versioning.md` (the 58 row),
`CLAUDE.md` `CURRENT_VERSION`. fu 1063's Status lines; new follow-ups for C (diagonal stagger) and, if T7 measures none, the
corner pair limit.

## 4. Not in this round

Independent diameters per pin; three or more pins; a diagonal stagger (C); pins on a round or haunched tenon beyond what one pin
already allows.

## 5. Verification

- Unit tests for every T4 kind and bound, each MUTATED (flip the comparison, drop the clause, and see it fail): `crowded` at
  exactly `d + 1/16`; `off-centre` and `too-wide` with a pair; a sibling bore not reported as `meets`; another feature's second bore
  reported as `meets`.
- T5: a spacing mismatch reads misaligned (mutated).
- T2: load drops a malformed spacing, keeps a faulted one; a 58 file refused by the 57 gate path test pattern the repo uses.
- T6: a linked closure pinned with two pins carries the spacing to every member; fu 1062's carry keeps the spacing, and
  `keepsEveryPin` refuses a carry that would drop it (mutated).
- T7: the corner measurement, recorded with its numbers.
- Full suite in a worktree; `npm run build` clean.
- Browser check (`docs/browser-verification-drawbore.md`, new rows) on a DUPLICATE of the corner project: pin a wide apron with
  two pins; see two bores on both halves; toggle back to one; a crowded spacing refused with its words; undo; reload keeps it.

## 6. Amended by fu 1065 (2026-12-13, Claude's call; the user: "go ahead with 1065")

T7's limit (fu 1065) is closed in the FIRST pair's default, not the second's. Measured: with a centred first pair of 3/8″ pins in a
2-1/4″ mortise, the band left between its bores is one pin wide, so NO second pair fits at any spacing (fu 1065's "a smaller spacing
for the second pair" cannot work). `defaultPairOffset` now prefers, among the wholly clean candidates in T7's order, the first that
leaves every OTHER unpinned mortise of the part room for a pair of the same pins at that mortise's own default spacing
(`roomForPair`; a mortise that could take no pair at all, alone, is ignored; a pinned one is judged as stored, by `meets`, never
re-laid); none such, the first clean as before. The 3″ × 3/4″ corner: the first pair leans −1/8″ (k = −1), the second defaults to
+5/16″ (k = +2), both clean; the 4″ and metric corners and the 1/4″ pin keep their centred first pair (centred leaves room).
