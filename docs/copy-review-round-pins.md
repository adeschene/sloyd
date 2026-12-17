# Copy review: the round pin and peg words (fu 1111)

Built 2026-12-17 from the source at `4cdaf629` (production `309d6bbe`). This sheet lists every string a person reads that fu 1099 (d),
1110 and 1108 added. Each one carries its source, where it shows, what makes it show, and Claude's note. A **proposal** is only a
suggestion: the words are the user's call. "Keep" means Claude found nothing to change.

Reply by ID (for example "A4 take it", "C2 keep", "B3: <your words>"). Anything not mentioned stays as it is.

Not under review: the peg's cut-list row and the sheet note (`pegSheetNote`). They reuse the rect wording approved in fu 1057 and 1072.

---

## A. The Pin block (Properties → a seated round tenon)

Source: `ROUND_PIN_TEXT`, `roundPinSideOption` (`src/document/tenonText.ts:154–161`), rendered by `RoundPin` (`src/panels/RoundTenons.tsx:48`).
The block shows only when the tenon is seated ("Seated in Leg's socket." sits above it).

| ID | Words | Where / when | Rect drawbore's (approved or draft) | Claude's note |
|---|---|---|---|---|
| A1 | `Pin` (field label; also the block's unseen group name) | always | `Pin` (heading `Drawbore pin`) | Keep. |
| A2 | `None` | first option of Pin | `None` | Keep. |
| A3 | `1/4" (suggested)` | the diameter `suggestedRoundPin` picks | `drawborePinOption`: same words | Keep the words. Code nit: it builds the string inline rather than calling `drawborePinOption` (two homes for one string, inv 19). Fix it in the same branch. |
| A4 | `In from the face` | while pinned; the distance from the face the tenon enters | `From the shoulder` | **Flag.** "The face" does not say which part or which face. The tenon's own line (B1) measures the same pin **from the shoulder**, so the panel and the cut list give one pin two different numbers. **Proposal:** `In from the socket's face`. Or, as the cut list already does, `From the shoulder`, but that changes what the field means (builder check Q3 chose the face the tenon enters). |
| A5 | `Draw` | while pinned, not on a reamed joint | `Draw` | Keep. |
| A6 | `Bored from` | while pinned | `Bored from` | Keep. |
| A7 | `Width min face, 4" through` / `Length max face, 18" through` (`roundPinSideOption`) | the Bored from options | `faceOptionText`: `Width face — min side`, `Length — min end` | **Flag (a real defect).** The options print the raw dimension and `min`/`max`, and they call a length **end** a "face". The browser check recorded `Width min face, 4" through`. The spec asked for "the socket part's words". **Proposal:** reuse `faceOptionText` plus the length: `Width face — min side, 4" through`, `Length — max end, 18" through`. |
| A8 | `Peg wood` | while pinned | `Peg wood` | Keep. |
| A9 | `Same as the socketed part` | first option of Peg wood | `Same as the mortised part` | Keep (it mirrors the rect wording). |
| A10 | `Remove pin` | a button: on an unseated tenon that still holds a pin, and on a socket hole row that holds one (`Holes.tsx:318`) | none (the rect block's `None` clears) | Keep. |

## B. Lines on the cut list and Properties (the joint's own line)

| ID | Words | Source | Claude's note |
|---|---|---|---|
| B1 | `…round tenon, 2" long, bored for a 1/4" pin 3/8" from the shoulder — at the length max end…` | `tenonPinWords`, `tenonText.ts:121` | Keep, but read it with A4: this is the same pin measured from the other side. |
| B2 | `…, bored across for a 1/4" pin 1/2" in from the face` (on the socket's hole line) | `socketPinWords`, `holeText.ts:157` | Keep if A4 keeps "the face". If A4 changes, change this to match. |

## C. The joint's state (a note at the bottom of the Pin block, capitalised with a full stop)

Source: `roundPinText` (`tenonText.ts:134`), which mirrors the rect `drawboreText`.

| ID | Words | When | Claude's note |
|---|---|---|---|
| C1 | `Pinned.` | both bores meet with no draw | Keep. |
| C2 | `Drawbored 1/16".` | the bores are offset by the draw | Keep. |
| C3 | `Pins don't line up.` | the two bores miss each other, **or either half has a pin fault** (`tenonJoints.ts:267`) | **Flag (minor).** A round joint has one pin, so "pins" reads as if there were two. Also, when the cause is a fault, the state does not point to it; the fault itself shows on the part's line. **Proposal:** `The pin's bores don't line up.` The rect state, a draft, could take the same words. |
| C4 | `Pinned on one side only.` | one half has a bore and the other does not (for example after `Remove pin` on the hole row) | Keep. Optional: `Bored on one side only.`, since nothing is pinned until both bores exist. |

## D. Refusals (shown in red when an edit is refused)

Each refusal reads `Can't pin <part>: <why>` (`roundPinRefused`, the rect's sentence shape), except D1, which stands alone.
`<part>` is the **tenon** part.

| ID | Words | When | Claude's note |
|---|---|---|---|
| D1 | `Seat the tenon in a socket first — a pin crosses both parts.` | pinning an unseated tenon | Keep (the rect wording). It shows rarely, because the block shows only on a seated tenon. |
| D2 | `Can't pin Rung: the draw runs from 0 to 1/8" (3.175 mm).` | a draw below 0 or above 1/8" | **Flag.** It prints both units in every document, and `3.175 mm` is false precision. **Proposal:** print the bound in the document's units through `formatLength`: `the draw runs from 0 to 1/8".` in an inch document, and the metric equivalent at the document's precision in a metric one. |
| D3 | `Can't pin Rung: its socket also seats Stretcher's tenon — one pin can cross only one of them.` | two tenons share one through socket (fu 1110 (b)) | Keep. Optional: `Leg's socket also seats…`, which names the socket part, because "its" belongs to the tenon. |
| D4 | `Pegs are split or ripped from solid wood: pick a solid wood or Same as the socketed part.` | the stored peg wood is a sheet or not in the catalog | Keep (the rect draft's sentence). Note that it does not take the `Can't pin X:` prefix. |
| D5 | `Can't pin Rung: a reamed joint takes a plain pin — set the draw to 0.` | a draw on a tapered joint | **Flag (minor).** The Draw field is hidden on a reamed joint (A5), so the user can't follow "set the draw to 0". It can be reached only by re-pinning a joint with a draw that was then reamed. **Proposal:** `a reamed joint takes no draw.` |
| D6 | `Can't pin Leg: its pin can't be bored square to both parts here — a leaning part or a tilted socket can't take a pin yet.` | a lean, a tilted socket, or no side square to the socket | **Flag.** "Pin… pin" is repeated, and "yet" promises fu 1106, which is open and ask-first. **Proposal:** `a pin can't be bored square to both parts here: a leaning part or a tilted socket takes no pin.` |
| D7 | `Can't pin Rung: its linked joints would need the pin in two places — pin each joint where the other's pin lines up.` | linked joints (definition copies) whose pins disagree | Keep (the rect `DRAWBORE_TWO_PLACES` shape). |
| D8 | `Can't pin Rung: <a C- or E-fault sentence>` | the pin would gain a fault | Words as in E. |

## E. Pin faults (after `— check:` on the part's line; such a pin draws no bore)

Tenon half: `roundPinFaultText` (`tenonText.ts:127`). Socket half: `socketPinFaultText` (`holeText.ts:163`).

| ID | Words | When | Claude's note |
|---|---|---|---|
| E1 | `The pin's bore would run out of the tenon — move it along the tenon, or use a smaller pin.` | the bore cuts the shoulder or reaches the tip, the wedge kerf, or a mitered end | Keep. |
| E2 | `The pin is as wide as the tenon — use a smaller pin.` | pin ≥ the tenon's diameter at the bore | Keep (it is true at equal; "or wider" adds nothing a reader needs). |
| E3 | `A pin can only be bored across one plain socket — remove the pin.` | the socket row has count > 1, a counterbore, an open edge, or is a cam bore | **Flag.** "Plain" is jargon, and the sentence does not say what is wrong with this row. **Proposal:** `A pin is bored across a single hole with no counterbore — remove the pin.` |
| E4 | `A pin can't be bored across a tilted socket yet — remove the pin.` | the socket row is tilted | **Flag.** The same "yet" as D6. **Proposal:** `A pin can't be bored across a tilted socket — remove the pin.` |
| E5 | `The pin can't run along the socket — bore it from a side.` | the stored pin direction is the socket's own axis | Keep. |
| E6 | `The pin's bore would miss the socket — move it in from the face.` | the bore breaks out at the mouth **or past the socket's bottom** | **Flag.** "Move it in from the face" fixes only the mouth case. Near the bottom it sends the user the wrong way. **Proposal:** `The pin's bore would miss the socket — move it toward the socket's middle.` |
| E7 | `The pin is as wide as the socket — use a smaller pin.` | pin ≥ the socket's diameter at the bore | Keep. |
| E8 | `The pin's bore would meet another hole, mortise or pin — bore it from another side, or move it.` | the bore crosses another feature of the socket part | Keep. |

---

## Summary of Claude's flags

- **Real defect:** A7, raw `min`/`max` words in Bored from.
- **Worth changing:** A4/B2 (which face), D2 (units), D6 and E4 ("yet"), E3 (jargon), E6 (wrong-way advice).
- **Minor:** C3, D5. **Optional:** C4, D3.
- **Code nit, no words change:** A3.

No schema change. Every change here is a string or a call to an existing helper.

---

## Rulings (2026-12-17)

The user: "Take all your proposals and build the fixes". Built on branch `pin-copy-1111` (`852bb794`). Taken: A3, A4, A7, C3, D2,
D5, D6, E3, E4, E6. Not taken: the optional C4 and D3 (offered, not proposed), and the rect state's wording (C3's aside).

Built differently from the sheet, by Claude's call (each recorded here for the user's look):
- **B2 kept as `in from the face`.** Its proposal was conditional ("change to match" A4). The rect mortise lines (`mortiseText`,
  fu 711, 1058, 1063, 1064) say the same `…pin 1/2" in from the face` on the mortised part's own line, and there "the face" is that
  line's own mouth face. Changing only the round socket line would split two lines that read alike. A4, the field, is the one that
  needed the socket named, because it sits on the TENON's panel.
- **D6 joined with a dash, not a colon.** The refusal already reads `Can't pin Leg: …`, so a second colon would stack.
- **E3 names all of the conditions:** `A pin is bored across a single hole with no counterbore, open edge or cam — remove the pin.`
  The sheet's words left out the open edge and the cam bore, which raise the same fault.
- **D2 takes the bound as an argument** (`roundPinDrawBound(MAX_DRAW, units)`). Importing `MAX_DRAW` into `tenonText` would have made
  a runtime cycle (`tenonText → tenonJoints → legSockets → tenonText`).
