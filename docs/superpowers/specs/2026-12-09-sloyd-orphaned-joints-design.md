# Orphaned joints (fu 979) — design

2026-12-09. The user's pick ("979 orphaned joints": "a dovetailed or box-jointed part whose partner was moved away or deleted
keeps its cut ends and nothing says so. Add a note (notes only, like the misfit notes)"). Decisions below are Claude's calls
under that pick, recorded with their reasons.

## The problem

A stored dovetail, or a finger set (box joint), is cut for a partner part. Deleting the partner leaves the joint (a joint has
no stored partner link; Remove is per end), and so does moving the partner off the corner. The misfit deciders (fu 514, 980)
read only corners they can pair, so such a joint is silent: the part's Dovetails lines, bench drawings and the cut list still
print a joint nothing meets.

## Decisions

**D1. An end is ORPHANED when no other part MEETS it** — not "no accepted corner". A part `Y` meets `X`'s jointed end when
`cornerCandidate(X, Y')` (with the kind, so a lipped corner pairs) holds THAT end and the corner ENGAGES (`engagedCorner`,
fu 983), for `Y' = Y` or a restored twin of `Y` (`restoredTwins`, both world faces) at a thickness the end was cut for (a
dovetail: `cutForThickness` with its own stored lap; a finger set: its `depth`). Consequences, each deliberate:
- An end the misfit deciders drop as AMBIGUOUS (two corners), an end at a FAULTED corner, and a thinned or turned/mirrored
  partner (the restored retry) are all MET: never orphaned, so the notes are mutually exclusive with the misfit notes.
- **A corner whose partner is still there but whose own joint was removed is MET: silent** (fu 979 is about a partner moved
  away or deleted; a half-removed corner is the user's own Remove).
- Without the engagement test a flush neighbouring drawer whose part only TOUCHES the end would mask a deleted Back (fu 983's
  lesson).
- Hidden parts are parts (they meet ends), as in every joint reader. A LEANING part is skipped on both sides (inv 57, as the
  box-joint decider).
- A FAULTED dovetail is never reported (its fault note says it builds nothing; one fault, one report). A finger set is a
  recognised shape, so it has no fault of its own.

**D2. Homes.** `dovetailOrphans(boards)` in `dovetails.ts`, `boxJointOrphans(boards)` in `boxJoints.ts`, each THE orphan
decider of its kind; ONE meeting test, `meetsEnd`, in `cornerPlan.ts` beside `restoredTwins` and `engagedCorner`. Notes only,
NEVER a check kind (not `checkDesign`, Generate's repair loop or joinery's blame), as inv 61 and 62 say of the misfit deciders.
Nothing stored.

**D3. Surfaces: the panel note AND a cut-list warning** (Claude's call: "like the misfit notes" is both, and the printed lines
and bench drawings showing a joint nobody can assemble are the worse harm). The dovetail note sits in the dovetail's own row
(Dovetails section) under its misfit notes; the box-joint note in the Cuts section beside the box-joint misfit notes, naming its
end. The cut-list warning is one `.sheet-warning` per kind after the misfit warning.

**D4. Copy (settled by the fu 990 copy review, 2026-12-09, Claude's call on the user's delegation; the drafts it replaced are in
git history).**
- Dovetail note: `Nothing meets this dovetail now: the part it was cut to meet has been deleted, or one of the two has been moved.
  Move them back together, or Remove the dovetail.`
- Box note: `Nothing meets the box joint at the <dim> <end> end now: the part it was cut to meet has been deleted, or one of the two
  has been moved. Move them back together, or delete its notches below.`
- The cause is worded for EITHER part (one string, `cornerText.ts` `ORPHAN_CAUSE`): the note shows on the part that was moved as
  well as on the ones left behind (the browser check's finding), and the draft's "move that part back" was wrong on the moved part.
- **Shared storage** (a linked Shape's users, or another placement of a stored part: `sharedOutsideSelection`): Remove (or deleting
  notches) is STILL offered, with what it reaches: `… Move them back together, or Remove the dovetail: it is shared with other parts
  (copies or linked parts), so Remove takes it off them too.` (box: `… or delete its notches below: they are shared with other
  parts (copies or linked parts), so deleting them takes them off those too.`). Why not steer away from it (the draft): when every
  part sharing the joint is orphaned (two linked sides, their drawer's Back deleted) removing is the right fix; when not, the note
  says the cost. Telling which case holds would need the orphan scan per sharer; the plain statement is right in both.
- Cut-list warnings: `Dovetails with nothing to meet: <parts>. The part each was cut to meet has been deleted, or one of the two has
  been moved; their lines and bench drawings below still show the joint — move them back together or remove the dovetail before
  cutting.` Box: `Box joints with nothing to meet: <parts>. … their lines and diagram notes below still show the joint — move them
  back together or delete the notches before cutting.` ("bench drawings" and "diagram notes" match each kind's misfit warning.)

**D5. Perf.** The scan is jointed ends × all parts × up to three candidates; a world-box prefilter (the part padded by the largest
cut-for thickness plus `TOUCH`) skips parts nowhere near the end. Guard: the fu 984 shape (20 drawers), MINIMUM of 9, with a
mutation that turns it red. The panels compute only for the selected part, and only when it has a joint.

## Tests

- Delete a drawer's Back: both sides orphaned, both kinds; move it away instead: the same. Undo-free (pure deciders).
- MUTUAL EXCLUSION: orphans `[]` on every fitting drawer (through, half-blind, lipped, box), every misfit placement of
  `misfitPlacements.test.ts` (both kinds), fu 982's past-thinned drawers and fu 983's neighbour pairs. Mutations: drop the
  restored retry, drop the engagement filter, each red.
- Flush neighbour beside a deleted Back: B's sides still orphaned (the engagement filter).
- A faulted dovetail: not reported. A half-removed corner: silent.
- A definition placed twice, one copy's partner moved: that copy's part orphaned, the other not; the note's shared form.
- Copy: unit tests of each sentence, both forms, metric where a length is printed (none is).
- Perf guard as D5.

## Non-goals

- Re-pairing an orphan with a new part (Dovetail the corners does that, with its own refusals).
- A Remove for box joints (its notches are cut rows).
- The planner: unchanged.
