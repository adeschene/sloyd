# Joinery tolerates round tenons (fu 460) — design

Date: 2026-12-20. Status: DEPLOYED 2026-12-20 (merge `d6ade44d`, `index-iZCrgLWA.js`). BUILT 2026-12-20 (branch `round-tenon-joinery-460`); browser check 4/4 (`docs/browser-verification-round-tenon-joinery.md`).
Follows fu 905 round 1's and fu 970's pattern (`2026-12-08-sloyd-joinery-tolerates-slots-design.md`), as fu 460's own note asks.

## Intent

Today Add joinery, Repair and a joined Refine refuse the WHOLE document when any part has a round tenon (`tenonRefusal`,
the second step of inv 41's `joineryRefusal`; round-tenons spec §9: "v1 … a later chunk can rule kinds out per site
instead"). That blocks the projects round tenons were built for: a plumb-legged table or bench with stretchers (Add
stretcher writes round tenons on the rung and bores the legs), or a part with a hand-typed tenon, whose aprons, shelves and
top still want ordinary joinery. Leaning legs are unaffected: `leaningRefusal` still speaks first (this round serves plumb
pieces).

The user delegated every decision ("use your best judgement"): each is recorded below as Claude's call, with its reason.

## Goals

1. The three entries (Add joinery, Repair, the joined Refine) no longer refuse for a round tenon.
2. A tenoned part is never grown, trimmed or moved by joinery (its tenon is a stored end feature; a grow moves it off the
   end, measured).
3. No pocket is cut into a tenon's zone (it would fault the tenon, `meets-feature: cut`, measured).
4. The read-back gate and the joined Refine's kept-part guard see a changed tenon.
5. Every seated tenon (`tenonJoints`) stays seated through any joint applied.
6. A project with no round tenon behaves byte for byte as before on every path.

## Non-goals

- Leaning parts (`leaningRefusal`) and compound end cuts (`compoundRefusal`): unchanged, by decision (fu 970).
- A tenon rebase in `resizeAt` (growing a tenoned part and carrying its tenon): D2 forbids the growth instead.
- Joining a rung to its leg by recipe: a seated round tenon makes no site (the rung's box stops at the shoulder; measured
  and pinned), so there is nothing to send.

## Anti-goals

- Any change to a tenon-free project's sites, ruled-out lines, prompts or results.
- A tenon silently moved, resized or faulted by a joint.

## What was measured (2026-12-20, a throwaway probe, the refusal bypassed)

Each site's every allowed kind applied ALONE at its largest size (`applyJoints`; loose tenons through `looseTenonPlan`),
judged by `tenonFaults`, a new cut meeting `tenonZone`, the part's size/position, and the seated set (`tenonJoints`):

- **Peg rail** (an on-edge rail, an unseated 2" tenon at its max end; Q butting its face inside the tenon's zone, R
  clear of it): Q's mortise and tenon, dado and stopped dado each cut a pocket into the zone and FAULT the tenon
  (`meets-feature: cut`). R's are clean. → D3.
- **Entering** (a flat shelf with a tenon at one end butting a case side with its other end; a second with the tenon at
  the butting end): mortise and tenon and dado GROW the tenoned part (moving its tenon; at the tenon's end, faulting it). → D2.
- **Loose tenon**: `looseTenonPlan` already skips Q's contact ("already joined": the tenon reads as a joint on that face)
  and joins R's; with the tenon removed, both join (control). Measured further (final review): `runJoinery` answering
  loose-tenon everywhere joins S at its plain end and never sends S2 (whose butting end IS its tenon) nor Q, inside the zone
  or straddling the shoulder; no tenon faults. Safe by the planner's own rule; pinned, not changed.
- **Stretchered posts** (two plumb posts, Add stretcher's rung and bores, a rail between the posts' tops, a slat onto the
  rung; and the same on a plinth so the posts themselves enter): every kind at every site leaves both seats seated
  (`tenonJoints` identical), including the posts GROWN into the plinth (their bores re-anchor with the resize). The rung
  makes no site with either post. → D4 needs no code.
- **Moving kinds on a socket holder** (final review): a batten lapped across a post's OUTER face (the half-lap would move the post
  AWAY from its rung) is refused by the existing move guard, `moving Post a would drive it into Stretcher`: the rung's box includes
  its tenons, so it reaches into each socket and any move of a socket holder meets it. Seats kept; pinned.
- **Read-back gate**: `sameJoined` does not compare `tenons` (read). No read-back path changes a tenon today (D2
  forbids the growth `readJoints` would undo), so D5 is DEFENSIVE, as fu 970 D5 was for rect tenons.

