# Uneven corners: box joints and dovetails on parts of different heights (fu 485) — design

Status: DRAFT, awaiting the user's approval. The user picked this follow-up ("fu 485 uneven corners") and then said "skip the
questions, write the spec" (2026-11-01). **Every decision here is my call** unless it is quoted from an earlier round's ruling;
the ones that change a ruling or an invariant, or that a real project would feel, are collected in §9. Builds on box joints
(`2026-10-26-sloyd-box-joints-design.md`, inv 61), through dovetails (`2026-10-27-sloyd-dovetails-design.md`, schema 26),
half-blind dovetails (`2026-10-27-sloyd-half-blind-dovetails-design.md`, schema 27) and lipped fronts
(`2026-10-31-sloyd-lipped-fronts-design.md`, schema 34), inv 62, and every one of their *Amended (build)* blocks: everything
they settled holds unless this one says otherwise.

## 1. What and why

A corner joint today needs its two parts to span exactly the same interval along the joint line `J`
(`planCorners` step 3, `cornerHeights`: `<A> and <B> must be the same height along the joint.`). The one relief is lipped
fronts' stored J lips (schema 34). The case that refusal blocks most often is the commonest drawer there is: **a flush front
taller than its sides**, standing above them (room for a pull, or to hide the runner below), or below them, or both. The same
corner turns up on a box with a lid rail, on a case side running past a box-jointed shelf, and on a plinth.

