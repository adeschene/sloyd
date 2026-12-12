# Sloyd — follow-ups 2026-12-12c: Generate takes the remembered tape's price (fu 1044)

2026-12-12. Status: the user picked "1044 Generate tape" from a list whose option read "Generate would take the remembered
Iron-on veneer's price and allowances (no size field, so the judged sizes don't change)". Every call below is Claude's unless
marked. No schema change (`CURRENT_VERSION` stays 55; rollback to `0e7c53ec` free: no store or document field is new). No new
words.

## Cause

A fresh Generate parses, converts and judges against the constant `[BUILT_IN_BAND]` (fu 1039 non-goal). A priced built-in tape
(fu 1039: the band library's `band-iron-on` entry) reached New project but never a generated project, so its tape was typed again
in Materials & prices.

## Remedy: fill AFTER the judging, the two unjudged fields only

Built on branch `followups-2026-12-12c`; full suite 648 files, 19255 passed (3 todo); build clean; browser check 4/4 PASS. MERGED `c3a9fc40` and DEPLOYED 2026-12-12 (`index-BFYY-iIm.js`) on the user's "merge and deploy".

- **`withRememberedTapePrice(doc, library)`** (`bandModel.ts`, beside `withRememberedBuiltIn`): an UNTOUCHED built-in (exactly
  `BUILT_IN_BAND`) takes the library tape entry's `pricePerFoot` and `lengthAllowance`, nothing else. Same guards as fu 1039's
  helper; the SAME object when there is nothing to fill.
- **Why only those two.** Measured by reading every non-panel reader: `pricePerFoot` is read only by Buying (`purchase.ts`),
  `lengthAllowance` only by the strip and tape-run lengths (`banding.ts`); no fault, check or size reads either. `thickness` sets
  the core and finished size and the `needs-straight` fault, `tapeWidth` the `tape-narrow` fault (`banding.ts` `judge`): filling
  either after the run would change what its issue count judged. A tape has no width allowance.
- **Not `name`** (Claude's call): the user's pick said price and allowances. A renamed or re-sized library tape shows on the
  generated project's Iron-on veneer row as `Differs from your library`, where Use library version takes the rest (and the
  user sees any tape-narrow fault it causes, as with any edit).
- **Where: `useGenerations`' write**, after `runGeneration` returns and before `createProject` — the one point after judging and
  before the write. The library is read at WRITE time through `optsRef` (`start` has `[]` deps; reading it at the click would be
  fu 1039's stale-closure bug again). App passes `bandLibrary.readFailed ? [] : bandLibrary.types`.
- **Not judging with it** (rejected): passing the remembered tape as Generate's `bandTypes` would leave the schema byte-identical
  (the built-in is the key `veneer` whatever its fields), but it widens what the model is judged against beyond the user's pick
  and makes a fresh Generate's faults depend on the browser's library. Recorded, not built.

## Non-goals

- Refine, Repair and joinery: unchanged; they carry their source project's band types (fu 1039).
- A generated design's solid edgings: minted as today (`mintBandTypes`), not filled from the library.

## Tests (mutation-checked)

- `rememberedBuiltIn.test.ts`: price and allowance only, never thickness, width or name; order kept; same object with nothing to
  fill, a solid entry, only judged fields differing, or a built-in already changed. Copying the whole entry or the width fails 4;
  dropping the untouched guard fails 1.
- `useGenerations.test.tsx`: a 1/2" remembered tape on a 3/4" banded top: the written project has 0 issues, the price and
  allowance, and no band fault; the library read at write time (a library arriving after the click fills); no entry fills nothing.
  Reading the library at the click fails 1; no fill fails 2.
- `MaterialsDialog.bandLibrary.test.tsx` (a regression pin, not a mutation): a generated project's filled built-in against a renamed,
  narrower library tape reads `Differs from your library` + Use library version, and a Save that leaves the row alone (another row
  edited) keeps the library's entry as it was.
- `App.test.tsx`: a finished generation takes the remembered price; an unreadable library leaves the default. Dropping the
  prop, or the readFailed guard, fails it.
