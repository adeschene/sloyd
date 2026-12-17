# Sloyd — pins through round tenons (fu 1099 (d), the open half of fu 458)

Date 2026-12-17. The user picked fu 1099 (c) and (d), then "Use your best judgement; do pins first". Every call below is Claude's,
with its reason. **SCHEMA 74.**

## 1. Intent

fu 1099 (d) asks for pins or pegs through a reamed (tapered) joint. Measured first: NO round tenon can be pinned today, straight
or tapered. A hole row bored through a round tenon is accepted, then the tenon faults (`meets-feature`: hole) and builds nothing
(fu 458; inv 58). So the work is pinned round tenons in general, the reamed joint one case of it. The bench reason: a pinned rung or
stretcher (a dowel-pinned post-and-rung joint) is locked against racking and glue failure; a drawbored straight one is pulled
tight to its shoulder.

The shipped rect-tenon pins (drawbore pins spec, 2026-12-13, fu 711; invs 50, 67) are the template: the same storage pattern, the
same separation of faults, the same derived bores, adapted to a joint whose socket is a HOLE ROW, not a mortise.

## 2. Goals, non-goals, anti-goals

- Goal: one pin through a seated round tenon and its socket's part, stored on both halves, drawn as bores on both parts (mesh,
  caps, snaps, X-ray, the cut-list diagram through fu 1105), named in the bench lines, and recognised as `pinned`, `drawbored`,
  `pins don't line up` or `pinned on one side only`.
- Goal: straight and tapered (reamed) tenons alike; a reamed joint takes a plain pin only (§3 R4).
- Non-goal (v1, each recorded as a follow-up): a TILTED socket (every leaning-leg seat socket and a splayed leg's rung sockets,
  so most staked and reamed work: see §5); two pins, a stopped pin, a stagger; the peg's wood and a cut-list peg row (fu 1057's
  rect pegs); Generate/Refine writing a pin (`DESIGN_SCHEMA` untouched, no fu 322 probe).
- Anti-goal: a pin must never unbuild a tenon, unseat a joint, or fault its socket: no pin rule enters `tenonFaults`, `holeFaults`
  or `seatedIn` (inv 50: `holeFaults` stays the ONE hole decider and ignores the pin keys; inv 58).
- Anti-goal: no change to any rect-tenon or mortise pin behaviour.

## 3. Approaches

- **A (chosen): each half stores its own pin**, as the rect pins do (D1 there): keys on `RoundTenon` and on the socket's
  `HoleRow`; each part builds and judges only what it stores (`partGeometry` stays per board); a recogniser reads the pair in the
  world.
