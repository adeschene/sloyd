# Double splines (fu 798): two rows of slots on a mitered corner

**Shipped:** merged in `32ecd2fd` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Date: 2026-12-22. Schema 88 unchanged: the slots are the stored ones, one row or two.

Today a through slot is always one per corner and a stopped spline always one row, centred across the stock. Thick frames and boxes want
two parallel splines. The recogniser already pairs such slots; nothing planned them.

- **D1. Rows, 1 or 2, for stopped AND through slots.** 1 is the default and is byte for byte the old plan. No Auto that doubles by itself:
  existing habits must not change (biscuits' Auto doubles at 1-1/2"; a spline's thickness is the user's to choose). Count is per row.
- **D2. The layout is doubled loose tenons'** (`rowDistance`, fu 902): each row the same distance from its own edge of the shared face, on
  the grid, walls and web as near equal as the grid allows; at least the planner's wall (1/16", 2 mm) outside and the doubled web (1/8",
  3 mm) between. One home: `rowPlaces` in `splines.ts`, over `biscuitRows.ts`' numbers.
- **D3. One depth, one kerf, one pair of stops for both rows.** The depth is the shallower row's; the stops clear cuts and key kerfs for
  either row.
- **D4. Case corners.** The row near a thickness face has little wood behind it, so among the places D2 allows, the one nearest equal wall
  and web that leaves both rows 3/16" (5 mm) of depth is taken (a 3/4" box: rows 3/8" in rather than 5/16", 3/16" deep). With no such
  place an Auto depth refuses as too thin (1/2" boxes); a typed depth is the user's, judged by the fault decider alone.
- **D5. Across is for one row.** With two, the field is hidden and its draft cleared; the planner refuses a typed one.
- **D6. Spline again** has `As now` for Rows and keeps each corner's. Count kept is per row. Changing the rows of a CASE corner derives its
  depth again (the old one was what the old places left); a frame corner's depth is kept.
- **D7. Words.** Note `Splined 4 corners, 2 rows of 2 splines each`, `… with 2 rows of through splines`; Plans `Splined miter, 2 rows of
  2 slots …` (`printedRows`), a through pair `2 through slots` as before. The cut list counts every spline already.

Not done: three rows, rows of different depth or kerf (fu 864 keeps staggered rows for biscuits and tenons).
