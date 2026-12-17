# Browser verification — staked pin minors (fu 1116 (a), (b), (f))

Dev server `localhost:5199` (branch `staked-minors-1116`, `42e40e0a`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-17. Worked on a duplicate of `fu 1106 check: staked stool`, renamed `fu 1116 check: staked minors`
(LEFT on dev; Leg 1 now a 5/16" pin, stopped 5" from the seat's width max side). The original is untouched.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | (b) Leg 1's pin 1/4" → 5/16" (stopped 5-1/4", typed, kept) | the other sides' stops follow the stored pin: `8-13/16"` → `8-7/8"`, `12-3/4"` → `12-13/16"`; `Pinned.` | pass |
| 2 | (b) `Pin runs` → Right through, then → Stopped | through accepted; Stopped sends the 5/16" pin's stop: `Width face — max side, 5" deep`, `Pinned.`, no refusal | pass |
| 3 | (b) `Bored from` → Length min end, then back | takes `8-7/8"` (the 5/16" stop), `Pinned.`; back to width max at `5"` | pass |
| 4 | (f) Cut list, Plans key, Holes readout | Leg 1 `bored 13.0° off square for a 5/16" pin`, its seat row `bored 13.0° off square`; Legs 2, 3 `10.4°` (their seat rows `12.0°`: raked and splayed, different angles); Plans key rows D, E one line each; Seat readout `Bore 13.0° off square · sightline 90.0° from the length` | pass |

Not reachable here: (b)'s refusal itself. In this project the 1/4" pin's stop (4-15/16") still clears the 5/16" pin's
`stops-short` bound (typed 4-15/16": accepted), so only the stop number shows the change; the refusal is unit-tested
(`staked.plan.test.ts`, mutated: the old code returns `Can't pin Seat: The stopped pin ends…`). (a) is unit-tested only: this
project's legs are separate parts, so each closure has one member.
