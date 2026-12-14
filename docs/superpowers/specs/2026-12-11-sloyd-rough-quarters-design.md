# Sloyd — rough lumber in quarters (fu 271) — design

2026-12-11. Short design (Buying only; no schema change). Approved by the user before planning ("approved, write the plan"); the
user handed over the how ("use your best judgement"), so every call below is Claude's.

## Intent

Buying prices a board-foot material at the parts' FINISHED thickness: a 5/8" walnut part is `5/8 × w × l` board feet. A hardwood
yard sells it as 4/4 rough lumber and tallies it at 1": Buying undercounts by about 37% (a 3/4" part by about 25%), partly hidden by
the waste factor. fu 271 asks for the rough thickness classes (4/4, 8/4) a person actually buys.

## Goals / non-goals / anti-goals

- **Goal:** a board-foot material may be counted as ROUGH LUMBER: each part comes from the thinnest quarter class that surfaces to
  it, tallied at the class's nominal thickness, so Buying's board feet and cost are what the yard charges.
- **Non-goals (new follow-ups):** resawing thin parts (two 3/8" parts from one 4/4 board); an editable surfacing table; quarters for
  by-the-piece stock; the cut list's own `bd ft` (it lists what is machined, inv 18; only Buying changes).
- **Anti-goals:** a silent undercount (a part with no class drops out of Buying); a project-format change; a by-the-piece or sheet
  material's Buying changing at all.

## Approaches

1. **A per-material setting on board-foot buying (CHOSEN).** `Rough lumber (4/4, 5/4, 8/4…)` in the Materials dialog beside the
   price and waste factor; one fixed surfacing table.
2. **One shop-wide setting.** Rejected: a shop may buy walnut rough and maple surfaced.
3. **An editable list of quarter thicknesses** (as by-the-piece stock). Rejected for v1: UI weight; recorded as a follow-up.

## The design

- **Setting.** `MaterialBuying`'s board-foot arm gains `rough?: false`: ABSENT means rough (ON, the default, because that is how
  hardwood is sold); only `false` is stored. In the browser's shop settings (`sloyd.shop.v1`), never the document: no schema bump.
  `validateBuying` keeps `rough: false`; any other value reads as absent (on). An older build drops the field on its next save,
  so a rollback turns the setting back on and refuses nothing.
- **Classes** (one table, `QUARTERS`, in `purchase.ts`): name, tally (nominal) thickness, surfaced thickness (S2S, NHLA):
  4/4 1" 13/16"; 5/4 1-1/4" 1-1/16"; 6/4 1-1/2" 1-5/16"; 8/4 2" 1-3/4"; 10/4 2-1/2" 2-3/16"; 12/4 3" 2-3/4"; 16/4 4" 3-3/4".
  A part's class is the FIRST whose surfaced thickness is at least the part's (`thickEnough`: exact + EPS imperial, whole mm metric). Amended 2026-12-14 (the user's ruling, fu 559's final review): imperial also passes when the two read the same at the document's precision, so 13/16" + 1/64 (reads 13/16") is 4/4.
  Below 4/4 is tallied as 4/4 (a yard's 1" minimum); there is no thinner class.
- **Counting.** Per material, each BOARD (the ones the cut-list groups sum, edging strips included) is classed by its own exact
  finished thickness, never its group's (a group merges thicknesses that print alike, so one group may feed two class lines); a
  board's AREA is `length × width` and a class's bought volume `Σ area × tally`. One Buying line per class, ascending:
  `Walnut — 4/4 (3/4", 5/8" parts): buy 6.20 bd ft (4.77 bd ft at 4/4 × 1.3) · $…` (`at <class>`, the user's wording at copy review fu 1029; was `net`), the finished thicknesses listed thinnest first in the
  project's units (`formatLength`). "net" is the tallied volume before waste.
- **Thin pieces** (splines, keys, loose tenons): fu 786's fold is kept, by class: each thickness folds into the thinnest CLASS line
  whose surfaced thickness holds it and adds its NET volume (resawn from that board, as today); with no host line it gets its own
  line at its own class, tallied (a board bought for it), labelled as today's own line with the class: `Walnut 4/4 — 1/4" splines`.
- **Too thick:** a board thicker than 16/4's surfaced 3-3/4" keeps today's line at its own net thickness, and the entry's notes say
  once: `Walnut — 4": thicker than 16/4, priced at its own thickness`. Nothing drops out.
  *Amended 2026-12-12 (the user's wording, fu 1027 review):* the note reads `Walnut — 4": thicker than 16/4 planes to, priced at
  its own thickness` (a 4" part is not thicker than 16/4 bought); with fu 1027's editable table it names the row that planes thickest.
- **Off** (`rough: false`): Buying is byte for byte as before.
- **Metric projects:** quarters too (that is how the lumber is sold); the finished thicknesses print in mm.
- **`bought`** (fu 995, the As-bought weight): the class line's bought volume (tallied × waste), as each line already reports.
- **UI:** a checkbox `Rough lumber (4/4, 5/4, 8/4…)` under Waste factor, aria `<Material>: rough lumber`, checked unless `false`.

## Left to the builder

Helper names and where the line text is assembled (in `purchase.ts`, the module that builds every Buying string); test fixtures.
Existing tests asserting board-foot lines: a test ABOUT board-foot pricing gets the rough expectation; a test about something else
(fold, glue-ups, bands) passes `rough: false` to keep its numbers, stated in the test.
