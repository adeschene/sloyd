# A picked peg wood (fu 1067): schema 60 — design

Status: the user's "go ahead with 1067", then "Approved, go ahead with the spec" on the design in chat (storage on the mortise, a
`Peg wood` select in the Drawbore pin block, schema 60, weight unchanged). Every finer call below is Claude's, recorded with its
reason. One schema bump (59 → 60): rolling back past it refuses every project saved at 60; export first.

## Why

fu 1057 derives every drawbore peg (`pegs.ts` `pegsOf`) from the MORTISED part's wood. Two cases go wrong today:

- a contrasting or harder peg (oak pegs in a pine frame) is common shop practice: a drawbore peg is bent hard as it is driven, and a
  soft or short-grained peg snaps;
- a mortised part of a sheet good (plywood, MDF) makes pegs "of" that sheet, which cannot be riven or ripped into a peg.

The Pegs rows and Buying should name and price the wood the builder will actually use.

## Goals, non-goals, anti-goals

- **Goal:** a pinned joint may name its pegs' wood. The Pegs block's rows and Buying's peg pieces take it; absent, the mortised
  part's own (today's behaviour).
- **Non-goals:**
  - **weight.** A pin bore never enters a body (inv 50), so the part already weighs the peg's volume at the part's wood. A picked
    wood would move a fraction of an ounce per peg; left as is and recorded as a new follow-up (record-only), the way fu 1055
    records the wedge fill's cost;
  - pins or peg wood in Generate, Refine's design schema or the Plans drawings (fu 1060 owns pins there);
  - naming the peg wood anywhere but the Pegs row and Buying (the tenon's and mortise's bench lines, Plans keys, Labels);
  - a peg wood per bore (a pair's two bores share one wood);
  - changing an UNPICKED joint on a sheet-good mortised part: it still makes pegs of the sheet (the anti-goal below keeps every
    unpicked document as it is). A note or a different default for that case is a new follow-up (ask first).
- **Anti-goals:**
  - a stored peg count, size or product (inv 55's spirit);
  - any document without a picked peg wood changing, byte for byte, except `version`;
  - renumbering any cut-list row that is not a peg row's.

## Approaches

1. **On the mortise (PICKED by the user).** `Mortise.pegMaterial`, beside the mortise's pin group. `pegsOf` already walks a joint's
   mortise bores (`mortisePinHoles`), so the wood sits where the pegs are counted; one bore, one wood, also for two tenons sharing
   one pinned mortise (fu 1062).
2. **On the rect tenon, beside `wedgeMaterial`.** Closest to the panel (the Drawbore pin block is on the tenon row), but two tenons
   into one shared pinned mortise could disagree about one bore's peg.
3. **On both halves (the loose tenon `material` pattern, fu 900).** Two copies of one fact, with a rule for a mismatch; no gain over 1.

## Design

### P1. The stored field

`Mortise.pegMaterial?: string` (types.ts): a SOLID material id (`materialKind(id) === 'solid'`), present only beside the
mortise's pin group (`pinDiameter`, `pinAt`, `pinFrom`), only when picked. Absent means the mortised part's own material; never `undefined`, never written for "Same as the
mortised part". A pick equal to the part's current material IS stored (it stays when the part's material changes later; the
wedge rule, fu 1053).

- `MORTISE_FIELDS` gains `pegMaterial: true` and `OPTIONAL_KEYS` appends it (so `sameMortise` sees a pick change, inv 40). It is not
  a geometry field: nothing that cuts, draws or faults a mortise reads it.
- `materialUses` (materials.ts) counts it for parts, definitions' parts and shapes, beside the loose tenon `material` (inv 49: a
  document carries exactly the materials it uses; `pruneMaterials` keeps a custom material a peg uses).

### P2. Load and the bump (59 → 60)

- **The bump's harm, argued for this field:** a schema-59 build's mortise validation keeps only the keys it knows, so it would load
  a 60 project, drop `pegMaterial` without a word, and the next autosave would lose the pick for good. The bump makes that build
  refuse the file instead (the refusal gate). *Builder: confirm by reading `validateMortises` (or its equivalent) at `d9172b69`
  that an unknown key is dropped rather than kept; if it is KEPT, say so before going on, because the bump's argument changes.*
