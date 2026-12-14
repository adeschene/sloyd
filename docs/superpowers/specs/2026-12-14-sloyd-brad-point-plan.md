# Brad-point bottoms (fu 1081) — plan

Spec: `2026-12-14-sloyd-brad-point-design.md` (approved: "Design approved with the D/4 spur, wording approved, build it
yourself"). Built inline, TDD, on branch `brad-point-1081`.

1. **Storage and the hole core.** `HoleRow.point?: true | 'brad'`; the loader keeps both; SCHEMA 63 (comment, the step
   table in `docs/versioning.md`, tests' "newer" version 63 → 64). `holes.ts`: `pointReach(row)` (`coneReach` for twist,
   D/4 for brad), `pointCandidate` for either value, `Hole.pointRadius` (brad only: D/8) set by `holeInstances`, the
   point piece's radius `pointRadius ?? radius`, `pointRadius` kept off the other pieces and dropped with the point by
   `honourPoints`.
2. **Words.** `holeSizeText`: `, brad point (tip …)`; the Bottom select's third option; fu 1083's note for either value.
3. **Drawing.** The viewport: an annulus from the bore's far ring to the spur's base ring, then the cone (counterbore
   step pattern). `diagram.ts`: the point box laterally ±pointRadius; `PartDiagram` draws from the point box's corners.
   Plans and the section: generic over pieces (check only).
4. **The design form.** `point: boolean` → `bottom: "flat" | "twist" | "brad"` (schema, `isHole`, both wire copies,
   `worldHoles`, `holeRowsFor`, `withPoint`), the change list's `now brad point` / `, brad point`, the prompt line;
   fixture, both sha256 pins.
5. **Checks.** Full suite in a worktree, build; the dev browser (by the user's eye), two compile probes, one paid
   Refine run; records.
