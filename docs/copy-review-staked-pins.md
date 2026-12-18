# Copy review: the staked pin words (fu 1115)

Built 2026-12-17 from the source at `6b93c959` (production `c12fcc0d`). This sheet lists every string a person reads that fu 1106
(staked pins) added or newly shows. Each one carries its source, where it shows, what makes it show, and Claude's note. A
**proposal** is only a suggestion: the words are the user's call. "Keep" means Claude found nothing to change.

Reply by ID (for example "B2 take it", "E1 keep", "C1: <your words>"). Anything not mentioned stays as it is.

Not under review here: the rect drawbore's own stopped-pin words (`Pin runs`, `Right through`, `Stopped`, `Bore depth`, its
`stops-short` and `breaks-out` sentences). They were approved as drafted in copy review fu 1061 (2026-12-13; this sheet called them drafts in error, corrected 2026-12-18). The round block reuses the labels; E1 and E2 ask
whether the round faults should reuse the sentences too. The fu 1111 words (reviewed today) are unchanged.

The worked example throughout is the dev project `fu 1106 check: staked stool`: three oak legs raked 12°, under a 16 × 16 × 1-1/2
seat, each pinned with a 1/4" pin from a seat edge.

---

## A. The Pin block (Properties → a seated round tenon)

Source: `RoundPin` (`src/panels/RoundTenons.tsx:76–116`), the labels from `DRAWBORE_TEXT` (`rectTenonText.ts:497`), the options
from `roundPinSideOption` (`tenonText.ts:172`).

| ID | Words | Where / when | Claude's note |
|---|---|---|---|
| A1 | `Pin runs` with `Right through` / `Stopped` | on any pinned round joint whose side leaves room to stop (since the final review, ordinary rungs and posts too, not only staked legs) | Keep. These are the rect block's labels, word for word. |
| A2 | `Bore depth` | while the pin is Stopped | Keep (the rect label). |
| A3 | `Length — min end, 5-1/2" deep` / `Width face — max side, 16" through` (the Bored from options) | `deep` while Stopped, `through` otherwise | Keep the words. **Flag (minor, a number not a word):** while Stopped, **every** option shows its side's *default* stop, the current side's included. After you type a Bore depth of 6", the field says 6" and the selected option still says 5-1/2". **Proposal:** the current side's option shows the stored depth; the others keep their defaults. |
| A4 | the `Draw` field is gone on a staked joint | a leg that leans, or a tilted socket | No words. Noted so the absence is seen: nothing says why it is missing. Optional: a one-line note, `A pin bored at an angle takes no draw.` Claude would leave it out (the rect block hides fields without notes too). |

## B. Lines on the cut list and Properties

| ID | Words | Source | Claude's note |
|---|---|---|---|
| B1 | Seat: `…bored across for a 1/4" pin 1" in from the face, stopped 5-1/2" deep from the length min end` | `socketPinWords`, `holeText.ts:161` | Keep. It is the rect mortise line's stop clause, word for word (`rectTenonText.ts:261`), so a seat and a mortised leg read alike. The raw `length min end` is the line style every hole and mortise line uses (`centred 3" from the width min side`); fu 1111's A7 fixed it only in the panel options. |
| B2 | Leg: `…round tenon, 2" long, bored at 12° off square for a 1/4" pin 1" from the shoulder` | `tenonPinWords`, `tenonText.ts:125` | **Flag (small).** "bored at 12° off square" doubles the preposition. Shop talk is "bored 12° off square". **Proposal:** `bored 12° off square for a 1/4" pin…`. A pin that is only *turned* (square to the tenon, swung in plan) reads exactly as before, which is right: at the bench it is square. |

## C. The joint's state (the note at the foot of the Pin block)

| ID | Words | When | Claude's note |
|---|---|---|---|
| C1 | `The pin's bores don't line up.` | now also the usual result of changing a pinned leg's rake, splay or turn (fu 1113: the pins stay where they were) | **Flag (worth changing).** On a staked stool this is what anyone sees after nudging a rake, and the note does not say the cure is one click: choosing the pin again re-bores both halves. **Proposal:** `The pin's bores don't line up — choose the pin again to re-bore them.` It is the one round state, so straight rungs get the same hint; the cure is the same there. If fu 1113 is built later, the hint can go again. |

