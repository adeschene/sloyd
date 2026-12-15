# Preset-made hardware types take the library's version (fu 1094)

Date 2026-12-15. The user: "dive in on 1094 with your defaults". No schema change.

## Why

The Bolt and nut preset (fu 1090) and the Hinge cup preset (fu 665) make a new hardware type with pack 1 and no price,
even when the user's browser hardware library (fu 405, `sloyd.hardware.v1`) already holds that type, priced. The user
then prices it again by hand in every project.

## The rule

When a preset would CREATE a type named `N` (after `uniqueName`), and the library holds an entry whose name matches `N`
ignoring case and surrounding spaces (`hardwareModel.ts`' name key, as `libraryPicks`), the new type is that library
entry, whole: its id, name, pack size, price and weight, as the validated copy (`validateHardwareLibrary`), exactly as
"From your library" in the Add menu adopts it. It then reads as in the library in Materials & prices (membership is by id).

It is NOT adopted when the project already holds the entry's id, or a type whose name has the same key (the
`adoptedType` refusal); the preset then behaves as before. The bolt preset's reuse matches names ignoring case
(amended, review): a library version adopted in its own case (`5/16" Nuts`) is found again by name, and `isBoltPresetType`
ignores case too, so the Hinge cup's default stays `New Hinge type` after it.

- A type already in the project is reused as before; its price is never overwritten.
- No match: as today (pack 1, price null).
- Marked types (cam, biscuit, dowel, Domino) untouched; the library holds none (fu 1032). The Cam lock preset is unchanged.
- One edit, one undo, as before. A library read failure means an empty library (the panel already passes none).

## Where

- `hardwareModel.ts`: `libraryMatch(library, project, name)`: the validated library copy or null.
- `boltHardware.ts` `boltHardwarePlan(..., library = [])`: per name, reuse → the library entry → a plain new type.
- `store.ts` `addHoleRows` `opts.library`: the Hinge mint and the bolt plan both consult it; the hinge link follows the
  adopted id.
- `Holes.tsx` takes `hardwareLibrary` (from `Properties`) and passes it on both presets.

## Approaches

A (chosen): adopt the whole library entry, id included: the type is then in the library, as a menu pick is. B: copy only
the price and pack onto a fresh id: the type would then read "Not in your library" though it matches, and Add to library
would clash by name. C: a library default for every new type (the New hardware type dialog too): wider than asked.
