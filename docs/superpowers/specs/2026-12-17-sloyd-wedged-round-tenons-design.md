# Sloyd — wedged round tenons (fu 1099 (b)) — design

2026-12-17. Status: APPROVED by the user 2026-12-17 (schema 72 "Yes, bump to 72"; the spread "A setting"; every §9 word "Yes, as written"), then BUILT on branch `wedged-tapers-1099b`. Picked by the user from Claude's list ("1099 (b) wedged
tapers (Recommended)").

## 1. The problem

The Windsor joint: a leg's round (usually reamed, fu 449) tenon passes through the seat and is split with a saw kerf from its
tip, and a wedge driven into the kerf locks it. Today only RECT tenons take wedges (through-tenons spec, fu 751 / 752 / 1053): a
round tenon has no kerf, the cut list lists no wedge for it, and the grain note (fu 752: wedges spreading across the receiver's
grain risk splitting it, the Windsor seat's classic failure) never fires.

## 2. Scope (v1)

A round tenon, straight or tapered, takes ONE wedge kerf. Everything a wedged rect tenon gets, a wedged round tenon gets:
drawn kerf, the cut list's Wedges block, the wedge wood and fat end (fu 1053), weight, the bench line, the grain note.

**Non-goals (record-only, each a follow-up if wanted):** two crossed kerfs (the occasional "cross-wedged" leg); a fox-wedged
BLIND round tenon (no check either way, as for rect tenons today); Add stretcher or Fit seat authoring a wedge (a wedge is typed
on the tenon); Generate/Refine authoring one (fu 322; Refine keeps such a part whole, §8).

## 3. The stored fields (schema 72)

On `RoundTenon`, the rect tenon's wedge keys, same meanings, plus one:

- `wedges?: 1` — one kerf (the only count in v1; a literal type so a later count is a widening, not a rename).
- `wedgeDepth`, `wedgeKerf` — as rect: the kerf's depth back from the tip along the axis, and its width.
- `wedgeSpread?: 'width' | 'thickness'` — **new**: the part dimension the wedge spreads the tenon along. The kerf is the slab
  through the tenon's axis, `wedgeKerf` thick, perpendicular to that dimension. A rect tenon needs no such field (its kerfs
  always run across its width); a round section has no width of its own, so the part's own dimension is named. Stored, never
  derived from the receiver: a part's geometry is its own (inv 1, 45).
- `wedgeMaterial?`, `wedgeFat?` — as rect (fu 1053).

All four of `wedges`, `wedgeDepth`, `wedgeKerf`, `wedgeSpread` or none (the loader DROPS the tenon's wedge keys otherwise —
a malformed entry is dropped, the tenon kept). `wedgeMaterial`/`wedgeFat` only on a wedged tenon.

**Why a bump:** an older build would silently drop the keys (absent fields default) and save the project without kerfs or
wedges — a cut list short a wedge and a drawing without the kerf. The refusal gate is the point (CLAUDE.md "Versioning").
Rollback then costs: any earlier build refuses projects saved at 72 (nearest `50bc5c88`).

**Remaps (checked):** a turn or reorient changes a part's posture, never its own `width`/`thickness` (inv 44: a turn is
`axisFrame`), so a part-local dimension needs no remap; a mirror swaps a round tenon's `end` only (`mirrorTenons`), and a
dimension has no side. No remap site.

**Sites that REBUILD a round tenon from known keys (each must carry the wedge keys, each gets a test):**
- `store.ts` `updateTenon` builds `{ id, end, diameter, length, taper? }`: a diameter, length or taper edit would strip the wedge.
  It strips a stretcher's typed `depth` (fu 479) the same way today — a latent bug, closed in this round (Claude's call: the
  same line, CLAUDE.md "prefer closing latent bugs").
- `legSockets.ts` `fitTop` (Fit seat) builds the leg's `max` tenon afresh: re-fitting a wedged Windsor leg would strip its
  wedge. It keeps the old tenon's wedge keys (the kerf depth is checked against the new length by the fault, §4).
- `RoundTenons.tsx` `attempt` sends the same narrow object (it feeds `updateTenon`).
- `document.ts`' tenon validator (builds from known keys: an older build strips the wedge — the bump's argument, measured).
- Fit the stretcher again spreads `...t` (`stretchers.ts`): keeps them already. `TENON_FIELDS` gains the keys so `sameTenon` and
  "same cut" (inv 40) see them.

## 4. Faults (`tenonFaults`)

Two new kinds, the rect rules restated for a round section:

