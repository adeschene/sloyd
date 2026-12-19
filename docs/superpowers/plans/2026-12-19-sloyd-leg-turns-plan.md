# fu 1120 (c) build plan: a leg's turn keeps its world splay; moves and mirrors carry the joint

Spec: docs/superpowers/specs/2026-12-19-sloyd-leg-turns-design.md, Q1 ruled (b) by the user 2026-12-19. Branch `leg-turns-1120c`. TDD: each test red first, then mutated.

## T1 `turnedLean(b, rotation)` (lean.ts, inv 57's ONE home)
- New slopes = `rotateVec(inverseTurn(rotation), worldSlopes(b))` (exact: rotateVec only swaps and negates).
- A quarter turn of a twisted (not square-set) lean swaps `face`; the result goes through `seamFree`.
- Tests: every start turn × face × square/twisted × every new turn, the stool's lean AND rake-only and splay-only (seam) leans: `worldSlopes` and `partAxis` unchanged, the spin about the axis equal to the turn (or the seam's recorded answer); no -0 stored.

## T2 The linked refusal (Q1 (b))
- `turnRefusal(doc, ids, rotation)` in treeEdit.ts beside `postureRefusal`: a leaning target whose turn changes and whose Shape has another user.
- Words beside `POSTURE_WHILE_LEANING`: "Front right shares its lean with Back left (linked): unlink it to turn it alone." (plural through `joinNames`; owed to the user's eye: Back left splays the other way in the room, so "leans the same way" would be false).
- `updateBoards` returns it before any mutation; Properties' Turn select becomes a `TurnField` shaped like `PostureField` (snaps back, shows the alert).
- Tests: the stool's Front right refused, document untouched, no undo entry; a lone-user Shape turns.

## T3 A leaning part's Turn writes `turnedLean` (updateBoards)
- Per target inside the `mapWorld` callback; `pivotKeptPosition` already keeps the pivot.
- The follow already fires: the world lean changed (`changed`), so the leg is levelled, re-bored by the BEFORE pairing and re-pinned by `followPins` (the seat's spec: the seat holds the pin, D3).
- Only caller writing `rotation` through `updateBoards`: Properties' Turn select (grep, 2026-12-19).
- Tests: through the STORE, a 1-1/2" × 3" leaning part: axis unchanged (pivotKeptPosition moves its min corner); a leaning leg in a mirrored assembly placement: every copy's world splay kept. An unlinked pinned stool leg turned 90/180/270: axis and foot unchanged, seated, pinned, seat row's pin keys unchanged, other legs' pinView unchanged, one undo entry.

## T4 followLegs takes a leg's own move and mirror (D2)
- A leg PLACED anew (world position or side changed, lean and section unchanged) whose BEFORE pairing broke (the seat test, factored as `pairingHolds`) goes in its OWN set `moved`, never `edited` (no level, no `followPins`, no mates: position is an own field); `moved` joins the `legs` loop and its groups' rows join the row set passed to `followSocketPins`.
- Its pins kept on the LEG (`followSocketPins` on those rows), as the press does today.
- A non-leaning leg's turn (no lean to re-express): followed, the seat holding the pin (`followPins`).
- `mirrorLinkedPart` follows the mirrored leg (no `seatsOnly` for its own part); assembly turn/mirror keep `seatsOnly` (a deviation from the design's lean to include them: recorded in fu 1120 for the user).
- Tests per path: typed X and Z, moveGroupTo, Move tool commit, Align; gizmo (gesturing) stays stale; off the seat: nothing written but the move; linked mirror pinned with no button.

## T5 Never move an untouched leg's pin (D4)
- Guarded by READING, inside `repinOne`: every joint reading pinned or drawbored going in (except the target and its closure members that were misaligned going in) must read the same after (state, draw within 1e-9, and its world pin: the tenon pin's world line and the row's side, within 1e-9); else the re-pin is dropped. Seat follows keep working: their joints are misaligned going in.
- Gate: store.seatTurns, store.seatPaths, re-bore-pins and stale-turn test files green unchanged before the full suite.
- Test: the measured 270° linked state (written directly) pressed: Back left's pinView unchanged; Front right misaligned.

## T6 Records and rules
- Inv 57 rewritten (a Turn re-expresses the lean; face swap) in invariants.md, invariants-condensed.md and CLAUDE.md's line; inv 58's follow list; splayed-legs spec §3.1 Amended note; module-map; follow-ups (1120 (c) BUILT; fu 1117 D4 reversed); browser record.

## T7 Gates
- `npm run build`; the full suite in a detached worktree; browser on dev: an unlinked stool leg turned and moved, the linked refusal's words, the three-legged staked stool.