The shop rule (fu 485's own wording, checked against practice: a drawer front taller than its sides is laid out with the
dovetails over the sides' height and the rest of the front left as it is) is: **lay the joint out over the SHARED span —
the shorter part's whole J extent — and leave the taller part's wood past it PLAIN**, running out to the same end as the
joint. On a through-dovetailed front that plain wood shows as end grain above the side; on a half-blind front it is simply
the front's end, flush with the side's outside face.

What already exists (lipped fronts built it): the ONE J span a dovetail is laid out over (`dovetailSpan`,
`dovetailModel.ts`), which every dovetail reader offsets its bounds by; the J-size linked signature; the planner's J move
(step 4b). What is left is each kind's rule for the plain wood, and the heights refusal lifted per kind.

## 2. Goals, non-goals, anti-goals

**Goals**
- (U1) **Dovetail the corners on an uneven corner** — through, half-blind and lipped (with `Ends only` lips, §3.5): the layout
  over the shared span, the taller part's plain wood past it, one action, one undo entry, exactly as on an even corner
  otherwise.
- (U2) **Box joint the corners on an uneven corner**: the fingers over the shared span, the taller part's plain wood past it
  (§4).
- (U3) **The bench numbers say so**: the cut-list line, the bench drawings and the success note name the shared span and the
  plain wood (§5).
- (U4) **Re-plan** (G3/H3): running either action again re-reads the geometry; a part resized along J since gets its plain wood
  re-planned to match.
- (U5) **Every reader is correct or refuses** (inv 62's rule, and inv 61's inverse property restated, §4.3).

**Non-goals (follow-ups, §11)**
- **A staggered corner**, where each part runs past the other along J (neither covers the other). Refused (§3.1).
- **A taller TAILS part on a half-blind or lipped corner** (§3.4). Refused, with Swap named. Through dovetails take either.
- **Lips on the top or bottom of a front taller than its sides** (§3.5). Refused; `Ends only` lips are allowed.
- **A J-lipped part mixing with other dovetails** stays refused as lipped fronts ruled (§3.5).
- Box joints with plain wood at BOTH edges and an even finger count (§4.2): refused, a different finger width suggested.
- Plans callouts naming the plain wood (the drawing shows it; the head is unchanged).
- Featured parts (fu 486, 498), proud tails (fu 499), typed spacing (fu 500).

**Anti-goals**
- **Every even corner is byte for byte as before**, for both kinds: no new key on any dovetail (`plainMin`/`plainMax` absent,
  never `0`, never `undefined`), every cut-list row and row key, body, mesh, edge, snap point, contact, bench figure, callout and
  note unchanged. Every existing box-joint and dovetail test passes unedited.
- **No overlap, no gap, in the corner**: over the shared span the two parts partition the joint region to 1e-9, as now; past
  it, the region holds the taller part's wood alone.
- **Never silently wrong on an older build**: schema 35 for the dovetail fields (§6). Box joints store nothing (§6).
- **A part's existing finger sets never change reading.** The recogniser's widening (§4.3) changes nothing for a set that reads
  today; a fixture pins that.

## 3. The shared planner and dovetails (chunk 1)

Names as in the lipped spec: **T** the tail part, **P** the pin part, `J` the joint line. New: **Hi** the taller part (its J
span, less its stored J lips, contains the other's), **Lo** the shorter one; the **shared span** `[s0, s1]` is Lo's world J
span; the **plain wood** is Hi's world J span less the shared span: `below = s0 − Hi0`, `above = Hi1 − s1`, each `≥ 0`, at
least one `> 1e-9`.

### 3.1 The heights test, per kind (an opt-in)

The relief is **an optional `JointKind` capability** (its name is the builder's), so a kind that does not implement it is
judged exactly as now: box joints keep the heights sentence, byte for byte, until chunk 2 adds the capability. For a kind that
has it, step 3's heights test becomes:
- the two spans (each less its stored J lips, `heightOn`, unchanged) **equal** to 1e-9: as now, an even corner;
- one **contains** the other (each end inside, to 1e-9; at least one differing by more than 1e-9): an **uneven** corner, and the
  corner records the shared span and which side is Hi;
- else (staggered): `<A> and <B> must line up along the joint: one of them has to cover the other's whole height.` (draft, copy
  review owed; it replaces the heights sentence for an opted-in kind, since equal spans can no longer be what is missing).

An end within 1e-9 counts as equal, so a front 1e-12 taller is an even corner. The candidate test (spans OVERLAP beyond
1e-9) is unchanged, so a shelf beside a drawer is still no corner. **Every kind's `planCorner` takes its layout length from the
shared span**, never from `ea.part`'s whole J extent (today's dovetail Auto count and box joints' `fingerLayout(H, …)` both
read `boardExtents(ea.part)[J]`, which on an uneven corner is wrong for one order of selection).

### 3.2 Run-out

Unchanged. The end moves as one face: Hi's plain wood runs out to exactly where its joint does (the other part's outside face
for through and for half-blind pins; `L` past it for lipped pins). The corner region (`cornerRegion`, the cut and hole
refusals) stays the whole J extent of the moved end, plain wood included: conservative, and a cut in the plain wood at the
corner is a rare thing to want.

### 3.3 What is stored (schema 35)

```ts
interface Dovetail {
  // … every schema-34 field unchanged …
  plainMin?: number;  // Hi only: the plain wood at the part's J min edge (part-local), inches, > 0. Absent = none.
  plainMax?: number;  // Hi only: the plain wood at the part's J max edge. Absent = none.
}
```

- **On Hi's entry only**, at the uneven corner's end, each present only when `> 1e-9`. Lo's entry is unchanged (its whole J
  IS the shared span), so a part is still self-describing: each entry says where on its own part its joint lies.
- **Flat optional scalars**, as a hole row's head (schema 30). `DOVETAIL_FIELDS` gains both (inv 40); `dovetailValues` OMITS
  an absent one, so every even corner's row key is byte for byte as now (the lipped `lip` precedent).
- **Margins, not a span.** A part resized along J keeps its plain wood and its layout stretches with it, the same reading lipped
  J lips have; a later re-plan re-derives the margins from the geometry (U4). A stored absolute span would need arithmetic on
  stations under a mirror, which inv 44 forbids.
- **Mirrors (inv 44, flag flips):** along J, `plainMin` ↔ `plainMax` swap (as `lipEdges`); along `dim` and the thickness,
  nothing. `mirrorOne`'s comment changes with it.
- **Linked parts:** both join the kind's `signature`, Shape-local through `flips.j` (swapped); the J-size comparison is already
  there.
- **Both may be present** (a front overhanging above and below).

### 3.4 Layout, faults and which part may be taller