- `wedges`: the keys not all present; `wedgeDepth` not finite, ≤ 0, or ≥ the tenon's `length`; `wedgeKerf` not finite, ≤ 0, or
  not narrower than the tip's diameter (`tenonTip`). The rect rule's analogue ("wood between kerfs and at both edges"): one
  central kerf leaves `(tip − kerf)/2` of wood each side, so `kerf < tip` is the exact bound; no invented margin.
- `wedge-fat`: a typed `wedgeFat` not thicker than `wedgeKerf` (as rect, judged only when `wedges` is clean).

A faulted tenon draws no kerf and gets no wedge (as rect: `builtTenons`).

## 5. Geometry

`boardBodies` cuts the kerf: the tenon's bodies split by the two kerf planes from the tip back to the kerf bottom (a plane
`wedgeDepth` back from the tip, square to the axis). Each piece stays convex (inv 48: a slab of a convex body between planes is
convex). The kerf is drawn as cut in the viewport, sections and Plans through the ONE geometry path (a wedged tenon builds as
bodies, never as view curves: `bodyTenons`). AS BUILT: the cut-list PART DIAGRAM draws no kerf, as it draws none for a wedged rect
tenon; its bench line names it (corrected 2026-12-17 after the final review; residue).
Seating (`seatedIn`) reads the tenon's numbers, not its bodies: unchanged. Overlap reads a round-tenoned part's REAL bodies
(`designCheck.ts`), where the kerf is air: it can only shrink an overlap, never make one. The cone smoothing (`coneFacetOf`,
`tenonSurfaceNormal`, fu 1099 (g)/1101) must not take a kerf face for a cone facet: a test.

## 6. Cut list, weight, bench line

- **Wedges block** (`wedges.ts`, the ONE home of a wedge's blank): a wedged round tenon adds one wedge — length
  `ceilToGrid(wedgeDepth + 1/2")` (as rect), width the tenon's diameter at the KERF BOTTOM (the widest the kerf reaches on a
  tapered tenon; the shoulder-side end, so the blank is never short), thickness the fat end (typed, else Auto `max(3 × kerf,
  3/16")`), wood the picked one or the part's. Rows and words unchanged (`wedgeRowLine`).
- **Weight:** `unwedged` covers round tenons (the wedge fills exactly what the kerf carves).
- **Bench line** (the round tenon's text): appends the rect tenon's words, `, 1 wedge kerf 3/4" deep, 1/16" kerf — make 1
  wedge per tenon`, plus the spread (§9).

## 7. The grain note

`wedgeGrainRisks` (fu 752, THE rule) also reads round tenons: a wedged round tenon SEATED (`tenonJoints`, never by proximity) in
a THROUGH hole of a SOLID part whose wedge spreads nearer across that part's grain than along it (the same `|cos| < √½` test,
the spread direction in world). A readout note only, never a check kind or a refusal (as fu 752). The Windsor seat case: a
wedge spreading across the seat's grain is the one that splits it; turned along the grain it presses end grain.

## 8. Refine

`keptWhole` keeps a part with a wedged round tenon whole (the model's form has no wedge; carrying it back would lose it, the fu
1082 rule). Dialog reason and model note: §9.

## 9. Words (each NEW string needs the user's yes; the rest are reused verbatim)

Reused: `Tenon wedges` with `None` / `1`; `Tenon kerf depth`; `Tenon kerf width`; `Wedge wood` / `Same as the part`; `Wedge fat
end` / its error; the Wedges block's rows; the rect bench words.

New:
1. The spread select, under the Round tenon row's kerf fields — label **`Wedge spreads along`**, options in the part's face
   words as Holes uses them (e.g. **`The width`** / **`The thickness`**). Default on adding a wedge: the dimension along which
   the tenon's seated receiver's grain runs nearer, when it is seated in a through hole; else `width`.
2. The round tenon's `wedges` fault: **"The wedge kerf doesn't fit: make it shallower than the tenon and narrower than its
   tip."**
3. The grain note for a round tenon (the rect note says "set Wedges to None"; here the fix is turning it): **"This wedge
   spreads across {Seat}'s grain and could split it — turn it to spread along the grain, or check {Seat}'s grain."**
4. The bench line's spread: **`, spreading along the width`** (or thickness).
5. Refine's kept reason: dialog **`wedged round tenons`**; model note **`has wedged round tenons`**.

## 10. Tests and checks

Loader (all-or-none, drop on bad keys, v71→72 refusal pins), store (add/clear wedge, defaults, refusals), faults (each bound
mutated), bodies (the kerf cut, convex pieces, kerf absent when faulted), cut list (one wedge, tapered width at the kerf
bottom), weight, grain note (both spreads on a Windsor seat), Refine keep-whole. Every test mutated. Browser on dev: a
three-legged stool, a reamed leg through the seat, wedge typed, both spreads, the note, the section and Plans, the cut list.
