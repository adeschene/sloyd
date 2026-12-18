# fu 1123: Bore leg sockets' leg-copies refusal gets its own words

Approved 2026-12-18: the split wording. Native build, no schema change, no spec beyond this plan.

## Goal
- With "Tenon the legs" ticked, `fitLegs` (`legSockets.ts`) refuses when copies of one leg (Shape users or placements) can't all take the same tenon. Today it returns the seat-copies sentence (`socketsDisagree`), which reads as the seat's copies and points at the wrong part.
- The seat-copies refusal in `socketPlan` keeps `socketsDisagree` unchanged.

## Words (approved; the plural forms are Claude's extension of them)
- Case (i), a copy under no seat: "Back left is a copy of Front right but stands under no seat, so it can't take the same tenon — move it back under, or unlink it or make it unique first. To bore the sockets alone, clear "Tenon the legs"."
- Several strays: "X and Y are copies of R but stand under no seat, so they can't take the same tenon — move them back under, or unlink them or make them unique first. …"
- Case (ii), every copy under a seat but the tenons differ: "R and X are copies of one leg but would take different tenons — stand them alike, or unlink one or make it unique first. To bore the sockets alone, clear "Tenon the legs"."
- Names are joined "A and B", or "A, B and C"; deduped, the representative first.
- When both causes are present, case (i) wins and names only the strays (the actionable fix; a re-press reports the rest).

## Where
- The copy goes in `tenonText.ts` (beside `legTenonFaulted`): `legCopiesOffSeat(rep, strays)` and `legCopiesDisagree(names)`. `legSockets.ts` imports them, so no new entry in `exports.allow.json`.
- `fitLegs`: track `stray` (the `!q` branch: no seat found) apart from `off` (a fit that disagrees); return case (i) if any stray, else case (ii).

## Tests (TDD: red first)
- `legSockets.test.ts`: the Spare test → case (i); the two-stools test → case (ii); Minor 2 (placements) → case (ii).
- A new test: two strays → the plural form; mixed (one stray plus one disagreeing copy) → case (i) naming only the stray.
- `store.test.ts:4825` → case (ii); `legSockets.taper.test.ts:184` → whichever case its fixture reaches (read it, don't guess).
- The seat-copies tests (`store.test.ts:4678–4679`) stay as they are: they prove the seat path is untouched.
- Mutation: swap the stray/off branches; drop the stray filter in the mixed case; each must fail a test.
- `tenonText` unit tests for the joins (1, 2, 3 names) and the singular and plural forms.

## Verify
- `npm run build`; targeted suites; the full suite in a detached worktree.
- Browser (dev, your Chrome, localhost:5199): a copy of the four-legged stool, the seat dragged 3", Tenon the legs ticked, Bore leg sockets → the case (i) sentence; unticked → the sockets are bored. Record in `docs/browser-verification-leg-copies.md`.

## Records
- fu 1123 Status (BUILT, branch `leg-copies-1123`), `docs/module-map.md` (tenonText's line), this plan copied to `docs/superpowers/plans/2026-12-18-sloyd-leg-copies-words-plan.md`.
- No merge or deploy without your own "merge and deploy".
