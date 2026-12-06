# Sloyd — re-admitting a joint whose blamer was skipped (fu 953) and definition copies in test (iii) (fu 952)

Date: 2026-12-06. Size: a round (two contained edits to `looseTenonPlan.ts`, but the scan obligation against master and HEAD is a round's worth). No schema change. Inv 71.
Decisions below are **Claude's calls** under the user's "use your best judgement" (2026-12-06); the user picked 953 + 952 from the ask-first set.

## Intent

fu 951's rule, since fu 947: a typed-2 shop-made corner never plans fewer joints than master (`ef0931af`'s parent behaviour). Two known gaps remain:

- **953.** Linked or 180-turned legs; sides joined first; then a 9" front with a narrow back (2-5/16"–3") and 7"–8" sides (10 layouts × thicknesses × T). HEAD 4 + 0, master 4 + 2. Traced: in action 2, step 7 skips the BACK joints (`looseWouldMeet('Rail 0 – Front …')`: they meet the front's PLANNED mortises in the leg union); step 8 then skips the FRONT joints (`meetsIn`: they meet the sides' STORED, face-ruled mortises). The back joints were skipped for a joint that did not survive. Nothing re-judges them.
- **952.** `setWidth`'s test (iii) fails a set whose corner's LATER joint has an entry on a definition's copy (the set stays centred). Measured on 84 layouts: dropping that clause joins MORE (6" mixed: 4 → 8), never fewer, fault-free, no stray.

## Goals

1. 953: a joint skipped ONLY because it met another joint's planned mortises is re-admitted when that other joint is itself skipped, and judged again from the start of steps 7–8. The KNOWN GAP pins become master's 4 + 2 or better.
2. 952: drop test (iii)'s `definitionShared` clause; nothing else about definition copies changes.
3. Never fewer than master, and never fewer than HEAD, on every matrix fu 947/951/957 measured; fault-free; no stray; no unpaired mortise.

## Non-goals

- A union of a definition's copies (fu 938-style). It would change every planner that meets a placed-twice assembly (fu 931's residue is the same gap). Stays open, feature-sized, ask first (recorded on 952).
- The turned-copy refusal (952 (b)) stays: master's behaviour.
- 949, 950, 954, 955 untouched.
- The face rule's direction (`faceDir`) unchanged.

## Approaches (Claude's pick: A)

- **A — re-admit on the blamer's skip (picked).** Step 7's planned-vs-planned skip records its blamer (`bad.earlier`). When a joint is skipped (any reason, step 7 or 8), every joint whose recorded blame is that joint returns to `live` (its `skipped` and `skippedIds` entries removed), and the 7–8 loop continues from the unshortened depths, as after any skip.
  **Termination:** a re-admittable skip always blames a STRICTLY EARLIER joint (`bad.later > bad.earlier`), and re-admission happens only when that earlier joint leaves `live`. Read `live` as a bit-vector, lower joint indices more significant: every skip clears a bit, and any re-admission it causes sets only LOWER-significance (later) bits, so the vector strictly decreases and the loop ends. The builder checks the two places that could break this: the corner rule's `'restart'` return, and fu 942 I2's `blameSetter` second pass (re-admission is within ONE pass; the pass comparison is unchanged).
  It does NOT make the plan order-independent; it removes one way order loses joints (a skip for a joint that does not survive).
  **Spike (2026-12-06, reverted):** about ten lines in `skipTaken` and the driver's planned branch. All 24 KNOWN GAP rows (linked and turned legs, the three layouts, 1" and 1-1/2", T 1/4" and Auto) go from 4 + 0 to **4 + 2 (master's)**, fault-free, 0 strays, the two skips the front's (`Rail 0`). The one-action pin stays at 6. One other pin changes WORDS only (`fu 957: a quarter-turned reverse flow keeps the stored table`: same 3 joints, `Rail 1 – Back left` re-skipped after re-admission now names `Rail 0 – Front left`, and the list order changes): re-pinned by ruling.
