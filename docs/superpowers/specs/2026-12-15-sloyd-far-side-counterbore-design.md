# Sloyd — a counterbore on the far side of a through hole (fu 572)

**Date:** 2026-12-15. **Follow-up:** 572 (counterbores spec non-goal). **Status:** approved 2026-12-15 ("Design and wording approved, build it yourself"); building on `exit-head-572`. The user: "dive in, design for the bolt-and-nut case".

## 1. Why this one, and the case it serves

Counterbores (schema 30) and plugs (fu 573, schema 64) give a hole ONE head, at its mouth. The case this round serves is a
**through bolt**: the bolt's head (and washer) sunk in a counterbore on one face, the nut (and washer) sunk in a counterbore
on the other: a bed bolt, a knock-down trestle, a bench's stretcher bolt. The two ends differ: the nut and washer usually
want a different diameter and depth than the head. Today the only way to draw it is a second row drilled from the other
face, which `meets-hole` faults and which does not stay with the first when either is edited.

**Goals:** a through row can carry a second counterbore at its EXIT, with its own diameter and depth; it is drawn, sectioned,
judged, snapped to and printed like the mouth's head; a preset adds the common case in one click.

**Non-goals (each a follow-up, §10):** a countersink at the exit; a plug in the exit counterbore; exit heads on tilted rows
(follows fu 569); Generate/Refine authoring an exit head (fu 571 / 322 govern `DESIGN_SCHEMA`); counting bolts, nuts or
washers counted automatically.

