# Sloyd — a staggered pair of drawbore pins (fu 1064)

> 2026-12-13. The user: "go ahead with 1064" (the ask-first mark is answered; every call below is Claude's, recorded with its
> reason). Builds on the two pins spec (`2026-12-13-sloyd-two-pins-design.md`, fu 1063, T1–T10 and §6) and through it on the
> drawbore pins (D1–D11) and stopped pin (S1–S9) specs. Read those first.

## 1. Purpose

Shop practice staggers a wide tenon's two pins along the pin axis, one nearer the shoulder than the other, so the two bores do not
sit on one grain line and split the tenon cheek along it. fu 1063 stores a pair at one `pinAt`. This lets a PAIR be staggered.

## 2. Approaches

- **A. One optional signed key, `pinStagger`, on both halves, only beside `pinSpacing` (CHOSEN).** Additive, like fu 1063's
  `pinSpacing`: absent means in line, so every schema-58 file reads unchanged; one draw, one side, one depth stay single values.
- **B. A second `pinAt` per bore (REJECTED).** Two numbers where one difference is the bench measure; it would duplicate the draw
  rule per bore and invite a pair whose bores draw by different amounts.

## 3. Calls (all Claude's)

**G1. Stored: `pinStagger?: number` on `RectTenon` and on `Mortise`.** Finite, NON-zero (0 writes no key), present only beside
`pinSpacing`. Signed, in the half's own frame: the pair's `+` bore (the one at `pinOffset + pinSpacing/2`, away from `alongFrom`
for a mortise, from `widthFrom` for a tenon) sits `pinStagger` FARTHER along the pin axis than the `−` bore: farther in from the
mouth for a mortise, farther from the shoulder for a tenon. The pair's `pinAt` stays the MIDPOINT, so the bores sit at
`pinAt − pinStagger/2` and `pinAt + pinStagger/2`, and the draw (mortise `pinAt` − tenon `pinAt`) is unchanged and the same for
both bores. Mirror: the sign is read in the `+` side's frame, which flips with `alongFrom`/`widthFrom` exactly as `pinOffset`
does (inv 44's flag flips), so a mirror keeps it as a number; say so in the type comment.

**G2. Schema 59.** 58 has shipped (production). The harm, argued for this field: a 58 build reading a staggered pair would draw
and judge the pair in line, read it drawbored, give in-line bench marks, and save without the stagger: a silent loss. Bump;
`docs/versioning.md` 58→59 row; the loader drops a malformed `pinStagger` (not finite, zero, or without `pinSpacing`) with the
whole entry, as fu 1063 drops a malformed `pinSpacing`; a faulted but well-formed one is KEPT. **Rollback cost from its deploy:
every build before it REFUSES projects saved at 59 (nearest: production at that time, schema 58): export first.**

**G3. The bores.** The ONE homes (`pinBoreOffsets` or a sibling, `tenonPinHoles`, `mortisePinHoles`) place each bore at its own
`(offset, at)`. `tenonPinAxis`/`mortisePinAxis` stay the pair's centre (the midpoint), which is what D11's solvers and the
recogniser's axis test read.

**G4. Faults.** Every per-bore kind is judged on each bore's own `at` (fu 1063 T4's "each bore" becomes observable here):
`leaves-tenon` (the nearer bore against the shoulder side, the farther against the tip), `leaves-mortise`, `stops-short`,
`breaks-out`, `tilted`, `meets`. `crowded` stays on `pinSpacing` alone (Claude's call: a stagger adds no cheek BETWEEN the two
pins across the width, where the tenon splits). No new kind unless the build finds a reachable case none of these name; then
stop and report.

**G5. The recogniser.** `drawbore`: the halves' staggers must agree as the SAME physical bores: the tenon's stagger equals the
mortise's times σ, where σ = +1 when the tenon's `+` width direction is the mortise's `+` long direction in the world and −1 when
opposite (both are along one world line for a seated, parallel pair); else `misaligned`. Absent on both agrees; absent on one,
present on the other, misaligned.

**G6. The plan and carriers.** `DrawboreSpec.stagger?` (the TARGET mortise's, in its own frame; absent = in line). The plan writes
each member's mortise and tenon stagger in its own frame by the same rule as the offsets (D11): a mortise not yet decided takes
the spec's (or, when its tenon is already decided, the tenon's times σ); a tenon takes its mortise's times σ. D11's final check
extends to the stagger: a member whose two halves' staggers disagree after the write is `DRAWBORE_TWO_PLACES`. Every carrier of
`pinSpacing` carries `pinStagger`: `unpinTenon`/`unpinMortise`, `halvesOf`, `pinTenon`/`pinMortise`, the field tables,
`keepPin`, `keepMortisePin`, `carryDrawbore`'s spec (the source mortise's), `keepsEveryPin` (compared exactly, to 1e-9 for a
re-decided tenon). One → Two keeps none (a new pair is in line); Two → One drops it. Grep every `pinSpacing` reader and decide
each; list them in the report.

**G7. Defaults.** In line (no key). Nothing changes for a user who never types a stagger. The pair offset defaults (fu 1063 T7,
fu 1065's room rule) judge right through and in line; a stagger the user types is judged by the store like any other edit.

**G8. Panel.** While Two, a `Stagger` field after `Spacing` (a signed length, `allowNegative`, 0 = in line), committed through
`setDrawbore` with the whole spec (one undo entry); its refusal under itself (a typed field already does that).

**G9. Words.** The tenon and mortise lines name a staggered pair in bench terms: which bore is farther in, by how much, with the
existing side words (e.g. "…two 3/8″ pins 1-1/8″ apart, the one toward the max end 1/4″ farther in…"; the build picks the
plainest consistent form and lists it). Add the new strings to fu 1061's copy-review list.

**G10. Docs.** inv 50 and inv 67 one clause each (full, condensed); `docs/module-map.md`; `docs/versioning.md`; `CLAUDE.md`'s
`CURRENT_VERSION` line; fu 1064's Status lines.

## 4. Verification

- Unit tests, each MUTATED: a stagger moves each bore along the axis by ±s/2 and keeps the draw; `leaves-tenon`/`leaves-mortise`
  reached by the FARTHER or NEARER bore only (a stagger that pushes one bore past the shoulder or the mortise's floor while the
  in-line pair was clean); the recogniser's σ rule (a mirrored user and an unmirrored one both drawbored; a wrong sign
  misaligned); the loader drop and keep; a linked closure carries it; fu 1062's carry copies it and `keepsEveryPin` refuses a carry
  that would change it.
- Full suite in a worktree; `npm run build` clean.
- Browser check rows (after row 38 in `docs/browser-verification-drawbore.md`), PENDING for Claude, on a DUPLICATE of
  "fu 1065 check: leaned corner pairs": stagger the front pair; see the two bores at different depths on both halves; the joint
  drawbored; a stagger that pushes a bore out refused with its words under the field; undo; reload keeps it.

*Outcome: built and merged as `dca70d72`, DEPLOYED 2026-12-13 at `435437cd` (SCHEMA 59); browser rows 39–45 all PASS. Copy review fu 1061 then added an off-centre pair's direction (`<o> off centre toward <edge/end>`) after the stagger's words.*