- B — choose the face rule's direction per face from the stored mortises. Rejected: in the sides-first order action 1 sees no front mortise to read; any fixed direction loses some order (up 320 layouts, down 10).
- C — run step 8's stored-mortise faults before step 7's corner skips. Rejected: larger reorder of a loop with C9/C10/fu 942 I2 retry semantics, and it fixes only blamers that die on a stored mortise.

## Design details

- **What is re-admittable:** only a skip from the PLANNED branch of the step 7 driver (`bad.earlier >= 0`, `bad.part === undefined`) whose cause is the met joint alone: the corner rule found the pair meeting (or still meeting after shortening) with no other cause. EXCLUDED, though they also come out as `looseWouldMeet` with `bad.part === undefined`: `shopStagger`'s fallback (a tilted blocker, or nothing to clear at full depth) and the too-shallow (`too`) branch (the depth set by a third pair, C9). Every named-part skip (`meetsDomino`, `noRoomToStagger`, Domino stagger and linked meets), every stored-mortise skip, every step 8 fault and every depth skip are not re-admitted either. The builder marks re-admittable skips explicitly at the site (a flag on `corners()`'s result), never by matching the reason text; widening needs a measured reason, recorded.
- **Interplay to keep:** C10's `retry` (Auto-doubled single retries), fu 942 I2's `blameSetter` second pass (the better of two passes is kept), fu 940's spares, fu 947's `shopStagger` (a re-admitted joint goes through it again like any joint).
- **Re-admission restores** exactly the joint's pre-skip planning state (entries, `fixedShift`, `fixedWidth`): the builder confirms `skipTaken` leaves nothing behind that a re-admission must undo, or snapshots it.
- **Messages:** no new words; a re-admitted joint that is skipped again reports its NEW reason.

- **952:** drop the `definitionShared` clause from test (iii) only. Spike (2026-12-06, on top of the 953 spike, reverted): every pin in `looseTenons.linkedCornerStagger`, `.cornerStagger`, `.linked`, `.again` and `looseAgain` stays green (196 tests, the only reds the two 953 pins above), including the turned-copy refusal and the `never fewer than master` definition-copy pins. The risk: with the clause gone a set may pass and tier 1 shift a later joint into a TURNED copy, which the link post-condition refuses WHOLE (0 against master's centred plan). **If any scan row goes from planned to refused, the clause stays** and 952 is closed as measured-and-kept.

## Verification

- TDD: the two KNOWN GAP pins become the target (4 + 2 or better, faults and strays checked); mutate the re-admit (off → red).
- Re-run every scan fu 951's record names (Task 5's 84 layouts; the fix wave's 40 unlinked and 120 linked, 180-turned and quarter-turned layouts with side rails one definition at turn 0 AND turn 180, by name; the four-rail and mixed matrices; the two-action sides-first and front-first scans; fu 957's Again flows) against BOTH master (`50a368e5`, before fu 951) and HEAD (`cc8f1208`): for each row, fewer than either (must be 0), more, byte-equal, and any planned → refused. Run 953 alone, 952 alone and both together.
- "Never fewer than HEAD" is NOT guaranteed by construction (a re-admitted earlier joint can push a later live joint into a non-re-admittable skip): the scans are what catch it, so they are mandatory, and any such row is a stop and a report, not a re-pin.
- A head-on case and a Domino case with a skip-then-blamer-skip order, to show the restricted reason set holds.
- `npm test`, `npm run build`. Browser check on the dev server (by the user's eye, X-ray on the sides-first 9"|2-5/16"|7" table). Deploy only on the user's own "merge and deploy".

## Documentation

- Inv 71 gains the re-admission rule: in FULL in `docs/invariants.md`, CONDENSED in CLAUDE.md.
- The two KNOWN GAP pins and the fu 957 reverse-flow pin's words change by ruling (recorded in the test comments).
- fu 952 and 953 statuses; the definition-copy union recorded on 952 as residue (feature-sized, ask first, with fu 931's).
- `docs/rounds.md` (row, Status log, rollback: no schema, free), `docs/module-map.md` if a helper is added, `docs/history.md`.

## Left to the builder

The re-admission bookkeeping's shape, and the scan harness (reuse fu 951's).
