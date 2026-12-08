# Browser verification — joinery tolerates miter slots, key kerfs and face biscuit slots (fu 970)

Spec `docs/superpowers/specs/2026-12-08-sloyd-joinery-tolerates-slots-design.md` (its Testing section's two browser rows). To be run in the user's own Chrome over the MobaXterm tunnel, with the dev server at `localhost:5199` serving the `joinery-tolerates-slots` working tree and Claude driving claude-in-chrome, the user watching.
- Dev server only, never production (the deployment rule).
- Work on a DUPLICATE of a dev project; projects made are LEFT in place. Never clear the dev profile (it holds the user's API key).
- TWO paid Add joinery runs (one per setup), within the 10 approved for this feature. The key never goes into chat.
- Slots, kerfs and face slots are read back from the store (JSON of each part's `miterSlots`, `miterKeys`, `biscuitSlots` before and after; read through the store module the page itself loaded, `/src/store/store.ts?t=…`, not a fresh `import`), and the joints through the recognisers (`splineJoints`, `biscuitJoints`), not only from Properties.

**Status: OWED (NOT RUN).** Owed to the user's eye; the rows below are what the tests pin, to be confirmed on real hardware.

Expected numbers and notes come from the pinned tests (`src/generate/joints/slotsUnrefused.test.ts`, `alreadyBiscuited.test.ts`, `featureZones.slots.test.ts`, `recipes.slots.test.ts`, the fixtures in `slotJoineryFixtures.ts`), not from this page.

**Setup A (rows 1–3):** a box of four 3/4" walls, 12" × 16" outside, 4" tall, mitered at the corners, with Spline the miters (one spline per corner, Auto). Add, as ordinary boards, a PLAIN 3/4" bottom BETWEEN the walls (its ends into the two sides) and a plain 3/4" divider standing on it from front to back (its ends into both): `slotJoineryFixtures.ts` `splinedBoxWithDivider`. Duplicate it; work on the duplicate.

**Setup B (rows 4–6):** a carcase (bottom, left, right, top; 36" wide, 11 1/4" deep, 3/4" stock, the sides between top and bottom) joined with Biscuit the butt joints (Auto), plus a PLAIN shelf between the sides and a plain divider from the bottom up to the shelf: `slotJoineryFixtures.ts` `biscuitCarcase` (with its divider). Duplicate it; work on the duplicate.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A: open Add joinery. | No refusal (formerly `Add joinery can't join a part with a splined miter yet: …`). The bottom's and divider's sites are listed; the mitered corners make no site. The estimate prices only those sites. | owed |
| 2 | A: run it (paid run 1). | The bottom and divider are joined (dado or similar into the walls and the bottom); no wall is grown, trimmed or moved; no line about a slot in the way unless a pocket would meet one. | owed |
| 3 | A: store readback, and X-ray on a corner. | Every wall's `miterSlots` JSON-identical to before; every wall's size and position unchanged; `splineJoints` 4 before and after; no joinery pocket meets a spline slot (by eye in X-ray or section at a corner). | owed |
| 4 | B: open Add joinery. | No refusal (formerly `Add joinery can't join a part with biscuit slots yet: …`). The four biscuited corner sites are listed but NOT priced; only the shelf's and divider's sites are. | owed |
| 5 | B: run it (paid run 2). | The shelf and divider join (dado or similar into the sides, the bottom and the shelf). Each biscuited corner site reads `<Enter> → <Receive>: left as it is — already biscuited.`, one line per site. | owed |
| 6 | B: store readback, and X-ray on a side. | Every part's `biscuitSlots` JSON-identical to before; the sides, top and bottom unchanged in size and position; `biscuitJoints` face pairs 8 before and after; every joinery pocket clear of the biscuit slots (by eye). | owed |
