# Hardware weight, biscuit weight and typed glue allowances (fu 522, 835, 557) — schema 53

Branch `followups-2026-12-10f`, after the round's no-schema commits (so every commit before this one is a free rollback).
The user's rulings 2026-12-10 (recorded in each entry): 522 a type in use with no weight makes every total partial and NAMES it
(inv 63's rule for a material with no density); 557 typed per project beside Saw kerf; 835 with 522.

## 1. Schema 53 — one bump, two harms (argued separately)

- `HardwareType.weight?: number` — POUNDS per piece, finite and > 0; absent = no weight (never stored 0). Harm a v52 build would do:
  `validateHardwareTypes` rebuilds each type field by field and drops `weight`, and its next autosave erases it: every total
  silently goes back to `not counting <type>` with the user's numbers lost.
- `SloydDocument.stock.glueWidth` / `stock.glueLength` — inches, the glue-up allowances (today `GLUE_WIDTH_ALLOWANCE` 1/8",
  `GLUE_LENGTH_ALLOWANCE` 1"). Absent or invalid on load → the defaults (as `kerf`). Loader bounds: finite, `glueWidth` in [0, 1),
  `glueLength` in [0, 12); outside → the default (as kerf's "a typo, not a saw"). Harm a v52 build would do: the loader rebuilds
  `stock` key by key (`stock: { kerf }`), dropping both; the next autosave erases them and Buying's glue-up strips silently change size.
- `CURRENT_VERSION` 53; no step (absent defaults). `docs/versioning.md` row 52→53.

## 2. Per-piece mass text (`units/quantity.ts`, the ONE home, inv 52's rule for mass)

`massEachText(pounds, units)` and `parseMassEach(text, units)`:
- Imperial: under 1 lb prints ounces (`2 oz`, `0.5 oz`: at most one decimal, trailing zero trimmed), else pounds (`1.5 lb`, at most
  two decimals trimmed). Metric: under 1 kg prints grams (whole grams; one decimal under 10 g: `3.5 g`), else kg (two decimals trimmed).
- Parse: a number with an optional unit `oz`, `lb`, `g`, `kg` (case-insensitive, space optional); a BARE number is oz (imperial)
  or g (metric). Refused (null), never clamped: empty, non-finite, ≤ 0, or over 100 lb (a typo bound).
- TDD hardest (round trips, each unit, bare numbers per units, the bound, rounding at the boundaries).

## 3. The hardware term (`weight.ts`, inv 63's ONE home; counts from `hardware.ts`, inv 55's ONE counter)

`hardwareWeight(doc: SloydDocument): WeightSummary` over the STORED document (`hardwareTotals` must not read a flat one):
Σ `total × weight` per type; a type in use with no `weight` → its NAME in `unweighed`. Two kinds are NEVER weighed as hardware
(no term, never named), because their wood is already weighed (Claude's call, recorded): a DOMINO-marked type (inv 63 swaps the
mortise volume for the tenon's, `looseFills`) and a DOWEL-marked type (holes are ignored in weight, so the bored wood stands in for
the dowel; adding it would count it twice). The Materials dialog shows no weight field for those two (§6).

`weight.ts` stays free of `units`. `unweighed` now carries two kinds of name: a material id (no density) and a hardware type name
(no weight); the summary keeps them apart: `WeightSummary.unweighedHardware?: string[]` (type names, `doc.hardwareTypes` order).

## 4. Where the totals change

- Cut list project line and the Plans weight line: wood (`weightOf`, unchanged) PLUS `hardwareWeight`. Wording: the existing
  `not counting Ash (no density)` gains `… and Hinge (no weight)`; with only hardware unweighed, `not counting Hinge (no weight)`;
  `not known` only when NOTHING at all is weighed. Draft words, copy review fu 1013.
- Inv 63 amended: "the cut list's total is exactly the sum of its groups" becomes: the WOOD total is the sum of its groups; the
  project line adds the hardware term. `weightByMaterial`, `stockWeight(s)` and every Buying note: unchanged (fu 522: Buying does not
  change).
- Properties' selection weight: the selection's wood PLUS the hardware its own holders carry — the selected parts' and selected
  assemblies' stored entries (typed counts and hole-linked counts, assembly placements as `hardwareTotals` counts them), computed
  in `hardware.ts` (inv 55). The DERIVED joint lines (biscuits, Dominos, dowels) belong to the project, never to a selection
  (Claude's call: a biscuit belongs to a pair, not a part). A selected holder's type with no weight names it, as above.

## 5. Biscuit weight (fu 835)

- The slot's wood comes off its part: every FAULT-FREE biscuit slot (miter `biscuit` slots and face `biscuitSlots`, paired or not)
  is a `material: null` fill (fu 794's path: `fillDelta` subtracts it at the part's density, `weightByMaterial` sums hold). Its volume
  is the AREA of the DRAWN lens polygon (`biscuitLens(…, 'drawn')` / `faceBiscuitLens`'s drawn lens, inv 68: what is cut away reads
  the drawn lens) × the slot's kerf width. The `isBiscuitSlot` skip in `splineFills` goes; inv 63's "never a biscuit" clause amended.
- The biscuit itself: its marked type's per-piece `weight` through §3 (a biscuit type with no weight is named). A biscuit PAIR whose
  size has no marked type (hand-made slots; the planners always add one) names `#20 biscuits` in `unweighedHardware` — never silent.
- MEASURE and record: the net change on a biscuited frame (expected ≈ −1 g a joint at the default display precision).

## 6. UI

- Materials dialog, Hardware rows: a `Weight each` field (draft label) after Price per pack, through the draft model
  (`hardwareTypesDraft.ts`: a new `HardwareField` `weight`, empty = absent, refused text keeps the row's error as the other
  fields do); hidden for a Domino- or dowel-marked type. Every field-by-field copy site carries `weight`: `validateHardwareTypes`,
  `sameHardwareType`, `fromDraft`, `newDowelType`, the biscuit planners' constructors, `HARDWARE_PRESETS` (no weight), every path
  that copies hardware types.
- Cut list panel, beside Saw kerf (inside the same `EditLock`): `Glue-up width allowance` and `Glue-up length allowance`
  (`DimensionField`, inv 5; min 0, max 1/2" and 6"; refused outside, never clamped). Store actions refuse what the loader would not
  keep. `gluePlan` and the `too long to glue up (strips need 1" to trim)` note read the document's values.

## 7. Not done

Buying (fu 522: unchanged). A biscuit default weight (no beech density in the catalog to derive one from; inventing a number is
refused by the rules). Hardware in `tipDensities` (the tip check weighs wood only).

## Amended (build), 2026-12-10

- **§4 vs §5, a contradiction, put to the user as a ruling:** §4 says every Buying note is unchanged, but §5 requires the
  `weightByMaterial` sums to hold (inv 63: they sum to `weightOf`). Buying's "In the finished piece" note reads `weightByMaterial`,
  so it drops by the biscuit slots' wood (1.0–3.1 g a joint). Built as §5 has it (keeping the note unchanged would break the sum);
  Buying still adds no hardware. Kept, Claude's call under the user's "use your best judgement" (fu 835, fu 1013).
- **§5's "≈ −1 g a joint" was wrong:** it holds only for #0 in pine. Measured: −1.04 (#0), −1.45 (#10), −1.97 (#20) g a joint in pine;
  −1.64 / −2.28 / −3.10 in oak; no project line moved at display precision. The drawn lens is 0.989–0.992 of the exact segment.
- **§2's "at most one decimal" printed a #0, H9 or FF biscuit (about 0.04 oz) as `0 oz`**, which §2's own parser refuses. A weight
  each under 0.1 now reads `under 0.1 oz` / `under 0.1 g` (`formatWeight`'s rule).
- Implementer's calls, accepted at review: the glue keys are ALWAYS stored in `stock` (as `kerf`), and `GLUE_WIDTH_ALLOWANCE` /
  `GLUE_LENGTH_ALLOWANCE` are deleted; a selection counts each covered OCCURRENCE once (an assembly nested twice in a selected one
  counts twice, as `hardwareTotals`); the Weight each field landed with the mass text (the exports guard needs a production importer);
  Properties' wording is unchanged when no hardware is left out.
- Mutation-checked at review: `weighsAsHardware` (red), the project line's hardware term dropped (red), hardware folded into the wood
  sum (red). `unmarkedBiscuitNames`' early gate survives as an equivalent mutant: it only skips work (no slot of an unmarked size
  means no pair of it).
