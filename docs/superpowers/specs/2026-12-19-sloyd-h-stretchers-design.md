# H stretchers: a rung between two rungs (fu 476) — design

Status: DRAFT 2026-12-19. The user asked Claude to pick a feature-sized follow-up and "use your best judgement when it comes
to questions, and build it", so every decision below is **Claude's call** (recorded as such, with its reason). No schema change.

## 1. What and why

An H stretcher is the classic base of a stool, chair or trestle table: two side rungs run front to back between the legs,
and a middle (medial) rung runs across between them, its round tenons in sockets bored in the side rungs' inner faces.
Today Add stretcher takes two UPRIGHT parts only (`rungLegAt` finds only upright holders), so the middle rung cannot be
added, found, or fitted again. Fu 476 asks for it; fu 481 and fu 679 (three-legged stools, diagonal aprons) are not this.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) With exactly two STRETCHERS selected (each `stretcherOf` finds between upright legs) that run parallel, the
  Stretcher section offers **Add stretcher**: one action, one undo entry, adds a level rung across between them, its length
  worked out, a round tenon on each end, a blind socket bored in each side rung's facing face. The design check passes.
- (G2) The middle rung is FOUND as a stretcher (readout `Between <A> and <B>, <h> up · shoulder gap up to <g>`, the depth
  fields of fu 479, the stale sentence and **Fit the stretcher again**) exactly as a leg-to-leg rung is.
- (G3) Every bench number already printed for a rung is printed for it (length, tenon lines, each socket's hole line).

**Non-goals (each a follow-up)**
- A middle rung between parts that are not stretchers (two hand-made rails, aprons, shelves): the gate stays narrow so the
  section does not appear for every pair of shelves (Claude's call: fu 476's own words, "a rung between two rungs").
- Re-fitting a side rung does not carry its middle rung (no cascade): the middle rung reads stale and has its own Fit again.
- A typed position along the side rungs: Add centres the rung on the side rungs' common span; a rung moved by hand along them
  and then fitted again keeps where it was moved to (Fit again re-plans at its current station).
- Side rungs that are not parallel (a splayed H whose side rungs converge), diagonal rungs (fu 475), a mixed rung with one
  end in a leg and one in a rung.

**Anti-goals**
- **A project without a middle rung is byte for byte as before**: every leg-to-leg rung is found by the same upright-first
  scan, `rungLine` (shared with aprons) is untouched, and the Properties gate for two upright parts is unchanged.
- Support is never granted by proximity: the middle rung is held only through its seated tenons (inv 39, clause (d)).
- No overlap is made: the shoulder rounds DOWN as today (`fitOn`, unchanged).

## 3. Approaches (Claude's call)

- **A. Reuse the stretcher planner with a second line builder (chosen).** `fitOn`, `socketFor` (`rungSocketRow`),
  `holeFaults`, the link and reuse rules, `refitPlan`'s closure and the store's actions are all generic over the two
  holders' geometry (`worldBodies`, `rungEntryOf`, `faceCrossing`); only the LINE (`rungLine`: where a leg's axis
  crosses `y = h`) and the FINDER (`rungLegAt`: upright only) assume legs. One new line builder (`railLine`) and a
  rail branch in the finder, dispatched by one predicate, keep ONE planner (inv 60).
- B. A separate "middle rung" planner beside `stretchers.ts`: duplicates the fit, the socket and the re-fit closure, which
  inv 60 ("the ONE planner") and the drift history of `socketRow`/`rungSocketRow` argue against.
- C. Treat side rungs as legs by giving `rungLine` a horizontal-axis case: `rungLine` is shared with Add apron, and
  "crosses `y = h`" has no answer on a level axis; mixing the two widens aprons' behaviour for no gain.

## 4. The design

### 4.1 Which pairs (the gate)
`railsOf(world, [a, b])`: both parts are found stretchers (`stretcherOf`, legs kind: both holders upright), unleaned, their
lengths along the SAME world axis `j` (X or Z), in the same container. The middle rung runs along the other horizontal axis
`k`. The Properties gate shows the Stretcher section for two upright parts (as today) OR two such rails; the Apron section
stays upright-only.

### 4.2 The line (`railLine`)
- Station `c` on `j`: Add uses the middle of the two rails' common span along `j` (their world extents' overlap);
  Fit again uses the rung's current axis coordinate on `j`. No common span longer than the rung's section refuses
  (`<A> and <B> don't overlap enough for a rung between them.`).
- Axis points: `p_i` = (`k`: rail `i`'s axis coordinate, i.e. its vertical centre plane; `j`: `c`; `Y`: `h`). They must differ on
  `k` by more than 1e-6 (else not parallel-and-apart: `STRETCHER_RAILS_NOT_PARALLEL`, below). The line is exactly
  axis-aligned by construction, so the sockets seat at 1e-9 as today.
- Reach is `fitOn`'s, unchanged: the section must lie on each rail's entry face with the tip inside (T1a), else
  `<Rail> doesn't reach that height.`
- Rails not along one world axis: `These rungs aren't parallel — a middle stretcher runs straight across between two parallel rungs.`

### 4.3 The fit, tenons, sockets
Unchanged (`fitOn`, `socketFor`): each tip wants the rail's centre plane (or a typed depth from its mouth, fu 479); the stock
length rounds DOWN to the grid; each socket is a blind single-hole row in the rail's facing long face (`rungEntryOf`), no
tilt (the rail is unleaned), its depth to the tip rounded UP to `TENON_STEP`. Sizes default as today (1"/25 mm rung,
5/8"/16 mm tenon). On a 1" side rung the default tenon is about 1/2" long into a 1/2"-deep socket.

**Height default**: the mean of the two rails' axis heights, snapped to the grid (Claude's call: the classic H puts all three
rungs at one height). No stagger loop (`defaultHeight`'s stepping is for two rungs meeting in one leg).

### 4.4 Finding it again
`rungLegAt` keeps its upright scan first, unchanged. Only when no upright part is met does it scan for a RAIL: a part
`stretcherOf` finds (legs kind), unleaned, its length along the world axis PERPENDICULAR to the rung's, whose bodies the
tenon's centre segment meets by more than `TOUCH` (the same `bodySpans` measure). `stretcherOf` then requires both ends of
one kind (two legs or two rails); mixed is not a stretcher. A rail's own `stretcherOf` needs upright legs, so the recursion
is one level deep.

### 4.5 Fit again
`refitPlan` re-plans a rails-kind member through `railLine` at its height and its current station; everything after the line
(the fit, the rows moved in place, the closure over shared rows, linked Shapes) is the existing code.

### 4.6 Text
New sentences in `stretcherText.ts` only: the not-parallel and no-overlap refusals above. The readout, the stale sentence,
the depth field (`Depth into <Rail>`, `To the leg's axis` — Claude's call: kept; the copy review may say "centre") reuse the
existing words.

## 5. Checks, drawings
Nothing new: the rung is held by clause (d) through its two seated tenons; the side rungs' sockets are ordinary holes in
every reader (cut list hole lines, diagrams, Plans). Tests pin that the square stool with two side rungs and a middle rung
is clean, and that removing a middle socket reports the overlap.

## 6. Invariants and docs
Inv 60 gains one clause: "a middle rung between two stretchers is the same planner (`railLine`, `railsOf`)". Module map,
condensed and full invariant text, fu 476's Status, rounds table on deploy.

## 7. Left to the builder
Exact function names; whether `railsOf` returns the axis; test layout (beside `stretchers.test.ts`).
