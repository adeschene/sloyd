# Plan — keyed Plans balloons for hardware (fu 667)

Spec: `2026-12-12-sloyd-hardware-balloons-design.md`. Branch `followups-2026-12-12`. Executed inline by Claude, TDD, one commit per task. Status: DONE; merged `a538faa5` and DEPLOYED 2026-12-12.

1. `hardware.ts`: `hardwarePlacements(doc)` (per type id, a list of placements, each world part ids) and `hardwareKeys(doc)`
   (keyed types in `hardwareTotals` order, `H1…`). Tests first: two copies, nesting, Shape users, mirrored instance, dangling link,
   project-only and derived-only types unkeyed, memoised per doc. Mutate each.
2. `planBalloons.ts`: `keyAnchorsFor(d, keys)` (per key, the visible anchors of its placements; hidden keys) and
   `layoutBalloons(d, plan, keys?)` placing keys after parts per column; one radius over both. Tests: identical layout with no
   keys (deep-equal to the old call), parts keep priority in a full column, unplaced keys reported. Mutate.
3. `PlanFigure.tsx` `ExplodedFigure`: draws `KeyBalloon`s (rounded square, multi-leader), notes append keys; CSS
   (`.plans-key-balloon`, print rule). Test: hardware-free SVG markup identical to the pre-change render (snapshot string taken
   from master), a keyed doc draws one key balloon with N leaders.
4. `PlansSheet.tsx`: Key column when any type is keyed. Tests.
5. `npm test`, `npm run build`; code review (subagent); browser check on the dev server (user's eye on the glyph); docs
   (follow-ups 667/1037/1038, module-map, rounds Status log, CLAUDE.md test count). Stop for "merge and deploy".
