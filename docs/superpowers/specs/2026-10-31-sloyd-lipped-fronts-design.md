# Lipped and overlay drawer fronts (fu 516) — design

Status: APPROVED by the user 2026-10-31 ("Approved as proposed, write the plan"), all five items in §9 as proposed. Builder check taken 2026-10-31: one question (Swap on a lipped corner) settled as my call (§4); one claim the code contradicted (PartDiagram reads no zone) corrected in §3.4; five gaps settled in §3.1, §3.4, §3.5 and §4. The user chose this follow-up ("Lipped/overlay fronts (516)") and then said "Skip the
questions, write the spec" (2026-10-31). **Every decision here is my call** unless it is quoted from an earlier round's ruling;
the ones that matter most are collected in §9. Builds on through dovetails (`2026-10-27-sloyd-dovetails-design.md`, schema
26) and half-blind dovetails (`2026-10-27-sloyd-half-blind-dovetails-design.md`, schema 27), inv 62, and both specs'
*Amended (build)* blocks: everything they settled holds unless this one says otherwise.

## 1. What and why

fu 516 names two drawer fronts that the half-blind round could not express, because in that round the front always ends flush on the sides'
outside faces:

- A **lipped (rabbeted) front** sticks out past the drawer box on its ends and top. A rabbet on its inside face takes the
  opening's edge, and the lip covers the gap around the drawer. The sides are half-blind dovetailed into the front behind the lip.
- An **overlay front** is a separate false front fastened over an ordinary drawer box.

**The geometry, checked against shop practice** (fu 516's mechanism text is a hypothesis, so it was checked before any
number was written down):
- The rabbet on a lipped front runs along both ends and the top, on the inside face. A 3/4" front takes a rabbet 1/2" deep
  and 1/4" wide.
