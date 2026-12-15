# Sloyd — brad-point bottoms (fu 1081)

**Date:** 2026-12-14. **Follow-up:** 1081 (fu 334's residue). **Status:** approved ("Design approved with the D/4 spur, wording approved, build it yourself") and shipped: merge `bd196ece` (schema 63), DEPLOYED 2026-12-14.
**The user:** "go ahead with 1081". Every call below is Claude's, with its reason; the ones worth a second look are marked.

## 1. Intent

A brad-point bit, the usual bit for shelf pins and dowels, leaves a FLAT bottom with a small centre spur. Sloyd has two
bottoms today: `Flat` and `Pointed (twist bit)` (a 118° cone, fu 334). A brad-point hole drawn flat misses the spur that
goes past the depth; drawn as a twist bit's cone it shows a cone that is not there. So, in fu 334's order:

1. **Catch the spur breaking through** (`too-deep` at the spur's tip).
2. **Say it in the bench numbers**: `brad point (tip …)` on the hole line.
3. **Draw it truly**: a flat floor with a small centre spur, in the viewport, X-ray, the section cut, Plans and the part diagram.

**Non-goals:** the outer spurs (lips) that score the rim (a hair below the floor; never decides a breakthrough); spur
sizes by maker (one nominal shape, §3); other twist-bit angles (fu 1082).

**Anti-goals (fu 334's):** a part with no brad-point hole changes in nothing; `depth` keeps its meaning; nothing is clamped.

## 2. Storage (SCHEMA 63)

`HoleRow.point?: true | 'brad'`: `true` is the twist bit's cone (unchanged), `'brad'` the brad point. Claude's call: one
field, because every rule about WHERE a point is used (`pointCandidate`, `pointHonoured`, `pointRefusal`, `honourPoints`,
the Bottom select's visibility, fu 1083's notes) is the same for both bits; a second field would need a both-set rule.

- `validateHoleRows` keeps `true` or `'brad'`; any other value drops the row (as today). `HOLE_FIELDS` already lists `point`.
- **Why a bump (62→63):** a v62 build's loader treats `'brad'` as malformed and DROPS THE WHOLE ROW, and the next autosave
  erases it. So a v63 file must be refused by a v62 build. The step adds nothing. Rolling back past it refuses every
  project saved at 63: export first.

## 3. The spur's shape (nominal) — *worth a second look*

A cone on the hole's axis, starting at the flat floor: **base diameter D/4, length D/4** (D the bore's diameter). A ¼" bit:
a 1/16" spur reaching 1/16" past the depth; ⅜": 3/32"; 1": ¼". Claude's call: real spurs vary by maker (roughly 1.5–3 mm
long); D/4 is in that range for the common 3/16"–½" bits, scales sensibly, and is one rule. The alternative is a fixed
1/16" (1.5 mm) spur for every size; say if you prefer it.

## 4. Meaning and the strict rule

- `depth` stays the depth of the full diameter (the flat floor), as for a twist bit.
- `too-deep` at the spur's tip: `depth + D/4 ≥` the face dimension. Its note is fu 334's: `the point runs through the
  <face>` (the spur IS the bit's point), and the design faults' `has a point that runs through the part` (fu 1078).
- Every other rule judges the spur as a cylinder of the SPUR's radius (D/8) to its tip — conservative, as the twist cone
  is judged as a cylinder of the bore's radius. The box and inside tests see it as removed wood, as fu 334 does.
- One reach function replaces `coneReach` at its readers: `pointReach(row)` = `r / tan 59°` for `true`, `D/4` for `'brad'`.

## 5. Words

- **Bottom select** (Properties, Holes row): `Flat` / `Pointed (twist bit)` / `Brad point`. Shown and hidden as today.
- **Bench line:** `1/4" dia × 3/8" deep, brad point (tip 7/16")` — the tip rounded UP, as `pointed (tip …)`.
- **fu 1083's notes** say "The point is kept but not used…" for both bits (a brad point's spur is its point).
- **Refine's change list:** `now brad point` beside `now pointed` / `now flat-bottomed`; an added row `…, brad point`.
- **Presets** stay flat (fu 334's call).

## 6. The design form (fu 1078's `point`)

The boolean cannot carry two bits: a Refine of a brad-point row would come back a twist bit's. So the hole item's
`point: boolean` becomes **`bottom: "flat" | "twist" | "brad"`** (one enum, the Bottom select's three choices), required.
`worldHoles` writes the stored value; `holeRowsFor` stores `true` for `twist`, `'brad'` for `brad`, no key for `flat`;
`withPoint` applies the model's bottom (sameHoles stays blind to it, fu 1078's ruling). The prompt line becomes:

- `"bottom": "twist" gives a blind hole the cone a twist bit leaves below its depth (about 0.3 times the diameter deeper at the centre), "brad" a brad-point bit's flat bottom with a small centre spur (a quarter of the diameter deeper), "flat" a flat bottom. Use "flat" unless the request asks for twist-bit, brad-point or pointed holes, and when refining keep each hole's "bottom" as it was.`

`DESIGN_SCHEMA` changes again: two compile probes (fu 322) before merge, the fixture re-captured, both sha256 pins moved.
Model-facing only; the generation history stays opaque.

## 7. Geometry and drawing

`holePieces` gives a brad-point hole `[head?, bore, point]` with the point piece a cone of radius D/8 to 0 over D/4,
starting at the bore's far end — so, unlike the twist cone, the bore's floor is still there as a flat ANNULUS between
radius D/8 and r (the step a counterbore draws, the other way round). Builder check, reader by reader: the viewport mesh
(the floor disc becomes an annulus plus the spur's cone; a rim line at the floor's outer edge as today, none at the spur's
base or tip), X-ray voids, the section cap (`boredPieces`), Plans (the spur's two generators, hidden in elevations, and
the floor line kept), and the part diagram (the side band's flat end with a small centre spike). Any reader that assumes a
point piece starts at the bore's radius is found and fixed by role.

## 8. Tests and checks

- Loader: `'brad'` kept, `'brad '`/`false`/`2` drop the row; a v62 build refuses 63 (the version gate).
- `pointReach`, `too-deep` at the spur tip (inside and just past), the spur's envelope radius in a `meets-hole` case.
- `holePieces` for a brad row; a twist row byte-identical to today; a flat part byte-identical everywhere.
- Bench line, change list, Bottom select (three options, round trip), the design form both ways and the parse refusals.
- Browser, the dev server in the user's Chrome: the viewport and X-ray look (by the user's eye), a section through the
  axis, Plans and the diagram; the two compile probes; one paid Refine run (keep a brad-point row while adding pins).
