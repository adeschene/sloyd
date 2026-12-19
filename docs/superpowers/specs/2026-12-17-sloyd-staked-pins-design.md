# Sloyd — pins through staked joints (fu 1106)

2026-12-17. The user: "Set up the three looks, then start fu 1106". Asked what joint they picture: "A staked stool, pinning the
legs into the seat". Asked which way the pin is bored: "Straight in from the edge, level".

## 1. Intent

A staked stool: legs with round tenons, each leaning (splayed, often both ways), each seated in a TILTED socket bored through or
into a flat seat. The user wants to pin each leg into the seat: a peg driven in from the seat's EDGE, level, square to that edge,
crossing the leg's tenon inside the seat and stopping in the seat beyond it. Today every such pin is refused (`ROUND_PIN_SQUARE`):
the leg leans (`leans(a)`) and the socket row is tilted (`socketPinFaults` `tilted`).

Why the shape: a pin square to a nearly upright tenon runs nearly level, so it can only enter at the seat's edge, and a bore from
the edge that ran right through would exit the far edge of the seat (14" away), so it must STOP past the tenon. The user picked
"straight in from the edge, level" over "square to the leg": it is drilled the way a brace is held against the edge, and the
pin crosses the tenon a few degrees off square (by the rake, typically 10–15°, up to the lean bound).

## 2. Goals, non-goals, anti-goals

- **Goal:** a round pin through a seated round joint whose tenon part LEANS and/or whose socket row is TILTED, bored along one of
  the socket part's own dimensions (as today: `pinAcross`, `pinFrom`), optionally STOPPED at a depth from that face; the tenon's
  half bored along the same world line, which in the tenon part's frame is OBLIQUE (not along width or thickness).
- **Goal (falls out, Claude's call):** the same mechanism covers a level rung pinned into a splayed leg (the socket part leans,
  the tenon does not); nothing extra is built for it, nothing refuses it. The browser check covers only the stool.
- **Goal (falls out, Claude's call):** `Stopped` is offered on EVERY round socket pin, not only a staked one: one stored key.
  This closes fu 1107's stopped-pin part; its pairs and stagger stay open.
- **Non-goal:** a pin square to the tenon but oblique to the seat's faces (the user's rejected option B).
- **Non-goal (Claude's call, recorded as a follow-up):** a DRAW on an oblique joint. A staked tenon is usually reamed (already a
  plain pin only), and a drawbore across a rake is a different shop operation. Refused with its own words. A square joint keeps
  its draw unchanged.
- **Non-goal:** the covered-mouth note (rect stopped pin S5) for round pins; Generate/Refine (fu 1109); pairs, stagger (fu 1107).
- **Anti-goals:** a square (today's) round pin that reads, draws, or stores differently after this round; a stored derived number
  (inv 65's spirit: the tenon's oblique angles are the tenon half's OWN bore, like `pinAt`, written by the closure, never a cache
  of the socket's); the pin judged inside `tenonFaults`, `holeFaults` or `seatedIn` (inv 58's prohibition stands).

## 3. Approaches

- **A (picked by the user): straight in from the edge, level.** The socket's half is today's bore along a socket-part dimension,
  plus a stop. The tenon's half is new: a bore at an oblique direction in the tenon's frame, with its own bounds and its own
  saddle mouths. Smaller build; matches how it is drilled.
- **B: square to the tenon.** Clean seating, but on a corner-splayed leg the bore runs ~45° to the edge in plan and dips; both
  halves need slanted-bore geometry. Rejected by the user.

## 4. Design (calls K1–K10)

**K1. Scope gate.** `roundPinPlan` drops the `leans(a) || leans(b)` refusal and the requirement that the mapped direction be
square to a tenon dimension. `socketPinFaults` drops `tilted`. The socket's pin still runs along a socket-part dimension that is
not the row's `face` (`Bored from`, unchanged in kind). A direction that is too near the socket's own axis still refuses: the
angle between the pin and the socket axis must be at least 45° (Claude's call: past the lean bound's 45° resultant a pin glances
along the socket rather than crossing it), with `ROUND_PIN_SQUARE`'s successor words (owed to copy review; the shipped
"takes no pin" sentence is now false and must change).

**K2. Stored: `HoleRow.pinDepth?: number`** — the socket pin bore's depth from its `pinFrom` face along `pinAcross`, ABSENT =
right through (today). In the socket pin group: present only with the other pin keys; finite and positive; the loader drops the
ENTRY otherwise (the rect `Mortise.pinDepth` rule, stopped pin spec S1). Mirrors need nothing (measured from `pinFrom`'s face,
which flips with it, inv 44); every carrier of the socket pin keys carries it.

**K3. Stored: the tenon pin's direction, `RoundTenon.pinTurn?: number` and `pinTilt?: number`** (degrees), in the tenon part's
frame: start from `pinAcross` (width or thickness, as today), turn `pinTurn` about the tenon's axis toward the other section
dimension (|pinTurn| < 45°, else `pinAcross` would be the other dimension: the writer normalises), then tilt `pinTilt` toward the
tenon's TIP (signed; |pinTilt| < 45°, K1's bound). Absent = 0 = today's square pin; stored only when non-zero (within 1e-9,
written exact by `clean`). In the tenon pin group; the loader drops the entry when malformed. A mirror flips `pinTurn`'s sign
(builder: confirm against `axisFrame`/inv 44's flag flips; a mirror of the tenon part across the dimension the turn moves toward
reverses it). Claude's call over a stored unit vector: two angles read and round-trip like every other angle in the document,
and absent keys keep every shipped pin byte-identical.