## Design

### D1. The refusal comes off (Claude's call: all three entries)

`tenonRefusal` leaves `joineryRefusal`'s chain, Repair's chain (`repair.ts`) and `plainForRefine` (`refine.ts`).
`tenonRefusal` and `TENON_TEXT` are deleted; the tests pinning them are REWRITTEN to the new behaviour. Chain order
otherwise unchanged: lean, compound, tapers/angles.

### D2. Left alone (recipes, the pre-call, the early gate)

`recipes.ts`' `jointed` gains `hasTenons(b)`: a grow of a tenoned entering part is skipped, a rabbet unit or half-lap that
would move or trim one refused, as for every other stored joint feature. `leftAloneReason` gains a sentence, placed before
the slot sentence (Claude's call: the round-1 frame, counted as fu 972):

`<part> has a round tenon, so joinery leaves its size and place alone` (`round tenons` for two).

`featureAllowed`'s `leftAlone(s)` gains `hasTenons`, and its early `trials` gate gains it, so a project whose only feature
is a round tenon reaches the rules.

### D3. Pockets kept off a tenon (featureZones)

`watchFeatures`' bore-like test gains a tenon rule after slots: a POCKET (or a trim's slab) into a part meets
`tenonZone(b, t)` (THE zone, `roundTenons.ts`; the end slab from the shoulder to the end over the full section,
CONSERVATIVE: a pocket beside the round tenon but inside the slab is still ruled out — it would cut the shoulder's wood,
and `tenonFaults` faults any cut there), read off the original part and moved by the running shift as mortises are. The
word is `round tenons` (plural form, as `mortises`), its line `<part>'s round tenons are in the way` (Claude's call).
A hit rules the whole kind out at the site, as every feature rule does.

### D4. The socket partner (Claude's call: no code)

Measured: no recipe unseats a seated tenon (a grown socket holder's bores re-anchor; a rung makes no site; a move of a socket
holder is refused by the move guard, the rung's box reaching into the socket). Pinned by tests that every kind at every site of
the stretchered-posts fixtures keeps `tenonJoints` identical and that the outer-batten half-lap is refused, so a future recipe
that moves a socket holder without its bores fails loudly.

### D5. Read-back sees the tenon

`sameJoined` gains `sameStoredFeatures(p.tenons, q.tenons)`. A round trip that was exact is unaffected.

### D6. The joined Refine's guard

A tenoned root part is kept by Refine (`keepsExactly`) but is not in `guardedKept` (`keptWhole` names only wedged and
pinned tenons). `run.ts`' `guardedKept` adds `hasTenons(b)` (Claude's call: there, not in `keptWhole`, which also
decides which ASSEMBLIES are kept and would change Refine's assembly behaviour), and `fingerClaim.ts`' `featuresKey` gains
`b.tenons`, so a re-join that changed a kept part's tenon or size comes back unjoined.

## Schema

None. Nothing new is stored; a project saved by this build opens unchanged in the previous one (rollback free).

## Invariants and docs

- Inv 41: the chain loses the round-tenon step; "left alone" gains round-tenoned parts; no pocket meets a tenon's zone.
- Inv 58: a line that joinery leaves a tenoned part's size and place alone and keeps pockets off its zone.
- Round-tenons spec §9: AMENDED (joinery/Repair/joined Refine now rule out per site, this spec).
- fu 460 closed; fu 970's note (`tenonRefusal` is 460's to lift) answered.

## Testing

- Rewritten: `tapers.test.ts`' round-tenon block and `refine.test.ts`' joined-refusal test, to the new behaviour.
- D2: the entering fixture: mortise and tenon and dado ruled out `leftAlone` before any trial; `applyJoints` skips a grow
  with the sentence; mutated (drop `hasTenons` from each of the three places).
- D3: the peg rail: site Q loses mortise and tenon, dado and stopped dado with the `round tenons` word; R keeps all; the
  independent oracle (`tenonFaults` after each kept kind) clean. Mutated.
- D4: the stretchered-posts fixtures keep every seat (above); the rung makes no site.
- D5: a joined document with a tenon shifted fails `gateUnjoin` (passed before the change).
- D6: `changedKept` names a guarded part whose tenon changed; `guardedKept` includes a tenoned root part.
- End to end: `runJoinery` on the stretchered table with a fake client joins the rail; Repair and a joined Refine run.
- Byte for byte: every existing suite green unchanged but the rewritten tests.
- Browser (dev server, ≤10 paid runs): plumb posts + stretcher + rail → Add joinery joins the rail, the stretcher stays seated.