- The tails are as long as the rabbet is deep: "transfer the depth of the rabbet to the drawer side", and the tails'
  "length should be equal to the rabbet depth" ([Woodcraft](https://www.woodcraft.com/blog_entries/rabbeted-half-blind-dovetail-drawers),
  [Fine Woodworking](https://www.finewoodworking.com/forum/half-blind-dovetails-on-a-lipped-drawer),
  [Fine Woodworking, two options](https://finewoodworking.com/2017/07/26/2-options-for-lipped-drawers)).
- So the side's outside face lies in the plane of the rabbet's cheek (its wall across the length). The tails end on the
  rabbet's floor. The sockets run from that floor to the inside face, starting at the cheek and going back the side's
  thickness. The wood in front of the sockets is exactly the lip's thickness.

In Sloyd's terms, then, **a lipped corner is a half-blind corner whose LAP is the lip's thickness**, which gives a rabbet
depth of `tP − lap`. Two more things make it lipped:
- the front's end runs on past the side's outside face by the lip `L`, with that end rabbeted;
- (chunk 2) the front also stands `L` above the sides, rabbeted along its top, and optionally below them.

**Overlay needs nothing new.** It was checked on `c96a1985` with a throwaway test (deleted). A half-blind drawer with a
separate 14 × 7 × ¾ false front (over a 13"-wide box, ½" past each side), broad face to broad face on its front, checks clean both standing on the floor and raised
1/4". The false front is held by inv 39 (c) (lapped, a broad face), and the cut list lists it as a part. §7 pins this with a
committed test, and fu 516's overlay half closes on that.

## 2. Goals, non-goals, anti-goals

**Goals**
- (L1) **Dovetail the corners, lipped.** The Joint select gains `Lipped` (§4). One action (one undo entry) does everything
  Half-blind does. On top of that, the PIN part's jointed end runs out exactly `L` past the tail part's outside face, and
  that end carries a rabbet `L` wide (along the run) and `tP − lap` deep (from the inside face), the whole height.
- (L2, chunk 2) **Lips on the top, and optionally the bottom.** A `Lip edges` choice: `Ends and top` (default), `All round`,
  `Ends only`. Each chosen edge moves the pin part's face along J to exactly `L` past the tail part's, with a rabbet the same
  size along that edge, the whole length.
- (L3) **The bench numbers.** The cut-list line names the joint `Lipped half-blind dovetails` and gives the lap, the lip and
  the rabbet depth. The Plans callout names it too.
- (L4) **Change it by running it again** (G3/H3). `As they are` keeps a lipped corner lipped with its lip, lap and edges.
  `Half-blind` or `Through` converts it back: the end and the J faces return exactly to the tail part's faces, and the
  rabbets go with the dovetail.
- (L5) **Every reader is correct or refuses** (inv 62).
- (L6) **Overlay closed as already expressible**, pinned by a test (§7).

**Non-goals (follow-ups, §11)**
- **A flush front taller than its sides** (fu 485). The heights refusal is relaxed ONLY for the stored J lips of a lipped pin part
  (§3.5). A front the user models taller still refuses, and box joints are untouched. fu 485 stays open. It gets cheaper:
  the layout span (§3.5) is in place for it.
- A rabbet depth different from `tP − lap` (tails shorter than the rabbet is deep). One number, the lap, describes both.
- Different lips on the ends and the top, or on the two ends.
- Clearance between the rabbet and an opening. Sloyd models the parts, and the cabinet's opening is the user's own.
- The sides taking the lip (a lipped TAIL part). A lip goes only on the pin part, and a Swap that would put a STORED lip on
  the tails side refuses (§4).
- An "Add false front" action for overlay drawers, and screws as hardware.
- Lipped fronts on box joints or through dovetails. A lipped corner is always half-blind.

**Anti-goals**
- **No overlap, no gap, in the corner.** The partition of half-blind's anti-goal holds over the joint region. The rabbet
  region holds wood from neither part, and the lip's wood belongs to P alone. Mutated tests (§10).
- **Every through and half-blind document is byte for byte as before.** No `lip` key and no `lipEdges` key, never
  `undefined`. Cut-list rows, row keys, bodies, meshes, edges, snap points, bench and Plans figures all unchanged
  (`dovetailValues` omits an absent field, as it does `lap`, half-blind HB builder check). Box joints untouched.
- **Never silently wrong on an older build.** Hence schema 34 (§8).

## 3. The geometry

Names as in the half-blind spec §3: **T** the tail part, **P** the pin part; `tT`, `tP` their thicknesses; **J** the joint
line; `lap` the wood kept in front of the sockets, measured from P's outside face. New: **`L`**, the lip, meaning how far P's
end runs past T's outside face. That is also the end rabbet's width. **The rabbet depth is `tP − lap`**, derived and never
stored. **The shoulder plane** is the plane of T's outside face on P's run axis, `L` in from P's end.

### 3.1 Run-out (chunk 1)

- **T** runs out exactly as for half-blind: to the lap plane, `lap` inside P's outside face (the inset hook, unchanged). Its
  end face lands on the rabbet's floor plane.
- **P** runs out to **T's outside face plus `L`, outward**: `far = e.far + e.side·L`, with the size computed from that
  `far` and its moving MIN face landing exactly there (inv 25). Its op's `depth` stays `tT` (the socket depth). **The corner
  region** P's end is judged on (`cutInTheWay`, the hole test) is the last `tT + L` of the run: the joint and the rabbet both.

The shared planner gains this as one optional `JointKind` capability, alongside `inset`. Box joints do not implement it. The
dovetail kind reads it from the ONE corner-style answer (`dovetailCornerStyle`, which gains `lip`), so the inset and the
outset can never disagree. The hook's name and shape are the builder's (§12). What it does is fixed: P's `far`, its size, and
its region length `tT + L`. **Builder check:** `op.depth` alone feeds the stored `depth` (`addAt`), `cornerRegion`,
`cutInTheWay`'s `cutRunsThrough` and the linked signature, so the outset is a SECOND length on `EndOp` (the lip), read by
the region code. It is neither a negative `inset` nor a kind-only hook.

**Re-plan.** A lipped P's end lies `L` outside T's thickness slab, so `reach` would not find the corner. **The candidate
test subtracts P's STORED lip at that end** (read from the stored pins entry facing that way), and nothing else. The heights
test does the same on J in chunk 2 (§3.5). Both read only STORED entries, before any decision about the new corner, so a lip
typed in this action never changes which corners are found. Converting to Half-blind or Through moves P's end back to `e.far`
exactly. `removeAt` has already dropped the old entry, and the rabbets with it (they are built from the entry).

### 3.2 Socket, rabbet and layout (chunk 1)

- **Sockets.** As half-blind (§3.4 of that spec), with the run span **shifted `L` in from the end**: from the baseline at
  `end ∓ (L + tT)` to the shoulder plane at `end ∓ L`, square stop at the baseline. The outline in (J, thickness) is
  unchanged: from the lap plane to the inside face.
- **End rabbet.** One square-span VIEW curve per lipped pins entry, through J over P's whole J extent (no stops). Its
  outline in (run, thickness) is the rectangle `[end ∓ L, end] × [inside face, lap plane]`. It goes through the same route as
  every dovetail curve (inv 48: `geometryBoard`, never shown as a curve to the user). The socket prism ends at the shoulder
  plane, which is where the rabbet begins.
- **Layout.** `dovetailLayout` is unchanged. Chunk 1's span along J is P's whole J extent, as now. **Faults:** `depth` is
  judged on `depth + L` for a lipped pins entry (it must stay short of the part's own size along `dim`). `narrow` uses
  `X = tP − lap`, as half-blind. The order is `count`, `slope`, `lap`, `lip` (chunk 2, §3.5), `depth`, `narrow`.
- **Auto lip:** 1/4" (imperial) or 6 mm (metric), the shop reference's rabbet width. A typed lip must be more than 0.
  Otherwise the Lip field's parse sentence applies, from the planner too (as HB-SD1). It is stored exactly (inv 25). **Auto lap on
  a lipped corner:** half-blind's rule unchanged (a third of `tP`), which gives the reference's 1/2"-deep rabbet on a
  3/4" front.

**The risk, tackled first:** the sockets abut the end rabbet at the shoulder plane, and in chunk 2 the end and top rabbets
OVERLAP at the corner. **Plan Task 1 is the proof:** a lipped pins part through `geometryBoard` and `boardBodies`, with:
- a watertight mesh (`curvesWatertight`'s harness);
- edges (a line only where a socket or rabbet is drawn, no facet lines);
- section caps;
- the 1e-9 partition against its tails partner over the joint region, with the rabbet region empty of both parts.

Mutated: shifting the shoulder plane by 1e-6, and building the rabbet on the outside face, must each fail. **Fallback:** if
overlapping or abutting waste breaks watertightness, build the rabbets DISJOINT (an end rabbet, and a J rabbet stopped at
each end rabbet's cheek), all convex. If that also fails, STOP and bring it to the user before writing body code of its own.

### 3.3 What is stored (schema 34)

```ts
interface Dovetail {
  // … every schema-27 field unchanged …
  lip?: number;                       // lipped only, on BOTH entries, the same value, > 0; requires `lap`. Absent = not lipped.
  lipEdges?: 'min' | 'max' | 'both';  // chunk 2; PINS only, lipped only: the pin part's J faces (part-local) also lipped. Absent = ends only.
}
```

- **Both entries carry `lip`**, the half-blind rule that each part describes itself (§3.3 of that spec). P's geometry, faults and
  zone read it. T's cut-list line and the success note read it as a record. **`lipEdges` is P's only**, because it describes
  P's own faces.
- **`DOVETAIL_FIELDS` gains both** (inv 40). `dovetailValues` OMITS an absent one, so through and half-blind row keys are
  byte for byte as now (identity test).
- **Mirrors (inv 44, flag flips):** `lip` flips under nothing. `lipEdges` swaps `min` ↔ `max` along J (`both` stays). This
  is the first dovetail field to move under a J mirror, so `mirrorOne`'s "along J nothing" comment changes with it. Along
  `dim`, `end` already swaps. Along the thickness, `outside` already swaps, and the rabbet (on the inside face) follows it.
- **Linked parts:** both fields join the kind's `signature` (`lipEdges` Shape-local through `flips.j`).

### 3.4 Every reader

The list is built from today's code (every non-test file reading a dovetail's `lap`, `depth` or zone), not from the half-blind spec:

| Reader | Lipped rule |
|---|---|
| `dovetailViewCurves` | §3.2: sockets shifted `L`; the end rabbet; the J rabbets (chunk 2) |
| `dovetailCorners` (snap points, inv 16) | sockets' corners on the lap plane at the shoulder plane and the baseline, never on the outside face. The rabbets' drawn corners are snap points like any drawn feature's. Nothing goes in the rabbet's air. Placed dimensions anchor to them as LOCAL points (inv 65), unchanged |
| `dovetailZone` / `dovetailZones` | a lipped pins entry's zone is `depth + L` back from its end. Chunk 2 adds each lipped J face's strip, `L` wide, the whole length and thickness. A cut or hole meeting a J strip refuses with **no** run-through exemption (a groove along it would breach the lip). Readers of zones follow: the store's cut/hole refusals, joinery's pocket skip (`recipes.ts`), `stretchPart`'s `dovetailsAcross`, the drawing's callout tagging (joint callouts). (The draft listed `PartDiagram`; it reads no zone, builder check) |
| `dovetailFaults` | `depth` on `depth + L`; `lip` (chunk 2, §3.5) |
| `dovetailContacts` (inv 38) | as half-blind, with the run boxes shifted `L`. The lap-slab box runs from the baseline to the END face (the lip's wood is real wood, so nothing is over-claimed). Chunk 2: the baseline ("behind") box spans all of J today, so on a J-lipped part it must leave out each J rabbet's air (builder check). No new kind of support |
| `cutlist.ts` / `dovetailText.ts` | the line (§5.1); `DOVETAIL_FIELDS` grouping |
| `featureKeys.ts` (Plans callouts) | the head names the kind and gives the lip (§5.3) |
| `dovetailBench.ts` / `DovetailBench.tsx` | §5.2; `layoutKey` gains `lip` |
| `document.ts` load | §8 |
| `Dovetails.tsx`, store action | §4 |
| Refine, joinery, Repair, Generate | unchanged rules (`cornerJointed`); one lipped case pinned at each site |
| weight, drawings, section, X-ray, labels | through bodies and the cut list. One lipped case pinned where a byte-identity test already exists |

### 3.5 Lips on the top and bottom (chunk 2)

- **Planner.** After the run ends move (step 4), each chosen J edge of P moves exactly to T's face on J plus `L` outward. Each
  unchosen edge moves exactly to T's face. Features keep their world places (`resizeEnd` on J, with its rebase and its one
  refusal reading the cut-in-the-way sentence). The planner has never moved a face along J before. It happens only to P, on a
  lipped corner or on a corner converted FROM lipped (L4: the J faces return to T's). The Shape's own board replays it
  through `flips.j`, and the linked signature gains P's final J size (it compares only the run size today; builder check).
- **Heights test (step 3).** P's J span **less its stored J lips** (read from its stored lipped pins entries) must equal T's,
  to 1e-9. Otherwise the heights sentence applies, as now. A front with no stored J lip is judged exactly as now.
- **Layout span.** A part with J lips lays its dovetails out over the SHARED span, `[lipMin, P[J] − lipMax]`, which is the
  same as T's J extent. `dovetailLayout` takes that span's length, and every bound is offset by `lipMin` (exact: `+ 0` for
  every other part). **ONE function** gives a dovetail's J span, and every reader takes its bounds from it (inv 62's "every
  reader takes its bounds from the layout").
- **J rabbets.** One per lipped J face, built ONCE per part (from its first lipped pins entry in canonical order). Each is a
  square-span view curve through `dim` over the whole length, with outline `[J face ∓ L, J face] × [inside face, lap plane]`.
- **Fault `lip`** (a pins entry; kept and noted, builds nothing): the part's lipped pins entries disagree on `lip`, `lap` or
  `lipEdges`, or the shared span is ≤ 1e-9. The planner never produces it.
- **Mixing refused (my call).** A part with J lips may carry ONLY lipped pins dovetails. A J-lipped front whose other end
  is half-blind, through or tails refuses with a new sentence. Otherwise that other corner would need its own layout span
  rule, and that is fu 485's work. A front lipped at one end, with its other end plain, is allowed.
- **"Top" is world +Y.** `Ends and top` on a corner whose J is not the world Y axis refuses: `<P> must stand up for a lip on
  its top; choose All round or Ends only.` `All round` and `Ends only` need no direction. World top maps to P's part-local J
  face through the axis helpers (inv 44), never by a branch on `rotation`.

## 4. The UI

The multi-selection Dovetails section (copy review owed on every word):
- **Joint** select: `As they are`, `Through`, `Half-blind`, `Lipped`.
- **Lip** `[Auto]`, a length field. It is enabled with `Lipped` or `As they are`. Blank means Auto on a new lipped corner,
  and the stored lip on a re-plan. A typed lip applies to every lipped corner in the action. Its live refusal is plumbed like
  the Lap field's.
- **Lip edges** select (chunk 2): `Ends and top` (default), `All round`, `Ends only`. It is enabled with `Lipped` only. `As
  they are` keeps each corner's stored edges.
- **One part, two corners.** A lipped P whose corners would end up disagreeing refuses before any change: `<P>'s lipped
  corners must share one lip and lap; select both its corners.` This covers a typed lip on one corner while the other,
  unselected, keeps its own, and also disagreeing Lip edges (the `lip` fault's cases, which the planner never produces).
- **Swap on a lipped corner (builder check, my call).** When Swap would make a part with a STORED lip the tails part,
  the action refuses before any change: `<P> has the lip, and Swap would put it on the tails; choose Half-blind first.`
  (Converting first returns its ends and J faces to the box, L4. A swapped plain corner can then be lipped on its new pin
  part.) A NEW corner with Swap is lipped on whichever part takes the pins, with a blank Lip meaning Auto, as half-blind's
  blank Lap on Swap. This keeps chunk 2 from ever needing a J move on T.
- **Success note:** `Dovetailed 2 corners, lipped half-blind: 4 tails, 1:8, 1/4" lap, 1/4" lip on the ends and top.` (the
  edges words: `on the ends`, `on the ends and top`, `all round`). When corners differ it uses the per-corner form, as now.

## 5. What the readers see

### 5.1 Cut-list lines (drafts)

- Pins: `Lipped half-blind dovetails — 4 tails, 1:8, pins 1/4" at the narrow end, 1/2" deep, at the length max end; this part
  has the pins, their narrow ends behind a 1/4" lap on its thickness min face; a 1/4" lip past the joint, rabbeted 1/2" deep
  on its thickness max face at this end and along its width max edge.` (The edges' words are part-local, like the rest of the
  line.)
- Tails: half-blind's tails line with the kind word `Lipped half-blind dovetails`.

### 5.2 Bench drawings

My call: **no new figure, no change in form.** Figure A (the tail board) is half-blind's. Figure B (the pin board's end grain)
is drawn at the SHOULDER, which shows the same `H × tP` joint face as half-blind, with its lap line. The lip and rabbet are in
the cut-list line. `layoutKey` gains `lip`, so a lipped end never merges with a half-blind one into `both ends`. A sheet
without lipped dovetails is byte for byte as before.

### 5.3 Plans callouts

The dovetail head (`featureKeys.ts`) reads `Lipped half-blind dovetails, 4 tails, 1:8, 1/4" lap, 1/4" lip`. The callout's
edge tagging reads the zone (§3.4).

## 6. Linked parts, assemblies, copies

As half-blind (§6 of that spec), with `lip` and `lipEdges` in the signature and the J move replayed on the Shape's own board.
fu 507's refused case is unchanged, and so is HB-R9's mixed-drawer note (fu 519).

## 7. Overlay

There is no code. A committed test in `designCheck.dovetails.test.ts` fixes what was checked by hand on `c96a1985`: a
half-blind drawer plus a separate false front, broad face to broad face, wider and taller than the box, checks clean both on
the floor and raised. It also asserts that the false front has its own cut-list row. fu 516's overlay half closes on it.

## 8. Versioning (schema 34)

**The harm, argued for these fields.** A 33 build rebuilds each dovetail from its known keys, so it drops `lip` and
`lipEdges` silently. It would then load the front's sockets at the END face rather than the shoulder, cut through the lip,
with no rabbets. On a J-lipped front the layout would spread over the whole lipped height. That is visibly wrong, and
autosave would then lose the lip for good. Hence the bump: a 33 build refuses a 34 file. No upgrade step (absent means not
lipped).

**Load:** `lip` must be finite and > 0, on an entry that has `lap`; otherwise the ENTRY is dropped and the part kept.
`lipEdges` must be one of the three words, on a pins entry with `lip`; otherwise the entry is dropped. A well-formed but
faulted entry (§3.2, §3.5) is KEPT and noted. **Chunks:** chunk 1 adds `lip` and the bump, and chunk 2 adds `lipEdges`
inside the same unreleased schema 34. **One deploy, after chunk 2.** If the user rules chunk 2 out (§9), chunk 1 ships
alone and `lipEdges` never exists. `docs/versioning.md` gets the row. **Rollback:** back to `c96a1985` (schema 33) refuses
every project saved at 34; export first. fu 556's note ("schema 34 now") becomes 35.

## 9. The user's pile

1. **Top and bottom lips (chunk 2) are in scope**, on a relief of the heights refusal that is narrow on purpose: dovetails
   only, the stored J lips of a lipped pin part only. A flush front taller than its sides still refuses, box joints are
   untouched, and fu 485 stays open. Without chunk 2 a lipped front has lips on its ends only, which is rare in practice.
2. **Schema 34** and its rollback cost (§8).
3. **Overlay is closed as already expressible** (§1, §7). There is no false-front action.
4. **One number for the rabbet:** the tails are as long as the rabbet is deep, so rabbet depth = `tP − lap` (§3). Lip Auto
   is 1/4" and lap Auto stays a third, which gives the shop reference's 1/4" × 1/2" rabbet on a 3/4" front. The planner MOVES
   the front's ends and top to the typed lip, rather than reading a lip off where the user placed the front.
5. **`Ends and top` is the default** for Lip edges.

## 10. Tests the builder owes beyond the usual

- **Task 1, the proof (§3.2)**, mutated as stated, across `H`, `N`, `s`, `lap`, `L`, turned parts, swapped roles and (chunk
  2) each edge choice.
- **Run-out:** min-side and max-side pin ends land exactly `L` past T's outside face. Tails ends land on the rabbet floor.
  This holds across turns and on a mirrored Shape's own board. Mutated: an outset that changes only `size` must fail for the
  min side.
- **Re-plan:** `As they are` on a lipped drawer with a new slope keeps the lip, lap and edges, and its parts' sizes are
  unchanged to 1e-9. `Half-blind` converts it: the front shortens by exactly `2L` with two lipped ends, and its height
  returns to the sides'. A typed lip changes both ends together.
- **Candidate test:** a lipped front is found again only through its STORED lip. A front the user placed overhanging (with
  no stored lip) is still not a corner. A flush front taller than its sides still refuses with the heights sentence.
- **Faults:** `depth` on `depth + L`; each `lip` fault case; Auto's count on the shared span.
- **Identity:** every through and half-blind fixture (cut list, row keys, bodies, meshes, edges, snap points, bench, Plans,
  callouts) byte for byte unchanged; box joints untouched.
- **Snap points:** none in the rabbet's air or on the outside face behind the sockets.
- **Checks:** a lipped drawer (lipped front, through back) on the floor passes, with each edge choice. `All round` on a
  drawer standing on the floor puts the bottom lip below the floor, and the checks still pass (the floor test is
  `min[1] <= TOUCH`; builder check). Pin that outcome: checks pass, bottom lip below y = 0. It is accepted as is, and is why
  `Ends and top` is the default.
- **Refusals:** each new sentence, decided before any mutation. That includes the J-not-vertical top, the mixed J-lipped part,
  and disagreeing corners.
- **Migration:** 33→34 loads with no change; each malformed case drops the entry; a faulted one is kept.
- **Overlay** (§7).

## 11. Records and follow-ups

Inv 62 extended (full in `docs/invariants.md`, condensed in CLAUDE.md): `lip`, `lipEdges`, the outset, the shoulder plane,
the J span function, the J move. Also `docs/module-map.md`, `docs/versioning.md`, `docs/rounds.md` and the feature-gaps row.
**fu 516 closes**: lipped fronts built, overlay pinned. New follow-ups:
- a rabbet depth independent of the lap;
- different lips per edge;
- an "Add false front" action;
- the J span for a flush taller front, folded into fu 485's wording;
- lipped fronts on through dovetails.

## 12. Left to the builder

- The outset hook's name and signature, and how the stored-lip read reaches `reach` and the heights test (optional
  `JointKind` members; box joints untouched).
- The J span function's name and home (`dovetailModel.ts` beside `dovetailLayout`, unless something forces otherwise).
- Live-refusal plumbing for Lip and Lip edges, copying the Lap field's.
- Which existing byte-identity tests take a lipped twin, within §10's list.
