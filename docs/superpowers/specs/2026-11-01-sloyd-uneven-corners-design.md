# Uneven corners: box joints and dovetails on parts of different heights (fu 485) — design

Status: APPROVED by the user 2026-11-01 ("Approved as proposed, write the plan"). **Built 2026-11-01 (schema 35), browser-checked (`b57611e2`) and MERGED `1a8d4e83`; copy review `74269856`; DEPLOYED 2026-11-01 (`index-Bw7x_dp3.js`)**; the *Amended (build)* block below was APPROVED by the user 2026-11-01 ("Approved, the amended build section"). Builder check taken 2026-11-01: one contradiction (the box-joint reading, §4.2–§4.3) fixed by requiring an odd count on an uneven corner, brought to the user as §9 item 1; three gaps settled as my calls (§3.5's stored-lip re-plan, §3.6's tag zone, §3.4's Swap sentence). The user picked this follow-up ("fu 485 uneven corners") and then said "skip the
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
- Box joints on an uneven corner with an even finger count (§4.2): refused, a finger width that works suggested.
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
    Swap.` (draft). Swap is offered because it is the fix: it puts the pins on the taller part. On a re-plan of a STORED lipped
    corner Swap itself refuses (`dovetailSwapLip`, which runs first for every Joint), so there the sentence ends `; make it
    Through first, then Swap.` instead (builder check: a through corner takes either role, and once it is through, Swap is
    allowed).

### 3.5 Lipped fronts

- **Ends-only lips** (`lipEdges` absent) on an uneven corner: allowed. The end rabbet already runs P's whole J ("the whole
  height", lipped §3.1), so it runs through the plain wood too; the layout sits over the shared span by the margins.
- **Lips on the top or bottom of a taller front** (`Ends and top`, `All round`, or `As they are` on a J-lipped corner, where P's
  span less its STORED J lips is taller than T's): **refused** before any end moves. Step 4b moves every J face of P exactly:
  a chosen edge to `L` past T, an UNCHOSEN one back to T's face. On a front the user made taller, the unchosen edge's move would
  trim their overhang without a word, and the chosen one would replace it with the lip. Sentence (draft): `<P> stands past <T>
  along the joint; for lips on its top or bottom, make it the sides' height first, or choose Ends only.` The lipped ruling
  ("the planner MOVES the front's ends and top to the typed lip") stays exactly as it is on an even corner; this keeps it from
  reaching a taller one. (§9 item 5.)
- **A front with STORED J lips that the user has since made taller** (its span less its stored J lips now contains T's) refuses
  with the same sentence **whatever the Joint** — Ends only, Through and Half-blind included (builder check: each of those
  converts it and gives step 4b a `[0, 0]` J move, which would snap its faces to T's and cut the overhang off silently). The way
  out is to make it the sides' height plus its lips, or convert it at the sides' height first. Step 4b needs no uneven path:
  it never runs on an uneven corner, because every case that would reach it refuses first.
- **The mixing refusal stays** (lipped §3.5: a J-lipped part carries only lipped pins dovetails). It was deferred as "fu 485's
  work" because the other corner would need its own span rule; the margins are that rule, but lifting it means a part whose
  two corners lay out over two different spans by two different sources (lips and margins), and that is the double-shrink the
  `plain` fault refuses. Kept refused; recorded as a follow-up (§11).

### 3.6 The callout tag zone (builder check)

The drawing tags a dovetail's edges by `dovetailZone` (`drawing.ts`), the same zone the cut and hole refusals read, which stays the
whole J (§3.2). My call: **split them.** The TAG zone narrows to the entry's span on J (as box joints' `fingerSetZone`, §4.4), so
Hi's plain-wood edges are never tagged as the dovetail; the REFUSAL zone stays whole J. For every even entry the two are the same
region, so every existing tag is byte for byte as before.

### 3.7 Contacts (inv 38)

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

**Hi takes a NOTCH at BOTH edges of the shared span** — at a plain edge and at a flush one alike — so Lo's edge fingers are
housed in Hi and **Hi never has a layout finger at either end of its joint**. Every wood end segment on Hi is then plain wood,
which is what makes Hi readable from shape (§4.3). (Builder check, 2026-11-01: the draft asked for a notch only at a PLAIN edge.
That leaves Hi a layout finger at its flush edge, and with an even `N` and an odd finger the recogniser cannot tell which wood end
is the finger and which the plain wood: H = 5.5, w = 3/4 gives `N = 8`, a 1/4 odd finger at the bottom, and a front 1/2 above
its sides reads back over `[1/4, 6]`, the plain wood taken for the odd finger and the odd finger for plain wood. Identical cuts,
so no shape rule separates the two readings; the layout has to rule the case out.) It is also the strong corner: every one of
Lo's segments sits between two of Hi's walls.

What that fixes, with today's phase rule (`RUN_RANK`, Swap) overruled on an uneven corner only:
- **`N` must be ODD on an uneven corner** (a notch at both ends of Hi). On an even `N`: refused, `<A> and <B> need an odd number of
  fingers, so <Hi> can hold <Lo>'s fingers at both edges; try <w′> fingers.` (draft), `<w′>` the nearest grid width below the typed
  one that gives an odd `N ≥ 5` (the builder computes it; none: the sentence ends `try a different finger width.`). The
  2026-10-27 ruling ("`N` may be even") is unchanged on every even corner (§9 item 1).
- **The phase is fixed**: Hi notched at odd `k`, Lo fingered at odd `k`. A drawer side running along Z already takes the finger at
  the start edge (world J max, the top), so the common case comes out the same as today's rule wherever `N` is odd.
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
2. **Else, peel EVERY wood end segment** (one with no notch, next to a notch) — no order, no choice — and the set is what is
   left if it makes a set as today with a NOTCH at both ends (an odd `N`). Anything else is no set. The set records its span
   part-locally (its new field, present only when something was peeled, so an even set's object is unchanged). Because Hi never
   has a layout finger at an end (§4.2), a peeled segment is always plain wood, and the reading is unique.

**Where planned and read can still differ, and why that is accepted (my call, §9 item 2).** Pass 1 runs first, so when ALL of
Hi's plain wood is finger-shaped — every notch and finger exactly `w` (no odd segment inside the joint), and each plain end
exactly `w` but for at most one in `(0, 1.25w)` — pass 1 reads Hi as a longer set over its whole J, the plain wood as its end
fingers. **That reading describes the same cuts and puts nothing in the wrong place**: the same notches, ids, depth and widths,
the "fingers" at the ends uncut wood either way, the span its true extent. So the claim (`fingerClaim.ts`), `removeAt`,
`cornerJointed` and every keep site read the same set, and a re-plan re-derives the layout from the geometry, never from a
reading. What differs is Hi's printed count (more fingers than Lo's) and the missing `plain wood` words. A misplaced odd finger or
plain edge cannot arise: with an odd segment present it sits on a notch inside Hi's joint (the odd finger is at the shared span's
world-J min, and Hi is notched there), so pass 1 fails and pass 2's reading is unique. The alternatives: bounding the plain wood
so it is never finger-shaped would refuse a front 3/4" taller than its sides with 3/4" fingers, a real drawer; a stored hint breaks
"nothing is stored that says box joint" and needs a schema bump. **So inv 61's inverse property is restated:** the recogniser
returns exactly the planned cut ids, depth and notches; its layout and span equal the plan's except where every plain end is
finger-shaped, and then it reads the same cuts as a longer set over the part's whole J.

**Plan Task 1 is the proof**, before any other box-joint code: over a family of `H`, `w`, margins (none, below, above, both;
finger-shaped and not; tiny and large), turns, mirrors and both selection orders, plan → write → `fingerSets` returns the
planned cut ids, depth and notches exactly, and the planned layout and span except in the finger-shaped cases, which are
enumerated and asserted to describe the same cuts with no odd finger or plain edge misplaced. The builder check's counterexample
(H 5.5, w 3/4, plain 1/2 above) is a named case: refused at even `N`, and read back exactly at the nearest odd width. Mutated:
dropping pass 2, peeling only one end, letting pass 2 accept a wood end, and planning Hi with a finger at its flush edge must each
fail.

**Reclassification.** Pass 2 reads patterns that read as nothing today. A part a user notched by hand in such a pattern becomes
box-jointed: `cornerJointed` turns true, so Refine keeps it, joinery leaves it alone, dovetails and the cam joint refuse it.
That is the right reading of that shape, and it never touches a part that reads today. A fixture pins both: an existing set
unchanged, a hand-made peelable pattern read as a set.

### 4.4 Readers

| Reader | Uneven rule |
|---|---|
| `fingerSetLine` (cut list, diagram) | Hi's line adds the span (§5.1); Lo's is unchanged |
| `drawing.ts` (callout tagging) | `fingerSetZone` narrows to the set's span on J, so a plain-wood edge is never tagged as the joint; the `featureKeys.ts` head is unchanged |
| `stretchPart` | unchanged (a line on J already refuses) |
| `cornerJointed`, `fingerClaim`, `recipes.ts`, Refine, Repair, `camJoint.ts`, dovetails' `featureOf` | unchanged code; one uneven case pinned at each |
| weight, drawings, section, X-ray, labels | through the cuts; one uneven case pinned where a byte-identity test exists |

## 5. What the readers see

### 5.1 Cut-list lines (drafts; copy reviewed 2026-11-01, fu 653)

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

1. **Box joints on an uneven corner need an odd finger count (§4.2).** *Ruled by the user 2026-11-01: "Require odd count".* The taller part is notched at both ends of the joint, so
   its wood past the joint can always be told from a finger by shape alone (the builder check found an even-count drawer that
   would otherwise read back with the plain wood at the wrong edge). An even count refuses and suggests a width that works. This
   narrows the 2026-10-27 ruling ("`N` may be even") on uneven corners only; every even corner is unchanged.
2. **Box joints: the recogniser's restated inverse (§4.3).** When ALL of the taller part's plain wood happens to be finger-shaped,
   its cut-list line reads it as more fingers over its whole height, the same cuts and nothing misplaced. Inv 61's "each other's
   inverse" is reworded to say so.
3. **The phase on an uneven box-joint corner is fixed (§4.2),** overruling `RUN_RANK` and Swap there; Swap is set aside on such a
   corner with a note, not refused.
4. **Half-blind and lipped need the pins on the taller part (§3.4);** through takes either.
5. **Lipped: top or bottom lips on a taller front refuse (§3.5),** and so does any re-plan of a J-lipped front made taller since,
   rather than trimming or replacing the user's overhang. `Ends only` lips on a plain taller front are allowed; the mixing refusal
   stays.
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
- box joints on an uneven corner with an even count (Hi's flush-edge finger, needing a stored hint or a new reading rule);
- a cut or hole in the plain wood at the corner (the region stays conservative, §3.2);
- callouts naming the plain wood.

## 12. Left to the builder

- The opt-in capability's name and shape on `JointKind`, and how the shared span reaches `planCorner` (on `Corner`, or computed by
  the kind from it).
- The recogniser's span field's name and shape on `FingerSet`.
- Which existing byte-identity tests take an uneven twin, within §8's list.
- Final note and line words, to copy review.

## Amended (build)

Rulings and differences from the build (2026-11-01, branch `uneven`, commits `0e0dd9f6..1d7815e1`; this record follows in its own
commit; records in invs 38, 61 and 62, and fu 485, 556, 646–655). **Status: APPROVED by the user 2026-11-01 ("Approved, the amended build section").** Each line says what was
built and what it costs if the call is wrong.

**Spec differences**
- **UC-SD1 — §3.7's reason for the plain contact boxes is wrong.** §3.7 says "a front that drops below its sides is the drawer's only
  floor contact, and without it the drawer reads as floating". It is not: the wood behind the baseline keeps the part's whole J, so a
  plain front stands on its middle with or without the plain boxes. The boxes are built as §3.7 says (one per margin: the margin's J band
  × the run × the full thickness, a lipped pins Hi's end-most `lip` of rabbet air left out), because they are real wood. §8's contact test
  ("removing the plain boxes must make it fail") is pinned on a FOOTED drawer instead (a notch along the bottom between the baselines, so
  the end plain bands are the only floor contacts): removing the boxes fails it for THROUGH only; on half-blind and lipped the lap slab,
  which already spans the whole J, holds the floor, so those two kinds are pinned by sampled points over the plain bands (Task 5 ruling).
  *Cost if wrong:* one weaker test for half-blind and lipped.
- **UC-SD2 — the stored-J-lips refusal has its own sentence, fires whatever was made taller, and runs before the tails-taller one
  (§3.5).** §3.5 gives it "the same sentence" as new top/bottom lips; that sentence ends "or choose Ends only", and Ends only refuses here
  too, so it reads `<P> has lips on its top or bottom, so it must stay <T>'s height plus its lips; set its height back first.` (the plan's
  difference, reported there). The build's rule is "the pin part has STORED J lips on an uneven corner", which also covers a J-lipped
  front left SHORTER (the sides made taller) — refused rightly (Through's `[0, 0]` J move would grow the front to the sides' faces
  silently), but the sentence reads oddly then (copy review, fu 653). It runs after the Swap-lip refusal and BEFORE the tails-taller
  one: otherwise an All-round drawer with a taller side is told "make it Through first, then Swap" and Through then refuses, a dead end
  (Task 4 ruling). *Cost if wrong:* a tails-taller J-lipped corner hears the height sentence rather than the Swap one.
- **UC-SD3 — the tag zone narrows only an entry with plain margins (§3.6).** §3.6: "the TAG zone narrows to the entry's span on J".
  `dovetailTagZone` narrows J to `dovetailSpan` ONLY for an entry with `plainMin` or `plainMax`, else returns `dovetailZone` unchanged:
  narrowing to `dovetailSpan` for every entry would also narrow an EVEN J-lipped entry (its span is the shared span less the J lips),
  re-tagging every existing lipped front and breaking §3.6's own "for every even entry the two are the same region" (Task 5 ruling;
  pinned by an identity test over every even drawer kind). *Cost if wrong:* none for even entries; uneven tags narrowed as specified.
- **UC-SD4 — linked users compare the margins in the GENERIC signature at 1e-9, not in the kind's (§3.3, §4.2).** §3.3 says both margins
  join the kind's `signature`; §4.2 that box joints' signature gains them. Margins are world subtractions, and compared exactly they
  false-refuse identical linked fronts at another world height (y = 1.03 against y = 20: 88 of 1999 heights). So `cornerPlan.ts`' `sigOf`
  appends each end's Shape-local margins (from `c.uneven` through `unevenMargins`, swapped under `flips.j`) to its TOLERANCED tail, beside
  the two sizes; neither kind's signature carries them, for every kind (Task 3 fix ruling; the Task 8 pre-dispatch ruling kept them out
  of the box kind's signature too). *Cost if wrong:* two linked fronts within 1e-9 that are meant to differ plan alike.
  **Corrected (final whole-branch review, 2026-11-01):** this item first said a stored margin is not snapped and an ulp-off one is
  cosmetic. It was NOT cosmetic: the margins are stored (`plainMin`/`plainMax`, a box joint's `base`), the cut list compares them exactly
  (inv 40), and identical drawers at other world heights split into separate rows (a metric chest of four identical drawers printed four
  `Front` rows for dovetails, three for box joints; one drawer at 400 heights stored 14 margin pairs). Fixed at the SOURCE, the uneven
  record in `planCorners` (both kinds, controller ruling): one-sided (one end equal to 1e-9), the non-zero margin is `HiJ − LoJ` from the
  two parts' STORED J sizes (less stored J lips), never world positions; two-sided, `below` is the world subtraction snapped to the
  nearest 1/64" (imperial) or 0.1 mm = `k / 254"` (metric, `doc.units`) when within 1e-9 of it, else raw, and `above` = `(HiJ − LoJ) −
  below`; each then `0` at 1e-9 or less; `shared` stays Lo's world span. The rule is documented at `Uneven` (`cornerPlan.ts`). In the
  same wave the dovetail kind's AUTO count reads the shared span's length as Lo's stored J size less its stored J lips (the world
  subtraction flipped `autoTailCount` at 5 1/4", 4 tails against 3, at some heights). The `sigOf` comparison at 1e-9 stays.
  *Cost if wrong (now):* a two-sided placement OFF the lattice can still store an ulp-different `below` at another height and split rows.
- **UC-SD5 — the odd-count oracle's predicate (§4.3).** §4.3 says pass 1 reads Hi as a longer set when "every notch and finger exactly `w`
  (no odd segment inside the joint), and each plain end exactly `w` but for at most one in `(0, 1.25w)`". That misses a real case: the
  odd segment at Hi's BOARD edge (that side flush) with the other margin exactly `w` also reads in pass 1 (one differing end). The proof's
  oracle is instead: the full sequence `[below?, planned segments…, above?]`, from the inputs, satisfies today's end-segment rule (every
  interior segment exactly `w`, at most one end segment differing, in `(0, 1.25w)`); then pass 1's reading applies (the same cuts,
  nothing misplaced), else pass 2's — "no odd segment inside the joint" read as INTERIOR (the Task 7 pre-dispatch ruling; 56 of the
  family's 128 cases read by pass 1, 72 by pass 2). *Cost if wrong:* none (the oracle is stricter-correct).
- **UC-SD6 — `w′` steps down the grid from the nearest grid width below the typed one (§4.2).** The spec's words; the plan's
  `w − n·g` (n = 1, 2, …) suggested an off-grid width for an off-grid typed one (0.7" gave 0.6375"; at 3 1/2" a typed 0.6" gave 9/16",
  itself an even count). `oddFingerWidth` starts at `ceil(w·perInch − 1e-6) − 1` grid steps (16 per inch imperial, 25.4 metric), each
  candidate exactly `k / perInch`, down to 1/4" (6 mm) inclusive (Task 8 ruling and fix round). *Cost if wrong:* a different suggested
  width for an off-grid typed width only.
- **UC-SD7 — the box-joint span line (§5.1).** As built: `… at the <dim> <end> end, over the <J> from <x> to <y> (plain wood beyond); this
  part has a <finger|notch> at the <J> <edge> edge of the span.`, and the odd finger `(one odd finger <odd> at the <J> <edge> edge of the
  span)`. The spec's §5.1 form (a comma before `over`, the `;` kept) over the plan's Global Constraints insertion, which printed `,;`
  (Task 9 ruling, fix round 1; the plan's copy constraint is noted as superseded). `… edge of the span` is the build's addition: the
  part's own J edge would name plain wood (Task 9 ruling). *Cost if wrong:* copy review (fu 653).
- **UC-SD8 — the dovetail line names the plain wood's sizes, not the span (§5.1).** §5.1 offered `, over the <J> from <x> to <y>; plain wood
  past it` "or the plain wood's sizes"; the build prints the sizes before the final period: `; <a> plain at its <J> min edge`, `; <b>
  plain at its <J> max edge`, or `; <a> plain at its <J> min edge and <b> at its <J> max edge` (Global Constraints), on every return path
  (tails, through pins, half-blind pins, lipped pins after `<edges>`). *Cost if wrong:* copy review (fu 653).
- **UC-SD9 — the success note's words and place (§5.3).** §5.3's draft `<Hi> runs <a> past <B> below and <b> above the joint` and `at its
  <axis> min/max side`; as built (`cornerText.ts` `cornerPlainLine`, both kinds): J world Y `<Hi> runs <a> past <Lo> below the joint; that
  wood is left plain.` / `… above the joint; …` / `<Hi> runs <a> past <Lo> below the joint and <b> above it; that wood is left plain.`;
  any other J `<Hi> runs <a> past <Lo> on one side of the joint; …` / `… on one side of the joint and <b> on the other; …` (the world-min
  margin first). The second name is Lo, never a selection-order `<B>`. Placement: after every jointed line, dovetails' `Tails on …`
  included, immediately before the length lines (Task 3 ruling); box joints' Swap-kept lines go before the plain lines (Task 8, the
  implementer's reading). *Cost if wrong:* note wording and order (copy review, fu 653).
- **UC-SD10 — "every existing test passes unedited" (§2's anti-goal) did not hold for tests of the lifted refusal and two negative
  fixtures.** Seven existing assertions asserted the heights refusal fu 485 lifts and were re-pointed (UC-R2, UC-R11), and two "recognise
  nothing" fixtures became sets under §4.3's Reclassification (UC-R9). No assertion about an even corner or a set that reads today
  changed. *Cost if wrong:* nine tests re-pointed by hand.

**Build rulings (the ledger's `Ruling:` lines and task-level rulings; R14 the edited-tests record)**
- **UC-R1 (Task 1) — the private `dovetail()` corner builder in `dovetailGeometry.test.ts` delegates to the new shared `throughCorner`
  (`dovetailFixtures.ts`)**: "existing tests pass unchanged" protects assertions, not helper bodies; no assertion changed. *Cost if
  wrong:* one test helper edited.
- **UC-R2 (Task 3) — four existing assertions of the heights refusal re-pointed** (a staggered case and `copy.staggered`; an Ends-only
  taller front now plans; the "lips on the edges" half restored exactly at Task 4). *Cost if wrong:* four tests re-pointed by hand.
- **UC-R3 (Task 3) — the plain lines go immediately before the length lines** (after `Tails on …`, which belongs to the jointed lines'
  group) (UC-SD9). *Cost if wrong:* note order.
- **UC-R4 (Task 3, fix round) — the margins in `sigOf`'s toleranced tail** (UC-SD4).
- **UC-R5 (Task 4) — the stored-J-lips refusal before the tails-taller one** (UC-SD2).
- **UC-R6 (Task 4) — the taller-front lip refusal (`dovetailLipsOnTaller`) sits after the lap and lip parse rules**, not before them as the
  brief's heading said: it reads the decided `lipEdges`; still before any mutation. *Cost if wrong:* a bad typed lap is named before the
  taller-front sentence.
- **UC-R7 (Task 5) — `dovetailTagZone` narrows only margin entries** (UC-SD3), **and the plain contact boxes stay with §3.7's reason
  corrected** (UC-SD1).
- **UC-R8 (pre-dispatch Task 7) — the oracle's predicate** (UC-SD5).
- **UC-R9 (Task 7) — two existing "mutations recognise nothing" fixtures re-pointed to §4.3's reading** (`two differing end segments …`:
  pass 2 peels the wood end and reads the five-set over `[0, 2.25]`; `an edge notch shifted off the edge …`: a nine-set over
  `[1e-6, 4.5]`). Each asserts the new set's `span` PRESENT with its exact value, so a planner that shifts an edge notch on an EVEN corner
  is still caught (an even corner's set has no span). *Cost if wrong:* a hand-made or drifted 1e-6 sliver reads as a box joint with plain
  wood (geometrically true).
- **UC-R10 (Task 7) — the brief's "an even-count pattern with plain wood past a notch reads as NO set" is unbuildable** (a finger merging
  into plain wood is one wood segment, so peeling always leaves an odd notch…notch run); pinned instead as the set the spec's rule gives
  — exactly why uneven corners need an odd `N`. *Cost if wrong:* none.
- **UC-R11 (Task 8) — three existing box-joint heights tests re-pointed** (`different heights along the joint`, the Task 3 pin, a LEANING
  candidate's unleaned half: each now an uneven corner refused for its even count, `try 7/16" fingers`, or `cornerStaggered`). *Cost if
  wrong:* three tests re-pointed by hand.
- **UC-R12 (pre-dispatch Task 8) — the box kind's exact signature does NOT append the base** (UC-SD4): the generic comparison covers it,
  mutated (dropping the margins from `sigOf` fails the linked-Fronts disagreement test). *Cost if wrong:* none (the margins are still
  compared).
- **UC-R13 (Task 8) — `w′` follows the spec over the plan** (UC-SD6); and `FingerCornerPlan` gains `hi` and `baseAtMax` beyond the brief
  (`base` alone cannot place Hi's notches on a Shape's own board mirrored along J; `hi` names the Swap-kept note). *Cost if wrong:* a
  different suggestion for an off-grid width; two extra plan fields.
- **UC-R14 (Task 9) — the span line is the spec §5.1 form, and a span set's start and odd-finger edges read `… edge of the span`**
  (UC-SD7). *Cost if wrong:* copy review.
- **UC-R15 (every task) — existing tests edited, beyond UC-R1, R2, R9 and R11:** `dovetails.test.ts`' exact `DOVETAIL_FIELDS` list gains
  `plainMax`, `plainMin` (Task 1, the lipped round's precedent); the version-number assertions in 14 files (Task 2: current 34 → 35, the
  "newer file" fixtures 35 → 36, `document.v26.test.ts`' expected `"version":34` string → 35). Every other existing test passes unedited
  (Task 6's accidental fixture edit was restored in its fix round). *Cost if wrong:* none.
- **UC-R16 (Task 8, carried to Task 11) — the brief's drawer (front 1/2" above 5 1/4" sides, 3/4" fingers, `N = 7`) reads by pass 1**: its
  plain end is finger-shaped, so the Front prints as an 8-finger set over its whole J with no span words (§4.3's accepted case, §9 item
  2); the span line is seen on a front 1" taller. The browser check shows both. *Cost if wrong:* none (the same cuts, nothing misplaced).
- **UC-R17 — the round ran on branch `uneven` in the main checkout, not a worktree**, each implementer checking `git status` before
  committing (an idle `claude` process had its cwd there; the lipped round's LF-R4). *Cost if wrong:* a stray file in a commit, caught
  by the status check.

## Amended 2026-11-29 — every printing reader follows the panel (the Plans round, fu 869) — APPROVED by the user 2026-11-29 ("Approve all three, 1a and 2a")

**The ruling.** The user, 2026-11-13, on `Uneven Plans check` drawer D (the brief's drawer: front 1/2" above 5-1/4" sides, 3/4"
fingers): "make D follow the panel". Scope ruled the same day: ALL readers that print words or tags — the Plans key, the drawing's tag
zone, the cut list's setup line and the part diagrams — read the panel's set over the shared span with the plain wood named;
presence-only callers unchanged. **Superseded by reference** (the approved text above stays as written): §4.3's paragraph "Where planned
and read can still differ, and why that is accepted" as it applies to printing readers; §9 item 2; UC-R16. §4.4's table changes as PR-3
says. Nothing else in this spec changes.

- **PR-1 A part has two readings of its own cuts; neither takes a number from the partner.** `fingerSetAt` is unchanged (pass 1, then
  pass 2 only when pass 1 reads nothing), so every presence-only caller sees exactly what it sees today. A sibling, `peeledSetAt(board,
  dim, end)` (`boxJoints.ts`), returns pass 2's reading even where pass 1 reads: peel every wood end segment, a set only with a notch
  at both ends of what is left (odd `N`), its part-local `span` recorded; null when nothing is peeled or the rest is no set. Every
  number comes from the part's own notches, so inv 61's "reads SHAPE" stays literally true, nothing is stored, there is no world→part
  span arithmetic (inv 44), and identical drawers at different heights read identical numbers (UC-SD4's lesson).
  *Measured 2026-11-29 on the dev profile's `Uneven Plans check` (read-only):* D Front pass 1 `8 × 3/4"` (odd 1/2"), peeled `7 × 3/4"`
  over `[0, 5-1/4]` — the panel's set; D's sides pass 1 `7 × 3/4"`, peeled `5 × 3/4"` over `[3/4, 4-1/2]` (a misreading the partner
  must reject); B (front 1" taller) already reads by pass 2 and is unchanged.
- **PR-2 The ONE box-joint corner pairing, `fingerCorners(flat)` (`boxJoints.ts`; joins the ONE-homes table at build).** Over a
  `FlatDocument`'s world parts, two part ends pair at one corner when BOTH hold:
  (a) **the planner's corner test** — `cornerPlan.ts`' `candidate`/`reach`, factored out and shared, never re-derived: perpendicular
  thickness axes, each end inside the other's thickness slab to `TOUCH`, the J spans overlapping; **each end FLUSH with the other
  part's OUTSIDE face to `TOUCH`** (`CornerEnd.far`; added at build by the user's ruling 2026-11-29, fu 891: without it, two
  drawers set flush side by side or back to back put a part's end on the NEIGHBOUR's near face, a second partner, so both corners
  at that end paired nothing; `planCorners` keeps the slab-only test, a narrowing of the pairing only); and
  (b) **a choice of readings CONFIRMS** — each part's set at the end (a) names, as its pass-1 reading or its peeled reading: the same
  count, width and odd finger (1e-9); each set's depth equal to the OTHER part's thickness (1e-9); the two sets' world J spans the same
  (1e-9); and opposite phase, segment for segment (a finger on one where the other has a notch), each part's segments read from its
  own J terms through `endFacing`, never by subtracting world positions.
  **The choice:** pass 1 on both when that confirms (every even corner, and every corner that pairs today: unchanged); else the ONE
  choice with exactly one part peeled that confirms; more than one such choice, or an end confirming with more than one partner, pairs
  NOTHING there (today's readings). Proximity alone never pairs: two touching parts with hand-cut notches that do not complement stay
  unpaired. Output, per world part index and `(dim, end)`: the PRINTED set (one of that part's own two readings) and a corner key (the
  two world indices, lower first, with both ends), the key fu 638 merges by (joint callouts spec, Amended 2026-11-29).
- **PR-3 Who prints it (§4.4, the rows that change).** Each takes an optional lookup, as `partFeatures` takes `relationOf` and
  `slotJointOf` today; with no lookup, or an unpaired end, today's reading exactly.
  | Reader | Prints |
  |---|---|
  | Plans key (`featureKeys.ts` `jointFeatures`) | the printed set's `Box joint, <N> fingers <w> wide` words, so D's three parts print ONE string (one letter) |
  | Drawing tag zone (`drawing.ts` `jointZones`) | `fingerSetZone(b, printed)`: Hi's zone narrows to the peeled span, so the plain wood is never tagged |
  | Cut list setup line (`cutlist.ts` `setupLines`) and part diagram notes (`diagram.ts`) | `fingerSetLine(printed)`: the existing span form, `… over the width from 0" to 5-1/4" (plain wood beyond)` (§5.1, UC-R14); no new copy |
  Presence-only callers keep `fingerSets` unchanged: `cornerJointed`, `fingerClaim`, `recipes.ts`, Refine, Repair, `camJoint.ts`,
  dovetails' `featureOf`, `stretchPart`, `jointOverlap.ts`, the store's refusals.
- **PR-4 Copies and cut-list rows — DECISION 1: (a), the user 2026-11-29.** A STORED part prints the paired reading only when every world copy pairs to
  the same reading, compared part-locally (`slotJointKeys.ts`' `storedGroup` rule); else today's reading. Cut-list rows group boards by
  identical stored cuts (inv 40), so a paired front and a twin with the same cuts but no partner can share a row and want different lines.
  **(a) Recommended:** such a mixed row prints today's line (true of every board in it: §4.3, pass 1 reads the same cuts) and the row key
  stays the cuts, so inv 40 and every row split are untouched. **(b)** The printed reading joins the row key and splits the row: two rows
  for boards machined identically.
- **PR-5 Inv 61, restated — the wording for approval** (no new PROHIBITION).
  *Full text (`docs/invariants.md`, "The inverse property, restated"):* the clause "only Hi's printed count and the plain-wood words
  differ" becomes: "and no PRINTING reader shows that reading on a paired corner: the Plans key, the drawing's tag zone, the cut list's
  setup line and the part diagrams print `fingerCorners`' set, the partner choosing between the part's own pass-1 and peeled readings
  (fu 869); every presence-only reader keeps `fingerSets`."
  *Condensed (CLAUDE.md inv 61), appended:* "**Printing readers read the CORNER: `fingerCorners` is the ONE pairing; the partner picks
  between a part's own two readings and never supplies a number. Presence-only readers keep `fingerSets`.**"
- **PR-6 Tests owed** (beyond the usual):
  - D's three parts print `Box joint, 7 fingers 3/4" wide` on the Plans key (one line) and in the cut list. The front's line carries
    `(plain wood beyond)`, and its tag zone ends at 5-1/4".
  - B is byte for byte as before. Every even-corner fixture (Plans, cut list, diagrams, drawings) is byte for byte as before.
  - Identical drawers at two heights print identical lines and still group.
  - A lone hand-notched part prints today's reading. PR-4's copy rule is tested both ways.
  - §4.3's 128-case family: every finger-shaped case, paired, now prints the planned layout and span.
  - **Mutations, each red:**
    - always peel (drop the pass-1-first choice): D's sides print 5 fingers;
    - drop the partner check: a lone even-`N` part with a finger at its edge misprints;
    - drop the depth or phase test: a hand-notched non-complementary pair pairs;
    - drop PR-4's copy rule: the mixed-copy fixture prints a reading one copy does not have.
- **PR-7 Cost if wrong.** Printing only: nothing stored, no schema change, rollback free. The worst case is a corner that prints today's
  reading.
