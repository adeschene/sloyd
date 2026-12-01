# Sloyd — a picked loose-tenon material (fu 900)

Date 2026-12-01. **Schema 47** (a mortise's `material`). Follows loose tenons (fu 674, inv 71,
`2026-11-30-sloyd-loose-tenons-design.md` §5 C6), Dominos (fu 899, `2026-12-01-sloyd-dominos-design.md`) and copies the through
splines' and keyed miters' picked `material` (inv 68, 69; `through splines` spec §6a, C16). The user picked this from four candidates
and approved the short design on 2026-12-01 ("looks right"); the calls marked **C-n** in §9 are Claude's, with their cost if wrong.

## 1. What and why

A loose tenon is DERIVED from its two mortises (inv 71); nothing about it is stored but them. Its material is part A's
(`looseTenonOf`, loose tenons spec C6). So a walnut rail loose-tenoned into an oak leg lists a **walnut** tenon on the cut list,
buys walnut for it in Buying, weighs it as walnut and draws it walnut. A woodworker usually makes every loose tenon from one stock
(maple, ash, beech, whatever was planed to the router bit's thickness), and the cut list is what they mill from.

This round: the Loose tenons section can pick the tenon's material; the pick is stored on both mortises of each pair it plans, and
every reader of the tenon's material (cut list, Buying, weight, drawn halves) reads it.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) A `Material` select in the Loose tenons section, default `Same as the part` (today's behaviour). A pick is stored on BOTH mortises
  of every pair the action plans.
- (G2) The cut list's Loose tenons rows, Buying's loose tenon pieces, the weight (inv 63) and the drawn tenon halves (fu 909) use the
  pair's material.
- (G3) Properties names a paired mortise's picked material on its row.
- (G4) Loose tenon again keeps a joint's stored material unless the panel picks one.
- (G5) A document with no picked material anywhere is byte for byte as before (no `material` key on any mortise; schema bump only):
  the same cut list, weight, drawing and Plans.

**Non-goals**
- Changing a pair's material in place (Properties stays read-only for a paired mortise, inv 71). Loose tenon again with a pick, or
  Remove and plan again, does it (the splines precedent, fu 792 still open).
- A per-joint material inside one action: one pick per action, every pair it plans.
- Naming the material on the Plans key (spline and key callouts do not either; the cut list carries it).
- A Domino's own default material (beech): a Domino keeps part A's unless picked (Dominos spec C7, now overridable, C3 below).
- Generate and joinery authoring a material (fu 905).

**Anti-goals**
- A tenon in a material the project's catalog cannot label: the pick is from the catalog, and a picked custom material is kept in the
  document while any mortise names it (inv 49).
- A silent guess on a hand-edited file: halves that disagree fall back to part A's material, as today (C2), never to one side's pick.
- The material as a JOINT condition: `looseTenonJoints` pairs by geometry exactly as now; the material never decides a pair.

## 3. What is stored (schema 47)

- `Mortise.material?: string` — a material id, present only on a mortise the loose tenon planner wrote with a pick, on BOTH halves of
  the pair. Never `undefined`, never written when the pick is `Same as the part` (G5).
- It joins `MORTISE_FIELDS` (inv 40: every field but `id`) and `mortiseValues`' optional-by-name keys (`OPTIONAL_KEYS`), so a
  material-free mortise's comparable string is unchanged. Consequence, as for a spline slot's `material` and a Domino's `domino`: two
  parts with the same mortises but different tenon materials are two cut-list groups (C5).
- `Mortise` is SHARED (inv 45): the field rides with the mortise to every Shape user and Definition copy, through every write-back,
  mirror (a flag flip carries it unchanged), Stretch and Refine keep, like every other mortise field.
- **Migration 46→47:** no step (absent means none). The loader's gate, as a miter slot's and a key kerf's `material`: a string naming
  a material in the document's catalog is kept; any other value (an unknown id, a non-string) drops the KEY, the mortise kept.
- **`materialUses`** (`materials.ts`) adds every stored mortise's `material`, a part's own (root or definition) and a Shape's, so
  `pruneMaterials` keeps a custom material while a mortise names it (inv 49).