**Anti-goals:** a load or an edit that silently drills a plainer hole than was stored (the counterbores spec's anti-goal,
inherited); two stored forms of one physical hole (inv 40's "same cut" must stay exact).

## 2. Approaches

- **A. One row, a second head (CHOSEN).** Three flat keys on `HoleRow` for the exit counterbore. One row is one drilled hole,
  so the two ends cannot drift apart under move, mirror, link, Copy in a row or Level the ends. The cost: several readers pick
  the head and bore by role or by position and must learn the exit piece (§5, §7 list them).
- **B. Two rows from opposite faces.** Reuses the existing head unchanged, but needs a `meets-hole` exemption that pairs rows
  by shared axis (against inv 71's "never pair by proximity" spirit), every edit to keep the pair coaxial with equal count and
  pitch, and a bore drilled twice. Rejected.
- **C. A `heads: [...]` array.** General, but a nested object breaks `copyHoleRow`'s spread and `unjoin.ts`' `===` (the
  counterbores spec's reason for flat keys). Rejected.

## 3. Data (schema 64 → 65)

Three flat optional scalars on `HoleRow`, present together or not at all (my call; mirrors §3.1 of the counterbores spec):

- `exitHead?: 'counterbore'` — the kind. Only `'counterbore'` in this round; stored anyway so a later exit countersink is a
  content-keyed addition with no bump.
- `exitHeadDiameter?: number` — inches, exact.
- `exitHeadDepth?: number` — the step's depth from the EXIT face, inches, exact.

**Legality (the ONE decider stays `headProblem`, inv 50; loader DROPS the row, store refuses with one sentence each):**
- the three keys agree (all or none; kind `'counterbore'`; both numbers finite, `> 0`, within `MAX_MAGNITUDE`) — else malformed;
- the row has an entry head (`head` present). **An exit head without an entry head is malformed** (my call): such a row is the
  same physical hole as one drilled from the other face with an entry head, so allowing it would give one hole two stored
  forms (anti-goal). It also keeps every existing "headed" gate (`h.head`) true for an exit row, so no gate is missed;
- the row is `depth: 'through'` (a blind hole has no exit);
- `exitHeadDiameter > diameter` (strictly);
- the row is square — already implied by the entry head (a head and a tilt are refused together).

What depends on the part's size is a FAULT, not legality (§6): the two heads meeting.

**Points:** the loader keeps a stored `point` on a through row as a waiting point (`document.ts`, `pointCandidate`), so a row
MAY store both `point` and an exit head; the GEOMETRY never has both (a through row is no point candidate). The test pins the
geometry (`holePieces` has no point piece), not the stored row.

**Inv 40:** `HOLE_FIELDS` gains the three keys; `holeRowValues` appends each PRESENT key's name then value, so every existing
row's array is unchanged. **Mirror (inv 44):** both heads are symmetric about the axis, and flipping `from` swaps which face
is the mouth; the exit stays at the far face of the new mouth, which is the physical truth. No change to `mirrorHoleRow`;
pinned by a test. **Links (inv 45):** shared with the row.

**Schema 65, harm argument (this field's own):** `validateHoleRows` rebuilds every row key by key, so a schema-64 build
(`4f25cce0`, production) would load an exit-headed row, drop the three keys without a word, drill a plain exit and autosave
it. A 65 file must be refused by a 64 build. The step adds nothing. Rollback: nearest refusing build becomes `4f25cce0`
(`index-CyW4HJV7.js`, schema 64). `docs/versioning.md` and `docs/rounds.md` get their rows.

## 4. What the person does (Holes section)

Under a headed THROUGH row's head fields (after `Plugged`), one checkbox and, when ticked, two fields:

```
Head            [Counterbore ▾]
Head diameter   [7/8"   ]   Head depth [3/8"]
[x] Plugged
[x] Counterbore the far side
Far diameter    [7/8"   ]   Far depth  [1/2"]
```

- The checkbox shows only on a headed through row whose entry head leaves wood past it (entry reach < the face dimension).
  Ticking it sets the exit diameter to the entry head's, and the depth to the entry counterbore's (a countersink entry: 3/8",
  metric 10 mm) — **unless that would meet the entry head**: then half the wood left past the entry head, rounded DOWN to
  1/16" (metric 1 mm), never 0 (my call: the Counterbored screw preset on 3/4" stock is 3/8" deep, so the plain default
  would touch on the commonest case; the panel refuses an edit that adds a fault). Unticking removes the three keys.
- **Refusals** (store, one sentence each, before any mutation; wording §8): exit on a blind row; exit on a headless row;
  exit diameter not wider than the bore; making an exit row blind; removing (or setting to None) the entry head while an
  exit exists. The last two are refused, not cleared: clearing would drill a plainer hole than the person stored.
  Changing the entry head's KIND keeps the exit (the exit does not depend on it).
- **Preset `Bolt and nut`** (beside Countersunk screw / Counterbored screw), through, withheld when its default faults on
  the part (the presets' existing rule) — imperial: 11/32" bore (5/16" bolt clearance), 7/8" × 3/8" counterbore at the
  mouth (bolt head and washer), 7/8" × 1/2" at the far side (nut and washer; a socket fits a 7/8" bore), not plugged.
  Metric: 9 mm bore, 24 mm × 10 mm and 24 mm × 12 mm (an M8 bolt). Detail line in the preset menu as its siblings'.
  Withheld on stock 7/8" (22 mm) or thinner, where the heads would meet.

## 5. Geometry (`holes.ts`, inv 50)

- `Hole` gains `exit?: { radius: number; reach: number }`, set by `holeInstances` ONLY for an exit row (a plain row's snapshot
  compares with `toEqual` and must gain no key); `frozen` checks it too.
- `holePieces` order becomes **`[head, bore, exit]`** — the exit appended, so `holeEnvelope(h)[0]` stays the entry head (the
  through `too-deep` test reads it). The exit piece: role **`'exit'`** (its OWN role, never `'head'`: readers find the head
  with `find(pieceRole === 'head')`), centre on the far face, `dir` reversed, radius R₂, depth = reach = `exitHeadDepth`,
  blind. The bore runs from the entry step to the exit step (depth `T − reach₁ − reach₂`); when that is ≤ 0 (a faulted row,
  §6) the bore is air exactly as a through head that outruns the part is today.
- `pieceRole` returns `'exit'` for it. Every `multi` gate already fires (the row has `head`).
- Envelope: the exit is a cylinder, so the envelope is the pieces.

- The bore piece now ends at the exit step: its `through` flag (read by breaks-out, the mesh's bottom disc, drawings and
  `holeVoid`) is the builder's call, chosen so the bore draws no floor and no exit-face ring (the exit piece owns that face).

## 6. Faults

- `too-deep` for a headed through row becomes: **entry reach + exit reach ≥ the face dimension** (touching counts), with
  its own words when an exit exists (§8). Without an exit, unchanged.
- `meets-hole`, `breaks-out`, `off-flat`, `meets-mortise`: judged per envelope piece as today, so the exit piece is judged
  over its own span automatically; the plan verifies each reader iterates pieces rather than `[0]` or the `head` role.
- A faulted exit is KEPT and noted after a resize, never clamped (inv 50).

## 7. Drawing, mesh, section, snaps

**Amended 2026-12-16 (fu 1091, the user: "True shape everywhere"):** heads that meet are no longer "two walls only" (mesh)
or "each closed" (void): every drawing, the mesh, the void and the snaps read the union through `headsMeet`
(`2026-12-16-sloyd-heads-meet-design.md`).

- **Mesh** (`grainTiling.ts`): the exit face opens on the exit piece (radius R₂); an exit step annulus faces back toward the
  exit mouth; the bore's wall runs between the steps. Watertight (`curvesWatertight.test.ts` gains exit cases).
- **Readers that pick pieces by role or position** (each must learn the exit; the plan sweeps every `holePieces`/`pieceRole`
  reader, including hulls, mortises, `miterSlotFaults`, `miterKeyFaults`): `holeRims` (holes.ts, head/bore only today);
  grainTiling's headed path (head/bore only); `holeVoid` (holeFaults.ts, drives the X-ray ghost, `viewport/holeVoids.ts`):
  the bore's far cap becomes the exit step's ANNULUS and the exit piece gets a mouth cap; `headedLines` (holeDrawing.ts)
  treats only piece 0 as a mouth (`i === 0`): the exit piece's far-face ring is a MOUTH too (never `into`-tagged, kept
  under `visibleOnly`), and its step ring is an inner ring seen into the exit head (R9 mirrored); `DiagramHoleSide` and
  `PartDiagram.tsx` gain a second head box.
- **Rims** (`holeRims`): the exit mouth ring R₂, the exit step's two rings (R₂ and r), as the entry's. **Fold in fu 577 (1)**:
  clamp each head's far ring to the hole so no rim lies in air on a faulted row; a test that every rim point lies within the stock.
- **Section** (`section.ts`): the union of the pieces; checked, likely no change.
- **Drawings** (`diagram.ts`, `holeDrawing.ts`, `PartDiagram.tsx`): the EXIT face view's circle carries a head ring (`headR`)
  for an exit row (today only the entry view does); the side view gets a second head box at the far mouth (stepped, `mouth`
  the far side). `holeDrawing`'s R9 rule (an inner ring seen into a head is visible) mirrors for the exit.
- **Snaps** (`snapPoints.ts`): the exit counterbore's floor centre, as the entry's.
- **Explode / `visibleOnly`:** a clean exit row keeps both mouth rims.

## 8. Words (for approval; `holeText.ts`, `holeFaultText`, the panel)

- Bench line (head sizes print whole mm in metric, as today; the bore 0.1 mm): `Hole 11/32" dia × through, 7/8" counterbore × 3/8" deep, far side 7/8" counterbore × 1/2" deep in the …`
  (`holeHeadText` the ONE home; plugged reads `…, plugged, far side …`). Metric whole mm as today.
- Panel refusal when an edit would make the heads meet (today every non-point `too-deep` reads `Deeper than the <face> — use
  Through.`, wrong on a through row): `The counterbores would meet inside the <face>.` / `The countersink and counterbore
  would meet inside the <face>.` And, fixing the same wrong sentence for a through head with no exit that would run past the
  far face: `The counterbore would run through the <face>.` / `The countersink would run through the <face>.`
- Fault: `the counterbores meet inside the <face>` (entry counterbore) / `the countersink and counterbore meet inside the
  <face>` (entry countersink).
- Panel: `Counterbore the far side`, `Far diameter`, `Far depth`. Preset: `Bolt and nut`, detail as its siblings.
- Refusals: `Only a through hole can be counterbored on the far side.` / `Add a counterbore or countersink at the mouth
  first, or drill from the other face.` / `The far counterbore must be wider than the hole.` / `Remove the far-side
  counterbore before making the hole blind.` / `Remove the far-side counterbore before removing the head.`

## 9. Untouched (stated so the plan checks it)

Cam pairs, dowel joints, sockets, tenon seats, `cutEntry`: all exclude headed rows, and an exit row is headed. Hardware:
a linked hardware type already counts on any row by its hole count (`linkedCount`), headed or not, so a person can link a
bolt (or nut) type to the row today; unchanged, and nothing is counted automatically. Plugs: `plugs.ts` reads the entry head only (unchanged). Weight: unchanged. Refine keeps a
headed part whole (`hasHeads`). Level the ends: `storableRow` asks `headProblem`, which now covers the exit.

## 10. Follow-ups to file

Exit countersink; exit plug; exit heads on tilted rows (with 569); AI authoring (with 571); a nut and washer counted automatically from a Bolt and nut row.
