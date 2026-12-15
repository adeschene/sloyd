# Sloyd — a Bolt and nut row brings its bolt, nut and washer (fu 1090)

**Date:** 2026-12-15. **Follow-up:** 1090 (fu 572 non-goal). **Status:** building on `bolt-hardware-1090`. The user: "dive in on
1090 with your defaults" (the defaults offered: links you can edit, a bolt plus one nut and one washer, the bolt's length from
the stock). Every other call below is Claude's, marked "my call".

## 1. Why

The Bolt and nut preset (fu 572) drills a through bore with a counterbore at each face: the bolt's head sunk at the mouth, the
nut and washer sunk at the far side. The hardware list stays empty: the person adds a bolt type, a nut type and a washer type
by hand and links each to the row. The Hinge cup preset already links its row to a hardware type, and the Cam lock preset
already adds a type in the same edit; this round does the same for the bolt.

**Goals:** adding Bolt and nut also adds (or reuses) three hardware types and links each to the new row, one per hole, in the
SAME edit (one undo). The bolt type's name carries a length that fits the part.

**Non-goals:** a picker or an opt-out on the preset (a link is removed in the row's Takes like any other); bolt hardware for a
far counterbore ticked by hand (only the preset adds it); a type that follows the row when the part or the counterbores change
(§7, a follow-up); weights and prices (absent and null, as every new type); the library of hardware types (fu 405) supplying a
price (a follow-up).

**Anti-goals:** a count stored anywhere (inv 55: a link stores `count` per hole; the product is `linkedCount`'s); a duplicate
type each time the preset is used; a bolt length that pokes out past the far face when a stock length fits inside.

## 2. Approaches

- **A. Stored links to three unmarked types (CHOSEN, the user's default).** The Hinge precedent: ordinary types, ordinary links
  (`withHardwareLink`), counted by `linkedCount` with no new code there. The person can rename, re-price, retarget or remove
  each. No schema change.
- **B. Marked types counted from every bolt row, as cams are.** Counts every exit-headed row without a link, but needs a marker
  key per type (a schema bump), a recogniser, and a length per row that a marked type cannot carry (one marked type per
  length). Rejected.
- **C. One "Bolt set" type.** One line on the list instead of three, but a nut and a washer are bought apart from the bolt, by
  different counts in practice. Rejected (my call).

## 3. The bolt's length (my call: the rule)

The head sits on the mouth counterbore's floor and the nut and washer in the far counterbore, so the bolt lies inside this one
part: from the mouth floor (`headDepth` below the mouth face) toward the far face. With `T` the face dimension (the part's size
along the row's face axis), `hd = headDepth`, `ed = exitHeadDepth`, and the nut height `n` and washer thickness `w`:

- **grip** `g = T − hd − ed` (floor to floor);
- **shortest** `Lmin = g + w + n` (the bolt's end flush with the nut's outer face, the nut fully threaded);
- **longest** `Lmax = T − hd` (the end level with the far face, nothing proud).

The bolt's length is the LONGEST stock length in `[Lmin, Lmax]` (more thread past the nut, never proud); when none is in that
window, the SHORTEST stock length `≥ Lmin` (it stands proud of the far face; better than a nut not fully on). Compare with a
1e-9 tolerance.

| | Nut `n` | Washer `w` | Stock lengths |
|---|---|---|---|
| Imperial (5/16"-18) | 17/64" | 1/16" | 1/2" to 3" by 1/4", then 3-1/2" to 6" by 1/2", then 6-1/2", 7", 8", 9", 10", 11", 12"; past 12", the next whole inch |
| Metric (M8) | 6.5 mm | 1.6 mm | 10, 12, 16, 20, 25, 30 … 85 by 5, 90 … 200 by 10; past 200, the next 10 mm |

The values are the preset's own sizes (a 5/16" hex nut, an SAE 5/16" flat washer; ISO 4032 M8 nut, ISO 7089 M8 washer), not
read from the row's diameter: the row is the preset's, and its diameter is the bolt's clearance, not the bolt (my call).
Amended (final review): 6-1/2", 11", 85 mm added.
Worked case: 1-1/2" stock, 3/8" and 1/2" counterbores: g = 5/8", Lmin = 61/64", Lmax = 1-1/8" → **1"**.

Units: the preset's own `metric` choice (the panel's, as `defaultBoltAndNut(board, metric)` is called today) picks the table.

## 4. The types and their names (my call: the words)

| | Imperial | Metric |
|---|---|---|
| Bolt | `5/16" × 1" hex bolts` | `M8 × 25 mm hex bolts` |
| Nut | `5/16" nuts` | `M8 nuts` |
| Washer | `5/16" washers` | `M8 washers` |

The length is written through `formatLength` with the document's units (inv 52), so `1-1/4"` reads as the rest of the page
does; the size word (`5/16"`, `M8`) is a fixed string. Names live in the hole words' one home (`holeText.ts`, inv 19's spirit).

Each type: pack size 1, price null, no marker, no weight (the Hinge preset's shape; hardware is bought loose at this size).

**Reuse:** when the project already has an UNMARKED type with exactly that name, the link goes to it and no type is added
(the preset used twice adds three types once). A marked (counted) type of the same name is never reused (`isCountedType`): a
new one is named through `uniqueName` (`… (2)` style, the existing rule).

## 5. What is written (one edit)

`addHoleRows(board.id, [row], undefined, { bolt: true })`: the store, after its existing refusals and before `edit()`, asks the
document layer for a plan from the live document, the part, and the row as it will be stored:

```
boltHardwarePlan(doc, row, faceDim, metric) → { types: HardwareType[] /* new, 0–3 */, links: { type: string; count: 1 }[] /* 3 */ }
```

and writes the new types (appended to `doc.hardwareTypes`, in the order bolt, nut, washer) and the three links on the part's
`hardware` (`withHardwareLink(…, type, addedRow.id, 1)` each) in the SAME `edit()` as the row. Shared fields: a Shape user's
links land on its Shape (the Hinge path already does this). A refused row writes nothing.

The plan is null (rows only, no hardware) when the row is not a headed through row with an exit head (a caller bug; the preset
always is).

## 6. What the person sees

Nothing new in the panel: the row's Takes shows the three links (`linkLineText`, unchanged), the Hardware section and the cut
list's hardware list count them (`hardwareTotals`, unchanged). The preset's detail line is unchanged.

## 7. What can go stale (a follow-up, recorded)

The bolt type's name is stored. If the person later changes the part's thickness or either counterbore's depth, the name keeps
the old length. A note when a linked bolt no longer fits needs the length recognised from something other than a name (a
marker, a schema bump): fu 1093, record-only.

## 8. Tests that pin it

- `boltLength`: the worked case (1"); a window hit at each table step change; an empty window (shortest ≥ Lmin, proud); past
  the table (next whole inch / next 10 mm); metric worked case on 38 mm stock with 10 and 12 mm counterbores.
- `boltHardwarePlan`: three new types and three links on an empty project; reuse by exact name (second use adds none);
  a marked type with the same name is not reused; names exact (imperial, metric).
- Store: one undo removes the row, the types and the links; a refused row (`HOLE_TILT_PAST_BOUND` or a zone refusal) adds no
  type; a Shape user's links land on the Shape; `hardwareTotals` counts 1 bolt per hole times the row's count.
- Panel: clicking Bolt and nut adds the three links (Takes shows them).

## 9. Records

No schema change; rollback free. `docs/module-map.md` (the new function's home), fu 1090's status, fu 1093 (§7), fu 1094 (a
library price for a new bolt type), `docs/rounds.md` at deploy. No invariant changes (inv 55 is followed, not widened).
