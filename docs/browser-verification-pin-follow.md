# Browser verification — pins follow the leg (fu 1113)

Dev server `localhost:5199` (branch `pin-follow-1113`), the user's Chrome over the tunnel, Claude driving claude-in-chrome,
2026-12-17. Worked on a duplicate of `fu 1116 check: staked minors`, renamed `fu 1113 check: pin follow` (LEFT on dev; Leg 1 now
raked 9° and splayed 11°, its 5/16" pin stopped 5-1/16"; Legs 2, 3 splayed 11°). The original is untouched.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Leg 1 (pinned, 5/16", stopped 5"), Rake 13° → 14° | `Pinned.` at once, no re-pick (before fu 1113: `The pin's bores don't line up …`); depth 5" kept | pass |
| 2 | Cut list after 1 | leg `bored 14.0° off square for a 5/16" pin`, its seat row `bored 14.0° off square` | pass |
| 3 | One Undo | Rake 13.0°, the pin as before, `Pinned.` | pass |
| 4 | Bore depth typed 4-15/16" (4-7/8" refused: the tightest stop), then Rake 13° → 9° | the typed stop is now short: the side's stop for the stored pin, `5-1/16"`, stored and shown in `Bored from`; `Pinned.`, no refusal | pass |
| 5 | Legs 1–3 selected together (each its own staked joint; Legs 2, 3 compound), Splay typed 11° | every leg splay 11.0°, its rake kept (9.0°, 6.1°, 6.1°); each `Pinned.` at once, no refusal (Leg 1's stop 5-1/16", Legs 2, 3 5-1/2") | pass |

Not reachable here (unit-tested only, `pinFollow.test.ts`): a re-pin the writer still refuses (P5 (A), skipped).

Incident (Claude's, no data lost): the mutation runs edited `src/store/store.ts` on disk while this page was open; Vite hot-swapped
the store module and the page showed an empty `Untitled` document under the active project. The project list still showed the
project saved 13 min earlier (nothing autosaved over it); a full reload restored it intact, and row 5 ran after the reload.
