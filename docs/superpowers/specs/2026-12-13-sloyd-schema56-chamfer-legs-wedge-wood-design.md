# Unequal chamfer legs (fu 892) and a picked wedge wood and fat end (fu 1053): one bump to schema 56 — design

Status: the user's order (2026-12-12: "892 + 1053 as ONE bump to 56"), "That order works, just dive in", then "go ahead with 892
and 1053" (2026-12-13). Every call below is Claude's, recorded with its reason. One schema bump (55 → 56): rolling back past it
refuses every project saved at 56; export first.

## Why

- **892:** a profile chamfer (stopped chamfers spec, schema 50s) is 45° with one `size`. A chamfer bit at 30°/60°, or a hand
  chamfer with a wide face leg and a short edge leg, cannot be drawn as a profile. The Angles chamfer already takes two legs (fu 298); a
  stopped or shaped-edge chamfer cannot.
- **1053:** fu 751 derives every wedge: the tenon part's material and a fat end of `max(3 × kerf, 3/16")`. Contrasting wedges (walnut
  in oak) are a common show detail. A builder may also cut their own taper. And a wedged tenon on a sheet good makes sheet wedges
  today.

## Goals, non-goals, anti-goals

- **Goals:** a profile chamfer may have two legs. A wedged rect tenon may name its wedges' wood and their fat end. The cut list,
  Buying, weight, words, Refine/Generate and links all follow.
