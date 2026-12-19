# Sloyd — an assembly's turn or mirror carries its legs' joints (fu 1120 (c) residue) — design

2026-12-19. Status: DEPLOYED 2026-12-19 (merge `440991e1`, `index-DXPihx_A.js`; see "Amended at build"). APPROVED by the user with Q1 ruled (a) ("Approved, leave the button unchanged; write the plan and build it");
plan `docs/superpowers/plans/2026-12-19-sloyd-assembly-legs-plan.md`. Was: DRAFT ("Yes, write the short design").

**This amends two shipped rules:** fu 1120 (b)'s `seatsOnly` (an assembly's turn or mirror follows SEATS only) and fu 1120 (c) D5 (an
assembly's turn or mirror of a leg stays unfollowed). After this, such an op also carries its LEGS' joints, by a path with no
re-level (D1).

## The measurement (2026-12-19; fu 1120's last Status has it in full)

The four-legged stool through the store, bored with fitted tenons, staked pins on both diagonal closures (`distinctPins`), linked and
with Front right unlinked; legs grouped four ways (Front right alone, the diagonal pair, the front pair, all four with the seat left
out), each group turned 90°, 180°, 270° and mirrored, then Bore leg sockets pressed. Three routes: as shipped; `seatsOnly` dropped;
and (after the advisor's review) the moved legs put in fu 1120 (c)'s `moved` set (no level, BEFORE pairing).

| Case | Shipped | `seatsOnly` dropped | `moved` route |
|---|---|---|---|
| A leg alone, any turn or mirror | top leaves the seat; the button names it | same | same |
| All four legs, 90° / 270° | every leg stale; ONE press: all `pinned` | all `misaligned` | all `misaligned` |
| All four, 180° (diagonal pairs share a pin) | `pinned` | all `misaligned` | all `misaligned` |
| Front pair or all four, MIRROR | swapped joints `misaligned`; the press changes NOTHING | `pinned` but legs dragged back, splaying inward | all `pinned`, every pin where it was, legs where the mirror put them |

- A lone leg turned or mirrored in its own group spins about its own box: its splay turns, its top lands off the seat (180°: x 9",
  the seat ends at 7"). Nothing to re-bore into. The leg's own Turn and mirror (fu 1120 (c)) are the tools that keep its joint.
- Dropping `seatsOnly` is wrong: a reflected leg's world lean reads as a lean edit and is re-levelled at its OLD top (Front right's
  foot from x 4.02–9.46 to −0.10–5.34): `pinned` over bad geometry. `seatsOnly` stays for the lean path.
- The `moved` route re-bores each row at its leg (each row and its pin travel with the leg, as every other follow does). A mirror
  then comes out right. A TURN is left `misaligned` because the re-pin (`followSocketPins` → `pinOnLeg`) keeps the row's STORED side,
  and a quarter-turned leg's pin no longer runs along it. fu 1120 (a)'s rule (`staleSpec`: the side along the tenon pin's world line)
  is the one that comes out right: it is what the shipped press does after the 90° turn (all `pinned`).
- Not measured: 180° with a DIFFERENT pin on each diagonal (by reading it reads `misaligned` shipped: each leg lands in its
  diagonal's row; every layout tried for a third pin was refused as crowded). A test row (T4) builds it by replacing a pin.

## Intent

When an assembly holding legs (an undercarriage, the front pair) is turned or mirrored and its legs still stand under the seat, each
leg keeps its joint and its pin in the same edit. A leg sent off the seat stays as today: the op is written, nothing else, and the
stale and dead-socket notes say what is left.

## Design

**D1. The gate.** `turnAssembly` and `mirrorAssembly` keep `seatsOnly` for the lean path (`edited`: never re-levelled; the op is
rigid and keeps every foot on the floor). A LEG among the op's world parts (`worldIdsUnder`) whose BEFORE pairing broke (some seat row
that was its socket no longer `holds` it) joins the `moved` set, whatever its world lean did. Seats: fu 1120 (b) unchanged. The whole
stool turned rigidly breaks no pairing, so nothing follows (fu 1120 (b) T2 holds).

**D2. Rows by the BEFORE pairing.** As every follow: `socketDoc` with the before map, each moved leg's row re-bored where the leg now
stands, a fitted tenon re-fitted. A group that would refuse is skipped whole and the op is written alone (a lone leg off the seat:
measured, nothing else written). A linked SEAT's rows are shared by its copies, so its group is judged over every copy, as fu 1120 (b)'s
final review left it: a refusal leaves the pins alone.

**D3. Which half holds the pin: the LEG.** For each re-bored joint that reads `misaligned` after D2 and read `pinned` or `drawbored` before,
the ROW's pin is re-planned from the leg: its place on the tenon's pin (`legAt`), its side along the tenon pin's WORLD line (the
row's own side when on it, else the nearest face on it: `staleSpec`'s rule, fu 1120 (a) D4), depth and peg wood the row's. The
tenon's keys are never written. Why the leg, though fu 1120 (c) D3 let the seat hold the pin on an unlinked leg's own Turn: there the
seat's hole stayed where the user put it; here D2 has moved the hole with the leg anyway, and a linked leg's tenon keys live on its
Shape, shared with a twin the op may not have moved (moving them breaks the twin: the measured fu 1120 (c) 270° defect). One home:
the side rule is lifted out of `staleSpec` and called by both, not copied.

**D4. Never move an untouched leg's pin.** `keepsPinned` (fu 1120 (c) D4) stays the guard: a re-pin that changes any joint reading
`pinned` or `drawbored` going in is dropped. It judges the document after the op and D2 (where the moved legs' joints read
`misaligned`, so they are free and the legs outside the group are not). By reading, not measured: it is not what blocks the turn
cases (`pinOnLeg` keeps the stored side, which the moved leg's pin no longer runs along); the plan's first test confirms it.

**D5. Still not followed.** A gizmo drag (it never turns or mirrors an assembly). A posture change (fu 1120 (b): out of scope). A leg
whose top the op takes off every seat (D2's refusal; the notes say it). A leg's non-socket joints (stretchers, aprons) as today.

## Amended at build (2026-12-19)

- **D1, narrowed:** a TENONED leg whose every joint reads as it did after the op (`legJointsKept`) is left alone. Found by T3: the
  half turn of a stool whose diagonal legs share a pin lands each leg in its diagonal's row already pinned; without this the follow
  re-bored every row across the seat for nothing (inv 4). A leg with no seated round tenon is never "kept" (final review finding 3:
  sockets bored without tenons are carried, T10).
- **D2, made whole or nothing (final review findings 1 and 2):** the plan bored the legs it could and left the rest out, and a carried
  leg whose re-pin was refused stayed seated and `misaligned`, which the button (Q1 (a)) cannot mend, where the plain op leaves it
  stale. Now, if any carried leg does not stand in its row afterwards, or any carried joint pinned before is not pinned again
  (`lineJointsHeld`), the follow runs again without legs (fu 1120 (b)'s seats-only follow): the op is written as before. T8, T12.
- **D3, the side rule:** not `staleSpec`'s order. The re-bored rows are re-pinned kept on the leg first (as every follow); only a
  joint that leaves NOT pinned has its row's side set, ALL such rows at once (one row at a time each new pin met its neighbours'
  stale ones: "meets"), to the NEAREST face on the tenon pin's world line (`lineSides`, `lineSpecs` nearest first; `staleSpec` is
  `lineSpecs`' first entry, unchanged), then re-pinned. On a half turn a staked pin's own side is still on the line but faces away
  (it enters from one face only), so own-side-first fails T4. A joint the first re-pin already pins keeps its face: a far-face pin
  keeps its world side through a mirror (final review finding 4, T11). Tried and dropped, no test could tell: setting the stop in
  `lineSides` (`repinOne` retries at the side's own stop); an own-side-first pass before the nearest one; restoring a refused row.

## Q1 (for the user): a document already saved swapped

A mirror done before this ships leaves the swapped joints `misaligned`, and Bore leg sockets changes nothing (measured). The button
has no BEFORE pairing; reading content alone ("seated, misaligned") also catches joints fu 1120 (c) D4 deliberately leaves
`misaligned`, and a user's own misaligned pin. Options: (a) the button unchanged; record-only (the user re-pins those joints in the
pin panel, or undoes the mirror); (b) a signature: on one seat, the misaligned joints' row pins are exactly a permutation of the
pins their legs' tenons carry, and only then the button takes each pin from its leg. Claude's lean: (a). The state is reachable only
by an assembly mirror of legs between two releases, on one user's projects; (b) is a second decider for a transient state, and a
permutation test can still match a deliberate layout on a symmetric stool.

## Not changing

No schema change, no new words. Inv 4 (an op that changes nothing writes nothing; a follow that changes nothing adds nothing),
inv 44, inv 46, inv 57 (`position` the pre-lean min corner; a lean is never re-expressed by an assembly op), inv 58's prohibition.
Bore leg sockets unchanged (Q1 (a)).

## Tests (TDD; mutate each)

1. Mirror, front pair and all four, linked and unlinked: every leg seated, every joint `pinned`, every leg's pin place and world side
   as before the op, the legs where the plain mirror puts them (boxes equal the plain op's), one undo entry.
2. Turn of all four, 90° and 270°, linked and unlinked: seated and `pinned` with no button; each pin's world side on its tenon pin's
   line; one undo entry; equal to the shipped op followed by the press (pin places and sides).
3. 180° of all four with shared diagonal pins: the follow writes no pin change (each row's pin fields equal the plain op's).
4. 180° with a DIFFERENT pin on each diagonal (built by replacing Back left's pin): `pinned` (shipped: `misaligned`, stated in the test).
5. A lone leg, every turn and the mirror: only the op is written (the seat's rows and every tenon equal the plain op's).
6. The whole stool turned and mirrored: equals the plain op (fu 1120 (b) T2 kept).
7. D4: the linked front pair mirrored: Back left's and Back right's tenons, rows and `pinView` unchanged.
8. A grouped seat alone, turned: fu 1120 (b)'s seat follow unchanged (its tests green).
9. fu 1120 (c)'s T4 assembly test (a lone leg turned stays stale) restated, not weakened: the leg's top is off the seat.
10. Browser (dev, the user's Chrome, a duplicate of the four-legged stool): the legs grouped, the group mirrored, then turned 90°;
    the pins read pinned in the Holes panel, the pegs where the legs are.

## Non-goals

The button's own pairing (Q1). A leg's own Turn on a linked leg (refused, fu 1120 (c)). A linked leg's height move (residue). A
non-leaning leg's turn (Bore leg sockets bores leaning legs only).
