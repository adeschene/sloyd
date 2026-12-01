# Sloyd — Dominos as bought hardware (fu 899)

Date 2026-12-01. **Schema 45** (a mortise's `domino` and a hardware type's `domino` marker). Follows loose tenons (fu 674, inv 71,
`2026-11-30-sloyd-loose-tenons-design.md` §5 C3) and copies the biscuit hardware rule (inv 55, `2026-11-05-sloyd-biscuits-design.md` §7).
The user does not own a Domino joiner and asked for the feature anyway, "go ahead with whatever makes sense" (2026-12-01): every
choice below is Claude's, marked **C-n** in §9 with its cost if wrong.

## 1. What and why

A Festool Domino is a loose tenon you BUY: a beech slip of a fixed catalogue size (thickness × width × length), set into two mortises
the machine cuts. Today Sloyd lists every loose tenon as **cut stock** (the cut list's Loose tenons block, a Buying piece with a planing
note; loose tenons spec C3). For a Domino joint that is wrong twice: nobody mills a Domino, and the planner never plans one (its sizes
come from router-bit thicknesses and "as wide as the rail allows").

This round: the Loose tenons section can plan a **Domino size**; a joint so planned is counted on the **Hardware** list, one Domino per
mortise pair, by size, like biscuits; it leaves the cut list and Buying.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) Plan a loose-tenon joint at a chosen Domino catalogue size: the mortises take the Domino's section and half its length each.
- (G2) Count those joints' Dominos on the Hardware list per size (every copy, hidden parts included, inv 43/55); price and packs come
  from an ordinary hardware type the planner creates, marked with the size.
- (G3) A Domino pair is not cut stock: no Loose tenons cut-list row, no Buying piece.
- (G4) Plans and Properties name it a Domino.
- (G5) A Domino-free document is byte for byte as before (no `domino` key anywhere; schema bump only).

