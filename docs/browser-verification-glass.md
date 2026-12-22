# Browser check: glass as a material (fu 1232 (b))

2026-12-22, the user's Chrome on the dev server (`localhost:5199`, real GPU), driven by script where noted. Dev project `Glass (1232 b)` (left in place): an oak door framed with rabbets, a walnut shelf behind it.

1. Frame and panel: `Panel material` read Oak (the first rail's) in grooves and Glass once `Panel held in` was `Rabbets`; `Frame the panel` made a glass panel, the frame oak. PASS
2. Perspective: the pane is see-through and pale green, the shelf, the grid and the shadows on it show through; the sun falls through the opening (the frame casts, the pane does not). PASS
3. By the store: the pane to pine and the shelf to glass, without a reload: pine draws opaque with its grain and casts; the glass shelf is see-through with no grain; undone, both are as before. PASS
4. The pane selected: its tint warms, its edges, sizes and gizmo show, `Material` reads Glass, `Weight about 2.8 lb`. PASS
5. Section from the side: the pane cut to a thin solid edge against the lip, the rest see-through. PASS
6. X-ray with a stile selected: the pane fades with the other parts, no darker. PASS
7. Cut list, Buying: `Glass — 1/8": 1 piece cut to size, 1.72 sq ft · no price`, `This project's price per sq ft ($)`, `As bought: about 2.8 lb`; no sheet layout. No console errors. PASS
8. One live compile of Refine's schema with glass (6 custom solids, 4 edgings, 3,136 chars, `max_tokens` 16): HTTP 200, `req_011CiHF4mTVxZojCFPEr6kJD`. PASS
9. By eye: `Panel material` under `Rabbet the other face`, reading Glass; in Materials & prices, a Glass group with `Density 156 lb/ft³` and `Price per sq ft ($)`, closed without saving. A second, unframed door was added to the project for this. PASS

By tests only: typing and saving the glass price, project prices, a project's own material called Glass, Generate never offered it, joinery sites, the wood pickers.