- **The step 59 → 60 adds nothing** (absent defaults); `CURRENT_VERSION` 60; `docs/versioning.md` gets a 59→60 row.
- **Validation** (the fu 1053 precedent, `document.ts` around the `wedgeMaterial` checks):
  - `pegMaterial` present and not a string: the mortise is MALFORMED and dropped;
  - `pegMaterial` present on a mortise WITHOUT the pin group: malformed, dropped (the wedge keys' rule);
  - a string that is not a known material id: the mortise loads WITHOUT the key (fu 900's rule: an unknown id is not malformed);
  - a known id that is not SOLID (a sheet good): the mortise loads WITHOUT the key (P4: a peg is never a sheet; a material's kind
    is in its id, inv 49, so it can never become solid later).

### P3. The writer

`setDrawbore` (store) → `drawborePlan` is the writer of a pick. `DrawboreSpec` gains `pegMaterial?: string`:

- `unpinMortise` also strips `pegMaterial`, so a clear (`spec === null`) removes it and a re-pin never keeps a stale one;
- `pinMortise` writes `pegMaterial` onto EVERY member mortise of the closure when `spec.pegMaterial` is present (one closure, one
  peg wood, as one diameter);
- a `spec.pegMaterial` that is not a solid material in the catalog is REFUSED (a refusal string, words for the copy review);
- the tenon is never given the key.

Because a re-pin strips the key (above), EVERY path that rebuilds a pin must carry it, or it silently erases the pick (found by
the builder check). Drawbore pins spec D8 lists the pin copiers; each takes `pegMaterial` beside `pinStagger`:

- **Fit again** (`aprons.ts` `keepMortisePin`): copies the old mortise's `pegMaterial` with its other pin keys;
- **the carry onto a new joint** (fu 1062, `drawborePlan.ts` `carryDrawbore`): the spec built from the source mortise carries its
  `pegMaterial`;
- **`keepsEveryPin`** (fu 1062's guard) also compares `pegMaterial` exactly (absent ≠ present). So a new joint that would join two
  pinned closures with DIFFERENT peg woods is refused there and stays `half`, exactly as two closures pinned with different
  diameters are today. *Claude's call: never re-wood pegs in a part of the project the user did not touch; the refusal is the
  existing fu 1062 path, so it needs no new words.*
- **the panel's `send`** (RectTenons.tsx, P4): every pin control's spec carries the stored `m.pegMaterial`, as it carries the
  stored spacing and stagger.
- The builder greps for every other place that lists the mortise pin keys by name (`pinStagger` is the marker) and adds the key
  where it copies a pin; `updateMortise`, `mirrorMortise` and Refine copy the mortise whole and need nothing (checked).

### P4. The panel

The Drawbore pin block (RectTenons.tsx, the tenon row) gains a `Peg wood` select, shown whenever the joint is pinned (as the other
pin controls are):

- options: `Same as the mortised part` (value `''`), then the catalog's SOLID materials in catalog order. *Claude's call: the
  reason for the field is that a peg is riven or ripped from solid wood; listing plywood would offer the very mistake it fixes.
  `Wedge wood` lists the whole catalog and is left alone.*
- its value is the target joint's MORTISE's `pegMaterial` (the first member's, the one the panel reads its other mortise-side values
  from), shown as `''` when absent or no longer in the catalog (the Apron rule, fu 1053);
- a change calls `setDrawbore` through `send` with `pegMaterial` (`''` → absent); a refusal shows under the select (fu 1066).
- Words for the copy review (a new follow-up): `Peg wood`, `Same as the mortised part`. *Claude's call: not `Same as the part`,
  which on the tenon's row would read as the TENON's part.*

### P5. The pegs

`pegsOf`: `material: m.pegMaterial ?? b.material`. Nothing else in `pegs.ts`, `cutlist.ts` (the Pegs block collapses by material
already, inv 18) or `purchase.ts` changes: a peg of a picked wood is packed and priced with that material's stock like any thin
piece.

### P6. What else follows

- **Links and definitions:** the key lives on the stored mortise (a Shape's for a linked part), so every user of the Shape and every
  Definition copy reads it (inv 45, 43); `drawborePlan` already writes through the owner.
- **Mirror:** no rule (a material has no side).
- **Refine:** pins ride along only where a mortise is kept whole (fu 1060); the key rides with them. *Builder: confirm Refine's
  carry copies the stored mortise whole (all keys), not a list of known pin keys; if it lists keys, add `pegMaterial`.*
- **Tests:** Fit again and a carried new joint keep the pick; a carry across two closures with different peg woods is refused;
  every panel pin control keeps the pick; a sheet id is refused by the writer and dropped on load; a peg-wood pick moves its pegs' rows to that material and leaves an unpicked joint's alone; a closure write reaches
  every member mortise; a clear removes the key; load rules of P2 (malformed, unpinned, unknown id); `materialUses`; the panel
  select (list, store, `''` removes, a vanished pick reads `''`); a 59 document loads byte-identical but `version`.
- **Browser check** (dev server, the user's Chrome): pick a peg wood on a pinned joint; the Pegs row and Buying show it; Same as the
  mortised part restores; reload keeps it; a sheet-good mortised part with a picked solid wood shows solid pegs.

## Left to the builder

Test file layout, the exact panel markup (follow `Wedge wood`'s), and the order of the plan's tasks.

## Rollback

Schema 60: rolling back to any earlier build (nearest `6eb87e96`, `index-hEaxSOhP.js`, schema 59) refuses every project saved at
60. Export first.
