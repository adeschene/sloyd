# Sloyd — drawbore pins (fu 711)

Date 2026-12-13. The user's order (2026-12-12: 711 last of the batch), then "go ahead with 711", which answers the entry's
"ask first". For the batch the user said "just dive in": every call below is Claude's, with its reason. **SCHEMA 57.**

## 1. Purpose

A drawbored mortise-and-tenon joint has a round pin bored square across it, through the mortised part's cheeks and the
tenon. The tenon's bore is offset toward its shoulder by the **draw** (about 1/16"), so a driven pin pulls the shoulder tight to
the mortised part. Sloyd models the joint, not the pin's wood: the bores are drawn on both parts, the tenon and mortise lines
say so, and the joint is recognised as drawbored or as not lining up.

## 2. Rejected: ordinary hole rows (the dowel pattern)

The entry's own words ("a hole row through two parts") and the house pattern (dowels, loose tenons) suggested two plain
`HoleRow`s and a recogniser. **A runtime probe on a real seated apron joint** (a tenon apron between two legs, a 1/4" row through
the leg across the mortise, a 1/4" row through the tenon 1/16" toward the shoulder) gave:
- the leg's bore was `meets-mortise`;
- the mortise was `meets`, which unseats the joint: 2 joints became 1, and the check reported an overlap;
- the tenon was `clear`.