- **`dovetailSpan` gains the plain margins** as a second source: an entry with `plainMin`/`plainMax` lays out over
  `[plainMin ?? 0, b[J] − (plainMax ?? 0)]`; the J-lips sharing rule is unchanged; every other entry is `[0, b[J]]` exactly, as
  now. Every reader already offsets by the span's start and takes `H` from it (inv 62), so the geometry, snap corners, contact
  boxes, bench and faults follow without a reader of their own. The builder re-lists every reader of `dovetailSpan` and of
  `b[J]` in `dovetails.ts`, `dovetailBench.ts` and `cutlist.ts` from the code before trusting that.
- **Plain margins with J lips refuse.** One part cannot carry both: its J extent would be shrunk twice. The planner refuses it
  (§3.5); a hand-edited file that has both KEEPS the entries and the plain one faults (below).
- **Fault `plain`** (new, after `lip`, before `depth`; kept and noted, builds nothing): the entry's margins are not each finite
  and `> 1e-9`, or leave a span `≤ 1e-9`, or the part also carries J lips (`carriesJLips` on any entry). The planner never
  produces it. The order becomes `count`, `slope`, `lap`, `lip`, `plain`, `depth`, `narrow`.
- **Auto count** reads the shared span's length (it reads Lo's whole J; a re-plan's kept count is kept, as now). `narrow` is
  judged on each part as planned, Hi through its trial entry with the margins.
- **Who may be Hi.** `RUN_RANK` already puts the tails on the common case's SIDES (a side runs along Z, a front along X: Z ranks
  first), so a taller front takes the pins. My calls:
  - **Through:** Hi may hold either role. A taller tails part's plain wood ends at P's outside face, flush with its tails.
  - **Half-blind and lipped: Hi must hold the PINS.** A taller tails part's end stops at the lap plane, inside P, so its plain
    wood would end short of the corner by `lap` with nothing in front of it — a step no shop cuts. Refused before any end moves
    (the style's refusals, step 3a): `<T> is taller than <P>, and a half-blind corner needs the pins on the taller part; try
    Swap.` (draft). Swap is offered because it is the fix: it puts the pins on the taller part.

### 3.5 Lipped fronts

- **Ends-only lips** (`lipEdges` absent) on an uneven corner: allowed. The end rabbet already runs P's whole J ("the whole
  height", lipped §3.1), so it runs through the plain wood too; the layout sits over the shared span by the margins.
- **Lips on the top or bottom of a taller front** (`Ends and top`, `All round`, or `As they are` on a J-lipped corner, where P's
  span less its STORED J lips is taller than T's): **refused** before any end moves. Step 4b moves every J face of P exactly:
  a chosen edge to `L` past T, an UNCHOSEN one back to T's face. On a front the user made taller, the unchosen edge's move would
  trim their overhang without a word, and the chosen one would replace it with the lip. Sentence (draft): `<P> stands past <T>
  along the joint; for lips on its top or bottom, make it the sides' height first, or choose Ends only.` The lipped ruling
  ("the planner MOVES the front's ends and top to the typed lip") stays exactly as it is on an even corner; this keeps it from
  reaching a taller one. (§9 item 4.)
- **The mixing refusal stays** (lipped §3.5: a J-lipped part carries only lipped pins dovetails). It was deferred as "fu 485's
  work" because the other corner would need its own span rule; the margins are that rule, but lifting it means a part whose
  two corners lay out over two different spans by two different sources (lips and margins), and that is the double-shrink the
  `plain` fault refuses. Kept refused; recorded as a follow-up (§11).

### 3.6 Contacts (inv 38)

`dovetailContacts` today: the baseline wood, each tail's or pin's INSCRIBED box over the span, a half-blind lap slab. **The plain
wood is real wood and must be a contact**: a front that drops below its sides is the drawer's only floor contact, and without it
the drawer reads as floating. Hi gains one box per margin: the margin's J band × the joint's run (baseline to end) × the full
thickness. For a half-blind or lipped P, the run's last `L` of the plain band is still the rabbet's air on its inside face
(the end rabbet runs the whole height): the box leaves it out, as the lap slab already does. No new kind of support: inv 39's
clauses read these boxes as they read every other.

## 4. Box joints (chunk 2)

### 4.1 The layout over the shared span

`fingerLayout(H, w)` is unchanged, with `H` the shared span's length. Lo is notched exactly as now, over its whole J. Hi's
notches are the same segments offset by where the shared span starts in Hi's own J terms (each part computes its segments
directly from its own start edge, never through the world; inv 61). The odd finger stays at the shared span's world-J MIN (the
2026-10-27 ruling, read on the shared span).

