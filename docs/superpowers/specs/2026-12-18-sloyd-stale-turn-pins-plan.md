# Sloyd — stale-turn pins (fu 1120 (a)) — plan

Spec: `2026-12-18-sloyd-stale-turn-pins-design.md` (APPROVED, Q1 (b)). Branch `stale-turn-pins-1120` from master. Native
(no subagents): one function, one test file.

## Where

`roundPinPlan.ts`, beside `followSocketPins`: a new pass `staleLegPins(before, after)`, called by `followSocketPins` FIRST,
only when `rows` is undefined (the button; the seat follow passes `rows` and keeps its BEFORE pairing, D2). fu 1118's loop
then runs on the result unchanged: a joint the new pass pinned reads pinned and is skipped.

## The pass (D1–D5, Q1)

1. **Candidates** (in `after`, every seated round joint, `tenonJoints`): its leg's tenon was seated NOWHERE in `before`
   (keyed by leg id + tenon id), or (Q1 (b)) its seat's joints in `before` carried the SIGNATURE: a `half` with a pinned tenon
   over a bare row AND a `half` with a pinned row under a bare tenon, and this joint is one of those halves.
2. **Pool** per socket part (D5): in `before`, every socket-pinned row not in a seated joint whose tenon is pinned. Agreement:
   stopped iff every pool row stopped; peg wood iff every pool row names the same one.
3. **Specs first** (in `after`, before any write): for a candidate whose tenon is pinned: diameter the tenon's; `at` by
   `pinOnLeg`'s conversion from the tenon's `pinAt` (a `legAt` helper shared with `pinOnLeg`); the line is the tenon's pin
   bore's world bit (`roundPinHole`, `worldDir`); the side: the row's own stored side when on the line, else the first of
   `roundPinSides(…, { diameter, at })` on the line (`dirOf` parallel, 1e-9); none → skipped. Depth and peg: the row's when
   its side was kept and it stores a pin; else the pool's (stopped → that side's `stoppedLength`; through → none).
4. **Clear** every candidate whose tenon is bare and row pinned: `roundPinPlan(doc, a, t, null)`, unless its closure holds a
   member pinned on either half that is not a candidate (never strip a pin we were not asked about); a refusal → left.
5. **Re-pin** each spec through `repinOne` (P4, P5 (A)), skipping a joint already reading pinned (a closure re-pinned once).

## Tests (TDD, `src/store/store.staleTurnPins.test.ts`; helpers copied, never imported)

T1 diagonal closure, raw 90° and 270°: FR, BL pinned; FL, BR no pin; tenons' pin keys as before (pinAt exact, angles 1e-9);
world side as before; one undo. T2 all four pinned, 90°, 270°: tenons unchanged. T3 three-legged, 90°/180°/270°: all pinned,
tenons unchanged, the old rows untouched. T4 fu 1118's and fu 1119's suites green unchanged. T5 turnAssembly route (Group,
turn 90°, Bore). T6 Q1: unlinked legs, FR alone pinned, 180° → FR pinned, BL no pin; a lone `half` without the signature is
left alone. T7 no pins → `socketDoc`'s document itself.
Mutations (each must go red): no new pass; no clearing; side from the row always; first side ignoring the row's own; no pool
(stopped lost); no signature gate; specs computed after clearing; the closure guard dropped (a fixture for it found or built).

## Then

`npm run build`; the full suite in a detached worktree; browser check on dev (the spec's), the user watching; records
(follow-ups, rounds, module map, history); final review; merge and deploy only on the user's word.
