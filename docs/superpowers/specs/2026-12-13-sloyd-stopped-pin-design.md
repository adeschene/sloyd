# Sloyd — the stopped drawbore pin (fu 1058)

Date 2026-12-13. Follows `2026-12-13-sloyd-drawbore-pins-design.md` (fu 711, merged `d9d585d1`, SCHEMA 57, not deployed).
The user: "go ahead with 1058 first" (before deploying 711). Every call below is Claude's, recorded with its reason.

## 1. Purpose

v1 bores every mortise pin right through the mortised part. At a table's corner leg the through bore's far mouth lands 1/16"
of a 1/4" bore under the OTHER apron's shoulder (fu 711 D11 probe, hand-checked on the dev corner project). A peg tip there
cannot be driven clean and trimmed. A show face may also want no peg visible on the far side. A STOPPED pin bores from one
face, through the mortise and the tenon, and ends in the far cheek.

## 2. Scope (Claude's calls)

- **In:** the stopped pin. A covered-mouth note, the derived reader that sees the corner case. Defaults that pick a stopped pin
  from the uncovered face when a through bore's mouth would be covered.
- **Out, split to a new follow-up:** two pins per tenon (fu 1058's other half). It is a model change of its own, a pin LIST
  with spacing, closure and stagger for each pin, and the corner does not need it. It is recorded as fu 1063. fu 1058's status
  says so.

## 3. Calls

**S1. Stored: `Mortise.pinDepth?: number`.** This is the bore's depth from its `pinFrom` face, along the across dimension.
ABSENT means right through, as in 711. It is optional WITHIN the pin group: present only with the other pin keys, and finite
and positive. The loader drops the ENTRY if it is present without the group, not a number, or ≤ 0. It goes after `pinOffset` in
the field tables and in the loader's write order. A mirror does not change it, because it is measured from `pinFrom`'s face,
which flips with the mirror (inv 44). Rebase, Fit again (`keepMortisePin`), `rectTenonOf` and the closure carry it like the
other pin keys.

**S2. Schema stays 57.** 57 has not shipped: production is at 56, and only master and the dev profile carry 57. A 57 build
without `pinDepth` was never deployed, so no deployed reader can meet the key. The dev profile's 57 projects carry no
`pinDepth`, so they load unchanged. `docs/versioning.md`'s 56→57 row and the v57 comment name the new key.

**S3. The bore.** `mortisePinHole` gives a stopped pin `depth = reach = pinDepth` and `through: false`, the same mouth, and its
bit into the part. The tenon's bore is unchanged (cheek to cheek). `pinHoles` and every drawing reader draw a blind cylinder.

**S4. Faults (`mortisePinFaults`, new kinds, NEVER `mortiseFaults`).**
- `stops-short`: `pinDepth < farWall + pinDiameter`. `farWall` is the distance from the `pinFrom` face to the mortise's far
  side wall along the across dimension. The peg must cross the whole tenon and bear in the far cheek for at least its own
  diameter. Claude's call: one diameter of bearing, the usual bench rule for a peg's grip. Measure it in the across
  dimension with the mortise's `inset`/`short` (the agent reads `mortiseFrame`).
- `breaks-out`: `part[across] − pinDepth < MIN_PIN_SKIN`, with `MIN_PIN_SKIN = 1/16"`. Too little wood is left beyond the
  stopped tip, and a brad point would break through. Claude's call: 1/16", the thinnest skin a bench drill stops in
  without blowing out. A user who wants it through chooses Through.
- Ordering: after `off-centre`, before `tilted`. `meets` uses the stopped bore's own prism, so a stopped pin that ends short
  of another mortise no longer meets it.

**S5. The covered-mouth note.** It is derived, never stored, never a fault. `pinMouthCover(parts, b, m)`, in
`drawbore.ts`, takes the world parts, the mortised part (a world part) and its pinned mortise. It returns, for each mouth of
the bore (the entry, and for a through pin the exit), the name of another world part whose SOLID (`worldSolids`, inv 38)
covers it. "Covers" means the solid meets a thin slab on the face over the mouth's disc, with its prism read as in `boreHull`,
1/32" out from the face. The joint's own tenon part is excluded at the entry and exit regions it passes through; that is
the tenon, not a cover. The note goes on the mortise row and on the tenon's Drawbore pin block:
`The pin's far end comes out under <part>.` / `The pin's entry is under <part>.` (words owed to copy review). Claude's call:
it is a note, not a fault. A pin never unbuilds or unseats (inv 67), and a covered tip may be trimmed flush before the
second part goes on. That is the builder's choice, and Sloyd tells them.

**S6. Defaults (D7 amended again).** When the panel pins a joint from None:
- **Bored from:** a side whose mouth is not covered (S5), `min` first. If both are covered, `min`.
- **Depth:** through, unless the far mouth (from the chosen side) is covered. Then stopped at
  `farWall + pinDiameter + 1/16"` (one diameter of bearing plus a sixteenth), snapped UP to the units grid (`snapToGrid` or
  the units' ceil). It is held under `part[across] − MIN_PIN_SKIN`. If that cannot hold, through.
- The chooser is document code beside `defaultPinOffset` (`defaultPinPlace(parts, b, m, spec)` → `{ from, depth? }`), so it
  can be tested. It is judged with the offset the panel will send. Order: offset (D11), then side and depth.

**S7. Store.** `setDrawbore`'s spec gains `depth?: number` (absent = through). Each mortise in the closure stores the same
`pinDepth` from its own `pinFrom` face (the "same side name" rule of D6). An added `stops-short`/`breaks-out` fault refuses,
like every added pin fault, naming the part.

**S8. Panel.** The Drawbore pin block gains `Pin runs`: `Right through` / `Stopped`. When stopped, a `Bore depth` field
(DimensionField). Switching to Stopped takes S6's stopped depth for the current side. The covered-mouth note shows under the
block's state line. The mortise row's pin line says `stopped <d> deep` (`rectTenonText.ts`; owed to copy review).

**S9. Docs.** inv 67's drawbore paragraph in full, condensed, CLAUDE line unchanged (still true). The module map, versioning,
fu 1058 BUILT and fu 1063 (two pins). The browser record goes in `docs/browser-verification-drawbore.md`, as a new section.

## 4. Verification

- Unit: the loader (present, absent, malformed, without the group); both faults at their bounds (mutate: `<` ↔ `≤`, the
  bearing term dropped); the stopped bore's depth and mouth; mirrored users keep the depth with the side flipped (a real joint,
  `placedTwiceTableDocument(0, true)`); `meets` no longer reported against a mortise beyond the stopped tip.
- `pinMouthCover` on the corner leg: the through pin's far end is covered by the other apron, and not after a stop; the
  joint's own tenon is never reported. Mutate: drop the own-tenon exclusion → red.
- `defaultPinPlace` at the corner: an uncovered side, stopped at the grid depth, and both corner joints drawbored with no
  cover note; on a lone joint (no neighbour), through from `min`.
- Store: the closure writes the depth to every member; an added fault refuses with nothing written; Fit again and a
  tenon-length edit keep the depth.
- Panel: Pin runs toggles; Bore depth edits; the note shows.
- Browser (the user's Chrome, the dev corner project, duplicated first): re-pin the corner with the defaults. The pins are
  stopped, from the outside faces. X-ray shows blind bores ending in the far cheek. Undo, reload, console.