### 4.2 The phase on an uneven corner

**Hi takes a NOTCH at every shared-span edge that has plain wood past it**, so Lo's edge fingers are housed in Hi, with Hi's
plain wood beyond them. Two reasons:
- **It is recognisable from shape** (§4.3). The other way round — Hi's finger merging into its plain wood — leaves no trace of
  where the finger ends and the plain wood starts, and the recogniser could not read Hi back at all.
- It is the strong corner: every one of Lo's segments sits between two of Hi's walls.

What that fixes, with today's phase rule (`RUN_RANK`, Swap) overruled on an uneven corner only:
- **Plain wood on one side:** the phase is set by that edge. A drawer side running along Z already takes the finger at the start
  edge (world J max, the top), so the common case — a front standing above its sides — comes out the same as today's rule.
- **Plain wood on both sides:** Hi needs a notch at both edges, so `N` must be ODD. On an even `N`: refused, `<A> and <B> need an
  odd number of fingers here, so <Hi> can hold <Lo>'s fingers at both edges; try a different finger width.` (draft). The
  2026-10-27 ruling ("`N` may be even") is unchanged on every other corner (§9 item 3).
- **Swap fingers** cannot change an uneven corner. Rather than refuse the whole action (a selection may hold even corners Swap
  should flip), the uneven corner keeps its phase and the success note says so: `<A> and <B> keep their fingers: <Hi>'s notches
  hold <Lo>'s fingers at the edge.` (draft).
- **Linked parts:** the signature already carries the phase and odd end Shape-local; it gains the part's plain margins (swapped
  through `flips.j`), so linked users must agree on them. The two refusing linked cases (inv 61) are unchanged.

### 4.3 The recogniser (the round's risk)

Inv 61 says the layout, the recogniser and the planner are each other's inverse, and that the recogniser reads SHAPE only.
Nothing is stored, so Hi must read back from its cuts. **The rule, in two passes:**
1. **Today's reading first, unchanged.** If the segments make a set as today, that is the set. So every set that reads today
   reads exactly the same (the anti-goal), and so does every even corner.