- **Non-goals:**
  - an angle field (legs only, as Angles; a 30° bit is legs `s` and `s·tan 30°`);
  - a hand-cut stop for a chamfer (fu 275's residue);
  - naming the wedge wood in the tenon's bench line (the Wedges row names it);
  - wedges drawn in the viewport.
- **Anti-goals:**
  - two stored forms of one wood: equal legs store NO second leg; a chamfer never uses `facing`;
  - any document with neither feature changing, byte for byte, except `version`;
  - a stored wedge count or product (inv 55's spirit stands: the fat end is a typed SIZE, not a count).

## Approaches

- **892, second leg in `depth` (PICKED).** `ProfileCut.depth` already exists (the thumbnail's), is in `PROFILE_FIELDS`, the design
  form, the diff ("N deep") and the text. The wire already has a `depth` slot that a chamfer ignores and the prompt says to write 0.
  - Rejected: a new key (`edgeLeg`), which would mean new plumbing everywhere for the same meaning.
  - Rejected: `size` + angle, which is a derived number stored and two forms of one wood.
  - Rejected: orienting by `facing`: (a,b)@face and (b,a)@edge are the same wood, and the recogniser reads `'v'` first, so the stored
    form would drift.
- **1053, two optional keys on `RectTenon` (PICKED):** `wedgeMaterial?: string` and `wedgeFat?: number`, the loose-tenon wood precedent
  (fu 900: `Mortise.material`).
  - Rejected: a wedge as a part (fu 751 approach 3).
  - Rejected: the pick on the mortise (the wedges belong to the tenon's kerfs).

## 892 — the design

- **C1 Stored:** `{ kind: 'chamfer', size, depth?, facing: 'face', … }`.
  - `size` is the leg ON THE BROAD FACE (the reach in plan, canonical a). `depth` is the leg DOWN THE EDGE (canonical b), as the
    thumbnail's `size × depth` (`reachDepth` already reads `[reach, depth]`).
  - `depth` is present only when it differs from `size`. Every writer omits it when equal: the panel, `profilesFor`, defaults,
    `profileFromFields`, the recogniser.
  - `facing` stays `'face'` and `profileAsymmetric` stays false for a chamfer. The legs carry the orientation; to flip one, swap the
    legs.
- **C2 Loader** (`validateProfiles`): a chamfer's `depth`, when present, must be finite and > 0, else the profile is DROPPED (malformed,
  as a thumbnail's). A stored `depth === size` loads WITHOUT the key. That is canonical, and no writer makes it. *Why not drop:* it
  is well-formed wood, and dropping it would lose a chamfer. *Why strip:* inv 40, one form per wood.
- **C3 Outline:**
  - `canonical`: `[line(s, 0), line(0, d), line(0, 0)]` with `d = depth ?? size`.
  - `extents`: `[size, depth ?? size]`.
  - `lift`: `size = to[0][0]`, `depth = to[1][1]`, the key only when unequal.
  - The recogniser's generic `depth < size` test (the thumbnail's rule) becomes the thumbnail's alone; a chamfer's depth may be
    larger or smaller.
  - Stopped run-outs, sweeps, loops, drawings and section caps all read the outline, so they follow with no code of their own
    (verified in the browser).
- **C4 `chamfer-full`** is unchanged: an End to end chamfer on a straight side is still an Angles chamfer's wood, and Angles has two
  legs (fu 298).
- **C5 The recogniser pin** (stopped chamfers C5) is extended: no curve writer's output reads as a chamfer, with unequal-leg triangles
  included.
  The old pin that an unequal corner triangle reads as NO profile (stopped chamfers C3, 45° only) is reversed: it now reads as a
  chamfer with its two legs. Only a hand-edited file can store such a `CurveCut`.
- **C6 Panel** (`Profiles.tsx`):
  - A chamfer row shows two fields, one per leg as the Angles chamfer (fu 298): `Reach` (size) and `Depth` (depth ?? size).
    *Amended in building:* the first draft labelled them `Into the face` and `Into the edge`. The refusal sentences name the
    control that sizes the kind ("reduce the Reach first", `curveRefusal.ts`), so a label outside the `Control` words would print
    "reduce the Size" beside a field with another name. `Reach` and `Depth` are the thumbnail's words for the same two extents.
    The select-change sizer for a chamfer is now `Reach`.
  - Reach moves its leg alone: with equal legs, a Reach commit keeps the Depth where it was.
  - A commit that makes the legs equal drops `depth`.
  - The preset stays 1/4", equal, stopped. The preset menu label is unchanged.
  - The words are drafts, owed to a copy review.
- **C7 Words** (`curveText.ts`):
  - `Chamfer 1/4"` when the legs are equal.
  - `Chamfer 1/4" × 1/2"` (face × edge) when they differ, as the thumbnail prints `size × depth`.
    *(Superseded by copy review fu 1061, DEPLOYED 2026-12-13 `cc956f08`: `Chamfer 1/4" reach, 1/2" deep`, by the row's own labels.)*
  - `profileDesignFaults`' shown text likewise.
- **C8 Generate/Refine:**
  - On the wire, a chamfer's `depth` is the edge leg, and 0 means equal legs.
  - `worldProfiles` writes the stored `depth ?? 0`, so an equal chamfer's design form is unchanged.
  - `profilesFor` reads it (finite, ≥ 0; 0 or equal → no key).
  - `sameWorldProfile` already compares `depth`. `refineDesign`'s number set already adds `f.depth`. `designDiff` prints `N deep`.
  - The prompt's chamfer line learns the one sentence.
  - **`DESIGN_SCHEMA` is unchanged** (`generated.test.ts` already pins its text against a fixture; `generated.ts` is untouched), so fu 322's live compile probe is not triggered: the shape is the same,
    and only the meaning of one number changed for one kind.
- **C9 Harm one version back:** a 55 build's loader rejects `depth` on any non-thumbnail profile, so it DROPS the whole chamfer on
  load, silently, and the next autosave loses it for good. A 56 file must be refused by a 55 build.

## 1053 — the design

- **W1 Stored on `RectTenon`:**
  - `wedgeMaterial?: string`: a material id. Present only when picked, never `undefined`, never written for `Same as the part`.
  - `wedgeFat?: number`: inches, > 0. Present only when typed; absent means Auto (`max(3 × kerf, 3/16")`).
  - Both are legal ONLY on a wedged tenon (the three wedge keys present).
  - Both join `RECT_TENON_FIELDS` and `OPTIONAL_KEYS` (by name; a tenon without them keeps its string). Consequence: two parts that
    differ only in wedge wood are two cut-list groups (inv 40; loose tenon material C5's precedent).
  - `RectTenon` is shared (inv 45): the keys ride every copy, mirror, link, Stretch and Refine keep, as the wedge keys do.
- **W2 Loader** (`validateRectTenons`):
  - Either key on a tenon WITHOUT the wedge group: the entry is dropped (malformed, as a partial wedge group).
  - `wedgeFat` not finite and > 0: the entry is dropped.
  - `wedgeMaterial` not a string: the entry is dropped.
  - A string `wedgeMaterial` not in the document's catalog: the KEY is dropped and the tenon kept, as fu 900's rule for a mortise's
    `material`. The loader is handed the same catalog the mortise gate uses.
- **W3 Fault:** a typed `wedgeFat` at or below `wedgeKerf` is a fault: a wedge that thin cannot spread the kerf. *Amended in review:* it is
  its own kind, `wedge-fat`, judged only when the kerfs fit, so widening a kerf past a typed fat end is refused in the fat end's words
  (`The wedges' fat end must be thicker than the kerf — …`), not the kerfs'.
  The authoring refusal is the field's own: `The fat end must be thicker than the kerf.` A faulted tenon draws no kerfs and gets no
  wedges, as today.
- **W4 `materialUses`** counts every rect tenon's `wedgeMaterial`: a part's own (root or definition) and a Shape's. Without that,
  `pruneMaterials` would drop a custom wood used only by wedges on the next edit, and the load after would drop the pick (inv 49).
- **W5 `wedgesOf`:** `material = t.wedgeMaterial ?? b.material`, `thickness = t.wedgeFat ?? max(3 × kerf, 3/16")`. The Wedges block
  already collapses rows by material and size, and Buying already packs by material, so a walnut wedge is bought as walnut and a
  sheet-good tenon with a picked solid wood stops buying a sheet.
- **W6 Weight (inv 63):** fills become PER TENON.
  - Each built wedged tenon keeps the EMPTY fill of negative volume (`−V_t`, its kerf wood restored at the part's density).
  - A tenon with a `wedgeMaterial` different from the part's adds a second fill `{ volume: V_t, material: wedgeMaterial }`. The two
    cancel to exactly `pounds(V_t, ρ_wedge)`. Readers stay linear.
  - A wedge wood with no density subtracts and is named in `missing`, a partial total (inv 63: never a silent undercount).
  - `V_t` is the twin difference with ONLY that tenon unwedged (`unwedged(b, id)`), exact whatever the tenon's ends.
  - A document with no pick weighs exactly as before.
- **W7 Panel** (`RectTenons.tsx`), for a stored tenon and the Add form, shown only while Wedges is not None:
  - `Wedge wood`: a select, `Same as the part` then `catalogOf(doc)` by label, the spline select's list. *Claude's call:* any
    material, as splines, keys and loose tenons.
  - `Fat end`: an `AutoField` (blank is Auto, the keyed miters' pattern).
  - Setting Wedges to None clears both, as it clears the three wedge keys (`withWedgeDefaults`, the None commit).
  - A picked material that leaves the catalog resets to `Same as the part` in the section's own render (the Apron rule).
  - `unwedged` strips all five keys.
- **W8 Words:** the tenon's bench line is unchanged (`— make 2 wedges per tenon`). The Wedges row already prints its material label
  and the fat end. *Claude's call:* the row is where a woodworker reads the wood; the bench line says which tenon.
- **W9 Re-planners:** no planner writes wedges. Aprons, stretchers and Again write none (grep), so no re-plan can erase a pick. A
  hand edit through the panel is the only writer, through the store's `rectTenonOf`, by name and only when present.
- **W10 Harm one version back:** a 55 build rebuilds a tenon field by field, so it drops both keys silently. Walnut wedges turn back
  into oak on the cut list, in Buying and in the weight; a typed fat end turns back to Auto. The next autosave loses both for good. A
  56 file must be refused by a 55 build.

## The bump

- `CURRENT_VERSION` 56. No migration step: absent means none, for both features.
- `docs/versioning.md` gets one row arguing C9 and W10 separately.
- A test proves a document with neither feature saves byte for byte as before, except `version`.
- `docs/rounds.md` gets the refusing boundary at deploy.

## Checks

- **Unit (TDD):**
  - loader gates (each malformed case; the equal-depth strip; the unknown-material key drop; keys off a wedge-free tenon);
  - the 55 refusal of a 56 file;
  - outline, extents and the recogniser (unequal both ways, the pin);
  - the panel's legs and commits;
  - the words;
  - the wire round trip (Refine keeps an unequal chamfer; 0 reads equal; `DESIGN_SCHEMA` text pinned);
  - `materialUses`;
  - `wedgesOf`'s material and fat;
  - the Wedges rows splitting by wood;
  - Buying grouping walnut wedges under walnut;
  - weight (a picked wood, a picked wood without density, two tenons with two woods, the twin exactness);
  - the W3 fault;
  - None clearing both.
- **Mutations:** the equal strip, the per-tenon fill, the `materialUses` add, the None clear, the W3 fault, and the recogniser's
  thumbnail-only rule.
- **Browser** (`docs/browser-verification-schema56.md`):
  - an unequal stopped chamfer drawn and section-capped;
  - its run-out;
  - All round on an arched top;
  - its cut-list words;
  - a walnut wedge on an oak rail: the Wedges row, Buying, and the weight change;
  - a typed fat end;
  - None clears;
  - undo/redo.
- **Paid runs (within the 10 per feature):** at most one Refine round trip keeping an unequal chamfer. Its value is the model echoing
  `depth`; the code path is unit-tested, so a run is optional.

## Left to the builder

The exact draft words (owed to a copy review). Where the W3 refusal string lives (`rectTenonText.ts`).