**Non-goals**
- DF 700 sizes (8×80 … 14×140). The catalogue table is one list; adding a row is a later, small change (follow-up).
- An Auto Domino size. The user picks one size per action, like a picked biscuit.
- Round-ended mortises (fu 898): the mortise stays inv 67's rectangle, as wide as the Domino.
- Weighing a Domino at beech (hardware weight is fu 522): the fill stays inv 63's equal-volume swap at part A's material.
- Generate and joinery authoring Dominos (fu 905).
- The mortise width settings (the machine's middle and wide settings for slop): the mortise is cut TIGHT, width = the Domino's.

**Anti-goals**
- Recognising a Domino from a mortise's SHAPE. A shop-made 5/16" tenon that happens to measure 8 × 22 × 50 mm is not a Domino. The size
  is DECLARED on the mortises (inv 55's biscuit rule).
- A silent miscount: a pair whose halves disagree is never counted as a Domino (§5).
- Losing a joint's Domino-ness to an edit: a Domino mortise is read-only (§7), so its numbers always match its declared size.

## 3. The catalogue — `dominos.ts`, the ONE table

```ts
export type DominoSize = '4x20' | '5x30' | '6x40' | '8x40' | '8x50' | '10x50';   // the DF 500 range
export const DOMINOS: Record<DominoSize, { t: number; w: number; l: number }>;     // millimetres
```

Values (mm, thickness × width × length): 4 × 17 × 20, 5 × 19 × 30, 6 × 20 × 40, 8 × 22 × 40, 8 × 22 × 50, 10 × 24 × 50.
All six confirmed 2026-12-01 against Festool USA's catalogue and product pages and Lee Valley / Rockler / Grizzly listings
(4 × 17 × 20 Lee Valley ZA495661; 6 × 20 × 40 Festool 2024 catalogue; 8 × 22 × 40 Festool D 8x40/130 BU). Festool notes a Domino is
about 2 mm shorter than its nominal length (glue room): the model keeps the NOMINAL length, its mortises `l/2 + c` deep each, which
is the machine's own plunge for that size plus inv 67's clearance. Stored lengths are inches (inv 52); the table
converts once. Names print in mm in every project, imperial too: a trade size (inv 52's "imperial on purpose"), `Domino 5 × 30`.

## 4. What is stored (schema 45)

- `Mortise.domino?: DominoSize` — present only on a mortise the planner made for a Domino, on BOTH halves of the pair. Joins
  `MORTISE_FIELDS` (inv 40) and the optional-by-name keys of `mortiseValues` (so a Domino-free mortise's comparable string is unchanged).
- `HardwareType.domino?: DominoSize` — the marker; ONE type marked per size (as `biscuit`).
- Migration 44→45: no step (absent is none). The loader's gate accepts exactly the six sizes: a mortise naming any other string is
  DROPPED (malformed, the biscuit slot precedent), a marker's unknown size is dropped from the type (the type kept).
- **Harm one version back:** a 44 build does not know either key: it drops them on load and the next autosave erases them, so every
  Domino joint turns back into cut stock and the marked type into an unmarked one. A 45 file must be refused by a 44 build. Rolling back
  past this round refuses every project saved at 45: export first. `docs/versioning.md` gets the row.

## 5. Which pairs are Dominos

`looseTenonJoints` (THE recogniser, inv 71) is unchanged: it pairs by geometry. One home decides which pairs are Dominos:
`dominoOf(flat, j, k): DominoSize | null` in `looseTenons.ts`, beside `looseTenonOf`. A recognised pair is a **Domino pair** when:

1. BOTH mortises carry the same `domino`, AND
2. the section matches the table EXACTLY (T and W, either pairing, to 1e-9, as the recogniser's own section test), AND
3. each mortise's depth is at least `l / 2` (each half can take its half of the Domino).

Anything else (one half marked, two sizes, a hand-edited file whose numbers disagree with its mark) is an ordinary loose tenon and
stays cut stock — honest, never a guess (C4, C10). The mark is a declaration; the shape only CONFIRMS it, it never creates one.

**A Domino's length is the table's, never the depths'.** For a Domino pair `looseTenonOf` returns `L = l` (and T, W from the table), so
the drawn halves, the fill and every reader agree whatever the clearance: the clearance depends on the display units
(`mortiseClearance`: 1/16" imperial, 2 mm metric) and a units switch moves no stored number (inv 52), so the stored depths keep the
clearance they were planned with. That is still a valid mortise, a hair deeper or shallower than a fresh plan's, and condition 3
holds either way (C10).

## 6. The planner

`LooseFields` gains `domino: DominoSize | null` (`null` = shop-made, today's behaviour, byte for byte). With a size:

- `T`, `W` are the table's; the half-depth `h = l / 2` on both sides, the stored depth `h + c` (`mortiseClearance`), so
  `looseTenonOf`'s `L = da + db − 2c` is exactly the Domino's length. Thickness, Width and Depth fields are ignored (hidden in the panel).
- Count stays Auto or typed; spacing, stops, centring, every decider, links, definitions and the assertion are `looseTenonPlan`'s
  own, unchanged. Too thin (the across) and too short (the run) apply with the Domino's T and W.
- **Too shallow, a Domino's own check:** the generic `h < hMin` cannot fire (the smallest half-depth, 10 mm, is above it) and the Auto
  depth cap does not run for a fixed depth. So a Domino joint is SKIPPED, before any decider, when either part's extent along its
  mortise axis is less than `l/2 + c + wall`, with its own reason naming the size and the need (`Leg is too thin for a Domino 8 × 50
  (needs 1-1/8")`) (C11).
- **The corner rule never shortens a Domino.** Step 7 (`corners()`) shortens two planned mortises meeting square inside one part (a
  leg taking two rails at one height, the textbook case). A Domino cannot be shortened — it is bought at its length. Where the corner
  rule would shorten a Domino mortise, the LATER joint (the corner rule's own order) is SKIPPED with a reason naming the meeting and
  the remedy (`its Dominos would meet the <other> joint's inside <part> — pick a shorter size`); the earlier joint is planned (C12).
- Every planned mortise carries `domino`.
- **The hardware type**, in the SAME `edit()` (inv 55's rule for biscuits): reused when one is marked with the size, else a new
  `Dominos 5 × 30` (`uniqueName`), pack 100, no price, marked.

**Again** (`looseAgainPlan`, fu 901) re-plans a Domino joint AT ITS SIZE (both old halves marked alike; the panel's own pick does not
override it, as Again keeps the old Thickness). A mixed or unmarked joint re-plans as the panel says. **Remove** is unchanged; the type
stays (the user may delete it once nothing uses it).

## 7. Readers

- **Cut list and Buying:** `looseTenonsOf` skips Domino pairs; the block is absent when every pair is a Domino (G3). The rest of the cut
  list (and `jointFills`' weight, inv 63) is untouched.
- **Hardware** (`hardware.ts`, inv 55): a marked type gets one derived line, holder `Domino joints`, the PAIRS of its size from
  `looseTenonJoints` + `dominoOf` (every copy, hidden too), memoised per document, gated: no marked type, no recogniser run.
  `hardwareUsedBy` adds one while ANY mortise of that size is stored, joined or not, so the delete refusal protects it.
  **PROHIBITION (inv 55 widened): never store a Domino count; it is computed only in `hardware.ts`, and its size is declared on the
  mortises, never recognised from their shape.**
- **Properties:** a Domino mortise's row says `for a Domino 5 × 30 into <partner>`; it is read-only, paired or not (the store refuses
  its edit with one sentence, as `LOOSE_MORTISE_LOCKED`); Remove still works.
- **Plans:** membership comes from `slotJointKeys.ts` `copyJoints`, which gains a kind `'domino'` (family `mortise`), chosen there
  through `dominoOf` where `looseTenonJoints` already runs; the line is printed per part by `featureKeys.ts` through
  `looseTenonKeyText` (`looseTenonText.ts`), which names the size for a `'domino'` member: `Domino 5 × 30, <n> mortises`. The `same`
  grouping text carries the size, so a Domino member never merges with a shop-made one. A part's key never reads its own mortise's
  mark directly (a half-marked pair prints as a loose tenon, matching the cut list).
- **Panel** (`LooseTenons.tsx`): a `Tenon` select above the fields, `Shop-made` (default) then the six sizes; with a size, Thickness,
  Width and Depth hide and Count stays.

## 8. Invariants

Inv 71 gains the Domino clause (stored size on both halves, `dominoOf` the ONE decision, read-only); inv 55 gains the Domino count and
its PROHIBITION (§7). Full text in `docs/invariants.md`, condensed in `CLAUDE.md`.

## 9. My calls, and what each costs if wrong

- **C1, declared, not recognised** (§2 anti-goal). Mirrors biscuits. *Cost:* a schema bump.
- **C2, DF 500 sizes only.** The common machine; DF 700 widths not confirmed. *Cost:* a DF 700 user types a shop-made size; adding rows
  later is small.
- **C3, the mortise is cut tight and square-ended.** Width = the Domino's; round ends are fu 898. *Cost:* drawings show square ends.
- **C4, a mixed pair is shop-made** (§5). *Cost:* none reachable through the UI (the planner marks both, Properties is locked).
- **C5, a Domino mortise is read-only even unpaired.** Its numbers always match its size. *Cost:* a resize means Remove and plan again.
- **C6, pack 100, no price** for the new type (the biscuit precedent; Festool packs vary by size). *Cost:* the user edits the pack.
- **C7, weight unchanged** (part A's material, not beech). *Cost:* a mixed-wood joint's weight is off by the Domino's density difference,
  grams.
- **C8, names in mm in an imperial project** (a trade size). *Cost:* none; it is what is printed on the box.
- **C9, Again keeps a Domino joint's size.** *Cost:* changing size is Remove then plan.
- **C10, the mark is confirmed by the section and a minimum depth, and a Domino's length is the table's** (§5; builder check Q2). A
  units switch cannot un-Domino a joint, and a lying file cannot count a Domino that does not fit. *Cost:* a hand-edited mismatch
  silently lists as cut stock (no fault note); only a hand edit reaches it.
- **C11, a Domino-specific too-shallow skip** (builder check Q3). *Cost:* one more sentence in the copy review.
- **C12, skip rather than shorten or shift at a corner** (builder check Q1). Shifting rows is fu 903's offset; shortening would count a
  Domino that cannot fit. *Cost:* a leg with two rails at one height needs a shorter size (an 8 × 40 instead of an 8 × 50 usually
  clears a 1-3/4" leg), the skip says so.

## 10. Left to the builder

File layout inside the homes named above; the exact strings (a copy review follows, as every round); test fixtures; whether `dominoOf`
is memoised with the recogniser's run in the cut list (one recogniser run per cut list, as today).

## Amended (build) — 2026-12-01

The build and its reviews found places where this text disagrees with itself or with what was measured; the code follows these lines,
which govern over the sections above:

- **DA-R1 (C12, §9):** the cost line is corrected. Measured: on a 1-3/4" leg with centred 3/4" aprons, BOTH the 8 × 40 and the 8 × 50
  meet; a 2-1/4" leg splits them. "An 8 × 40 instead of an 8 × 50 usually clears a 1-3/4" leg" does not hold; the skip sentence says
  "pick a shorter size" and a shorter one may be needed, or a thicker leg.
- **DA-R2 (§6, C9):** Again keeps a size only when BOTH sides hold old mortises and ALL of them are marked alike (the spec's own
  sentence; an earlier build kept a lone half's size, withdrawn in review). A lone half or a mixed joint re-plans as the panel says.
- **DA-R3 (§6, C12):** a mixed Domino / shop-made corner skips the LATER joint in the corner rule's order, rather than shortening the
  shop-made side (conservative, as "never shorten a Domino").
- **DA-R4 (§7):** `dominoMortiseRow(size, partner, via?)` (the size first: the printed `5 × 30` needs it; `via` names a linked copy's
  holder), `dominoUnpairedRow(size)` for an unpaired mortise, and `dominoKeyText(mortises, units)` for the Plans line; the Plans group key
  carries the size only once `dominoOf` has said Domino, so a hand-made mixed joint does not split its shop-made line.
- **DA-R5 (§7):** `dominoName` is EXPORTED (the panel's `Tenon` select reads it for its options); it was private until a production
  importer existed (the exports guard).
- **DA-R6 (§7, C5):** "read-only" means PROPERTIES edits (`updateMortise` refuses, `DOMINO_MORTISE_LOCKED`, after the paired loose lock).
  Other write paths (Stretch, resize, write-back) keep a mortise's section and depth, and `dominoOf` re-confirms both on every read, so
  nothing counts a Domino that does not fit; a future feature that resized mortises would list the joint as cut stock (honest, never a
  miscount).
- **DA-R7 (§7):** the `Tenon` select clears the hidden Thickness, Width and Depth fields' parse errors when a size is picked (their values
  stay in state and return on Shop-made); a hidden field never blocks the buttons.
- **DA-R8 (§5):** the brief's "one half swapped to the other pairing" case is unreachable (it breaks the mouths' coincidence, so the
  pair is not recognised); only the both-swapped case exists and is tested.
- **DA-R9 (§5, final review):** the code now matches "a Domino's length is the table's": `looseTenonHalves` and `looseFills` read the
  engaged depth `h = l / 2` for a pair `dominoOf` names (a shop-made pair keeps `depth − c`, byte for byte), so a units switch (1/16" vs
  2 mm clearance) changes nothing drawn or weighed. The build had read `depth − c` for Dominos too.
- **DA-R10 (§6 C12, DA-R3, final review):** where the skipped LATER joint is SHOP-MADE and it is the earlier joint's Dominos that cannot be
  shortened, the reason is `looseMeetsDomino(other, part)` (`would meet the <other> joint's Dominos inside <part>`), not `dominoWouldMeet`
  (whose "its Dominos … pick a shorter size" is wrong for a joint with none). A Domino later joint keeps `dominoWouldMeet`. Copy to fu 915.
- **DA-R11 (§3, final review; CLAUDE.md's `→ units` edge rule):** `dominos.ts` prints nothing, so it does not import `units`: `dominoDims`
  divides by a literal 25.4 (`holes.ts`' `mm` precedent, the same number as `parseLength`'s `n / MM_PER_INCH`). `DOMINO_SIZES` is derived
  from the table's keys (table order), so a size added to the type and the table cannot miss the loader's gate. The Materials dialog notes a
  marked type `Counted from the Domino joints` (`DOMINO_TYPE_NOTE`, as the biscuit note; copy to fu 915).
- **DA-R12 (copy review, fu 915, the user's "use your suggestions"):** the strings A–D of fu 915's status; in particular §7's Plans line is now `Domino 5 × 30, <n> mortises` (no depth), and a Domino mortise's bench line names the size in place of its section and depth when the section matches.
- **DA-R13 (after the round):** C2 superseded by fu 916 (`2026-12-01-sloyd-domino-df700-design.md`, schema 46): the DF 700 range is in the table; and the two remaining skips name the Domino (fu 919: too thin across; fu 920: too short, run and count).
