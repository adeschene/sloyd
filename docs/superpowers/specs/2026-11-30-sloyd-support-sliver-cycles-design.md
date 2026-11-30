# Support: the sliver rest and the cycles (fu 879) — design

2026-11-30. The user chose the approaches (S1, then C1) and handed every other call to Claude ("use your best judgement"); each
such call is marked **(Claude's call)** with its reason. Two rounds, one per rule, sliver first.

## Intent and why

The support check (`designCheck.ts`, inv 39: `isHeld`, `hangsMessage`, kind `'hangs'`) exists so a design that would fall apart
on the bench — very often one Generate produced — is flagged before wood is cut. Two families pass today that should not
(fu 879, recorded open since 2026-11-24):

1. **The sliver rest (N1's diving board, fu 176).** A plank resting on, or lapped to, a held part by a sliver (a 1/16" lap on a
   post or a table's edge) and overhanging it far is "held": any broad-face contact over `REST_AREA` (1e-9 sq in) counts, under
   clause (a) or (c).
2. **The one-level cycles.** Parts that hold each other up only in a loop, nothing in the loop reaching the floor, pass: the
   guards (D6, N1-d, R8b's `innerTop`) look one level deep. Recorded cases: the strip–cleat–panel lap cycle
   (`tmp/code-review-r8/cycle.probe-ts.txt`), a ring of three or more parts joined to each other and to nothing that holds them,
   and a cycle through (b) (`B9` in `tmp/code-review-r8/r8b-probe.test.ts.txt`: N wedged between a post P and E, E resting on M,
   M lapped face to face to N).

**Why it matters, and what success is (Claude's call):** a false alarm on a sound piece costs more than a miss — it nags, and in
Generate it starts paid Repair rounds that fight a sound design. Success: the recorded failures are flagged, and **no current
result changes** on any sound design (below).

## Goals

- G1. A part held ONLY by broad-face contacts whose support is a sliver against its overhang is reported `'hangs'`.
- G2. Parts held only by a loop of each other, with nothing in the loop held from the floor, are reported `'hangs'`, one report
  per loop.
- G3. Every recorded sound case keeps its result exactly (the list under Constraints).

## Non-goals

- Modelling glue or fasteners. A contact is a contact; the rules are geometric.
- Leaning parts (splayed legs): their rests have their own rule (`REST_AREA`, `lean.leaning`); untouched.
- Edge-attached trim (breadboard ends, edge cleats: fu 176, by design) and perpendicular (b) pairs.
- The whole-piece tip check (`tips`) — unchanged.
- Any change to clauses (a)–(d), the 50% coverage threshold, or the top-face clause.

## Anti-goals (failure even if it "works")

- A new `'hangs'` on any stored design, suite fixture or dev-profile project that is sound today.
- A load on a hanging part blamed on the load (T7g's peg in a hanging shelf; the crate on a hanging shelf): one fault, one report.
- The two blocks in a row between posts flagged (each covers the other: the naive (b) guard the record rejected).
- The stool seat's 4" glued lap under a 12 × 12 seat flagged (it carries that overhang: why the centre rule was rejected).
- A visibly slower check (it runs on every edit's Check and in every Generate evaluation).

## Constraints

- **Inv 39's PROHIBITION, verbatim:** "do not drop (c), the coverage threshold, or either half of the top-face clause." Both new
  rules are ADDED: (a)–(d), the threshold and the top-face clause run exactly as before. A part `isHeld` fails today still fails,
  with the same sentence.
- **One fault, one report.** A part already flagged is not flagged twice; a part held only through an already-flagged part is
  that part's fault, not reported again (T7g, the user's ruling 2026-11-24, keeps the peg unblamed).
- **No schema change.** Nothing is stored; the check is computed.
- **Sound cases that must not change** (the regression set): every `designCheck.test.ts`, `tenonJoints.test.ts`,
  `dowelJoints.test.ts`, `recipes.test.ts`, `runJoinery.test.ts` result; the 18 stored designs of
  `tmp/code-review-r8/stored-designs.probe-ts.txt`; the hall table, the stool fixtures; the dev profile's 140 projects (read-only,
  measured in the browser as before). Any change is stopped and brought to the user, never tuned away silently.
- Messages: kind `'hangs'` (Generate's Repair reads it), each naming the parts. New sentences need the user's copy review.

## Approaches (chosen in conversation)

**Sliver.** S1 lap against overhang (**chosen**: the user, "S1 then C1"); S2 a minimum contact size (ignores overhang: a 1" lap
under a 6' plank passes); S3 centre of mass over the support (measured in R8a and rejected: 20 results changed, three sound
recipes and the stool seat flagged).

**Cycles.** C1 an ADDED whole-piece pass (**chosen**): a fixed point of "held" from the floor, reporting only what today's test
passes and the pass does not reach; C2 replace the layered one-level guards with that pass (cleaner, but rewrites inv 39 and risks
moving many results); C3 leave them a documented limit.

## The design

### Round 1 — S1, the sliver rule

**Which parts.** In the OUTER test only (`allowTop` true; the inner tests are unchanged, which bounds recursion as today), a part
that is NOT leaning and that `isHeld` passes ONLY through broad-face contacts — (a) a part under it, or (c) a lap on a broad face —
and NOT through (b) between or (d) a joint. A part held by (b) or (d) is untouched (Claude's call: those are real end support and
real joinery; the sliver is a contact-only failure).

**The support footprint (builder check, Claude's call).** The holding contacts are every contact that clause (a) or (c) accepts for
that part, on ANY face (the same filters as today, guards included; (a) on a non-broad bottom face, an upright on its end, counts).
Each contact is a rectangle on its face (today a contact stores only its area: the builder adds its extents). On each HORIZONTAL
world axis (X and Z) the footprint is the hull of those rectangles' extents projected onto the axis (a plank on two posts at its
ends: nearly its whole length; a part held on two faces: both together), counting only the contacts that LIE ALONG that axis (a
contact's own normal axis is never one of its in-plane axes; an axis no holding contact lies along is not judged — plan
self-review, Claude's call). The VERTICAL axis is never judged (Claude's call: the
cantilever reasoning is gravity's; a backrest lapped to a post's face is judged only across its width).

**The rule (amended 2026-11-30 during the build, the user's ruling "use your recommendation").** On each horizontal axis, with
`s` the footprint's length and `o` the larger of the part's two overhangs past it (`footprint.lo − part.lo`, `part.hi −
footprint.hi`): the part fails on that axis only when its CENTRE lies outside the footprint there AND `o > K · s`. Why: the
ratio alone flagged a balanced top centred on a 3/4" spine (side table C) — and so every pedestal table — which does not fall
(the tip check judges balance); the diving board's failure is its weight past its support. The centre test alone was rejected
in R8a (the glued stool seat); together with the ratio the seat passes (8 ≤ 3 × 4). **One fault, one report:** when the whole
piece is reported `'tips'`, no sliver report is made (a rail on one 1/2" block tips off it: the tip report is that fault).
**Third amendment (the user's ruling after the final review):** a part held by ANY vertical glue lap (a side contact on X or Z) is
never a sliver — the lap's height carries it in shear (a stile glued 20" up a 3/4" panel edge is sound); only horizontal rests and
laps are judged. Cost, accepted: an apron screwed to one leg's face running far past it is no longer caught.
**Second amendment (the user's ruling, same day):** the centre judged is the combined centre of the part AND everything it alone
carries — parts resting on it with no contact except with it, with what it already carries, or with parts resting on them —
weighted by box volume. Why: `recipes.test.ts`' sound three-layer stack has a rail B whose own centre is past its support on A,
balanced by C lying across its far end. Otherwise it is
reported `'hangs'` with the sliver sentence below. **`K = 3` (Claude's call):** a shop rule of thumb carries a cantilever no
farther than about three times what is supported; it passes the stool seat (12" seat on a 4" lap: overhang 8 = 2 × 4), fails
the diving board (a 1/16" lap: any overhang over 3/16"), and leaves margin on both. **The builder MEASURES K against the
regression set first:** if K = 3 flags any sound case, stop and report the case and the smallest K that clears the set; do not
raise K silently. A part whose holding contacts include one with zero extent on an axis (an edge-only line) is judged with
`s = 0` there: any overhang fails (unreachable today: `solidContactsOf` records only contacts wider than `TOUCH` both ways).

**The sentence (Claude's draft; copy review owed):** `<Part> is not held: it rests on only <s> of <Other> and runs <o> past it;
an overhang can be at most 3 times the support under it. Rest it on more, fit it between two parts, or join it.` — `<s>`, `<o>`
through `units/length.ts` (inv 52), `<Other>` the part(s) the footprint lies on (the largest-area one when several, Claude's call).

### Round 2 — C1, the whole-piece pass

**The fixed point.** Start `H` = the parts on the floor (the walk's seed: `lean.floor`, `stands`, or `min.y ≤ TOUCH`) PLUS every
part today's check already reports for support or overlap, or skips (builder check, Claude's call: `'hangs'`, a part named in an
`overlap`, a part outside the grounding walk) — one fault, one report: a load on a faulted part is that part's fault, so treating
it as held stops the load being blamed. Repeat until nothing changes: add part `i` when, counting only contacts with parts in
`H`, it meets (a) a part under it, (c) a broad-face lap (subject to S1's rule), (d) a joint partner, or (b) both faces of an X or
Z pair covered ≥ `HELD_COVERAGE` — S1's rule applied to (a) and (c) together, its footprint built only from contacts with parts in
`H` (builder check, Claude's call: support from an unheld part is no support) — where (b) also accepts a **span**: a maximal row of parts butted end to end along that axis
(each adjacent pair's facing faces covered ≥ `HELD_COVERAGE` by each other), whose two outer faces are covered ≥ `HELD_COVERAGE`
by parts in `H`, joins `H` whole (the two blocks in a row between posts). The top-face clause's own rule holds inside the pass: a
part above counts for the part below only when it is in `H` by some other route (Claude's call: the same direction the top-face
clause guards today).

**What is reported (builder check, Claude's call).** Among the parts today's test passes and the pass leaves outside `H`, build
the directed HOLDS graph: `j → i` when a contact or joint with `j` is one that clause (a), (b) (a span counted whole), (c) or (d)
could use for `i` if `j` were held (the top-face clause's direction kept: a part above never holds the one below). Its strongly
connected components of two or more parts are the LOOPS; **one `'hangs'` violation per loop**, naming its parts. A part outside `H`
in no loop is a LOAD on one (the crate on a loop's shelf, the peg in a loop's shelf): it is the loop's fault and not reported
(one fault, one report; T7g). The test never removes a report.

**The sentence (Claude's draft; copy review owed):** `<A>, <B> and <C> hold each other up, and nothing holds them: none of them
rests on, fits between or is joined to a part that is held. Rest one of them on a part below, or join it to one that is.`

**Cost.** The pass is linear in contacts per iteration and runs at most once per part added; the check already builds `contacts`
and `partners`. Perf guard: the existing check timings must not rise by more than measurement noise on the 2,500-part limit case.

## What is left to the builder

- Code structure inside `designCheck.ts` (helpers, where the pass sits after the per-part loop), and how S1's footprint reads the
  contacts `isHeld` already filters.
- K's final value **only within the measuring rule above** (stop and report if 3 does not clear the regression set).
- Test fixtures: the recorded failures (the diving board; the strip–cleat–panel cycle; the three-part ring; B9) each flagged; the
  recorded sound cases (the stool seat lap; the two blocks in a row; the cleat under a top; the peg in a hanging shelf; the crate on
  a hanging shelf) each unchanged; mutation-check every clause (CLAUDE.md working agreements).
- Docs: inv 39 amended in full (`docs/invariants.md`) and condensed (CLAUDE.md), fu 879 and fu 176 records, the copy review list.
