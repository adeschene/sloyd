# Sloyd — a wedge kerf turned to the receiver's grain (fu 1099 (h)) — design

2026-12-17. Status: BUILT 2026-12-17 on branch `wedge-angle-1099h` (not merged or deployed); words approved as written. Picked by the user from Claude's list ("1099 (h) kerf angle
(Recommended)"), approach "Store an angle" chosen by the user over a derived kerf and a words-only fix.

## 1. The problem

A wedged round tenon (fu 1099 (b), schema 72) stores `wedgeSpread: 'width' | 'thickness'`, the part's own dimension the wedge
spreads the tenon along; `roundKerf` (`bodies.ts`) cuts the kerf slab square to that axis. On a leg whose section sits turned in
plan (the splayed stool, `docs/browser-verification-wedged-round-tenons.md`), the default spread runs 33.5° off the seat's grain
in plan and the other 123.5° (measured at build: ACROSS the tenon the default kerf is 34.3° off square, the 33.5° being the leg
section's plan-view turn): neither choice squares the kerf to the grain, so the model draws, and the bench line instructs, a kerf
that is not the one a chairmaker cuts. (The grain note, fu 752's `|cos| < √½` rule, stays silent at 33.5°: by design.)

**Why it matters:** the wedge's job is to spread the tenon toward the receiver's END grain; any turn off that puts some of the
spread across the grain, where it splits. The drawing and the bench line should say the kerf the user will actually cut.

## 2. Approaches (decided)

1. **A stored angle (CHOSEN by the user).** One new key turns the kerf about the tenon's axis; the default squares it to the
   seated through receiver's grain; a button re-squares it. Schema 73. Keeps 1099 (b)'s rule: stored, never derived.
2. A spread derived from the receiver at build time (`'grain'`). Rejected: a part's geometry would depend on another part (inv 1,
   45; the per-part geometry caches key on the board alone), and a seat moved would silently move every leg's kerf.
3. Words only (the bench line names the seat's grain, the model unchanged). Rejected: the drawing stays wrong, which is the
   point of the follow-up.

## 3. Goals, non-goals, anti-goals

- **Goal:** a wedged round tenon's kerf can be at any angle about its axis; a new wedge on a tenon seated in a through hole of a
  solid part defaults square to that part's grain; the user can re-square it in one click after moving things.
- **Non-goals:** rect tenons (their kerfs run across their own width by construction); more than one kerf; Generate/Refine
  authoring a wedge (Refine already keeps such a part whole, fu 1082 rule); the cut-list part diagram's kerf (fu 1099 (i));
  re-squaring automatically when the seat or leg moves (a stored value never follows another part, inv 1).
- **Anti-goals:** a project saved at 72 changing on load (absent angle = today's kerf exactly); a kerf that moves when the
  receiver moves; any change to the wedge's size or the cut list's Wedges block (the wedge blank, `wedges.ts`, reads the
  tenon's diameter at the kerf bottom, never the angle). Weight is angle-independent unless the tip cut reaches the kerf
  bottom (§8, measured).

## 4. The stored field (schema 73)

On `RoundTenon`: **`wedgeAngle?: number`** — degrees, the kerf's turn about the tenon's axis away from the `wedgeSpread`
dimension, ONE handedness for both spreads: positive turns +width toward +thickness, and +thickness toward −width (a rotation
of the section, so the fold below is a plain modulo; corrected at planning: the draft's "toward the other" was a reflection
and broke the fold at ±45°). Absent = 0 (the store never
writes 0, as `taper`). Only on a wedged tenon (with the four wedge keys); stored to 0.1°.

**One stored form per kerf (Claude's call, builder check).** Spread `width` at 90° and `thickness` at 0° are the same kerf, and
`sameTenon` (inv 40) compares stored fields exactly, so two identical legs stored two ways would be two cuts. Every write is
therefore FOLDED by one helper (`foldKerf`, `roundTenons.ts`): the spread is the dimension nearer the kerf's normal and the angle
the turn from it, in **(−45°, 45°]** (exactly 45° stays on the spread typed; −45° folds to the other spread at 45°). The field
accepts −90° to 90° as typed and shows the folded result (typing 60° from the width shows `The thickness`, −30°). The loader
folds too (a hand-edited 60° loads as its folded form; no step needed: the folded form is the same kerf). **Changing `Wedge
spreads along`** clears the angle (the select means "spread along this dimension"; Claude's call, builder check).

- **Loader** (`document.ts` tenon validator): carried (folded) when the wedge group is present and the value is finite and in
  [−90, 90]; otherwise the tenon ENTRY is dropped, as every other malformed wedge value is today (`document.ts` 900–904: a bad
  depth, kerf or spread drops the entry; the builder check caught the draft departing from this precedent). Present without
  the wedge group: the entry is dropped, as an orphan `wedgeMaterial` is (builder confirms that case's precedent and matches
  it). `tenonFaults`' `wedges` kind needs no new clause: the loader and the store never hold a bad angle.
- **Why a bump:** a v72 build would drop the key (absent fields default) and resave the project with every turned kerf snapped
  back to its spread: the model and the bench line would then show a kerf 33.5° off the one the user set. The refusal gate is
  the point. Rollback then costs: any earlier build refuses projects saved at 73 (nearest `ecf8563e`, `index-C_8MAV9v.js`).
  `docs/versioning.md` gets the row.
- **Remaps:** a MIRROR along `width` or `thickness` reverses the turn: `mirrorTenons` negates `wedgeAngle` for `d !== 'length'`
  (today it returns the list untouched for those) and keeps it for `length` (only `end` flips). 90 negated is −90, which is
  out of range: normalise into (−90, 90] (−90 → 90, the same kerf). `lowerTenons` stays its own inverse. A turn or reorient
  changes posture, never the part's own section frame (inv 44): no remap (re-confirm against `axisFrame`).
- **Rebuild sites** (each must carry the key and each gets a test, as 1099 (b)'s list): `store.ts` `updateTenon`;
  `legSockets.ts` `fitTop` (Fit seat keeps the old wedge keys: add the angle); `RoundTenons.tsx` `attempt`/`clearWedge` (clear
  removes it); the loader; `TENON_FIELDS` (`roundTenons.ts`) gains `wedgeAngle` so `sameTenon` and "same cut" (inv 40) see it.
  The builder greps every `wedgeSpread` reader and site for any other.

## 5. Geometry

`roundKerf`: the kerf slab's normal, in the part's section, is `(cos θ, sin θ)` in (width, thickness) (§5's θ) (`a` = `wedgeAngle`, the
axes the part's width and thickness through the section's centre), the slab `wedgeKerf` wide, centred on the tenon's axis.
`bottom`/`above` unchanged. Still half-spaces: bodies stay convex (inv 48). At `a = 0` the planes are today's exactly
(bit-identical: a test pins it, so every schema-72 project draws as before). Section caps, Plans, X-ray and the exploded view
read bodies: no change of their own expected; the builder confirms each draws the turned kerf (the Plans plan view's kerf lines
in particular).

**Sign convention** (§4): the kerf's normal in (width, thickness) section coordinates is at `θ = a` from +width for spread
`width`, `θ = a + 90°` for spread `thickness`. Pinned by a test that turns a kerf 90° from `width` and gets the `thickness`
kerf. The bench line prints the SIGNED turn as the field shows it (`−34°`).

## 6. The default and "square to the grain"

THE one home: `wedgeSquareTo(boards, part, t)` (beside `wedgeSpreadFor` in `mortiseJoints.ts`, which it replaces as the panel's
default). When `t` is seated (`tenonJoints`, never by proximity) in a THROUGH hole of a SOLID part `R`:

1. `g` = `R`'s grain direction in world (`worldDirOf(R, R.grain)`), `x` = the tenon's axis in world (the part's length).
2. `g⊥ = g − (g·x)x`, the grain as seen across the tenon. If `|g⊥|` is below 1e-6 (grain along the tenon: an end-grain
   receiver), there is no square: return null.
3. `w = g⊥·W`, `h = g⊥·T` (the part's width and thickness in world). The spread is the nearer one (`|w| ≥ |h|` → width, ties
   fold per `foldKerf`), and the angle is the turn from it toward the other, folded into (−45°, 45°] — so the chosen spread is
   always the nearer dimension and the angle small. Rounded to 0.1°; under 0.05° stored absent.

Returns `{ spread, angle }` or null. Uses: (a) **adding a wedge** takes it (null → `width`, no angle: today's fallback);
(b) **"Square to {R}'s grain"** button under the turn field, shown only when it returns non-null AND the stored kerf is more
than 0.5° off it, compared as kerf normals modulo 180° (the `R` name the grain note's); one click writes both keys in one edit (one undo step). A part's world frame
with a lean is a rotation (inv 57): the builder confirms `worldDirOf`'s width and thickness stay orthonormal to the length
under a lean before relying on the projection.

**Linked parts (inv 45).** A link shares the shape, so linked legs share one angle. On the 4-legged stool the pairs are 180°
apart in plan and the kerf is symmetric by 180°: one angle squares both. Where linked copies would want different angles (a
3-legged stool), the button squares the edited copy; the grain note still fires per copy past √½. Documented, not solved.

## 7. The grain note

`wedgesAcrossGrain` reads the spread as the TURNED direction for a round tenon (`cos θ · W + sin θ · T` in world, §5's θ). Same √½
threshold, same words (fu 1099 (b), §9 item 3). The rect tenon's path unchanged.

## 8. Cut list, weight, bench line

- Cut list: unchanged (the wedge blank does not read the angle). Weight (corrected at build, measured): `roundKerfWood` is
  angle-independent on a SQUARE tip AND on any planar tip cut that does not reach the kerf bottom (a linear tilt over a
  centrally symmetric slab); it changes with the angle only when the cut reaches into the kerf's depth. Tests pin both.
- Bench line (`tenonWedgeWords`, THE one home, inv 19) stays part-local (it takes no receiver): today's words at 0°; turned,
  the spread words become `, spreading 34° from the width toward the thickness` (whole degrees; sub-degree turns print to 0.1°
  as `taperAngleText` does). Claude's call: naming the seat here would make the string depend on another part and on links.
  The panel says the seat relation (§9 item 3).

## 9. Words (each NEW string needs the user's yes)

1. The turn field, an `AngleField` under `Wedge spreads along`: label **`Wedge turned`** (degrees; blank or 0 is no turn).
2. The button: **`Square to {Seat}'s grain`**.
3. A note when the kerf is square (within 0.5°) to a seated through receiver's grain: **`Square to {Seat}'s grain.`**
4. The bench line turned: **`, spreading 34° from the width toward the thickness`** (or thickness toward width).
5. The out-of-range field error (typed 90 < |a|, or not a number): **`Type a turn between −90° and 90°.`**

## 10. Tests and checks

Loader (carry, drop out-of-range / NaN / orphan key, v72→73 refusal pin), store (`updateTenon` and Fit seat keep it, clear
removes it, 0 never written), mirror (negate, the ±90 fold, length mirror keeps), bodies (0° bit-identical; 90° from width =
thickness kerf; kerf at 30° cut where expected; convex), `wedgeSquareTo` (the splayed stool fixture: 34.3° across the tenon today (33.5° the plan-view turn) → square after;
end-grain receiver null; a sheet good null; unseated null; the fold; `foldKerf` at ±45°, 60°, −90°, 90°; the select
clearing the angle), grain note on the turned direction, cut list and weight
unchanged (§8), bench words. Every test mutated (CLAUDE.md). Browser on dev (the user's Chrome): the splayed stool from the
1099 (b) check (a duplicate: the earlier project is left as is), add a wedge (defaults square, the note shows), type 0 (the
button appears, the kerf visibly turns), click it (square again, one undo step), Plans and the section show the turned kerf,
the bench line's words.

## 11. Left to the builder

Where `wedgeSquareTo` and the turned-direction helper live inside `mortiseJoints.ts`; the field's placement in the grid; the
facet tolerance in §8; any rebuild site the grep finds beyond §4's list (each one a test).
