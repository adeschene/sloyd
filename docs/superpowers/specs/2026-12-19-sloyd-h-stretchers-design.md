# H stretchers: a rung between two rungs (fu 476) — design

Status: BUILT 2026-12-19 on branch `h-stretchers-476` (browser 6/6, `docs/browser-verification-h-stretchers.md`); NOT merged. Amended at build (review): §4.2b's refusal fires whenever one shared row cannot serve both rails (same-facing twins, or a rung off the middle of facing twins, whose turned copy mirrors the row), so its words say exactly that, and Fit again routes its own case to them; the final review found Fit again boring a SECOND row into linked rails when a socket was missing (end 1 with no row, end 0 writing the shared target): refused with the same words, Add's guard mirrored. The Properties gate wants PARALLEL rails (`railsPair`; the planner's dispatch is `bothRails`, so `railLine` still refuses a non-parallel pair in so many words). APPROVED as Claude's call 2026-12-19 (under "use your best judgement"); reviewed by the advisor (support probed:
a hand-built middle rung on the square stool seats both ends and checks clean). The user asked Claude to pick a feature-sized follow-up and "use your best judgement when it comes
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
- Station `c` on `j`: Add uses the middle of the two rails' common SHOULDER span along `j` (each rail's span between its
  two tenons' shoulders, never its world extents: a round tenon lies inside `Board.length`, inside a leg). A common span
  no longer than the rung's section refuses (`<A> and <B> don't overlap enough for a rung between them.`). Fit again uses
  the rung's current axis coordinate on `j`, and refuses when the rung's section no longer lies inside both shoulder spans
  (`<Rung> has moved past the shoulders of <A> or <B> — move it back between them.`), so a socket is never bored into a
  rail's tenon.
- Axis points: `p_i` = (`k`: rail `i`'s axis coordinate, i.e. its vertical centre plane; `j`: `c`; `Y`: `h`). They must differ on
  `k` by more than 1e-6 (else not parallel-and-apart: `STRETCHER_RAILS_NOT_PARALLEL`, below). The line is exactly
  axis-aligned by construction, so the sockets seat at 1e-9 as today.
- Reach is `fitOn`'s, unchanged: the section must lie on each rail's entry face with the tip inside (T1a), else
  `<Rail> doesn't reach that height.`
- Rails not along one world axis: `These rungs aren't parallel — a middle stretcher runs straight across between two parallel rungs.`

### 4.2a Every place a line is built (the dispatch)
`rungLine` (where a LEG's axis crosses `y = h`) has no answer on a level rail, so every stretcher caller goes through ONE
dispatch, `lineBetween(holders, h, station?)`: two upright holders → `rungLine` (unchanged); two rails → `railLine`.
Callers: `plan` (and `defaultHeight` through it, which for rails returns the mean height without stepping),
`stretcherEnds` (and `mouthAt` under it: the fu 479 depth fields), `refitPlan`. Add apron's two `rungLine` calls
(`aprons.ts`) are untouched.

### 4.2b Linked side rungs (Claude's call, measured 2026-12-19)
A rail's holes are shared with every user of its storage target (a Shape, inv 45, or one definition's part placed twice,
`holesKey`). When the two rails SHARE one target, rail A's socket appears on B where A's local face is, and B's on A:
- if the second end's planned tenon is SEATED in the row the first end just bored (B is the mate turned to face A), the row
  is reused, as Add stretcher reuses a linked leg's row today;
- otherwise (B faces the same way as A, so the shared row lands on B's OUTER face) the whole action refuses with its own
  sentence, `<A> and <B> are linked, so each would get the other's socket on its outer face — unlink them first.`,
  rather than the misleading `meets-hole` advice two half-depth sockets from opposite faces would give.
A rail linked to a THIRD part gets the existing link note (`<part> got this socket too, through its link.`).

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
one kind (two legs or two rails); mixed is not a stretcher. The rail test calls the LEGS-ONLY finder
(`legsStretcherOf`: today's `stretcherOf` body), never `stretcherOf`, so the recursion is one level deep by construction.
The rail scan pre-filters: the rung has a tenon pair and a level axis, the candidate a level axis perpendicular to it.
Before merge, a read-only sweep of the dev profile's projects compares the old and new finders over every part
(the fu 1122 (b) precedent): any part newly found is recorded.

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