- **Harm one version back:** a 46 build rebuilds a mortise from known keys only: it drops `material` on load and the next autosave
  erases it, so every picked tenon turns back into part A's wood on the cut list, in Buying and in the weight, silently. A 47 file
  must be refused by a 46 build. Rolling back past this round refuses every project saved at 47: export first. `docs/versioning.md`
  gets the row; `docs/rounds.md` the refusing boundary.

## 4. The pair's material — one decision

`looseTenonOf` (`looseTenons.ts`) stays the ONE place a pair's tenon is derived. Its `material` becomes:

- `ma.material` when BOTH mortises of the pair store a `material` and they are EQUAL;
- otherwise part A's material (`flat.boards[j.a].material`), today's rule.

This applies to Domino pairs too (C3). One small helper beside `dominoMark` (e.g. `pairMaterial(ma, mb, a)`) is the rule; every reader
goes through `looseTenonOf`, none reads a mortise's `material` directly (C2's "a half-marked pair reads as part A's" stays true
everywhere).

## 5. The planner and the panel

- `LooseFields` gains `material: string | null` (`null` = `Same as the part`, today's behaviour byte for byte). `looseTenonPlan` writes
  `material` on every mortise it plans when non-null, LAST among the optional keys (never `undefined`), on both sides; nothing else
  in the plan reads it (no decider, no spacing, no corner rule, no assertion condition changes). The plan's output ASSERTION
  (inv 71) still holds: the recogniser pairs by geometry.
- **Panel** (`LooseTenons.tsx`): a `Material` select (`SplineMiters.tsx`' select: `Same as the part`, then `catalogOf(doc)`'s
  materials by label), shown for shop-made AND Domino tenons. A picked material that leaves the catalog resets to `Same as the part`
  during render (SplineMiters' rule).
- **Again** (`looseAgainPlan`, fu 901): with the panel's pick non-null, every re-planned joint takes the pick. With `Same as the part`,
  a joint whose old mortises on BOTH sides all store ONE material re-plans with that material (kept, G4); any other joint (none
  stored, mixed, a lone half) re-plans with none. A kept joint (skipped, keeps its old mortises) keeps its old material untouched.
  **Remove** is unchanged.
- The store's apply path (`applyLooseTenons`) needs nothing new: the picked material is already in the catalog (the select lists only
  the catalog), and `edit()`'s `pruneMaterials` now counts it as used.

## 6. Readers

- **Cut list** (`looseTenonsOf`, `cutlist.ts`): unchanged code — it already keys rows on `(material, blank, width, thickness)` and
  sorts by material label; it now receives the pair's material from `looseTenonOf`. Domino pairs stay off the cut list (Dominos §7).
- **Buying:** the loose tenon pieces carry the row's material, as now; a picked maple tenon is bought in the maple board-foot or sheet
  line (`looseTenonStockLabel`).
- **Weight** (`looseFills`, inv 63): the equal-volume swap generalises: for each joined mortise on part X, its engaged wood
  `T × W × h` (`h` as today: `depth − c`, a Domino's `l / 2`) is a fill in the tenon's material **when that material differs from X's**.
  With no pick the tenon is A's, so side A adds nothing and side B adds a fill only when B's material differs: byte for byte as today
  (G5). The early return ("every part one material, no fill can be non-zero") must also require that no pair's tenon material differs,
  e.g. that no mortise stores a `material` (C4).
- **Drawn halves** (`looseTenonHalves`): unchanged code; both halves already take `looseTenonOf`'s material.
- **Properties:** a paired mortise's row names the picked material when `looseTenonOf` reads one from storage (not part A's fallback),
  e.g. `for a maple loose tenon into Left stile` / `for a maple Domino 5 × 30 into Left stile`; unpicked rows are unchanged. The exact
  words go to the copy review. *Amended (copy review, fu 921):* `for a loose tenon into Left stile, in Maple` / `for a Domino
  5 × 30 into Left stile, in Maple` (no article before the label: `a Oak`, `a MDF`); the select's `Tenon material` and
  `Same as the part` kept (the `Spline material` / `Key material` precedent). `LooseLock` gains `material?` (the catalog label is resolved in the panel, as a spline row's is).
- **Plans:** unchanged (non-goal). Because `material` is in `mortiseValues`, two members of one part's joint with different materials
  print as two lines (`partFeatures`' split), which only a hand edit or a re-plan of some joints reaches (C6).

## 7. Invariants

Inv 71 gains one clause, in full in `docs/invariants.md` and condensed in `CLAUDE.md`: *A picked tenon material is `Mortise.material`
on BOTH halves (schema 47); `looseTenonOf` is the ONE reader (both alike, else part A's); never a joint condition.* Inv 49's
"exactly the custom materials its parts, shapes and band types use" is extended to name mortises (as it already covers slots and
kerfs through `materialUses`). Inv 63's loose tenon sentence becomes "a loose tenon swaps EQUAL volumes at the tenon's material".

## 8. Verification

Unit: the loader gate (kept, unknown id dropped, non-string dropped, mortise kept), the 46→47 refusal, `materialUses` keeping a custom
material named only by a mortise, `looseTenonOf` (both alike / one side / disagreeing / Domino), the planner writing both halves and
nothing when `null`, Again's three cases, the weight on a three-material case (A oak, B walnut, tenon maple: both sides fill) and
the byte-for-byte guards (a material-free fixture's cut list, weight and `mortiseValues` unchanged). Mutate the "both alike" rule
and the early return. Browser (`docs/browser-verification-loose-tenon-material.md`, the dev server in the user's Chrome): pick maple
on an oak-into-walnut joint; the cut list row reads maple, Buying lists maple, the drawn halves are maple, Properties names it, the
weight moves; Again with `Same as the part` keeps maple; Again with a pick changes it; export and re-import keep it.

## 9. Claude's calls, and what each costs if wrong

- **C1, stored on both halves, the spline pattern** (approved in the short design). *Cost:* a schema bump.
- **C2, disagreeing halves fall back to part A's** (approved in the short design). Unlike a spline (`sa.material ?? a.material`, side
  A's slot alone), which side is A is the recogniser's order, so reading one side's pick would be arbitrary; `dominoMark` already reads
  "both alike". *Cost:* none reachable through the UI (the planner writes both; paired mortises are read-only).
- **C3, the pick applies to Dominos** (approved in the short design): weight and drawn colour only; Dominos never reach the cut list.
  *Cost:* none; the default stays part A's, as Dominos spec C7.
- **C4, weight fills on each side whose material differs from the tenon's.** The natural generalisation of today's swap. *Cost:* none
  for unpicked projects (byte for byte, tested).
- **C5, `material` joins `MORTISE_FIELDS`** (inv 40, the spline and Domino precedent). *Cost:* identical parts whose joints were planned
  with different tenon materials are separate cut-list groups; that is accurate (their joints differ) and only two actions with two picks
  reach it.
- **C6, no Plans change.** *Cost:* a mixed-material part prints two loose-tenon lines with nothing saying why; only a deliberate mix
  reaches it.
- **C7, Again with `Same as the part` keeps a stored material; resetting to part A's needs Remove and plan again.** *Cost:* one extra
  action for a rare reset.

## 10. Left to the builder

File layout inside the homes named above; the helper's name; the exact strings (a copy review follows, as every round); test fixtures;
whether Properties shows a material on an UNPAIRED mortise that stores one (it is read-only only when paired).

**Settled after the builder check (2026-12-01; Claude's calls, no question for the user):**
- **C8, Again's per-joint material** rides the planner beside `dominoFor`: a `materialFor` hook (or equivalent) returning the kept
  material for a joint, `undefined` to use the panel's.
- **C9, copies must agree:** `agreeMortises` (`looseTenonPlan.ts`) compares `material` with the other fields (it is in `MORTISE_FIELDS`).
- **C10, Properties shows a STORED pick** even when it equals part A's material: `looseTenonOf` (or its helper) reports whether the
  material came from storage or the fallback, and the row names it only when stored.
- **C11, the weight's early return** is exact: return empty only when every part is one material AND no PAIRED mortise stores a material
  that differs from it (a cheaper "no mortise stores a material" is also correct, merely less often taken; either passes the tests).
- Stale comments describing "part A's material" (`purchase.ts`, `looseFills`, `looseTenonOf`, `looseTenonHalves`) are updated with the code.
- Buying needs no new code: `purchase.ts` already collects materials from the loose tenon pieces in every mode.