2. **Else, peel the plain wood:** an END segment that is wood (no notch) and is followed by a notch may be plain. Try the
   readings with the min end peeled, the max end peeled, and both, in that order; the first that makes a set as today, over
   what is left (now ending in notches at a peeled edge), is the set. The set records its span part-locally (its new field,
   present only when something was peeled, so an even set's object is unchanged).

**Where planned and read can differ, and why that is accepted (my call, §9 item 1).** Hi's plain wood is invisible to pass 1
when it is itself finger-shaped: exactly `w` wide, or (with no other odd segment) anywhere in `(0, 1.25w)`. Then pass 1 reads Hi
as one finger longer over a span that includes the plain wood. **That reading describes the same cuts** — the same notches,
ids, depth and widths; the extra "finger" is uncut wood either way — so what the cut list tells the user to cut on Hi is true,
the claim (`fingerClaim.ts`), `removeAt`, `cornerJointed` and every keep site read the same set, and a re-plan re-derives the
layout from the geometry, never from a reading. What differs is the printed count and span on Hi's line (one more finger than
Lo's). The alternatives cost more: (b) bounding the plain wood so it can never be finger-shaped would refuse a front 3/4" taller
than its sides with 3/4" fingers, a real drawer; (c) a stored hint breaks "nothing is stored that says box joint" and needs a
schema bump. **So inv 61's inverse property is restated:** the recogniser returns exactly the planned cut ids, depth and
notches; its layout equals the plan's except where plain wood is finger-shaped, and then it describes the same cuts.

**Plan Task 1 is the proof**, before any other box-joint code: over a family of `H`, `w`, margins (none, below, above, both;
finger-shaped and not; tiny and large), turns, mirrors and both selection orders, plan → write → `fingerSets` returns the
planned cut ids, depth and notches exactly, and the planned layout and span except in the finger-shaped cases, which are
enumerated and asserted to describe the same cuts. Mutated: dropping pass 2, swapping its peel order, and planning Hi with a
finger at a plain edge must each fail.

**Reclassification.** Pass 2 reads patterns that read as nothing today. A part a user notched by hand in such a pattern becomes
box-jointed: `cornerJointed` turns true, so Refine keeps it, joinery leaves it alone, dovetails and the cam joint refuse it.
That is the right reading of that shape, and it never touches a part that reads today. A fixture pins both: an existing set
unchanged, a hand-made peelable pattern read as a set.

### 4.4 Readers

| Reader | Uneven rule |
|---|---|
| `fingerSetLine` (cut list, diagram) | Hi's line adds the span (§5.1); Lo's is unchanged |
| `featureKeys.ts` (callouts) | the head is unchanged; `fingerSetZone` narrows to the set's span on J, so a plain-wood edge is never tagged as the joint |
| `stretchPart` | unchanged (a line on J already refuses) |
| `cornerJointed`, `fingerClaim`, `recipes.ts`, Refine, Repair, `camJoint.ts`, dovetails' `featureOf` | unchanged code; one uneven case pinned at each |
| weight, drawings, section, X-ray, labels | through the cuts; one uneven case pinned where a byte-identity test exists |

## 5. What the readers see

### 5.1 Cut-list lines (drafts; copy review owed)

- Dovetail, Hi's entry: today's line with `, over the <J> from <x> to <y>; plain wood past it` before the final period, or the
  plain wood's sizes: `; <a> plain at its width min edge and <b> at its width max edge`. Part-local words, like the rest of the
  line. Lo's line unchanged.
- Box joint, Hi's set: today's line with `, over the <J> from <x> to <y> (plain wood beyond)`.

### 5.2 Bench drawings

My call: **no new figure, no change in form.** Both figures are drawn over the shared span `H` (they read it through
`dovetailSpan`); the plain wood is in the cut-list line. `layoutKey` gains the margins, so an uneven end never merges with an even
one into `both ends`. A sheet without uneven dovetails is byte for byte as before.

### 5.3 Success notes

One line per uneven corner after the jointed line(s) (draft): `<Hi> runs <a> past <B> below and <b> above the joint; that wood
is left plain.` (`below`/`above` when J is world Y; `at its <axis> min/max side` otherwise, as lipped's `lipWhere`).

## 6. Versioning

**Dovetails, schema 35. The harm, argued for these fields:** a 34 build rebuilds each dovetail from its known keys, so it drops
`plainMin` and `plainMax` silently. It would then lay Hi's joint over Hi's WHOLE J: every socket shifted off its tail, sockets cut
into the plain wood, a misfit the checks report as overlap. Autosave then loses the margins for good. Hence the bump: a 34 build
refuses a 35 file. No upgrade step (absent means none). **Load:** each must be finite and `> 1e-9`; otherwise the ENTRY is
dropped and the part kept. A well-formed faulted entry (§3.4) is KEPT and noted. `docs/versioning.md` gets the row. **Rollback:**
to the round's predecessor (schema 34) refuses every project saved at 35; export first. fu 556's note ("schema 35 now") becomes 36.

**Box joints, no schema change** (inv 61: nothing is stored). An older build reads Hi's notches as plain cuts: the geometry is
exact, the cut list prints them one per line, and Refine on that build would not keep the part. That is the same cost the box-joint
round itself accepted against every pre-box-joint build: a bump exists for the refusal gate, and a file whose geometry an older
build reads correctly is not refused.

**Chunks:** chunk 1 is §3 (the shared opt-in, dovetails, schema 35); chunk 2 is §4 (box joints, the recogniser). **One deploy,
after chunk 2.** If the user rules box joints out (§9), chunk 1 ships alone.

## 7. The UI

No new control. The Dovetails and Box joints sections are unchanged; the new refusals arrive through their existing live-refusal
plumbing, and the notes through the success line.

## 8. Tests the builder owes beyond the usual

- **Chunk 1, Task 1 — the dovetail proof:** a pins-taller part (below, above, both), a through tails-taller part, a half-blind and
  an ends-only lipped Hi, through `geometryBoard` and `boardBodies`: a watertight mesh (`curvesWatertight`'s harness), edges (a line
  only where a socket is drawn; none where the plain wood meets the joint, beyond what the body draws), section caps, and the 1e-9
  partition against Lo over the joint region with the plain band holding Hi's wood alone. Mutated: offsetting the span by 1e-6, and
  dropping a margin from `dovetailSpan`, must each fail.
- **Chunk 2, Task 1 — the recogniser proof** (§4.3).
- **Heights test:** equal, contained (each side, both sides, each selection order), staggered, within 1e-9; box joints judged as
  now until chunk 2 (a box-joint uneven corner still refuses with the heights sentence after chunk 1).
- **Re-plan:** `As they are` on an uneven drawer keeps its kind and count and re-derives the margins; after resizing a side
  taller, a re-plan shrinks the margins to match; making the sides as tall as the front removes the keys.
- **Refusals:** each new sentence, decided before any mutation: staggered, tails-taller half-blind and lipped, J lips on a taller
  front, both-edge even `N`.
- **Contacts:** a drawer whose front drops 1/2" below its sides, on the floor, checks clean; mutated, removing the plain boxes must
  make it fail.
- **Identity:** every even fixture for both kinds (cut list, row keys, bodies, meshes, edges, snap points, contacts, bench, Plans,
  callouts, notes) byte for byte unchanged; the existing-set fixture of §4.3.
- **Mirrors and links:** a J mirror swaps the margins and builds the mirrored geometry; linked users disagreeing on margins refuse.
- **Migration:** 34→35 loads with no change; each malformed case drops the entry; a faulted one is kept.

## 9. The user's pile

1. **Box joints: the recogniser's restated inverse (§4.3).** When Hi's plain wood is itself finger-shaped (exactly a finger wide,
   or under 1.25 fingers with no odd finger), Hi's cut-list line counts it as one more finger than Lo's: the same cuts, a
   different description. The alternatives are refusing those fronts or storing a hint (a schema bump, against inv 61). Inv 61's
   "each other's inverse" is reworded to say so.
2. **Box joints: Hi takes the notches at a plain edge (§4.2),** which overrules `RUN_RANK` and Swap on an uneven corner (Swap is set
   aside there with a note, not refused). The common drawer comes out the same as today's rule.
3. **Box joints: plain wood at both edges needs an odd finger count (§4.2),** refused otherwise with a different width suggested.
   This narrows the 2026-10-27 ruling ("`N` may be even") on that one kind of corner only.
4. **Lipped: top or bottom lips on a taller front refuse (§3.5),** rather than trimming or replacing the user's overhang. `Ends only`
   lips are allowed; the mixing refusal stays.
5. **Half-blind and lipped need the pins on the taller part (§3.4);** through takes either.
6. **Staggered corners refuse (§3.1).**
7. **Schema 35** for the dovetail margins and its rollback cost; box joints with no bump (§6).
8. **Both kinds in one round, one deploy** (§6), dovetails first.

## 10. Records

Inv 61 (the recogniser's second pass, the restated inverse, the uneven phase rule) and inv 62 (`plainMin`, `plainMax`, the
second span source, the `plain` fault, Hi's roles, the uneven heights test) in full in `docs/invariants.md` and condensed in
CLAUDE.md, every PROHIBITION verbatim in both; CLAUDE.md inv 62's "a flush front taller than its sides still refuses (fu 485)"
goes. `docs/module-map.md`, `docs/versioning.md` (the 34→35 row), `docs/rounds.md`, the feature-gaps row, fu 485 closed, fu 556's
schema note.

## 11. Follow-ups this round leaves

- staggered corners;
- a taller tails part on a half-blind corner (its plain wood run out to P's outside face, a stepped end);
- top and bottom lips on a taller front (the lip set where the user put the front, not moved);
- a J-lipped part mixing with other dovetails (lipped §3.5's refusal, now with a span rule to build on);
- box joints with plain wood at both edges and an even count;
- a cut or hole in the plain wood at the corner (the region stays conservative, §3.2);
- callouts naming the plain wood.

## 12. Left to the builder

- The opt-in capability's name and shape on `JointKind`, and how the shared span reaches `planCorner` (on `Corner`, or computed by
  the kind from it).
- The recogniser's span field's name and shape on `FingerSet`.
- Which existing byte-identity tests take an uneven twin, within §8's list.
- Final note and line words, to copy review.