**K4. Schema 76.** One bump for both keys (the refusal gate: a 75 build would read a stopped or oblique pin as a through, square
one, mis-drawing it and mis-judging its faults). `docs/versioning.md` row 75→76. Rollback to `360d8e34` then refuses projects saved
at 76: export first.

**K5. The bores.**
- `socketPinHole`: with `pinDepth`, `depth = reach = pinDepth`, `through: false`; otherwise unchanged. Its crossing point with the
  socket axis is unchanged in kind: `pinAt` along the row's (tilted) bit from its mouth.
- `roundPinHole`: the bit is the K3 direction; the centre is where the line through the pin's axis point (on the tenon axis at
  `pinAt` from the shoulder) leaves the tenon's bounding cylinder backwards (`roundMouths` stays true); `depth = reach` = the
  chord through the tenon's cylinder (taper: through the cone at that station) along the oblique line. A square pin's numbers stay
  exactly today's (a guard test).
- `roundMouthOnSurface`: generalised to an oblique bore: a point is moved along the BORE's direction (not along `pinAcross`) onto
  the tenon's round surface. Square pins unchanged.
- Every reader of `pinHoles`/`partGeometry().holes` (viewport cut and X-ray void, Plans incl. section caps, the part diagram's pin
  view, snap points) takes an arbitrary `bit` already for angled holes (fu 448); the builder verifies each, the viewport in the
  browser.

