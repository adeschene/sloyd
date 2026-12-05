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