Letting those pass would need exemptions keyed on ANOTHER part's bore in three board-local deciders: `mortiseFaults`' `meets`,
which inv 67 keeps CONSERVATIVE with a single exemption (a through mortise's exit face); the tenon's `clear`; and the overlap
check. That is a cross-part judgement inside a per-part decider, and a loosening of a rule that has been deliberately strict.
(Inv 71's prohibition on widening `mortiseFaults` concerns loose-tenon planned mortises; it is not the reason.) So:

## 3. Calls (all Claude's)

- **D1: Each feature owns its own bore** (the wedge-kerf and stepped-mortise precedent: a feature's pieces are its own, and one
  mortise's pieces never meet each other). Stored, flat, as the wedge and haunch groups are (all keys or none):
  - `Mortise.pinDiameter`, `pinAt`, `pinFrom`:
    - a bore of `pinDiameter`, centred on the mortise's long span;
    - its centre `pinAt` in from the mouth along the mortise's axis;
    - bored square to the mortise's long cheeks, i.e. along the across dimension, from that dimension's `pinFrom` side, right
      through the part.
  - `RectTenon.pinDiameter`, `pinAt`: a bore of `pinDiameter`, centred on the tenon's width, its centre `pinAt` from the
    shoulder toward the tip, square through the tenon's thickness.
  - Reason: each part builds and judges only what it stores (no cross-part geometry; `partGeometry` stays per board).
- **D2: The draw is derived, never stored**: `draw = mortise.pinAt − tenon.pinAt`, read only for a seated pair. The UI edits it
  as a number and writes the tenon's `pinAt`. Reason: storing it as well would be a third copy that could disagree.
- **D3: The joint is drawbored** (`drawbore(joint)` in `mortiseJoints.ts`) when it is seated (`seatedInMortise`, unchanged), both
  features carry a pin, the diameters are equal (1e-9), and `0 < draw ≤ 1/8"`. Two other states are reported:
  - `misaligned`: a pin on both sides, but the diameters differ or the draw is out of range (≤ 0 pulls nothing; over 1/8"
    splits the tenon);
  - `half`: a pin on one side only.
  - A pin adds no holding: the joint already holds (inv 39 unchanged).
- **D4: Faults: the pin's own decider on each feature, NEVER a kind of `rectTenonFaults` or `mortiseFaults`.** Either of those
  faults unbuilds the tenon (`builtRectTenons`) or unseats the joint (`seatedInMortise` needs a fault-free mortise). A pin gone
  wrong must do neither. So:
  - `tenonPinFaults(b, t)` (`rectTenons.ts`):
    - the bore leaves the tenon: `pinAt − r ≤ 0` (it would cut the shoulder), or `pinAt + r ≥` the tenon length, less
      `wedgeDepth` on a wedged tenon (it would meet the kerfs);
    - or `pinDiameter ≥` the tenon width.
  - `mortisePinFaults(b, m)` (`mortises.ts`):
    - the bore leaves the mortise: `pinAt − r ≤ 0`, or `pinAt + r ≥` the depth on a blind mortise;
    - or `pinDiameter ≥ long`;
    - or the mortise is tilted (v1);
    - or the bore (its bounding prism) meets another of the part's mortises' pieces or a stored hole's prism.
  - A faulted pin draws no bore, is named in its row's note, and makes the joint `misaligned`. Authoring refuses a pin fault it
    would ADD.
  - **No other decider changes.** A later hole or mortise that reaches a pin is not refused for it; the pin faults and is noted
    (the "a fault a later edit causes is kept and noted" rule). Reason: adding the pin to other features' `meets` would let one
    joint's pin unseat a neighbouring joint.
- **D5: Drawn as bores.** Derived `Hole`s (`pinHoles(b)`) are appended to `partGeometry(b).holes` only, never to `boardHoles` or
  `board.holes`. Every drawing reader (mesh, caps, snaps, drawings) then draws a cylinder, and no fault reader sees a hole.
  - The tenon's bore runs from one tenon cheek to the other (its mouths ON the cheeks, never in the shoulder waste, so rims,
    snaps and X-ray voids sit on wood), with a unique row id `pin:<tenon id>`. The mortise's is `pin:<mortise id>`, from the
    `pinFrom` face right through the part.
  - Every reader of `partGeometry().holes` that resolves `h.row` to a stored row must tolerate a `pin:` row (grep each).
  - Built only when the feature is built (a faulted tenon has no pin) and its pin decider is clean.
- **D6: Authoring** is on a SEATED tenon's row in the Tenons section, as a `Drawbore pin` block. Its fields:
  - `Pin` (None / a diameter);
  - `From the shoulder` (the mortise's `pinAt`);
  - `Draw`;
  - `Bored from`: the across dimension's two sides, in the mortised part's words.

  One store action, `setDrawbore(tenonPartId, tenonId, spec | null)`, writes in ONE `mapWorld` edit and ONE undo entry. It
  writes the CLOSURE: start from the target joint, then repeatedly add every seated joint whose tenon or mortise shares
  storage (a Shape, inv 45) with a member, until nothing new is added. Every member's tenon and mortise are written, so a
  linked table never ends with a joint pinned on one side only. Mirrored users get `pinFrom` through the lowering. An
  ADDED pin fault on any member refuses the whole action before `edit()`, naming that part. With null it clears the closure. The mortise row shows the pin in its
  line and is otherwise read-only for it. Reason: the pin is one decision about one joint.
- **D7: Defaults (bench numbers):**
  - diameter 1/4" (3/8" when the tenon is 1/2" thick or more), never more than a third of the tenon width;
  - `From the shoulder` is half the tenon length, at most 1/2". Probed on the table fixture's corner leg (1-1/2" square, 5/8"
    tenons): the front pin clears the side mortise by 3/16"; at 1/2" in it would touch it;
  - draw 1/16";
  - `Bored from` the across dimension's min side.
  - **Amended by D11:** `Along the mortise` 0 (centred), unless a centred pin would MEET another pin, a mortise or a hole on the
    mortised part (a corner leg's second pin); then `+long/4`, then `−long/4`, the first whose pin is wholly clean
    (`defaultPinOffset`); none clean keeps 0 and the store refuses with its words. The 3/16" clearance probed above was the front
    pin from the side MORTISE; the side PIN was never checked against the front pin (D11).
- **D8: Carry.**
  - Copy, compare and the geometry cache: the field tables, so the keys travel with `copy*`, `same*` and `geometryKey`.
  - Mirrors: `pinFrom` flips with `acrossFrom`, since it is a side of the same dimension. The tenon pin has no side.
  - Rebase: `rebaseMortises` copies whole, and `pinAt` is measured from the mouth.
  - Builders that work field by field and must carry the keys:
    - `rectTenonOf` / `RectTenonInput` (the store);
    - Fit again (`mortiseFor`): it carries the old mortise's pin keys;
    - the loader.
  - Add apron writes no pin.
- **D9: The words** go to the copy review:
  - tenon line: `…, bored for a <d> pin <a> from the shoulder`;
  - mortise line: `…, bored through for a <d> pin <a> in from the face`;
  - the joint (Plans key and the cut list's joint line): `drawbored <draw>`, or `pins don't line up`, or `pinned on one side only`.
- **D10: Schema 57.** A 56 build's loader rebuilds tenons and mortises from known keys, so it would drop both pin groups
  silently (the joint quietly unpinned). That is the harm the gate refuses. Loader rules:
  - a malformed group drops the entry (the wedge rule);
  - all keys or none;
  - `pinDiameter > 0`, finite `pinAt > 0`, and `pinFrom ∈ {min, max}`.
  - `DESIGN_SCHEMA` is untouched (no fu 322 probe).

- **D11: Two pins in one part (the corner leg).** Found after Task 3: at a table's corner leg the front and side aprons' mortises sit
  at one height; each pin, centred on its mortise's long span and bored right through along its across dimension, crosses the
  other (always: the two axes are perpendicular at one height and intersect). `mortisePinFaults`' `meets` read other mortises'
  pieces and stored holes, never another pin, so the store wrote it. Probed on `linkedTableDocument(true)` / `(false)` with all
  four aprons at the panel defaults, a front joint pinned, then a side joint at the same defaults: both accepted, the bores crossing
  at (−13.8125, 26.375, 7.8125) in Front left (unlinked) and in all four legs (linked: each closure is two joints of one Shape
  mortise). Each bore's second mouth lands on the leg's inner face partly (1/16" of its 1/4") under the OTHER apron's shoulder.
  All Claude's calls (the user delegated the batch):
  - **Faults:** `mortisePinFaults`' `meets` also tests every OTHER pinned mortise's bore on the part, its bounding prism by the same
    machinery, read RAW (`mortisePinHole`, never that pin's own decider): symmetric (each of two crossing pins reports `meets`), no
    recursion, and a faulted other pin still counts. A pin's bore staying on the flat is a new kind on each decider, `off-centre`
    (`|pinOffset| + r ≥` half the flat run: the mortise's `long`, or `long − short` round-ended; the tenon's `width`, or
    `width − thickness` round-edged), after `too-wide`.
  - **Stored:** `Mortise.pinOffset` (along the long span from its centre, positive AWAY from the `alongFrom` end) and
    `RectTenon.pinOffset` (across the width from its centre, positive AWAY from `widthFrom`). Both part of their pin groups (only
    beside the group; finite; non-zero: 0 writes no key; the loader drops the entry otherwise), written last. A mirror flips the
    flag and with it the direction, never the number (`mirrorMortise`, `mirrorRectTenons` unchanged). Schema 57 unshipped, so no
    new bump. On a mitred end the tenon's shoulder is read at the bore's own width line.
  - **The recogniser:** `drawbore` also needs the two axes to coincide but for the draw: in the world, square to the bores, nothing
    ACROSS (1e-6). The draw ALONG the tenon's axis stays the stored one (D2), never re-measured: the seat lets the shoulder stand
    up to `TOUCH` off the face (`seatedInMortise` condition 5), which a world check at 1e-6 would call misaligned on a joint the
    seat accepts, and at `TOUCH` it could never fail (so it is not written).
  - **Authoring:** the spec gains `offset`, the TARGET mortise's `pinOffset` in its own frame; the `Along the mortise` field edits
    it, signed. The tenon's offset is COMPUTED (`tenonPinOffsetFor`: the mortise bore's world centre projected onto the tenon's width
    direction), so the axes coincide whatever the seat's `TOUCH` play. Closure members, per stored feature in closure order (the
    target first): a mortise not yet decided takes `offset` in its own frame, unless its member's tenon is already decided (a shared
    tenon), when it is back-projected onto that tenon's bore (`mortisePinOffsetFor`); a tenon not yet decided is computed from its
    member's mortise. Both numbers are mirror-invariant, so any user's world view decides them. A closure that still cannot put
    every member's bores on one axis (linked legs AND linked aprons placed 1/64" apart: both the tenon and the mortise are shared)
    is refused, `DRAWBORE_TWO_PLACES`, naming the tenon's part.
  - **Not fixed:** the second mouth's partial overlap with the other apron's shoulder (a stagger along the mortise does not move it).

## 4. Not in v1 (follow-ups to record)

- Pegs as counted cut-list pieces with a picked wood (the wedge pattern; fu 666's fraction question is answered then: one per
  joint) — done: fu 1057 (derived, the mortised part's wood; a picked wood is fu 1067).
- Two pins per tenon; a stopped (blind) pin.
- Tilted mortises.
- A Plans callout drawing.
- Generate and Refine authoring. A Refine of a pinned project keeps pins only where it keeps tenons and mortises whole.
- Weight: none needed. Holes never enter bodies (inv 50), so the bore and its peg cancel, as a dowel's do.

## 5. Verification

- **Loader:** round trip; each malformed group dropped; the version pins move to 57; `pinOffset` round trip and each malformed
  case (without the group, 0, −0, non-finite, a string).
- **D11:** the corner leg on linked and unlinked tables (the crossing probe; the store's refusal at 0 naming the leg; the default
  stagger, every leg clean, every pinned joint drawbored); the offset bounds and the mirror cases; the world coincidence with an
  offset on a mirrored user and through a shared tenon (back-projected, the mate's mortise stored either way along).
- **Geometry:** the derived bores are at the right world places on both parts of a seated apron joint, mirrored and not, and
  the two axes are coaxial but for the draw along the tenon axis.
- **Faults:** each D4 rule, mutated. A faulted pin leaves the tenon built and the joint seated.
- **Recogniser:** each D3 state, including the draw bound both ways and the sign (mutated).
- **Store:**
  - one entry, both parts; a refusal writes nothing; clear removes both;
  - the closure on `linkedTableDocument()` linked, including a mirrored user;
  - `judgeHeld` after;
  - a pinned tenon's length edit, a pinned mortise's depth edit and Fit again each keep the pin (a pin they fault is noted).
- **Panel:** the block on a seated tenon only.
- **Browser:** both bores draw (the tenon's visible with X-ray), lines read, undo, reload at 57, no console errors.
