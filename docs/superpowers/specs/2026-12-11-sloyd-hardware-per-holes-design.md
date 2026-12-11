# Sloyd — one per N holes (fu 666) — design

2026-12-11. Short design (a contained change with a schema bump). Approved by the user before planning.

## Intent

A hole row's linked hardware counts PER HOLE (`count × row.count`, `linkedCount`, inv 55). Hardware that spans several holes
cannot be linked: a hinge leaf screwed through 4 holes, an L-bracket through 2, a drawer slide through 3 or 4. Today the user
links the screws per hole and TYPES the hinge count by hand, which goes stale when the row's hole count changes.

fu 666's original example (a dowel through two parts, half per hole) is now covered by the counted dowel type (fu 677: one dowel per
recognised pair; a counted type cannot be linked, fu 1015 (a)). So the design serves the "one item per group of holes" case.
The user did not name a driving project and handed over the how ("looks good, go ahead"); the calls below are Claude's.

## Goals / non-goals / anti-goals

- **Goal:** a hole-row link may count `count` items per group of `per` holes: `Hinge: 1 per 4 holes` on an 8-hole row = 2 hinges,
  and it follows the row's count.
- **Non-goals:** fractional counts; links across two parts (a link names one of its OWN part's rows, unchanged); typed (unlinked)
  entries, containers' lists and counted types (biscuit, Domino, dowel, cam) are untouched.
- **Anti-goals:** a silent undercount or overcount anywhere (cut list, Buying, weight, Plans, Properties, Holes); any change to a
  project with no `per` (byte for byte as before).

## Approaches

1. **`per` on the link (CHOSEN).** `HardwareUse.per?: number`, an integer ≥ 2, only on a link; absent means per hole. The
   one product becomes `count × ⌈row.count / per⌉`. Integers everywhere; the UI is one more whole-number field.
2. **A fractional count** (`0.25` per hole). Rejected: a non-integer count field, and the rounding would have to happen
   somewhere after the per-row product, which reads as `1.5 hinges` until it does.
3. **Status quo: type the count.** Rejected: it is what fu 666 exists to replace (it goes stale).

## Design

- **Stored:** `HardwareUse.per?` — absent, or an integer in [2, `HARDWARE_COUNT_MAX`], and only with `row`. `per: 1` is never
  stored (the setter removes it). `HARDWARE_FIELDS` gains `per` (inv 40's table; `sameHardware`, `copyHardwareUse`,
  `canonicalHardware` carry it). It is SHARED with the rest of `hardware` (inv 45).
- **The one product (`linkedCount`, inv 55):** `u.count × ⌈row.count / (u.per ?? 1)⌉`. **Rounded UP, per row** (Claude's
  call): what is bought is whole hinges, and a 6-hole row at one per 4 holes is 2 hinges (one may be drilled for differently;
  the user can change the row). The product is still computed only in `hardware.ts`, never stored (inv 55's PROHIBITION holds).
  Every reader (Hardware panel, Properties link line, Holes Takes total, cut list, Buying, weight, Plans table, selection
  hardware) already reads `linkedCount`/`holderEach`, so none needs a second rule.
- **Load (schema 55):** `validateHardware` keeps a well-formed `per` on a link; a malformed `per` (non-integer, < 2, past the max,
  or on a typed entry) DROPS the entry (a malformed entry is dropped, never clamped — as `count`). **Harm a v54 build would do:**
  it rebuilds each entry field by field and drops `per`, so `1 per 4 holes` reloads as `1 per hole` — a silent 4× overcount on
  the cut list, Buying and the weight, and its next autosave makes it permanent. So a v55 file must be refused by a v54 build:
  bump `CURRENT_VERSION` to 55, document-level, no step (absent means per hole). Rollback past it needs an export first.
- **UI (Holes → Takes):** each link row reads `[1] Hinge per [1] hole(s)` — the existing count field (label `<name> per hole`
  becomes `<name>`) then a second whole-number field `Holes` (1 to 999; 1 removes `per`). Exact labels go to the copy review.
- **Text:** the link line (`linkLineText`) and the Takes total keep today's wording when `per` is absent (byte for byte). With
  `per`: `Hinge — 1 per 4 holes × 6 holes = 2, rounded up (row: …)`; `, rounded up` only when `row.count` is not a multiple of
  `per`. Wording drafted, to the copy review before merge.
- **Store:** `setHoleHardware` (or a sibling) writes `per` through `withHardwareLink`; changing the count keeps `per`, changing
  `per` keeps the count. One undo entry per commit, as today.

## Left to the builder

- Exact field labels and the `, rounded up` phrasing (copy review entry).
- Whether `setHoleHardware` takes `per` as an extra argument or a sibling action, by what reads cleanest at its callers.
- Every caller that builds a `HardwareUse` literal (`generated.ts`, `featureCarry.ts`, `shapes.ts`, `treeOps.ts`, …) is checked
  for dropping `per`; tsc catches the table, not a literal that rebuilds an entry field by field.
