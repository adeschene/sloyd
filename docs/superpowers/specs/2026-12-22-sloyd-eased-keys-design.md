# Keys through an eased corner (fu 804)

**Shipped:** merged in `f743a60a` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Status: built 2026-12-22 on `eased-keys-804`. No schema change. The autonomous backlog run: the design choices are Claude's calls.

## 1. The problem, measured

A keyed box usually has its corners eased after the glue-up: the key is trimmed flush and rounded over with the corner. Sloyd refused
it in both orders ("This would run into Front's key kerf"; "The key kerf … would run into another cut, hole or joint"). Measured on the
box fixtures (3/4" and 1/2" stock, Auto keys), each accepted by the Profiles panel's own fit check: a roundover or cove along the
corner, and a roundover, chamfer or cove looped round the outside face. On 1/2" stock, easings along the INSIDE corner, which take no
wood at all from a mitered end, were refused too: only the kerf's bounding box touched them. Frames at Auto were not refused.

## 2. Decisions

- **E1. The rule: an easing may take anything above the kerf's bottom.** A curve or a profile is judged against the kerf's bottom (Q to S
  over the run, cut into 16 boxes, closed and conservative), no longer against the prism's box. So the bottom is always
  whole and an inside easing that takes nothing passes. It does not promise GLUE AREA: at 45° a chamfer runs parallel to the bottom, so one just short of it leaves a
  sliver of key, drawn as it is (Auto does not deepen for an easing: fu 1207 (d)). An easing that reaches the bottom is `meets`, as before.
  This holds in `miterKeyFaults` only: `slotMeets` takes the boxes as an option, and splines, biscuits and face slots are judged as
  before (inv 68 and 70).
- **E2. What is left of a kerf has ONE home, `keySolids.ts`:** the prism inside the part's bodies. The bodies hold no kerf, so this is
  the void in the part and the finished key alike, and it lies on the drawn facets. It is apart from `miterKeys.ts` because it reads bodies.
- **E3. Every reader of the void reads it:** the key halves (viewport and section), the weight, the kerf's lines (viewport and Plans) and
  its snap points. The section's cut-out still subtracts the whole prism: removing air is harmless.
- **E4. Lines:** each wall's outline follows the easing; the bottom's two edges stay; what is left of the corner's edge stays; no line at the
  facet joints (inv 16). **Snaps:** the ends of the easing on the outside face and at the corner, and the mouth; none where the corner was.
- **E5. Depth is still measured from the corner before it is eased**, and the cut list's key is still sized from the whole kerf: it is
  glued in oversize and trimmed.
- **E6. No schema bump.** Kerfs and profiles are both existing fields. An older build opens such a file, keeps both and shows the kerf as
  running into another cut.

## 3. Not built (fu 1207)

- **An Angles chamfer along the mitered corner.** An end with a second cut on it has no usable miter for ANY miter joint (`slotMiter`), so
  keys, splines and biscuits all skip it. A chamfer looped round the face, or stopped short of the ends, works.
- An easing that crosses the run near a face and reaches the kerf's bottom (three keys on a frame whose long edges are eased).
- A band on the mitered side.
