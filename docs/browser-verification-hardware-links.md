# Browser verification — hardware links (fu 404, 406)

Date: 2026-11-02. Branch `hardware-links` at `f9a079b6`. Dev server `localhost:5199` in the user's Chrome over the
MobaXterm tunnel. Claude drove the browser through claude-in-chrome while the user watched. Two new test projects,
"Hardware links check" and "Hardware links check — no hardware", are left in place (no cleanup on dev). Both are saved at
schema 36.

| # | Check | Result |
|---|---|---|
| 1 | A 24" board with a countersunk-screw row of 8 holes, linked to a new type Screw (pack of 100) at 1 per hole. Takes shows `Screw · per hole 1 · ✕` and `Takes 8 Screw in all`. Hardware shows `Screw — 1 per hole × 8 holes = 8 (row: Row of 8 holes …)` | PASS |
| 2 | Row count set to 10: Takes `Takes 10 Screw in all`; Hardware `… × 10 holes = 10`; cut list `Screw 10 — Board: 10 (10 from holes)`; Buying `Screw: 10, buy 1 pack of 100 · no price` | PASS |
| 3 | Ctrl+Z: row back to 8, `Takes 8 Screw in all`, link intact | PASS |
| 4 | Remove the row (✕): Holes empty, Hardware section empty (link gone). One Ctrl+Z restores both the row and the link (`Takes 8 Screw in all`, link line at 8) | PASS |
| 5 | Plans: a final `Hardware` table, `Hardware · Count · Used by` / `Screw · 8 · Board: 8 (8 from holes)`, with no packs or prices | PASS |
| 6 | A hardware-free project's Plans sheet: sections `Exploded view` and the piece only; no `.plans-hardware` | PASS |

No console errors. Console tracking started at check 6. Checks 1–5 were read off the page.

## By eye, the user's call

- **Takes block layout.** As first built, the type name (`Screw`) rendered in the yellow note style, the remove `✕` was a
  large empty box, and the block split the head controls from the countersink's `Depth 1/8"` readout. **Tidied on the user's
  ruling (2026-11-02, `6f4d571e`):** each link line is now Hardware's own row markup, a `Screw per hole` field and a
  `Remove` button, and the block follows the Depth readout. Re-checked live: PASS.
- **Link line length.** The Hardware link line embeds the row's full description, which runs to five lines for a
  countersunk row. It is correct per spec §4.3 (`(row: <holeLine>)`), but long.
- **Plans table print.** PASS 2026-11-29 (the Plans walk, the user's Chrome; Claude driving): `Hardware links check`, the user: "Table prints fine, legible". This print covers `docs/browser-verification-latent-fixes.md` (the shared CSS).
