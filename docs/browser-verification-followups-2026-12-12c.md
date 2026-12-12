# Browser verification — follow-ups 2026-12-12c (fu 1044)

2026-12-12, the user's Chrome on the dev server (`localhost:5199`, branch `followups-2026-12-12c`), Claude driving. One paid
Generate run (≈ $0.06; 1 of the 10 approved per feature).

Setup: the band library (`sloyd.bandTypes.v1`) already held the remembered `band-iron-on` tape at $0.35/ft (fu 1039's check).

| # | Check | Result |
|---|---|---|
| 1 | Generate (1 generation, Plywood, Simple): "a small 3/4in plywood wall shelf, two shelves, with iron-on veneer edging on the front edge of each shelf and side". Row: Ready. | PASS |
| 2 | The written project "Small Plywood Wall Shelf" (read from storage before opening): `bandTypes` = Iron-on veneer, `pricePerFoot` 0.35, thickness 0, tape width 7/8" (unchanged), length allowance 0.5; its two Shapes (sides, shelves) each carry one band. | PASS |
| 3 | Opened; cut list Buying: `Iron-on veneer, 7/8" wide: buy 7′ · $2.45` (7 × $0.35; before this round, no price). | PASS |
| 4 | No console errors. | PASS |

Left in place (dev profile rule): the generated project "Small Plywood Wall Shelf".
Not seen in the browser: a remembered length allowance other than the default 0.5 (pinned in `useGenerations.test.tsx`).
