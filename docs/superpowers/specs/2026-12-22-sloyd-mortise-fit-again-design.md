# Fit again for a hand-fitted mortise (fu 738)

**Shipped:** merged in `6a89d224` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Mortise to fit cuts a mortise for a hand-placed tenon. When the part moves, or the tenon is resized, the mortise stays behind: it either
blocks a new one ("would meet another mortise") or is left as a stray hole. Until now the way out was to find it on the other part and remove it.

- **M1. A button, `Fit again`, beside Mortise to fit**, shown only when there is an empty mortise it can take. Its sentence says which and what
  is cut. Mortise to fit never removes anything; where a second mortise could be cut as well, both are offered.
- **M2. Nothing is stored.** The mortise is found from the geometry each time (`emptyMortise`), as Fit the apron again finds its own.
- **M3. Which one:** on the face the tenon enters (a through one counts from either face); the one the new mortise would run into, whatever its size,
  since both cannot stay; else the nearest of the new one's size. Two in the way, or two equally near: no offer.
- **M4. Empty everywhere it is shared.** No tenon seated in it on any part that shares it (a Shape's users, a definition's placements), this
  tenon in a linked copy included; no Domino's, no half of a loose pair.
- **M5. One planner.** The mortise is `mortiseToFitPlan`'s, judged without the old one; the store's gates are Mortise to fit's.
- **M6. Kept:** the mortise's id, the face a through hole is cut from, and a pinned joint's pin (dropped when the tenon has none).
- **Not here:** a tenon whose shoulder has left the face (the leg leaned, the stile moved away). Its end must be cut to the face first: fu 739.
  Fu 738's own words ("when the part's lean or length changes") are met only once the shoulder sits on the face again.
