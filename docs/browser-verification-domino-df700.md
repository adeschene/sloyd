# Browser verification: DF 700 Domino sizes (fu 916)

Branch `domino-df700`, schema 46. Run 2026-12-01 against the DEV server in the user's own Chrome (`localhost:5199`, claude-in-chrome), in a
NEW project `Domino DF 700 check` (a 4" × 4" leg, a 22" front apron and a 12" left apron, 1-3/4" × 4", centred, one height). Values read from
the page and the app's own store. The project is LEFT in the dev profile (the user's ruling), last state: the front apron thinned to 3/4",
no mortises.

1. The Tenon select shows `Shop-made`, then a `DF 500` group (4 × 20 … 10 × 50) and a `DF 700` group (8 × 80, 8 × 100, 10 × 80, 10 × 100,
   12 × 100, 12 × 140, 14 × 100, 14 × 140). Result: PASS.
2. Leg + front apron at `Domino 14 × 100`: `Loose-tenoned 1 joint.`; both mortises `14x100`, 14.00 × 28.00 mm, depth 51.59 mm
   (50 + 1/16"); type `Dominos 14 × 100`; the cut list has no Loose tenons block, its lines read `Mortise for a Domino 14 × 100 in …`;
   Hardware `Dominos 14 × 100: 1, buy 1 pack of 100 · no price`. Result: PASS.
3. Leg + both aprons at `Domino 14 × 140`: `Loose-tenoned 1 joint. Skipped Left apron – Front left leg: its Dominos would meet the Front
   apron – Front left leg joint's Dominos inside Front left leg (try a shorter size).` Result: PASS.
4. The front apron thinned to 3/4", leg + apron at `Domino 14 × 100`: `Nothing loose-tenoned. Skipped Front apron – Front left leg: the joint
   is too thin for a 9/16" loose tenon (needs 13/16").` Result: PASS (skipped as planned). Copy note: the sentence is the shop-made one and
   names the Domino's 14 mm as `9/16"`; recorded as fu 919.
