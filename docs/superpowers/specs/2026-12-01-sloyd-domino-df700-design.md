# Sloyd — DF 700 Domino sizes (fu 916)

Date 2026-12-01. **Schema 46.** A small change on top of Dominos as bought hardware (fu 899, `2026-12-01-sloyd-dominos-design.md`,
inv 55/71). Approved by the user 2026-12-01 ("go ahead").

## Intent

The Domino catalogue holds the DF 500 range only (C2 of the Dominos spec). Add the DF 700 (XL) range so a big joint (a bed rail,
a thick table frame) can be planned and counted with real Domino sizes.

## The sizes (thickness × width × length, mm)

8 × 22 × 80, 8 × 22 × 100, 10 × 24 × 80, 10 × 24 × 100, 12 × 26 × 100, 12 × 26 × 140, 14 × 28 × 100, 14 × 28 × 140.

Sources (2026-12-01): Festool USA product pages (D 14×100, D 8×80), the 12/14 mm XL assortment listings (12 × 26 × 100/140,
14 × 28 × 100/140; Toolnut, Oaktree), Toolnut's 8 × 100 (21.9 mm wide), Rockler's 8/10 mm XL assortment (8 × 22, 10 × 24) and
DF 700 tenon listing (the lengths). The width per thickness agrees with the DF 500 rows (8 → 22, 10 → 24).

## Approaches

1. **Bump to 46 (chosen).** The deployed schema-45 build's loader gate DROPS a mortise naming an unknown size (and a marker's
   size), and the next autosave erases it: a 46 file must be refused by a 45 build, which only a bump does.
2. Bump and also make FUTURE sizes content-keyed (a well-formed but unknown size refuses the document instead of dropping the
   mortise), so the next addition needs no bump. Rejected: with DF 700 the Festool range is complete; a rule nothing is expected
   to use (YAGNI). The bump cannot be avoided now either way, since 45 is deployed.

## Design

- `dominos.ts`: eight rows; the `DominoSize` union grows; `DOMINO_SIZES` (derived from the table) follows, so the loader gate does.
- Schema 46: `CURRENT_VERSION` 46, no step (absent means none, the sizes are new values of an existing key); the harm one version
  back as above; `docs/versioning.md` gets the 45→46 row; the v46 comment in `document.ts`. Rollback past this round refuses every
  project saved at 46: export first.
- The Tenon select groups its options: `Shop-made`, then an `<optgroup label="DF 500">` (the six), then `<optgroup label="DF 700">`
  (the eight). Which group a size is in is one field of the table (`machine: 'DF 500' | 'DF 700'`), read by the panel only.
  Option text unchanged (`Domino 12 × 140`).
- Nothing else changes: planner, Again, hardware, cut list, Plans, Properties and the loader are table-driven. The existing skips
  already cover big sizes (a 14 mm Domino in 3/4" stock is `too thin`; long ones meeting in a leg get the corner skip).

## Non-goals

Other makers' loose-tenon systems; per-size pack sizes (still 100, no price); an Auto Domino size.

## Tests

Every new size: `dominoDims` exact; planned on a frame of 1-3/4" stock (mortises marked, exact section and depth, counted on the
Hardware list); the loader keeps a mortise and a marker of each new size; a schema-45 file loads unchanged but for `version`; a v47
file refuses; the panel lists Shop-made, then the DF 500 group, then the DF 700 group, in table order.

## Left to the builder

Fixture shapes; where the `machine` field's label strings live (`looseTenonText.ts`).