## D. Refusals (red, under the field; each reads `Can't pin <leg>: <why>`)

| ID | Words | When | Claude's note |
|---|---|---|---|
| D1 | `Can't pin Leg: the pin would run too nearly along the socket to cross it — bore it from another side.` | the pin would run within 45° of the socket's axis; reachable only at the steepest rake the app allows | **Flag (minor).** "too nearly along… to cross it" is a mouthful for a rare message. **Proposal:** `Can't pin Leg: the pin would run almost along the socket — bore it from another side.` |
| D2 | `Can't pin Leg: a pin bored at an angle to the tenon takes no draw.` | a draw on an oblique pin | Keep. The panel can no longer send one (A4; the browser-found fix), so a person should never see it. |
| D3 | `Can't pin Leg: its linked joints would need the pin in two places — pin each joint where the other's pin lines up.` | the existing linked-joints refusal (fu 1111 D7), now also when a linked leg's copy would need its seat pin at an angle in plan | Keep. Claude found no buildable stool that reaches the new cause (part turns are 0/90/180/270), so a new sentence would be written for nobody. If fu 1112 is built, this cause gets its own words then. |

## E. Pin faults (after `— check:` on the seat's line; such a pin draws no bore)

Source: `socketPinFaultText` (`holeText.ts:174–175`). Both are new with stopped pins.

| ID | Words | When | Rect drawbore's (draft, fu 1061) | Claude's note |
|---|---|---|---|---|
| E1 | `The pin stops before it has crossed the socket — bore it deeper.` | a stopped pin ends less than one pin diameter past the socket's far wall | `The stopped pin ends too soon to grip — bore it deeper, past the tenon by at least its own diameter.` | **Flag.** The rule is the rect's, but the round sentence is wrong at the edge: a pin that **has** crossed the socket, but by less than its diameter, is told it "stops before it has crossed". It also does not say how much deeper. **Proposal:** take the rect sentence verbatim. One rule, one sentence, and fu 1061 reviews both at once. |
| E2 | `The pin's bore would leave too little wood past its end — bore it shallower, or right through.` | a stopped pin leaves less than the minimum skin to the far face | `The stopped pin is bored so deep it would break out of the far face — bore it shallower, or right through.` | Keep the meaning, **Proposal:** take the rect sentence, for the same reason as E1. Note that the rect wording says "break out", though it fires on the same thin-skin rule (`MIN_PIN_SKIN`), not only a true breakout. If you prefer the round draft's honesty about thin wood, say "E2 keep" and Claude will propose the same words for the rect fault under fu 1061. |

---

## Summary of Claude's flags

- **Worth changing:** C1 (say how to fix a misaligned staked pin), E1 (wrong at the edge; take the rect sentence).
- **Small:** B2 (`bored 12° off square`), D1 (shorter), E2 (take the rect sentence, or keep and carry to fu 1061).
- **A number, not a word:** A3 (the selected option shows the default stop, not the typed one).
- **Keep:** A1, A2, B1, D2, D3. **Optional, Claude would not:** A4's note.

No schema change. Every change here is a string, or (A3) which number an option prints.

---

## Rulings (2026-12-17)

The user: "Take all your proposals and build the fixes". Built on branch `staked-copy-1115`. Taken: A3, B2, C1, D1, E1, E2. Not
taken: A4's optional note (offered, not proposed). Kept: A1, A2, B1, D2, D3.

Built by Claude's call (recorded for the user's look):
- **E1, E2 share one home.** The rect stopped pin's single-pin sentences moved to `holeText.ts` (`STOPPED_PIN_SHORT`,
  `STOPPED_PIN_DEEP`); `mortisePinFaultText` and `socketPinFaultText` both read them (inv 19), so fu 1061's review of the rect words
  changes both. The rect pair (two pins) sentences stay in `rectTenonText.ts`.
- **A3 also marks the current side `deep`** even when its side would have no default stop, so an option never pairs a stored stop
  with `through`.
