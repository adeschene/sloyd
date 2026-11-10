# Face-frame biscuits, FF and H9 (fu 848, fu 834's half) — design

Date: 2026-11-10. Follows butt biscuits (fu 832, `2026-11-06-sloyd-butt-biscuits-design.md`, BB-R1–R29, deployed `5aec920d`) and
biscuits on miters (fu 769, `2026-11-05-sloyd-biscuits-design.md`, BI-R1–R17). Read both first: this round adds two sizes to their
ONE size table and changes no slot shape, lens, joint, count or planner step.

The user asked to skip the brainstorming questions (2026-11-10). Every choice below is my call, marked **C-n** in §9 with what it
costs if wrong.

## 1. What and why

A face frame's rails are commonly 1 1/2" to 2 1/4" wide. Biscuit the joints offers #0, #10 and #20, all cut by the standard 100 mm
blade, and a #0 needs a run of 2.386" (its 2.136" chord plus the 1/8" allowance at each end), so every such rail end is SKIPPED as
`too narrow` (fu 848, measured). Shops biscuit face frames with SMALLER blades and biscuits:

- **FF** (Porter-Cable's face-frame biscuit, cut by the 557's 2" blade): about 30 × 13 mm, sold for stock 1 1/2" and wider.
- **H9** (Lamello's, cut by a 78 mm, 3 mm-kerf cutter on the Top 21 or Classic X): 38 × 12 × 3 mm.

Sources: Wikipedia, *Biscuit joiner* (FF 30 × 13 mm; the standard 100 mm blade); Burns Tools / Carbatec (Porter-Cable 883099, the
2" FF blade); Beaver Tools (Lamello H9 biscuits 38 × 12 × 3 mm; cutter 132009, 78 mm, 3 mm kerf). Neither maker publishes a depth
setting (C2).

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) Two sizes, `'FF'` and `'H9'`, in the ONE size table (`biscuitModel.ts`), each with its OWN blade radius and kerf: the table
  stops assuming one 100 mm blade (C1).
- (G2) Both planners (Biscuit the miters, Biscuit the joints) take them when the user PICKS one in Size. Auto is unchanged (C3).
- (G3) An FF fits a 1 1/2" rail end ↔ stile edge; an H9 a 2" one (§5, measured by the builder).
- (G4) Every reader that names, counts, buys, draws, lists or keys a biscuit size reads the new two right (§6).
- (G5) **A project with no FF or H9 slot is byte for byte as before**, in every reader, at schema 44 (only `version` differs).
  Every existing size's numbers, lens, stops, Auto choice and text are unchanged (the miter lens identity pins, the fault snapshots,
  every `biscuits*` and `butt*` test).

**Non-goals**
- Other sizes of fu 834 (S6, Duplex, Lamello P-System clips): their own round.
- A shop setting for "the joiner I own" (C3 explains why Auto still doesn't pick these).
- Doubled rows (fu 833/851), re-planning (fu 836/852), an off-centre fence (fu 850).
- Generate or joinery authoring biscuits (fu 839/854): `DESIGN_SCHEMA` byte-identical (fu 322).

**Anti-goals**
- Auto mixing blades. A plan that puts FF in one joint and #20 in the next asks for two machines nobody notices they need (C3).
- Silently losing a slot on an older build (§4: the schema bump).
- Loosening any fault rule to make a small biscuit pass. The new sizes pass the existing rules by their own numbers or not at all
  (inv 68, 70 PROHIBITIONs).

## 3. The size table (`biscuitModel.ts`)

Today: `TABLE: Record<BiscuitSize, { L, W, T, depth }>` (mm) and ONE `BLADE_RADIUS` (50 mm); `long` is the 50 mm blade's chord at
`depth`, `short` is `T`.

New: each row carries its blade radius `r` and its kerf `k` (the slot's `short`; for the three standard sizes `k === T === 4`, so
their numbers are bit-for-bit unchanged):

| size | L × W × T (mm) | blade r (mm) | kerf (mm) | depth (mm) | chord `long` (derived, mm / in) |
|---|---|---|---|---|---|
| `'0'`  | 47 × 15 × 4 | 50 | 4 | 8    | 54.26 / 2.136 (unchanged) |
| `'10'` | 53 × 19 × 4 | 50 | 4 | 10   | unchanged |
| `'20'` | 56 × 23 × 4 | 50 | 4 | 12.3 | unchanged |
| `'H9'` | 38 × 12 × 3 | 39 | 3 | 6.5  | 2√(2·39·6.5 − 6.5²) ≈ 43.10 / 1.697 |
| `'FF'` | 30 × 13 × 4 | 25.4 | 4 | 6.75 | 2√(2·25.4·6.75 − 6.75²) ≈ 34.49 / 1.358 |

- `long = 2√(2·r·depth − depth²)`, the same formula with the row's own `r` (for `r = 50` the expression must stay EXACTLY today's,
  `2 * Math.sqrt(2 * 50 * t.depth - t.depth * t.depth)`, so the doubles do not move; pin it).
- `short = k / 25.4` (today `T / 25.4`; equal for the three).
- Each new row passes `biscuitMisfits` by its own numbers: `long ≥ L` (43.10 ≥ 38; 34.49 ≥ 30), `depth ≥ W/2` (6.5 ≥ 6; 6.75 ≥ 6.5),
  `short ≥ T` (3 ≥ 3; 4 ≥ 4), `depth < long/2`. The builder asserts this in a test per row.
- `BLADE_RADIUS` stays the 50 mm constant for `BISCUIT_ARC_STEP` only (`miterSlots.ts`): the floor arc's radius is already derived
  per slot (`biscuitArcRadius(long, depth)`, which for a planned slot equals its row's `r`), and a fixed angular step on a SMALLER
  radius has a smaller sagitta, so sampling stays at least as fine and every existing lens stays byte for byte. Rename nothing; add
  a comment saying why the constant is not per size.
- `BISCUIT_SIZES` (every valid size; the loader's list) becomes `['20', '10', '0', 'H9', 'FF']`. A new `AUTO_BISCUIT_SIZES =
  ['20', '10', '0']` is Auto's order; every Auto loop that walks `BISCUIT_SIZES` today walks `AUTO_BISCUIT_SIZES` (C3).
- `BiscuitSize` (`types.ts`) gains `'H9' | 'FF'`.

## 4. Schema 44 (the harm that sets the bump)

A schema-43 build DROPS a miter slot whose `biscuit` is outside its three sizes (`document.ts` ~844), drops a face slot likewise
(~882), and its hardware loader keeps a type's `biscuit` marker only for its three sizes. So a 43 build opening a project with an FF
slot loses the slot silently, the next autosave erases it, and the marked type's count and delete protection (BI-R17) lapse. That
is the refusal gate's case: `CURRENT_VERSION` 44, a v43→v44 step that adds nothing (absent fields default; the new values are
content, read only by the new table). `docs/versioning.md` gets the row; the rollback line names `9f20152f` (`index-DuXjTVaW.js`, schema 43) as the nearest refusing
boundary. Rolling back past this round refuses EVERY project saved at 44,
with or without an FF slot: export first (the usual cost).

## 5. The planners

### 5.1 Size

Both panels' Size selects list, smallest first: `Auto`, `FF`, `H9`, `#0`, `#10`, `#20` (today `Auto, #0, #10, #20`). A picked size
plans exactly as a picked #0 does today: one size per action, every joint judged at that size (BI-R9's rule, BB's skip-and-name).

### 5.2 The stop allowance for a small blade (C4)

Both planners stop a slot `allowance` (1/8"; metric 3 mm) past the lens's last contact at each run end (`autoStopNeed + allowance`,
rounded UP). With it an FF needs 1.358 + 2 × 1/8 = 1.608" and misses a 1 1/2" rail. Porter-Cable sells FF for 1 1/2" and up, which
leaves about 1/16" a side. So **for `'FF'` and `'H9'` the allowance is the WALL** (`AutoRules.wall`: 1/16", metric 2 mm), the
margin both planners already keep everywhere else; **in a metric project, 1 mm** (one grid step: the 2 mm metric wall would round
each stop to 2 mm and leave 38.1 − 4 = 34.1 mm, under FF's 34.49 mm chord, so FF would miss the 1 1/2" rail in metric only; builder
check Q1). Expected (the builder MEASURES these before writing a test, and a number that
differs comes back as a finding, not a changed expectation):

| joint | FF | H9 | #0 (unchanged) |
|---|---|---|---|
| 1 1/2" rail end ↔ 1 1/2" stile edge, 3/4" stock | fits, one biscuit (imperial: need ≈ 1.358 + 2 × 1/16 = 1.483", 0.017" to spare; metric: 34.49 + 2 × 1 = 36.49 mm of 38.1) | too narrow (need ≈ 1.822") | too narrow (2.386") |
| 2" rail end ↔ stile edge | fits | fits | too narrow |
| 2 1/2" rail end ↔ stile edge | fits | fits | fits |

The rule lives in ONE place: a helper `allowanceFor(rules, size)` beside `AUTO_IMPERIAL` / `AUTO_METRIC`, read by both planners'
stop sites (`biscuits.ts` ~173 and ~443). The three standard sizes read `rules.allowance` exactly as today.

### 5.3 Too narrow on Auto names the small sizes (fu 848's "name the floor")

When Biscuit the joints runs on Auto and a joint's LAST reason (at #0, Auto's last size) is too narrow (`buttTooNarrow`: the run
between the stops cannot hold the chord), the skip reason adds where to go next: today's `the joint is 2" long, and a #0 biscuit
needs 2-7/16"` becomes `the joint is 2" long, and a #0 biscuit needs 2-7/16" — pick FF or H9 in Size`. Decided by a FLAG on the
layout's result (`buttLayout` returns which check failed, e.g. `{ why, narrow: true }`), never by matching the text. Only on Auto,
only for that reason (a part too thin, a joint too thin, too short for a typed count, in the way: no tail; FF has the same 4 mm
kerf, so a too-thin joint would not be helped). The words are a draft for the next copy review.

**Not in Biscuit the miters** (builder check Q2): it has no per-joint too-narrow skip; on Auto it refuses the whole action with
`biscuitTooSmall` for two causes it does not tell apart (no place across the joint, or the run too short). Splitting that refusal
is out of scope; a picked FF or H9 still plans on miters (§5.1).

### 5.4 Count, spacing, marked type

Auto Count's spacing (6" end joints, 8" edge joints) and the 1/4" least gap are unchanged and size-free. The marked hardware type
per size used is made in the SAME `edit()` as today (BB-R14), named `FF biscuits` / `H9 biscuits` (§6), pack 100 (C5).

## 6. Every reader of a size

The site walk (the builder greps `BiscuitSize`, `BISCUIT_SIZES`, `biscuitSpec`, `#${`, `BISCUIT_SIZE_LABEL`, `biscuit:` and the
hardware `biscuit` marker; this list is the floor, not the ceiling):

- **The label.** Today the text builds `#${size}` in about ten places (`biscuitText.ts`: the slot noun, the Plans key, the type name,
  too small / too short / too narrow / too thin, the planner notes, …). One helper, `biscuitSizeLabel(size)` (`'#0'`, `'#10'`, `'#20'`,
  `'FF'`, `'H9'`), in `biscuitText.ts` beside `BISCUIT_SIZE_LABEL` (which it reads), and every site goes through it. The three
  standard sizes print byte for byte as before. `FF biscuit slot`, `Biscuit slot FF` (Plans key), `FF biscuits` (type name),
  and the article: `a #0`, `an FF`, `an H9`. The sites (builder check): with an article, `biscuitText.ts` `biscuitTooSmall` (~192),
  `buttTooNarrow` (~281), `buttPartTooThin` (~285), `buttTooThin` (~289), which take `biscuitSizeWithArticle(size)` (`a #0`, `an FF`,
  `an H9`); without one, the slot noun (~22), the Plans key (~98), the type name (~165), `biscuitTooShort` (~195), `buttTooShortFor`
  (~297), `buttBiscuitedNote`'s inline map (~329) and `BISCUIT_SIZE_LABEL` (~234). The builder greps again for any `#${`.
- **The size ordering of the planner's used sizes** (`biscuits.ts` ~579 walks `BISCUIT_SIZES` to order the sizes used, not as Auto): it
  keeps the FULL list.
- **Loading.** `validateMiterSlots`, `validateBiscuitSlots`, the hardware type's `biscuit` marker: all read `BISCUIT_SIZES`, so the
  new two are kept at 44. No loader change beyond the list.
- **Faults.** `biscuitMisfits` reads `biscuitSpec(size)`: the new rows' own numbers (§3).
- **Recogniser and count** (`biscuitJoints`, `hardware.ts`): a pair is the same size, any size. Unchanged code.
- **Cut list, Plans key, diagram note, Properties row, joint checks' words:** through the label.
- **Buying:** pack 100, like the others (C5).
- **Weight:** unchanged (inv 63: slots take no weight).

## 7. Verification

- Unit (tests first, each mutated as CLAUDE.md asks): the table rows and `biscuitMisfits` per new row; the three old rows'
  `biscuitSpec` bit for bit against a snapshot recorded BEFORE the change; `allowanceFor`; §5.2's table through `buttBiscuitPlan`
  (imperial AND metric); a mitered 1 1/2" frame with FF through `biscuitPlan`; Auto never choosing FF or H9; the skip tail on Auto
  only; the label at every site; load at 44 keeps FF/H9 slots and markers; a 43 file loads as before; `CURRENT_VERSION` 44 and the
  v43 → v44 step; G5 (a project with no new size: every snapshot and identity pin unchanged).
- Browser (dev server, the user's Chrome): a face frame with 1 1/2", 2" and 2 1/2" rails, Biscuit the joints at Auto (the 1 1/2"
  and 2" skipped with the new tail), at FF (all three), at H9 (2" and 2 1/2"); the slots by eye in X-ray (a visibly smaller lens);
  the cut list, Hardware and Buying rows `FF biscuits`; the Plans key `Biscuit slot FF`; undo/redo one step. Doc:
  `docs/browser-verification-face-frame-biscuits.md`.

## 8. Follow-ups to file with this round

- The other sizes of fu 834 (S6, Duplex, P-System) — fu 834 narrowed.
- A "my joiner" shop setting that would let Auto use FF or H9 (C3's alternative).

## 9. My calls, and what each costs if wrong

- **C1. Blade and kerf per row in the one table**, not a second table or a size-keyed special case. If wrong (a reviewer wants the
  standard rows untouched): the rows still compute the same doubles (pinned), so the cost is only the shape of the table.
- **C2. The depths: H9 6.5 mm, FF 6.75 mm.** Neither maker publishes one. The standard rows sit at about W/2 + 0.5 mm (#0 8 for
  W 15, #10 10 for W 19). H9 follows that (6 + 0.5). FF is set 0.25 mm shallower than the pattern (6.5 + 0.25) so its chord fits a
  1 1/2" rail with 1/16" each side, the use Porter-Cable sells it for. If wrong: a real FF slot is a little longer; the user would
  see FF skip 1 1/2" rails. Fixing it is a one-number table change (no schema change: depth is stored on each slot, so existing
  slots keep theirs).
- **C3. Auto never picks FF or H9.** They need a different blade (FF a different machine). An Auto that mixed them in would quietly
  ask for two joiners. If wrong (the user wants Auto to fall back to FF): a shop setting, filed as a follow-up.
- **C8. Metric 1 mm, not the 2 mm wall,** for the small sizes' allowance (§5.2): the only value on the 1 mm grid that keeps FF on a
  38 mm rail. If wrong: the same one helper.
- **C9. No hint in Biscuit the miters** (§5.3). If wrong: splitting `biscuitTooSmall` into its two causes is its own small change.
- **C4. The small sizes' stop allowance is the wall (1/16"), not the 1/8" allowance.** Without it FF misses the 1 1/2"
  rail it is made for. If wrong (1/16" is too tight at the bench): the user sees the slot's mouth 1/16" from the rail's edge on the
  Plans; changing it is one helper.
- **C5. Pack 100**, as the other sizes, although FF ships in 175s and H9 in 1000s. The hardware dialog already edits pack size. If
  wrong: the Buying line overstates packs for a big order until edited.
- **C6. The labels `FF` and `H9`, no `#`.** That is how both are sold. If wrong: one helper.
- **C7. Schema 44.** §4's harm. If wrong (someone argues the drop is acceptable): there is no cheaper safe option; a 43 build
  cannot be taught to refuse after the fact.

## Amended (build)

- **FF-R1 (pre-flight):** tests that pinned 43 as the build's current/saved version moved to 44 (and "too new" probes 44 to 45); tests loading a v43 file kept 43. Cost if wrong: a version pin hiding a real change; every edited line was reviewed.
- **FF-R2 (Task 1):** the Auto loops switched to `AUTO_BISCUIT_SIZES` in Task 1 rather than Task 3 (needed to keep existing tests green); kept. Cost if wrong: none.
- **FF-R3 (Task 1/4):** Task 1 also switched both panels' Size selects to the Auto list, hiding FF/H9; Task 4 restored `[...BISCUIT_SIZES].reverse()` with tests pinning Auto, FF, H9, #0, #10, #20. Cost if wrong: none.
- **FF-R4 (Task 3):** spec section 5.3's tail was appended to six existing Auto too-narrow expectations (biscuits.butt.test.ts ~158, ~160, 172, 181, 265; store.buttBiscuits.test.ts 73), including a banded carcase side's joint, not only face frames; and the tail is shown whenever #0 is too narrow even where FF/H9 would also be too narrow (a 1" rail). Both are copy-review questions. Cost if wrong: a hint that does not help on a very narrow joint.

**APPROVED by the user 2026-11-10** ("Approved, run the browser check, then merge").