- B: an ordinary hole row through both parts. Rejected for the reason the rect spec measured: the socket part's row would
  `meets-hole` the socket, faulting it, which unseats the joint (`seatedIn`'s last rule); and the tenon would fault on the hole.
  Making it pass would need cross-part exemptions inside per-part deciders.
- C: the pin stored on the tenon only, the socket's bore derived from the joint. Rejected: the socket part's geometry would depend
  on another part (breaks per-board `partGeometry` and its cache).

## 4. Design (calls R1–R11)

- **R1 Scope.** One pin, through a SEATED round tenon (`seatedIn`, unchanged) whose socket row is a single plain bore
  (`count` 1, no `head`, not `open`, not a cam row) with NO tilt keys. A tilted socket refuses the pin (the store's words; §4 R7).

- **R2 Tenon half.** `RoundTenon.pinDiameter`, `pinAt`, `pinAcross` (all three or none; the wedge rule):
  - a bore of `pinDiameter` square to the tenon's axis, through the tenon (mouths ON the tenon's surface, never in the shoulder
    waste: as the rect tenon's cheek-to-cheek bore), its axis crossing the tenon's axis `pinAt` from the shoulder toward the tip;
  - its direction `pinAcross`: `'width'` or `'thickness'` of the tenon's part (builder check Q2, Claude's call: v1 takes no
    oblique direction; a part with no lean has its width and thickness on world axes in 90° steps, so this is exact, and R4's
    parallel test is exact with it). Stored, never asked: the store writes it from the socket's direction (R7). A LEANING tenon
    part or socket part is refused by the store (its own words); oblique pins go with the tilted-socket follow-up (§5);
  - on a TAPERED tenon the bore's length is the tenon's diameter at `pinAt` (`tenonSlope`), its mouths on the cone;
  - **drawn clipped to the round surface** (builder check Q6, Claude's call): a `Hole`'s flat mouth ring would float off the
    faceted cylinder (up to r²/2R), so the tenon pin's wall is cut to the stock, and its round mouths carry NO rim edge line and
    no rim snap points (inv 16: a line sits only on a drawn feature). The socket pin's mouths are on flat faces: drawn as any
    bore's. The plan lists every `partGeometry().holes` reader this touches (mesh, edges, snaps, caps, X-ray, the diagram).

- **R3 Socket half.** `HoleRow.pinDiameter`, `pinAt`, `pinAcross`, `pinFrom` (all four or none):
  - a bore of `pinDiameter` whose axis crosses the socket's axis `pinAt` in from the ROW'S OWN mouth (its `face`/`from`) along
    the bit, running along `pinAcross` (a Dimension other than the row's `face`) from that dimension's `pinFrom` side right
    through the part. (Builder check Q3, Claude's call: the stored meaning is the part's own, so mirrors, rebase and Fit again
    keep it; on a through socket the tenon enters from the far face, the panel shows and edits it from THAT face, converting.)

- **R4 The joint.** The recogniser (beside `seatedIn`, in `tenonJoints.ts`) reads a seated joint in the WORLD:
  - `half`: one side pinned;
  - otherwise both bores must be PARALLEL (1e-9) and equal in diameter (1e-9), else `misaligned`;
  - the DRAW is the distance along the tenon's outward axis from the socket's pin axis to the tenon's pin axis, positive toward
    the shoulder (derived, never stored: the rect D2 rule);
  - `pinned` when |draw| ≤ 1e-9; `drawbored` when `0 < draw ≤ 1/8"` on a STRAIGHT tenon; anything else `misaligned`.
  - A REAMED joint is `pinned` or `misaligned`, never `drawbored`. Reason: a drawbore pulls the shoulder home; a reamed tenon seats
    on its cone (`SEAT_TOL`), and a draw would only split the socket.
  - A pin adds no holding: the joint already holds (inv 39 unchanged).
  - Rect pins have no `pinned` state (a zero draw is misaligned there); this is round tenons only. Reason: the plain pinned round
    tenon is the common form; drawboring is the rect joint's habit.

- **R5 Faults: each half's own pin decider, never a kind of `tenonFaults` or `holeFaults`.**
  - `roundPinFaults(b, t)` (`roundTenons.ts`): `leaves-tenon` when `pinAt − r ≤ 0`, or the bore reaches the tip: on a square end
    `pinAt + r ≥` the length (less `wedgeDepth` on a wedged tenon); on a mitered or compound end judged at the bore's extreme
    points (its two mouths, ±r along the axis) against the end's plane, the rect `tenonPinFaults` precedent (builder check Q5);
    or a number not finite and positive; `too-wide` when `pinDiameter ≥` the tenon's diameter at
    `pinAt + r` (the narrow side on a taper).
  - `socketPinFaults(b, row)` (`holes.ts`' neighbourhood; its home is the builder's call, not `holeFaults.ts`' decider):
    `not-plain` (count, head, open, cam), `tilted`, `bad-axis` (`pinAcross` equal to the row's `face`), `leaves-socket` when
    `pinAt − r ≤ 0` or, blind, `pinAt + r ≥` the depth, `too-wide` when `pinDiameter ≥` the socket's diameter at `pinAt + r`
    (`radiusAlong` on a reamed row), `meets` when its bore's bounding prism meets another stored hole row's prism, a mortise's
    pieces, or another pin's bore (the rect `mortisePinFaults` meets rule).
  - A faulted pin draws no bore, is named in its line, and makes the joint `misaligned`. Authoring refuses a pin fault it would
    ADD; a later edit that causes one is kept and noted (inv 50's rule).

- **R6 Drawn.** `pinHoles(b)` (`drawbore.ts`, the ONE gather) also returns each clean round-tenon pin (built tenon only) and each
  clean socket pin, as derived `Hole`s: rows `pin:<tenon id>` and `pin:<row id>`, index 0, appended to `partGeometry(b).holes`
  only (inv 50). Every reader of `partGeometry().holes` already tolerates `pin:` rows; the part diagram draws them through
  `pinHoles` (fu 1105). The builder confirms a tenon's and a hole row's ids never collide on one board (`takeId`'s scope); if they
  can, the rows take distinct prefixes.

- **R7 Authoring.** On a SEATED round tenon's row (`RoundTenons.tsx`), a `Pin` block, as the rect tenon's Drawbore pin block:
  - `Pin` (None / a diameter);
  - `In from the face` (the socket's `pinAt`);
  - `Draw` (straight tenons only; absent on a reamed one);
  - `Bored from`: the socket part's four sides square to the socket (two dimensions × min/max), in the socket part's words.
  - One store action `setRoundPin(tenonPartId, tenonId, spec | null)`, ONE `mapWorld` edit and ONE undo entry, writing the CLOSURE
    over shared storage exactly as `setDrawbore` (D6 there): every seated joint whose tenon or socket row shares storage with a
    member. THE TARGET JOINT DECIDES (builder check Q1, Claude's call): its `Bored from` fixes its socket's `pinAcross`/`pinFrom`
    and, through the world, the tenon's `pinAcross` and `pinAt` (less the draw); every OTHER member's socket is worked back from
    its own tenon: the pin's direction mapped into that socket part, entering from the side that faces the same way in the
    TENON's frame as the target's does (so one leg Shape in four sockets, turned 0/90/180/270°, is pinned from the same side of
    every leg). A member whose mapped direction is not square to its socket (a leaning part, a tilted row) refuses the whole
    action, naming it. An added fault on any member
    refuses the whole action, naming the part; a tilted socket refuses with its own words. Null clears the closure.
  - `Bored from` lists every side square to the socket, ordered by the pin bore's length through the part, shortest first
    (builder check Q4, Claude's call: nothing is dropped, but a bore down a leg's length is last), ties in dimension order then
    min before max.
  - Defaults: diameter 1/4" (3/16" under a 5/8" tenon), never more than a third of the tenon's diameter; `In from the face` half
    the tenon's engaged length in the socket, at most 1/2"; `Bored from` the first side in that order whose pin is clean on the
    whole closure; draw 0 (a plain pin).

- **R8 Carry.** The field tables (`TENON_FIELDS`, the hole row's value and copy tables) so the keys travel with copy, compare,
  `geometryKey` and cut-list identity; mirrors (`pinFrom` flips with its dimension's mirror; the tenon's `pinAcross`
  never flips: it names a dimension, not a side; a turn of the tenon's part about its length that swaps width and thickness
  remaps it); turns and reorient (a row's `pinAcross` remapped as `along` is); hole rebase; the stretch
  (`stretchPlan`); Refine's carry (inv 56); Fit the stretcher again and every socket re-bore keep the pin keys of the row they
  replace (the rect Fit again rule); the loader.

- **R9 Schema 74.** A 73 build's loader rebuilds tenons and hole rows from known keys and would drop the pins silently (the joint
  quietly unpinned): the harm the gate refuses. Loader: a malformed group drops its ENTRY (the wedge rule); all keys or none;
  `pinDiameter > 0`, finite `pinAt > 0`, a tenon's `pinAcross ∈ {width, thickness}`, a row's `pinAcross` a dimension other than
its `face`, `pinFrom ∈ {min, max}`.
  `docs/versioning.md` gains the step.

- **R10 Words** (to the copy review): tenon line `…, bored for a <d> pin <a> from the shoulder`; socket line `…, bored across for
  a <d> pin <a> in from the face`; the joint: `pinned`, `drawbored <draw>`, `pins don't line up`, `pinned on one side only`.

- **R11 Invariants.** Inv 58 gains the pin (a stored tenon feature with its own decider); inv 50 notes the socket pin keys that
  `holeFaults` ignores; a new prohibition: NEVER judge a pin fault inside `tenonFaults`, `holeFaults` or `seatedIn`. In full,
  condensed and the CLAUDE.md line.

## 5. Constraints and the scope finding

- Most reamed sockets are TILTED (staked seats, splayed rungs), so v1 covers a reamed joint only in an upright socket. The tilted
  socket is the first follow-up and where fu 1099 (d)'s staked case lands; it needs a pin square to a tilted axis (a tilted
  pin bore, the tilt bound) and an oblique direction (`pinAngle`) for the tenon on a leaning part.
- Builder check (opus, 2026-12-17): six questions, every one settled as Claude's call above (marked Q1–Q6); none was the user's.
- Paid runs: none (no Generate or joinery call).

## 6. Left to the builder

Helper names and homes (beyond those named); the test files; the order of the recogniser's checks; the exact panel layout
beside the wedge fields; browser verification on dev in the user's Chrome (`docs/browser-verification-round-pins.md`).
