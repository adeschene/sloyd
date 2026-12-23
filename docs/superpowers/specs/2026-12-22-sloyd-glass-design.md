# Glass as a material (fu 1232 (b))

**Shipped:** merged in `66cd4a0d` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

A pane in a rabbeted frame (fu 1226 (c)) takes the first rail's wood: it weighs as pine, is bought as boards, and hides what stands behind it. Every decision here is Claude's (the autonomous backlog run); the copy and the look are the user's to review.

## 1. The material

- **G1. A built-in, `glass`**: label `Glass`, colour `#b7d1c9`, density 156 lb/ft³ (soda-lime, 2.5 g/cm³; `DENSITY_MAX` bounds a TYPED density, not a built-in's). One predicate, `isGlass(id)` (`types.ts`). Its KIND is `sheet-plain`: no grain, no strips, never a
  peg, plug or edging. No fourth kind, so no new id letter and nothing new in the custom material dialog. It has no `sheet`: nothing is nested.
- **G2. Schema 93, the gate alone.** A 92 build does not know the id, loads every pane as PINE without a word, and its autosave makes that permanent. No step.

## 2. Buying

- **G3. Bought cut to size, by the square foot.** `MaterialBuying` gains `{ mode: 'area', pricePerSquareFoot }`, glass's only mode. A line a thickness: `Glass — 1/8": 2 pieces cut to size, 3.40 sq ft · $40.80`. No kerf, waste or layout. A project's price is per sq ft too. An older
  build keeps the browser's entry untouched in `extra`.

## 3. Where it is offered

- **G4. As any part's material.** NOT for splines, keys, loose tenons or wedges (`woodIds`); pegs, plugs and edging take solids only already.
- **G5. Frame and panel** gains `Panel material`: the first rail's in grooves, Glass in rabbets (its 1/8" / 4 mm default is a pane's). A grooved frame is made as before.
- **G6. Generate never sees it**: its schema stays byte for byte (fu 322) and its dialog does not list it. **Refine** is offered it only when the project has a glass part, or a pane would come back as wood.
- **G7. Joinery cuts no joint to or from it** (`findSites`).

## 4. The look

- **G8.** See-through (opacity 0.35), smooth, no figure, no shadow, writing no depth; its edges as any part's. X-ray's fade wins over it. A section's cap is opaque. Plans draws it as any part.

## 5. Not here

Acrylic, mirror or frosted glass (a custom see-through material); sheets of glass cut in the shop; what stands behind a pane showing on Plans; edging and joints still offered on a selected pane; the stops that hold it (1232 (a)).