**K6. The writer (`roundPinPlan`).** For each closure member: the socket row takes the spec as today plus `depth` (from its own
`pinFrom` face; linked copies of the seat store the same depth from their own side, the rect D6 "same side name" rule). The tenon's
half is worked out from the socket's pin through the world: its direction mapped into the tenon part's frame and decomposed into
(`pinAcross`, `pinTurn`, `pinTilt`); its `pinAt` the pin axis's crossing with the tenon axis, measured from the shoulder. **Depth per row (builder check Q4, Claude's
call):** the members are different sockets at different distances from their edges, so each row stores its OWN depth: the
target's bearing past its socket's far wall (the typed depth less the target's far-wall distance) applied past each member's own
far wall, snapped as K10. On a symmetric seat every row stores the same number; the panel's one `Bore depth` shows the target's. A
direction that cannot be decomposed within K3's bounds refuses (K1's words). `ROUND_PIN_TWO_PLACES` keeps judging linked legs
whose sockets would need the one stored tenon pin in two directions (a stool's four placements of one Leg Shape agree only when
the seat is symmetric about them; that is the user's model to fix, and the refusal names it).
**Three legs (the user's ruling, builder check Q1):** "Separate legs; refuse linked three-legged stools". The user models a stool's
legs as SEPARATE parts: each leg's tenon stores its own oblique bore, so three legs at 120° (or any layout) pin, each from a seat
edge. One linked Leg Shape placed at steps other than 90° cannot share one stored tenon bore against seat-dimension pins; the
closure REFUSES it (`ROUND_PIN_TWO_PLACES` today, or its own sentence if the copy review asks), with a test on a three-placement
fixture. A seat bore at a free angle in plan (what linked three-legged stools would need) is recorded as a follow-up.

**K7. Faults.**
- Socket (`socketPinFaults`): `tilted` removed. New, after `too-wide`: `stops-short` (the stopped bore does not cross the whole
  socket and bear one pin diameter beyond its far wall, measured along the pin from `pinFrom`'s face) and `breaks-out` (less than
  `MIN_PIN_SKIN` = 1/16" of wood left beyond the stopped tip to the far face). Both the rect stopped pin's rules (S4), applied to
  a round socket. `too-wide`: judged on the pin's EXTENT along the socket axis (the pin's diameter over the sine of the angle
  between the pin and the socket axis) against the socket's diameter there. `leaves-socket`: the same extent against the socket's
  ends. *Amended 2026-12-19 (fu 1122 (b), Claude's call under the user's "use your best judgement"; BUILT on `pin-leaves-1122b`):*
  the axis extent alone missed the pin leaving the socket ACROSS it on a tilted row. `leaves-socket` now judges the whole socket
  (`leavesSocket`): the pin is parallel to the mouth face and a through socket's far face, so it must stay `r` inside each
  (`a·cos α > r`, `(L − a)·cos α > r`, α the bit's angle from the face's normal); a blind floor, square to the bit, past the
  pin's deepest point `a + R·|cot θ| + r / sin θ` (a reamed wall solved on its cone). Untilted rows judge exactly as before; the
  rule is never more lenient than this paragraph's. `too-wide` unchanged.
- Tenon (`roundPinFaults`): `leaves-tenon` and `too-wide` judged on the oblique bore's extent along the tenon's axis (the pin's
  diameter over the sine of its angle to the axis, plus the slope's run across the tenon's diameter) against the shoulder, the tip,
  the wedge kerf, a mitered end, and the tenon's diameter. Square pins judge exactly as today (guard test).
- `roundPin` (the recogniser) CHANGES (builder check Q2; Claude's call, correcting this spec's first draft, which said "unchanged"): it
  measured the draw between the two bores' MOUTH points along the tenon axis, which on an oblique pin differ along the axis even
  when the bores are one line, so a correct staked pin would read misaligned. It now measures between the bore LINES: the draw is
  the offset along the tenon axis between the two lines' crossings with the plane through the tenon axis square to the pin, and
  the across test is the lines' skew distance. A square pin's results are unchanged (guard test on every 1099 (d)/1110 fixture).
  An oblique joint reads `pinned` when the lines coincide, else `misaligned` (K8: no draw).

**K8. Draw.** A joint is OBLIQUE when its tenon pin carries `pinTurn` or `pinTilt`, or the writer would store either. An oblique
joint takes draw 0 only: a non-zero draw refuses with its own words (owed to copy review), and the Pin block hides `Draw` on an
oblique joint as it does on a reamed one (`view.reamed` widened to "no draw").

**K9. Panel (the Pin block, `RoundTenons.tsx`).** Adds `Pin runs` (`Right through` / `Stopped`) and, when stopped, `Bore depth`
(DimensionField), reusing the rect block's words (`DRAWBORE_TEXT.runs/through/stopped/depth`, approved through their own copy
review) so the two blocks read alike. `Bored from`'s options keep fu 1111's words; a stopped option reads `…, <d> deep` in place of
`…, <d> through`, and the options are ordered by the bore's length as it would be stored (stopped length for a staked joint), so the
nearest edge comes first. The hole row's line adds the stop in the rect mortise line's shape (`, stopped 2-1/4" deep from the width
min side`); the tenon's line names the pin's angle off square when oblique (words owed to copy review).

**K10. Defaults (`defaultRoundPin`).** Diameter, `at` as today. `Bored from`: the first side, in K9's order, whose pin is clean.
Depth: STOPPED when the joint is staked (the tenon part leans or the socket row is tilted), at the socket's far wall + one pin
diameter + 1/16" along the pin, snapped up to the grid and held under the part's dimension less `MIN_PIN_SKIN` (else through);
through otherwise (today's posts unchanged). Claude's call: a staked seat's through bore is never what a chairmaker means; a
post's is.

**K11. Later edits (builder check Q3, Claude's call).** The stored pins are not carried by a lean, turn or move edit (no pin is
today: moving or turning a square-pinned part misaligns it the same way). A changed rake reads `The pin's bores don't line up.` on
each leg, and re-picking the pin in the Pin block re-pins the closure. Carrying pins through `lean.ts` is recorded as a follow-up.

**K12. Words (builder check Q5, Claude's call).** The new sentences ship as drafts and go to a copy review round after merge, as
fu 1111 followed 1108; the build does not wait on it.

## 5. Constraints

- inv 58 (PIN sentence), 50 (pin bores ride `partGeometry().holes`), 44 (mirrors by flag flips), 19/52 (words through their one
  homes, lengths through `units/length.ts`), 46 (edits through `treeEdit.ts`). Full text in `docs/invariants.md` before touching.
- Layer order and the `→ units` edge rule (`CLAUDE.md`); `src/exports.allow.json` only shrinks.
- Square joints: every shipped stored pin loads, reads, draws and judges byte-identically (guard tests on the 1099 (d)/1108/1110
  fixtures).

## 6. Left to the builder

- The exact decomposition and normalisation math for K3, and the extent formulas for K7 (the spec gives the rule; the builder
  derives and tests them, mutating every bound).
- Where the oblique-chord helper lives (one home, beside `roundPinHole`).
- Test fixtures: a three-legged stool of SEPARATE legs (the user's model: three tilted 1" sockets at 120° in a 14 × 14 × 1-1/2
  seat, each leg leaning ~12° outward along its own radius); a four-legged stool of one Leg Shape placed four times, turned
  0/90/180/270, leaning both ways toward its corner; a linked three-placement Leg Shape (refused); a reamed variant.

## 7. Verification

- Unit: the bores, faults, writer, defaults, loader (drops, round-trip), schema gate, mirrors; mutation-test every bound.
- Browser (the user's Chrome, dev, a new project left in place): pin each leg of a three-legged stool of separate legs from the
  panel; the bore enters the seat
  edge level and stops past the tenon; X-ray shows the tenon's oblique bore lined up; Plans and the cut list name it; all four legs
  pinned through the linked closure.
