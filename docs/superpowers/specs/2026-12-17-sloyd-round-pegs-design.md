# Round pin pegs: their wood and count (fu 1108) — short design

2026-12-17. Follows fu 1099 (d) (round pins, schema 74) and copies the rect drawbore's two peg features: fu 1057 (pegs as counted
cut-list pieces, derived) and fu 1067 (a picked peg wood, schema 60).

## Intent

A round pin through a round tenon is driven home with a peg, exactly as a rect drawbore is. Today the rect pegs appear in the cut
list's Pegs block (blank length, square section, the bore it plates to, the wood) and can be a picked wood (a hard peg in a soft
frame); a round pin's peg appears nowhere and has no wood. After this, a pinned round joint's peg is in the same Pegs block, and its
wood can be picked in the Pin block.

**Goals:** (1) every PINNED or DRAWBORED round joint contributes one peg to the Pegs block; (2) an optional peg wood, picked in the
Pin block, stored on the socket's row, solid woods only.

**Non-goals:** pegs in the weight (fu 1071's rule: a pin never enters a body, so the peg's wood is already counted as the part's);
pegs from Generate/Refine (fu 1109); a peg for a `half` or `misaligned` joint (nothing is bored through both halves).

**Anti-goals:** never store a peg count or a peg size (inv 55's spirit, as fu 1057); never a second Pegs block.

## Approaches

1. **Stored on the socket row (recommended, chosen).** The socket is the round pin's analogue of the rect mortise, where fu 1067
   stores `pegMaterial`; the peg's default wood is the SOCKETED part's, as the rect default is the mortised part's. The writer
   (`roundPinPlan`) already writes every member socket row of the closure, so the pick rides the same write, one undo step.
2. Stored on the tenon. Equally possible, but a rect reader would look for it on the hole side, and the default wood would come from
   the other half than the rect one does. Rejected for consistency.
3. Count only, no pick (no schema bump). Ships half of fu 1108; a sheet-good socketed part's pegs would read as the sheet (fu 1072's
   problem again) with no way out. Rejected: the bump is small and the pick is what fu 1108 asks for.

## Design

**D1. The count (no stored value).** `pegsOf` (`pegs.ts`, the ONE home of a peg's blank) also walks `tenonJoints(flat)`: for every
joint whose `roundPin` state is `pinned` or `drawbored`, ONE peg (a round pin is one bore): length `ceilToGrid(socket pin bore depth
+ PEG_DRIVE)` (the socket's `socketPinHole` depth: right across the socketed part, as a rect peg spans its mortise's bore), section
`pinDiameter + PEG_OVER`, diameter `pinDiameter`, material the socket row's `pegMaterial`, else the socketed part's `material`. Rect
pegs first (joint order), then round (joint order). The gate `hasPins` widens to a pinned socket row. The block is the existing Pegs
block, collapsing EXACTLY with rect pegs of the same wood and sizes; its words are unchanged. A round pin is not drawbored only:
`pinned` (draw 0) gets a peg too, unlike a rect pin, whose recogniser has no draw-0 state.

**D2. The stored pick (schema 75).** `HoleRow.pegMaterial?: string`: a known SOLID material id, only beside the four socket pin keys.
Loader: a `pegMaterial` without the pin group, not a string, unknown or not solid is DROPPED (the key only; the row and its pin
stay). (Final review correction: this is NOT fu 1067's mortise rule, which drops the whole mortise for a non-string or
group-less `pegMaterial`, nor `plugMaterial`'s, which drops the row for a non-string; as built, only the key goes. The user
ruled 2026-12-17: keep it as built.) **Harm a v74 build would do:** its hole validator rebuilds the pin group from the four known keys
and drops `pegMaterial`, and `pruneMaterials` then drops the wood if nothing else uses it, so the pegs silently turn back into the
socketed part's wood: hence the bump to 75, refused by every earlier build. `pruneMaterials` and every materials-in-use walk count
it (inv 49). `socketPinKeys` carries it (copy, follow, Fit, refit), and `mirrorHoleRow` leaves it alone (a wood has no side).

**D3. The writer.** `RoundPinSpec` gains `pegMaterial?`. `roundPinPlan` writes it on every member socket row (absent writes no key,
so a re-pin without it strips a stored one, as fu 1067); a sheet or unknown id is refused before anything is planned (D4's words). `roundPinView.stored` reports it; the panel
carries it on every re-pin so changing the size or side keeps the wood. A closure whose member rows disagree on the wood is
re-wooded by the plan (the target's spec wins for all), not refused: unlike fu 1067's `keepsEveryPin`, round pins have no "join two
closures" action that could merge two picks silently.

**D4. The panel.** In the Pin block, under Bored from, a `Peg wood` select: `Same as the socketed part` (no key), then the
document's solid woods (the rect select's list). When the pick is absent and the socketed part is a sheet good, fu 1072's note
shows below it. Words: `tenonText.ts` (`ROUND_PIN_TEXT.pegWood`, `pegSame`); the not-solid refusal is fu 1067's sentence with this
block's choice, `Pegs are split or ripped from solid wood: pick a solid wood or Same as the socketed part.` (the rect words
unchanged).

## Left to the builder

Test fixtures; whether `pegsOf` reads `roundPin` once per joint or through a helper; the exact place of the select in the block.

## Checks

Unit: D1 counts (pinned, drawbored, half and misaligned give 1, 1, 0, 0; a Shape placed four times gives four; collapse with a
rect peg of the same size and wood); D2 loader drops and the v74 refusal; D3 closure write, strip on re-pin without, refusal; D4 the
select and the note. Browser on dev: pick a wood on a pinned pair, see the Pegs block row with that wood, reload.
