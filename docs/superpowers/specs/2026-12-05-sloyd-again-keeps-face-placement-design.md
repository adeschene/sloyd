# Again keeps each joint's face placement (fu 957) — short design

**Size:** a small change, so this is a short design. No schema change.

## Intent
When **Loose tenon again** runs with Rows Auto, it should leave a linked table exactly as it found it if nothing changed. That is what master does.

Since fu 951 it doesn't. Again passes each joint's stored rows back in through `rowsFor`. A stored 2 then reads as typed, and fu 951's face rule moves mortises that the Auto plan had left centred. The stored document cannot say whether 2 rows were typed or chosen by Auto.

## Approaches
1. **Keep the stored placement. Chosen by the user, 2026-12-05.** Again reads each joint's stored mortises. A joint whose thickness-face mortises are centred keeps them centred. A joint whose mortises sit offset keeps the offset. This extends what "Rows Auto keeps each joint's rows" already means (C4) to the face placement.
2. **Store a typed-rows flag.** Exact, but it needs schema 50, and every project saved after that refuses to open in older builds. Rejected.
3. **fu 941's keep for joints whose stations still pass.** Again would name joints "kept" that the user meant to re-plan. Rejected.

## The rule
Again with Rows **Auto** passes the planner one more per-joint answer, alongside `rowsFor`: whether that joint's stored layout is **face-offset**.

A joint is face-offset when, on its tenoned part, a stored mortise's centre is not at the part's centred station. Measure it exactly, the same way the planner places a centred mortise. A stored layout is never inferred from tolerances. Equal to within 1e-9 counts as centred.

In the planner, a typed-2 shop-made joint on a Shape user takes fu 951's face rule only when one of these holds:
- (a) the call carries no such answer: a fresh **Loose tenon the joints**, or Again with Rows **typed**; or
- (b) the answer for that joint says it is face-offset.

A joint the answer says is centred:
- is not face-ruled;
- joins no linked set (`linkedSets`), so it is never narrowed by fu 951 B;
- is planned exactly as master plans it, so fu 947's tiers still apply to it as on master.

Again with Rows **typed** (1 or 2) is unchanged: the field governs, and a typed 2 is face-ruled as in a fresh plan.

## Goals
- Rows Auto plan, then Again with Rows Auto, gives every mortise byte for byte what it was, on linked and 180-turned legs. That covers fu 957's pinned case, 4" and 8", T Auto and 1/4".
- Rows 2 typed plan, then Again with Rows Auto, gives every mortise byte for byte what it was. This is the reverse flow that a gate on `f.rows` would have broken.
- Rows 2 typed in the Again action: the same result as a fresh typed-2 plan.

## Non-goals
- Nothing new is stored, and there is no schema change.
- Fresh plans, unlinked parts, Dominos and Add apron are byte for byte unchanged.
- fu 953, fu 954 and fu 955 are untouched.

## Anti-goals
- A centred joint and an offset joint sharing a Shape face can end up in one Again result, and that would put a stray or a fault on the Shape. Step 8 catches it: the joint is skipped with today's words, and the anti-goal test checks this.

## Left to the builder
- Where the face-offset measure lives: `looseAgain.ts` building the answer, or a helper in `looseTenonPlan.ts` that the planner exports for it. One home only.
- The option's name. A suggestion: `faceRuleFor?: (j) => boolean | undefined`, read beside `rowsFor`.

## Tests
- Flip fu 957's `KNOWN` pin to assert identity.
- Add the reverse flow.
- Add a typed-in-Again case.
- Keep the six fu 951 scans' Again scan at 0 fewer than master.
- Mutation-test: drop the gate and the pin goes red; invert it and the reverse flow goes red.
- Browser: one check on the dev server. Run Again over `fu 951 check 8in rails`, a typed-2 plan, with Rows Auto: no mortise moves. Then do the same on a new Rows Auto linked table.

## Amendments during execution (2026-12-05; the controller's rulings, recorded in the SDD ledger)
1. **The asking scope.** `faceRuleFor` is asked only of shop-made joints with an entry on a Shape user's `thickness` face; every other joint (and every Domino) gets `undefined`. Why: the any-side measure broke the reverse flow. Width-face joints sit centred, but were narrowed by their linked set, so they read as centred, left the set and re-planned at 2", where they met the offset side joints (0 of 8 re-planned).
2. **"A centred joint joins no linked set" now reads "a joint the answer calls centred".** Why: the answer is only given for the joints asked about (item 1).
3. **The measure is "exact on the MEAN along the run", not per station.** `faceOffset` compares, per side, the mean stored station with the mean centred station (`x0`) within 1e-9. Why: a typed-Count plan followed by Again, all on Auto, read as offset under a per-station measure and moved 33/16" down against master's [24]. The mean is a closed form, exact under a uniform shift, and symmetric layouts of any count centre on it.
4. **17 quarter-turned-leg reverse-flow layouts keep the stored table, as master does,** where fu 951 had joined more. Why: leaving the table as stored is this change's goal; the cost is no extra joints from a no-op Again. Pinned.
5. **The Step 9 evidence is the Auto-then-Again scan:** 5,184 layouts per flow; 3,040 (Auto flow) and 4,032 (reverse flow) left as stored by Again (Auto flow: the same set as master), 0 fewer than master, 0 faults, 0 strays. Why: the briefed scan passes typed rows and cannot exercise this change.
6. **The measure reads only the joint's OWN recognised halves** (its `looseTenonJoints` pairs). When no pair is recognised, it reads all of the contact's old mortises. Why: the final review found that a second Again moved mortises with no user change. A linked leg's Shape carries every corner's mortises, so another corner's union mortise inside this contact skewed the mean (quarter-turned legs, rails 2-5/16", 7", 8", 8"). Pinned: Again run twice changes nothing, and a lone half is still measured.
