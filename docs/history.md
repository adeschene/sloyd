# Sloyd — round history

> Split out of `CLAUDE.md` on 2026-08-14, when that file passed 195KB. Everything here
> is the **record**, verbatim as it was written at the time: what each round did, why,
> and what each deploy could and could not confirm. `CLAUDE.md` keeps the rules that
> govern new work (invariants, architecture, the module tree); this file keeps the
> reasoning behind them.
>
> Two rounds have **no design spec** and exist only here — the **type-anywhere** round
> and the **empty-solids placeholder**. Do not treat their sections as summaries of a
> document elsewhere; they are the document.
>
> Prohibitions that were embedded in these narratives have been promoted into
> `CLAUDE.md`'s invariants. Where the two disagree, `CLAUDE.md` wins — this file is not
> maintained.

---

## Deployment record

**Production is profile runs a1 + a2** (2026-10-18; `index-BbXkYYy4.js`, CSS `index-gCtQCsSI.css` unchanged, deployed commit `3ee667e`,
merges `305934d` (a1) and `a0b0186` (a2), **SCHEMA 18** — rolling back to `5a9ead8` / `index-B_aEoJl0.js` or earlier refuses every
project saved since: export first). Deployed on the user's word ("Deploy it"; 5279 tests, build clean). Verified: `200` on `/` and a deep route in-network and at the edge; `index-BbXkYYy4.js` and `index-gCtQCsSI.css` (unchanged) at both, sha256 matching `dist/`; the old `index-B_aEoJl0.js` 404s in-network; CSP `connect-src 'self' https://api.anthropic.com` at the edge; the edge bundle carries `Start must be before the Stop`; a real-browser page load: the new bundle, 0 errors, the beacon present, "+ Add board" present; storage read empty first from the CSS asset page, the load's two keys removed there, read back empty after 3s.

The previous deployment: edge profiles chunk 1 + fu 388 (`index-B_aEoJl0.js`, deployed commit `5a9ead8`).

**Production matches `master` as of 2026-10-16 with plans balloons live** (`index-CCbseJx_.js`, CSS `index-CfI7jQOq.css` — changed:
the balloon and number-column styles —, deployed commit `80520db`, merge `2cbfff4`, schema 17 unchanged — rollback to follow-ups 4,
`a9c678e` / `index-BxqTdZO2.js`, is free). Deployed on the user's word (4561 tests, build clean). Verified: `200` on `/` and a deep
route in-network and at the edge, the edge bundle's and CSS's sha256 matching `dist/`, the old bundle and CSS 404 in-network,
the CSP at the edge, the edge CSS carrying `.plans-balloon`, a real-browser load (0 errors, "+ Add board" present), its two keys
removed from a plain asset page and read back empty after 3s.

The previous deployment: **follow-ups 4 live** (`index-BxqTdZO2.js`, CSS `index-BB3TDXsh.css` — changed:
the kerf field and the wrapping header —, deployed commit `a9c678e`, merge `c27f8ff`, schema 17 unchanged — rollback to fu 96,
`bcd2715` / `index-BspJH3pS.js`, is free). Deployed on the user's word (4539 tests, build clean). Verified: `200` on `/` and a deep
route in-network and at the edge, the edge bundle's and CSS's sha256 matching `dist/`, the old bundle and CSS 404 in-network,
the CSP at the edge, the edge CSS carrying `.cutlist-kerf`, a real-browser load (0 errors, "+ Add board" present), its two keys
removed from a plain asset page and read back empty after 3s.

The previous deployment: **fu 96 live** (`index-BspJH3pS.js`, CSS `index-JL_iwVLq.css` — changed: the
leader style —, deployed commit `bcd2715`, merge `9a31093`, schema 17 unchanged — rollback to follow-ups 3, `d07cbaa` /
`index-DwWqjN7c.js`, is free). Deployed on the user's word (4512 tests, build clean). Verified: `200` on `/` and a deep route
in-network and at the edge, the edge bundle's and CSS's sha256 matching `dist/`, the old bundle and CSS 404 in-network, the CSP
at the edge, the edge CSS carrying `.cutlist-layout-leader`, a real-browser load (0 errors, "+ Add board" present), its two keys
removed from a plain asset page and read back empty after 3s.

The previous deployment: **follow-ups 3 live** (`index-DwWqjN7c.js`, CSS `index-BiANCUDt.css` — changed:
the `--scrim` token —, deployed commit `d07cbaa`, merge `11743cd`, schema 17 unchanged — rollback to follow-ups 2, `4ad8881` /
`index-BFCf2c3f.js`, is free). Deployed on the user's word (4505 tests, build clean). Verified: `200` on `/` and a deep route
in-network and at the edge, the edge bundle's and CSS's sha256 matching `dist/`, the old bundle and CSS 404 in-network, the CSP
at the edge, the edge CSS carrying `--scrim`, a real-browser load (0 errors, "+ Add board" present), its two keys removed from
a plain asset page and read back empty after 3s.

The previous deployment: **follow-ups 2 live** (`index-BFCf2c3f.js`, CSS unchanged, deployed commit
`4ad8881`, merge `0f4d732`, schema 17 unchanged — rollback to fu 368, `676225c` / `index-DG6bkBPk.js`, is free). Deployed on the
user's word (4482 tests, build clean). Verified as below: `200` on `/` and a deep route in-network and at the edge, the edge
bundle's sha256 matching `dist/`, the old bundle 404 in-network, the CSP at the edge, a real-browser load (0 errors, "+ Add
board" present), its two keys removed from a plain asset page and read back empty after 3s.

The previous deployment: **fu 368 live** (`index-DG6bkBPk.js`, CSS unchanged, deployed commit `676225c`,
merge `1015f08`, schema 17 unchanged — rollback to follow-ups 1, `558187f` / `index-LdkILHkB.js`, is free). Deployed on the
user's word (4473 tests, build clean). Verified as follow-ups 1 was below: `200` in-network and at the edge, the edge bundle's
sha256 matching `dist/`, the old bundle 404 in-network, the CSP at the edge, a real-browser load (0 errors), its keys cleared.

The previous deployment: **follow-ups 1 live** (`index-LdkILHkB.js`, CSS `index-DdiQhqkN.css`
unchanged, deployed commit `558187f`, merge `333bddf`, schema 17 unchanged — a rollback to curves chunk 2, `1e16c01` /
`index-C-5a29hA.js`, is free). Deployed on the user's word (4472 tests, build clean on the merged tree). Verified per the
deployment rule: `200` on `/` and a deep route in-network and at the edge; the edge bundle's sha256 matches `dist/`; the old
bundle 404s in-network; CSP `connect-src 'self' https://api.anthropic.com` at the edge; a real-browser load (0 errors, "+ Add
board"), its two keys cleared and read back empty after 3s.

The previous deployment: **curves chunk 2 live** (`index-C-5a29hA.js`, CSS `index-DdiQhqkN.css`,
merge `1e16c01`, schema 17 unchanged — a rollback to curves chunk 1, `54ea740` / `index-D4nh2vvL.js`, is free). Merged on the
user's word (4436 tests across 151 files, build clean on the merged tree; branch deleted). Verified per the deployment rule:
`200` on a deep route at the edge; bundle and CSS match `dist/` in-network (via `127.0.0.1`) and at the edge; the old bundle
`index-D4nh2vvL.js` 404s in-network; CSP `connect-src 'self' https://api.anthropic.com` at the edge; a real-browser load (0
errors, the Cloudflare beacon and "+ Add board" present; the load's two keys cleared from a plain asset page and read back
empty after 3s, then navigated away).

**Production matches `master` as of 2026-10-15 with curves chunk 1 live** (`index-D4nh2vvL.js`, CSS `index-B_EfuaB_.css`,
merge `54ea740`, **schema 17** — a rollback to fu 357, `7f851f9` / `index-BZDp6iOz.js`, refuses projects saved since; export
first). Merged on the user's word (4374 tests across 148 files, build clean on the merged tree; branch deleted). Verified per the
deployment rule: `200` on a deep route at the edge; bundle and CSS match `dist/` in-network (via `127.0.0.1`) and at the edge;
the old bundle `index-BZDp6iOz.js` 404s in-network; CSP `connect-src 'self' https://api.anthropic.com` at the edge; a
real-browser load (0 errors, the Cloudflare beacon and "+ Add board" present; its fresh project stored as `version: 17`; the
load's two keys cleared from a plain asset page and read back empty after 3s, then navigated away).

**Production matches `master` as of 2026-10-14 with holes chunk 2 live** (`index-DFCdm3n1.js`, CSS `index-CT8doMkT.css`,
merge `d74e5c5`, schema 16 unchanged — a rollback to chunk 1, `index-CTpNZw9F.js`, is free). Verified per the deployment
rule: `200` on `/` and a deep route in-network and at the edge; bundle and CSS match `dist/` at both; the old bundle 404s
in-network; CSP `connect-src 'self' https://api.anthropic.com` at the edge; a real-browser load (0 errors, the Cloudflare
beacon and "+ Add board" present; its fresh project stored as `version: 16`; the load's two keys cleared from a plain asset
page and read back empty immediately and after 3s, then navigated away).

**Production matches `master` as of 2026-10-14 with holes chunk 1 live** (`index-CTpNZw9F.js`, CSS `index-gw2MZHzH.css`,
merge `2ded5cc`, **schema 16** — a rollback to `bfde00c` refuses projects saved since; export first). Verified per the
deployment rule: `200` on `/` and a deep route in-network and at the edge; the bundle and CSS match `dist/` at both; the old
bundle `index-qj1aqsa6.js` 404s in-network; CSP `connect-src 'self' https://api.anthropic.com` at the edge; a real-browser
load (0 errors, the Cloudflare beacon and "+ Add board" present; its fresh project stored as `version: 16`; the load's two
keys cleared from a plain asset page and read back empty immediately and after 3s, then navigated away). Checked on the dev
server (`docs/browser-verification-holes.md`).

**Production matches `master` as of 2026-10-14 with custom materials chunk 2 live** (`index-qj1aqsa6.js`, CSS
`index-DmVXKxYH.css`, merge `bfde00c`, schema 15 unchanged). Verified per the deployment rule: in-network and edge `200`s, the
bundle hash at both, the old bundle 404, the CSP's `connect-src`, a real-browser load (0 errors; storage cleared, read back empty).

**Production matches `master` as of 2026-10-14 with custom materials chunk 1 live** (`index-DyeArqLP.js`, CSS
`index-D82WvZxV.css`, merge `4851945`, **schema 15** — a rollback below it refuses projects saved since; export first). Verified
per the deployment rule: in-network and edge `200`s, the bundle hash at both, the old bundle 404, the CSP's `connect-src`, a
real-browser load (0 errors; its fresh project stored as version 15; the origin's storage cleared and read back empty).

**Production matches `master` as of 2026-10-14 with AI angles chunk 2 live** (`index-D6x3XODA.js`, CSS `index-S14NxOeA.css`
unchanged, merge `a4914f1`, **schema 14**). Verified: `200` on `/` and a deep route in-network and at the edge; bundle matches
`dist/` at both; `index-DQwrQ8u9.js` 404s in-network; CSP unchanged; a real-browser load with 0 errors, the Cloudflare beacon
and "+ Add board" present; the load's two fresh keys (`version: 14`) cleared and read back empty after 3s, then navigated
away. Checked on the dev server with two paid runs (`docs/browser-verification-ai-angles.md`, "Chunk 2").

**Production matches `master` as of 2026-10-13 with AI angles chunk 1 live** (`index-DQwrQ8u9.js`, CSS `index-S14NxOeA.css`
unchanged, merge `be4c87c`, **schema 14**). Verified: `200` on `/` and a deep route in-network and at the edge; bundle matches
`dist/` at both; `index-CUVCRzP9.js` 404s in-network; CSP unchanged; a real-browser load with 0 errors, the Cloudflare beacon
and "+ Add board" present; the load's two fresh keys (`version: 14`) cleared and read back empty after 3s, then navigated
away. Checked on the dev server (`docs/browser-verification-ai-angles.md`).

**Production matches `master` as of 2026-10-13 with standard views + image export live** (`index-CUVCRzP9.js`, CSS
`index-S14NxOeA.css`, merge `353dd60`, **schema 14**). Verified: `200` on `/` and a deep route in-network and at the edge;
bundle and CSS match `dist/` at both; `index-B11-8iMQ.js` 404s in-network; CSP unchanged; a real-browser load with 0 errors,
the Cloudflare beacon, "+ Add board", "Save image" and the four view buttons present; the load's two fresh keys (`version:
14`) cleared and read back empty after 3s, then navigated away. Checked on the dev server
(`docs/browser-verification-standard-views-image.md`); a saved PNG and the View group's wrap still owe the user a look on
real hardware (fu 319, 320).

**Production matches `master` as of 2026-10-13 with fu 302/303 live** (`index-B11-8iMQ.js`, CSS `index-BkjfVfaC.css`
unchanged, merge `2a19279`, **schema 14**). Verified: `200` on `/` and a deep route in-network and at the edge; bundle matches
`dist/` at both; `index-DtBsK7RB.js` 404s in-network; CSP unchanged; a real-browser load with 0 errors, the Cloudflare beacon
and "+ Add board" present; the load's two fresh keys (`version: 14`) cleared and read back empty after 3s, then navigated
away. Unit-tested only (the checks have no UI of their own).

**Production matches `master` as of 2026-10-13 with turned links live** (`index-DtBsK7RB.js`, CSS `index-BkjfVfaC.css`
unchanged, merge `3e7474f`, **schema 14**). Verified: `200` on `/` and a deep route in-network and at the edge; bundle matches
`dist/` at both; `index-Cu_W4spT.js` 404s in-network; CSP unchanged; a real-browser load with 0 errors, the Cloudflare beacon
and "+ Add board" present; the load's two fresh keys (`version: 14`) cleared and read back empty after 3s, then navigated
away. Feature verified on the dev server (`docs/browser-verification-ai-tapers.md`, "Turned links"), free.

**Production matches `master` as of 2026-10-13 with fu 313's fixes live** (`index-Cu_W4spT.js`, CSS `index-BkjfVfaC.css`
unchanged, commit `db13999`, **schema 14**). A non-finite taper number is rejected in taper words; the prompt's typical-start
sentence reworded; the rest is tests. Verified: `200` on `/` and a deep route in-network and at the edge; bundle matches
`dist/` at both; `index-CV1sw3YE.js` 404s in-network; CSP unchanged; a real-browser load with 0 errors, the Cloudflare beacon
and "+ Add board" present; the load's two fresh keys (`version: 14`) cleared and read back empty after 3s, then navigated
away. Unit-tested only.

**Production matches `master` as of 2026-10-13 with fu 310's fix live** (`index-CV1sw3YE.js`, CSS `index-BkjfVfaC.css`
unchanged, commit `721cfba`, **schema 14**). Refine's change list diffs tapers face by face at display precision. Verified:
`200` on `/` and a deep route in-network and at the edge; bundle matches `dist/` at both; `index-iDivrN-T.js` 404s in-network;
CSP unchanged; a real-browser load with 0 errors, the Cloudflare beacon and "+ Add board" present; the load's two fresh keys
(`version: 14`) cleared and read back empty after 3s, then navigated away. Unit-tested only.

**Production matches `master` as of 2026-10-13 with fu 311's fix live** (`index-iDivrN-T.js`, CSS `index-BkjfVfaC.css`
unchanged, commit `158b2b6`, **schema 14**). An unjoined Refine lists its taper fault once, in the person's words. Verified:
`200` on `/` and a deep route in-network and at the edge; bundle matches `dist/` at both; `index-DWTxNeO6.js` 404s in-network;
CSP unchanged; a real-browser load with 0 errors, the Cloudflare beacon and "+ Add board" present; the load's two fresh keys
(`version: 14`) cleared and read back empty after 3s, then navigated away. Unit-tested only (a dialog render test).

**Production matches `master` as of 2026-10-13 with AI-tapers chunk 2 live** (`index-DWTxNeO6.js`, CSS `index-BkjfVfaC.css`
unchanged, merge `f7a6202`, **schema 14**, unchanged). Verified: `200` on `/` and a deep route in-network and at the edge;
bundle matches `dist/` at both; `index-B4V-pkp9.js` 404s in-network; CSP `connect-src 'self' https://api.anthropic.com` at the
edge; a real-browser load with 0 errors, the Cloudflare beacon and "+ Add board" present; the load's two fresh keys
(`version: 14`) cleared and read back empty after 3s, then navigated away. Features verified on the dev server with two
user-approved paid runs (`docs/browser-verification-ai-tapers.md`, "Chunk 2").

**Production matches `master` as of 2026-10-13 with AI-tapers chunk 1 live** (`index-B4V-pkp9.js`, CSS `index-BkjfVfaC.css`
unchanged, merge `71510e5`, **schema 14**, unchanged). Verified: `200` on `/` and a deep route in-network and at the edge;
bundle matches `dist/` at both; `index-DACMEk1Y.js` 404s in-network; CSP `connect-src 'self' https://api.anthropic.com` at the
edge; a real-browser load with 0 errors (3 three.js deprecation warnings), the Cloudflare beacon and "+ Add board" present;
the load's two fresh keys (`version: 14`) cleared and read back empty after 3s, then navigated away. Features verified on the
dev server (`docs/browser-verification-ai-tapers.md`); no paid joinery run (no key in the dev profile).

**Production matches `master` as of 2026-10-12 with fu 299/300's wording live** (`index-DACMEk1Y.js`, CSS
`index-BkjfVfaC.css` unchanged, merge `610c2f2`, **schema 14**). One face vocabulary (a length face is an end), short chamfer
Edge labels, one refusal pattern. Verified: `200` on `/` and a deep route in-network and at the edge; bundle matches `dist/`
at both; `index-D4EQ6d5G.js` 404s in-network; CSP unchanged; a real-browser load with 0 errors, the Cloudflare beacon and
"+ Add board" present; the load's two fresh keys (`version: 14`) cleared and read back empty after 3s, then navigated away.

**Production matches `master` as of 2026-10-12 with angle cuts chunk 3 live** (`index-D4EQ6d5G.js`, CSS `index-BkjfVfaC.css`
unchanged, merge `b56dcfd`, **schema 14**, unchanged). Verified: `200` on `/` and a deep route in-network and at the edge;
bundle matches `dist/` at both; `index-b4ad9aBu.js` 404s in-network; CSP unchanged at the edge; a real-browser load with 0
errors, the Cloudflare beacon and "+ Add board" present; the load's two fresh keys (`version: 14`) cleared and read back
empty after 3s, then navigated away. Features verified on the dev server (`docs/browser-verification-angle-cuts.md`, "Chunk 3").

**Production matches `master` as of 2026-10-12 with angle cuts chunk 2 live** (`index-b4ad9aBu.js`, CSS `index-BkjfVfaC.css`
unchanged, merge `80e41b6`, **schema 14**, unchanged by this chunk). Verified: `200` on `/` and a deep route in-network and
at the edge; bundle matches `dist/` at both; `index-DLW02CPM.js` 404s in-network; CSP unchanged at the edge; a real-browser
load with 0 errors, the Cloudflare beacon and "+ Add board" present; the load's two fresh keys (`version: 14`) cleared and
read back empty after 3s, then navigated away. Features verified on the dev server (`docs/browser-verification-angle-cuts.md`, "Chunk 2").

**Production matches `master` as of 2026-10-12 with angle cuts chunk 1 live** (`index-DLW02CPM.js`, CSS
`index-BkjfVfaC.css`, merge `5cb0a4c`, **schema 14** — rolling back below 14 refuses every project saved since: export
first). Verified: `200` on `/` and a deep route in-network and at the edge; bundle and CSS at both match `dist/`;
`index-TRoZVkeX.js` 404s in-network; CSP `connect-src 'self' https://api.anthropic.com` at the edge; a real-browser load
with 0 errors (3 warnings), the Cloudflare beacon and "+ Add board" present; the load's two fresh keys (`version: 14`)
cleared and read back empty after 3s, then the page was navigated away. Features were verified on the dev server
(`docs/browser-verification-angle-cuts.md`, including a re-check after the final fix wave).

**Production matches `master` as of 2026-10-12 with fu 273's note live** (`index-TRoZVkeX.js`, CSS `index-D82Pe9tp.css`
unchanged, commit `47548d3`, **schema 13**). Verified: `200` on `/` and a deep route in-network and at the edge; bundle
matches `dist/` at both; `index-BR6V0tAc.js` 404s in-network; CSP unchanged at the edge; a real-browser load with 0
errors, the Cloudflare beacon and "Cut list" present; the load's two fresh keys (`version: 13`) cleared and read back
empty twice and after navigating away. The note itself is unit-tested (no dev-server pass).

**Production matches `master` as of 2026-10-12 with the lumber yield & cost round live** (`index-BR6V0tAc.js`, CSS
`index-D82Pe9tp.css`, merge `f6261fd`, **schema 13**). Verified: `200` on `/` and a deep route in-network and at the edge;
bundle and CSS at both match `dist/`; `index-ulm_-ktQ.js` 404s in-network; CSP `connect-src 'self'
https://api.anthropic.com` at the edge; a real-browser load with 0 errors, the Cloudflare beacon, "Cut list" and
"+ Add board" present; the load's two fresh keys (`version: 13`) cleared and read back empty twice and after navigating
away. Features were verified on the dev server (`docs/browser-verification-lumber-yield-cost.md`).

**Production matches `master` as of 2026-10-12 with fu 264's fix live** (`index-ulm_-ktQ.js`, CSS `index-ysjULoHK.css`
unchanged, commit `d161946`, **schema 13**). Verified: `200` on `/` and a deep route in-network and at the edge; the
bundle matches `dist/` at both; `index-Dk0nNgH6.js` 404s in-network; CSP `connect-src 'self' https://api.anthropic.com`
at the edge; a real-browser load with 0 errors, the Cloudflare beacon and "Plans" present; the fresh `version: 13`
project's origin `localStorage` was cleared and read back empty twice and after navigating away. The fix itself is
pure layout arithmetic, pinned by unit tests; no dev-server pass.

**Production matches `master` as of 2026-10-12 with fu 254's height cap live** (`index-Dk0nNgH6.js`, CSS
`index-ysjULoHK.css` unchanged, commit `7668787`, **schema 13**). Verified: `200` on `/` and a deep route in-network
and at the edge; the bundle matches `dist/` at both; `index-CNnZg_b6.js` 404s in-network; CSP `connect-src 'self'
https://api.anthropic.com` at the edge; a real-browser load with 0 errors, the Cloudflare beacon and "Plans" present;
the fresh `version: 13` project's origin `localStorage` was cleared and read back empty twice and after navigating
away. The height cap itself was checked on a dev server (a 36x12x72 bookcase: the trio at 82.06% width, aspect 1.523).

**Production matches `master` as of 2026-10-12 with the plans-sheet round live** (`index-CNnZg_b6.js`, CSS
`index-ysjULoHK.css`, merge `b023ac8`, **schema 13**, unchanged). Verified: `200` on `/` and a deep route
in-network and at the edge; the bundle and CSS at both match `dist/`; the old `index-DrjjRDmM.js` 404s in-network;
CSP `connect-src 'self' https://api.anthropic.com` at the edge; a real-browser page load with 0 errors, the
Cloudflare beacon, and "Plans", "+ Add board" and the Explode slider present. The load wrote a fresh empty project
stored as `version: 13`; that origin's `localStorage` was cleared and read back empty twice (3s apart) and again
after navigating away. Features were verified on the dev server (`docs/browser-verification-plans-sheet.md`).

**Production matches `master` as of 2026-10-07 with the components round live** (`index-3fpWh8yo.js`,
CSS `index-QQ-rJZea.css`, merge `9012e1e`, **schema 11**). Verified:
- `200` on `/` and on a deep route, in-network and at the edge;
- the new bundle served at both;
- the old bundle 404s in-network;
- CSP `connect-src 'self' https://api.anthropic.com` at the edge;
- a headless real-browser load with 0 page errors, its `localStorage` cleared afterwards.

**Production matches `master` as of 2026-10-06 with the assemblies round and its two same-day follow-ups live**
(`index-DVAS8FuS.js`, deployed commit `029becf`: the fade hides the grid and reads as a grey ghost,
and a click on empty space inside an assembly moves up one level; both at the user's request after
looking at production). Before those: `index-hmc0odAl.js`, CSS `index-BYFkbcnj.css`, deployed commit
`f8f76e8`, merge `699cc45`, **schema 10**. Verified: `200`
on `/` and a deep route in-network and at the edge, the new bundle at both, CSP `connect-src 'self'
https://api.anthropic.com` at the edge, and a real-browser load (0 page errors) with that browser's
`localStorage` cleared afterwards. The old bundle 404s in-network; at the edge it answered `200` from
Cloudflare's cache, which is harmless for a hashed asset the HTML no longer names.

**Production matches `master` as of 2026-10-06 with the linking round live** (`index-BwdHsyEM.js`,
CSS `index-C7v9uwho.css`, merge `d3120cf`, **schema 9**). This entry also stands in for the seven
deploys of 2026-10-05/06, which are recorded in their round sections below rather than here:
joinery fixes `index-BzWa2ZGT.js` (`c31dd82`), joinery residues `index-D_wzi7Bx.js` (`2b96eb2`),
multi-select `index-D7ySMvky.js` (`232917f`), hide/unhide `index-BpdcUlXf.js` (`366eb37`), quarter
turns `index-bSuJPbkx.js` (`a24287f`, schema 8), copy in a row `index-B8i7dotN.js` (`7487aca`) and
linking. Each was verified the same way: `200` on `/` and a deep route in-network and at the edge,
the new bundle at both, the old bundle 404, CSP `connect-src 'self' https://api.anthropic.com` at
the edge, and a real-browser load with that browser's `localStorage` cleared afterwards.

**Production matches `master` as of 2026-10-05 with the fu 197 round live.** The bundle went from
`index-DjL6FbOz.js` to `index-Ci3NLhVT.js`, and the CSS is unchanged (`index-DqhKBEnY.css`). The
merge commit is `658dfcc`. Verified after the deploy: the new bundle on `/` and a deep route, both
in-network and at the edge, and CSP `connect-src 'self' https://api.anthropic.com` unchanged at the
edge. The change was verified against the dev server (`docs/browser-verification-fu197.md`).

**Production matches `master` as of 2026-10-05 with the fu 200 round live.** The bundle went from
`index-BvsB1zA6.js` to `index-DjL6FbOz.js`, and the CSS is unchanged (`index-DqhKBEnY.css`). The
merge commit is `f37734b`. Verified after the deploy: the new bundle on `/` and a deep route, both
in-network and at the edge, and CSP `connect-src 'self' https://api.anthropic.com` unchanged at the
edge. The change was verified against the dev server (`docs/browser-verification-fu200.md`).

**Production matches `master` as of 2026-10-05 with the 198/199 round live.** The bundle went from
`index-JBiJohQE.js` to `index-BvsB1zA6.js`, and the CSS is unchanged (`index-DqhKBEnY.css`). The
merge commit is `fb8a094`. Verified after the deploy: the new bundle on `/` and a deep route, both
in-network and at the edge, and CSP `connect-src 'self' https://api.anthropic.com` unchanged at the
edge. The changes were verified against the dev server (`docs/browser-verification-fu198-199.md`),
not exercised on production.

**Production matches `master` as of 2026-10-04 with the cut storage round live** (follow-ups 195,
196). The bundle went from `index-BPmx9i74.js` to `index-JBiJohQE.js`, and the CSS is unchanged
(`index-DqhKBEnY.css`). The merge commit is `7fa749d`. Verified after the deploy: the new bundle on
`/` and a deep route, both in-network and at the edge, and CSP `connect-src 'self'
https://api.anthropic.com` unchanged at the edge. The button and the new storage were not exercised
against production — seeing them needs a document with cuts — and were verified against the dev
server (`docs/browser-verification-cut-storage.md`).

**Production matches `master` as of 2026-10-04 with the cut lines round live** (follow-ups 192,
193; 194 closed by decision). The bundle went from `index-Cw_EeWuY.js` to `index-BPmx9i74.js`,
and the CSS is unchanged (`index-DqhKBEnY.css`). The merge commit is `f602a2d`. Verified after the
deploy: the new bundle on `/` and a deep route, both in-network and at the edge, and CSP
`connect-src 'self' https://api.anthropic.com` unchanged at the edge. The new lines were not
exercised against production — seeing them needs a document with cuts — and were verified against
the dev server (`docs/browser-verification-cut-lines.md`).

**Production matches `master` as of 2026-10-04 with the cut words round live** (follow-ups 180,
181, 189). The bundle went from `index-Ci7lVCzJ.js` to `index-Cw_EeWuY.js`, and the CSS is
unchanged (`index-DqhKBEnY.css`). The merge commit is `8c9be52`. Verified after the deploy: the new
bundle on `/` and a deep route, both in-network and at the edge, and CSP `connect-src 'self'
https://api.anthropic.com` unchanged at the edge. The words themselves were not exercised against
production — seeing them needs a document with cuts — and were verified against the dev server
(`docs/browser-verification-cut-words.md`).

**Production matches `master` as of 2026-10-04 with the joinery round live** (phase 2,
follow-up 171). The bundle went from `index-B2Yuq550.js` to `index-Ci7lVCzJ.js`, and the CSS is
unchanged (`index-DqhKBEnY.css`), because the dialog reuses the existing overlay classes. The
merge commit is `d2a14ac`.

Verified after the deploy:
- `200` on `/` and on a deep route, both in-network and publicly;
- the new bundle served at both;
- CSP `connect-src 'self' https://api.anthropic.com` unchanged at the edge (joinery calls the
  API through it, as Generate does).

The round was verified first against the dev server with the user watching, using four paid
calls. There is no schema change, so a rollback to `index-B2Yuq550.js` costs only this round.

**Production matches `master` as of 2026-10-04 with the phantom-cut round live** (follow-up
178). The bundle went from `index-CoHIAVxf.js` to `index-B2Yuq550.js`, and the CSS from
`index-Co3i2lF7.css` to `index-DqhKBEnY.css` (the `.field-note` pill). The merge commit is
`e7bf3bc`.

Verified after the deploy:
- `200` on `/` and on a deep route, both in-network and publicly;
- the new bundle served at both;
- CSP `connect-src 'self' https://api.anthropic.com` unchanged at the edge.

The round was verified against the dev server first, with the user watching. There is no
schema change, so rolling back to `index-CoHIAVxf.js` costs only this round.

**Production matches `master` as of 2026-10-04 with the stopped cuts round live.** The bundle
went from `index-BhhW2iNw.js` to `index-CoHIAVxf.js`; the merge commit is `c054ede`. The CSS
is unchanged (`index-Co3i2lF7.css`).

Verified after the deploy:
- `200` on `/` and on a deep route, both in-network and publicly;
- the new bundle served at both;
- CSP `connect-src 'self' https://api.anthropic.com` unchanged at the edge.

The round was verified against the dev server first, with the user watching.

**This is the first schema bump since the guide-points round: v6 → v7.** Rolling back to
`index-BhhW2iNw.js` would refuse every document saved by this build, so export first.

**Production matches `master` as of 2026-10-03 with the key check round live** (follow-up 174):
bundle `index-B9DOKF_H.js` → `index-BhhW2iNw.js`, merge commit `d0ba83b`, the day's fourth
deploy. The CSS is unchanged (`index-Co3i2lF7.css`). Verified after: `200` on `/` and on a
deep route, both in-network and publicly; the new bundle served at both; CSP `connect-src
'self' https://api.anthropic.com` unchanged at the edge (the free check call depends on it).
Verified against the dev server first, with the user watching. There is no schema change.

**Production matches `master` as of 2026-10-03 with the held and stable round live** (follow-up
165): bundle `index-CHx6ZAo-.js` → `index-B9DOKF_H.js`, merge commit `a0f452f`, the day's
third deploy. **The CSS hash did not move** (`index-Co3i2lF7.css`), because the round is
TypeScript-only. Verified after: `200` on `/` and on a deep route, both in-network and
publicly; the new bundle served both at the edge and in-network; CSP `connect-src 'self'
https://api.anthropic.com` unchanged at the edge. The feature was verified against the dev
server with the user watching, then deployed, the normal order. Nothing was exercised
against production. There is no schema change.

**Production matches `master` as of 2026-10-03 with the batch variety round live** (follow-up
164): bundle `index-BAsxEohe.js` → `index-CHx6ZAo-.js`, CSS `index-DEQSkZ3q.css` →
`index-Co3i2lF7.css`, merge commit `b46b28d`. It is the day's second deploy. The CSS hash
moved because the round added the plan-line and concept styles. Verified after: `200` on `/`
and on a deep route, in-network and publicly; the new bundle served both at the edge and
in-network; and CSP `connect-src 'self' https://api.anthropic.com` unchanged at the edge.
**This deploy follows the deployment rule's normal order**, live test first and deploy
second, unlike the Generate round's earlier the same day. Its feature was verified against
the dev server with the user watching (`docs/browser-verification-batch-variety.md`), so
nothing was exercised against production. There is no schema change.

**Production matches `master` as of 2026-10-03 with the Generate round live**: bundle
`index-CZu96cak.js` → `index-BAsxEohe.js` (CSS `index-CtYur9k3.css` → `index-DEQSkZ3q.css`),
merge commit `fa834dc`. Verified after: `200` on `/` and on a deep route, both in-network and
publicly; the new bundle served at the edge; and the edge's CSP reading `connect-src 'self'
https://api.anthropic.com`. That last check is the one thing the dev server cannot show,
because it sends no CSP.

**This round broke the order the deployment rule assumes, and said so.** It was deployed
*before* its live test and its docs, at the user's request, so they could drive real
generations on the live site. This was safe for a reason specific to the feature:
generation only ever adds new, unactivated library projects (invariant 36) and never writes
into the open one. **The premise behind the request was wrong.** The user can watch the
Playwright browser this session drives, so "Claude drives the dev server, the user
supervises" was available and is the route for next time. The results are in
`docs/browser-verification-generate.md`.

**Production matches `master` as of 2026-08-31 with the ply-sign round (163) live** — bundle
`index-DU8uasNy.js` → `index-CZu96cak.js`, commit `eb6a632`, the **fifth** deploy of that day
and the only one of the day's ten rounds that began with a user bug report. **The CSS hash did
not move** (`index-CtYur9k3.css` both sides), which is the mirror of the standing note that a
CSS-only round still moves the JS hash: a TypeScript-only round leaves the CSS asset alone.
Verified after: `200` on `/` and on a deep route both in-network and publicly, the new bundle
served at the edge and in-network so it is not a stale-cache read, the app mounted with canvas
1296×1168 and the full toolbar, storage banner absent, indicator reading *Saved locally*, 0
console errors with only the two known THREE deprecation warnings, and `localStorage` cleared
in the verifying browser afterward and confirmed empty.

**Its own change was not exercised live, and that reason is the strongest in the series**:
seeing it needs a plywood board *with a cut*, so exercising it would write a document into the
verifying browser. Its correct appearance on a healthy empty load is no appearance, and that
was checked. It was measured against the dev server instead — the edge of a dadoed 3/4"
panel rendered straight on and read back with `gl.readPixels`, `D27 L78 D82 L158 D55` before
against five even plies after, on a scanline the cut does not touch.
`docs/browser-verification-ply-cut-uv.md` carries that and the before/after image. **26a does
not apply to this evidence**: nothing in the path rests on undefined shader behaviour — CPU-
drawn textures, `BoxGeometry`, `MeshBasicMaterial`, no lighting term and no `pow`.

**No schema or storage-layout change**, so rolling back costs only the round.

**The cut list line of work is CLOSED as of 2026-08-01** — cut list, diagrams, label
layout, per-face views and board feet are all shipped and merged to `master`. Do not
treat any of the five as in-flight.

**Production matches `master` as of 2026-08-04, all THREE of that day's rounds included.**
The tape measure and guide points (`dbca088`, bundle `index-BFdaQ-al.js` →
`index-BV9UlR3E.js`), then type-anywhere distance entry (`1e61eae`, `index-BV9UlR3E.js` →
`index-BvW6so6V.js`), and then cardinal guides (`a998793`, `index-BvW6so6V.js` →
`index-K_vbIrhN.js`) were each merged and deployed the same day, as
cut-aware snap points, snap-move and selected-board grabs were before them — unlike the
three rounds before *those*, which sat merged and held back at the user's choice. **The
live schema frontier is now v6, not v5** — the paragraph further down describing v5 as the
first bump to reach production is history, not the current gate; see the v6 rollback note
below it. Cardinal guides changes no schema, so **rolling back only that one is free**: a
document saved by it reads `version: 6` and the previous image opens it unchanged, guides
and all. `DEPLOYMENT.local.md` carries all three runbook entries and what each could and
could not confirm live: the guide-points deploy confirmed the tool's *arming* surface only,
and the type-anywhere and cardinal-guides deploys each confirmed **nothing** of their own
change, because the readout renders only once the tape is anchored — and `X`/`Y`/`Z` act
only when it is — and anchoring needs a board, so the standing localStorage rule below
applied totally rather than partially to both. `sloyd.autosave.v1` was confirmed absent in
the verifying browser after all three.

**Production matched `master` at 2026-08-03 too, cut-aware snap points included**, and
that deploy is worth keeping distinct from the two above, because part of what it carried
was a bug fix rather than a feature. Verified after it: `200` on `/` and on a deep route
both in-network and publicly, the new bundle (`index-BH2XnbVu.js` → `index-BFdaQ-al.js`)
served at the edge and in-network (so this is not a stale-cache read), the app mounted
with its canvas and full toolbar, 0 console errors (two known three.js deprecation
warnings), and exactly one Cloudflare beacon.

**The bug fix inside the cut-aware snap points deploy is worth knowing by name.**
`boardSnapPoints` now filters through `stockProbe` (design §5.1,
follow-up 122), which stops a rabbet's flush-end mouth positions being offered as markers
hanging a quarter-inch out in the air over removed stock. That defect predated the round
— it had been true of every rabbet since joinery shipped, and it went live with snap-move
— so production carried it until this deploy. Rollback costs nothing but the round: no
schema change, so a document saved by either build reads `version: 5` and opens in the
other unchanged.

**That round's own change could NOT be confirmed against production, and that is the
standing rule working rather than a gap in the check.** A cut point only exists on a board
that has a cut, so seeing one marked means building a document — which writes
`sloyd.autosave.v1`, which is the user's real project. So the deploy was confirmed by
bundle hash, and the feature itself was verified against the dev server twice
(`docs/browser-verification-cut-snap-points.md`, the main pass and its re-check after the
§5.1 fix). `sloyd.autosave.v1` was confirmed **absent** in the verifying browser
afterward — checked, not assumed. Contrast the selected-board grabs deploy below, where
the round's change *was* confirmable live because arming a tool writes nothing.

**That earlier verification touched production's `localStorage` not at all, and the reason
is worth carrying forward.** Arming the Move tool is a change to `tool`, which is view state
beside `selectedId` — outside the document, outside the undo stack, never saved — so the
hint could be confirmed live while `sloyd.autosave.v1` stayed absent in the verifying
browser (checked, not assumed). Everything needing an actual board was exercised against
the dev server. The standing rule's test is whether an interaction writes a document, not
whether it looks small.

**Snap-move carried no version-gate rollback cost**, unlike the deploy described below.
It changes no schema, so a document saved by the live build still reads `version: 5` and
the previous image opens it unchanged — rolling this one back would cost nothing but the
tool itself. That is a property of this round, not a new general rule: the paragraph
below still governs any rollback past the sheet-nesting deploy.

**Production was verified by loading the page only, and that is a standing rule rather
than this round's shortcut.** Sloyd has no server-side state, so `sloyd.autosave.v1` in
the user's browser *is* their project; exercising a new feature against production would
overwrite it with a demo document and there is nothing to restore from. New rendering
gets verified against the dev server (that is what
`docs/browser-verification-snap-move.md` is), and the deploy itself gets confirmed by
bundle hash. See `DEPLOYMENT.local.md` for the full statement.

**The live version gate is v6, and rolling back past the guide-points deploy is what now
costs something.** A document saved by the current build carries `version: 6`; the
previous image (`index-BFdaQ-al.js`) understands up to 5 and *refuses* such a file rather
than silently dropping the guides — which is the gate working as designed, and is exactly
the silent-data-loss case the bump was argued from. Autosave lives in the browser at
`sloyd.autosave.v1`, so rolling back that far would strand any project saved since.
Export first if it ever comes to that. The type-anywhere deploy on top of it changed no
schema, so rolling back only *that* one is free.

**The sheet-nesting deploy was the first to ship a schema bump at all**, and its
paragraph is kept because the reasoning is the pattern rather than because the numbers are
current: a document saved by that build carried `version: 5` and the image before it
understood up to 4, refusing the file rather than silently dropping the kerf. Read it as
the first instance of the rule the v6 paragraph above now states with live numbers.
`DEPLOYMENT.local.md` has the full runbook and every bundle hash.

What is deliberately *not* built sits in two places, and both are decisions rather than
omissions: the **"Deferred behind it"** paragraph below (CSV export and name
run-collapsing — the only two items left there now that sheet-goods nesting is closed
by the round below — both declined with reasons worth reading before re-proposing),
and `docs/follow-ups.md`'s open entries. **48 and 49 — a board whose cuts remove all its
stock rendering as nothing — are now CLOSED**, by the empty-solids placeholder described
below; one open follow-up now has a user-visible consequence — see 92 below, bounded to
near-1:1-aspect-ratio parts under free rotation. Two things about the
diagrams remain unverified rather than fixed: a **print-to-PDF render** (this host's
Playwright exposes no `pdf()`) and **hatch-versus-cross-hatch legibility at screen
size**, which is a recorded negative finding, not an assumption — see follow-ups 76
and 79.


---

## What each round did

**Glue-ups from narrow stock (2026-10-29, deployed `31dc0f6`, no schema change; fu 268).** The user picked it from the feature gaps' residue and skipped the
questions. Claude's spec put the one real decision to them — derive the glue-up in Buying from the shop's stock list (A) or store a strip
count on the part (B, schema 30, so the cut list could show it for hardwood too) — and they took A. The governing rule is that a glue-up
runs ONLY where Buying said `too wide`, so every other part buys byte for byte as before. Built inline: the review of the plan's own
mutations found three tests that could not fail (a metric case a raw `<=` passed, a too-long guard no glue-up could reach, and the plan's
band fixture banding an end), each replaced by a case that does; a fifth too-wide test the plan missed and one identity hash changed
by design, diffed before re-capture. The opus whole-branch review found nothing above Minor; its first Minor — the spec's uncapped strip
count can produce an absurd plan from an odd stock list — went back to the user as fu 564. Seen in the user's Chrome: a 22" pine top
bought as two strips on one 1×12 × 8′. After the deploy the user ruled on fu 564 — "cap the strip count, fewest strips wins" — so
every long-enough thickness is tried, the fewest strips win (a tie to the thinner), and the count stops at 24, which also removes the
stall a stored near-1/8" stock width could cause; its mutation test had to be a stall test, since the refusal after the loop hid an
unbounded count. Deployed as `4420042`.

**Parametric resize (2026-10-28/29, deployed `e09003b`, no schema change).** The last open feature gap the user picked. They skipped the
brainstorm questions, so the spec took the SketchUp reading of "parametric" — a stretch at a line, nothing stored — over Fusion's stored
constraints, and every call was Claude's, then approved. Built subagent-driven, eight tasks with a review each. The reviews mattered: a
full-length chamfer or curve along the stretch was refused until ruled a prism that simply lengthens (Ruling 2); the panel reset the line
on every keystroke of the size; and the opus whole-branch review, with a 7k-plan fuzz, found that a shrink could push a part starting in
the removed wood past the fixed side, so the result was wider than typed. The first fix (Ruling 7) used a strict bound and missed a part
exactly ON the line; the re-review caught it and the user approved the inclusive band (Ruling 9). Seen in the user's Chrome: widen, raise,
shrink back, both refusals, undo. CLAUDE.md was then trimmed to 55KB, and a review put back seven rule clauses the trim had moved out.

**Saved views (2026-10-28, deployed `ee43d69`, schema 29).** The other half of the views gap. The user skipped the brainstorm questions,
so the spec was all Claude's calls: views stored in the document (a bump, since a 28 build would drop them on round trip), holding the
camera (ortho as a visible world height, so a window size does not change what a view shows), section, explode and hidden ids. A fresh
builder check raised two points Claude settled: hidden ids re-key with Group/Ungroup in the same edit, and each go-to-view is its own
hide entry. Built subagent-driven, six tasks. The reviews earned their keep: a regression test that could not fail (it used `addBoard`,
which refuses before `edit`), a spec line the brief dropped (Save view focusing the new name), the fix's own bug (the focus re-grabbed on
every reopen), a missing accessible name per row, and three invariants' full text silent on views. The camera timing was traced against
drei's source: a restore that switches projection holds its pose through the one render where the camera has changed but the controls
have not. Seen in the user's Chrome; the window resize and export/import stay owed by eye. CLAUDE.md hit its 60KB budget this round.

**X-ray (2026-10-28, deployed `c0d3b30`, no schema change).** Picked by the user ("seeing joints hidden inside the parts"). A throwaway
spike in the user's Chrome reused the assembly fade for every part the selection does not cover; the user approved the look as is
("That looks good to me"). A builder check raised clicking through a faded part (the user ruled draw-only; fu 539) and assemblies'
click rules (kept). Built inline (`fadedFor` the one decision, a button and R); an opus review found nothing blocking.

**The first real-hardware pass, and its fixes (2026-10-28, after the three rounds).** Until now every browser check ran on the VPS's
software GL (llvmpipe/SwiftShader), and the X11-forwarded headed Chrome took ~312% of the four cores and timed out on clicks. The user
set up a MobaXterm tunnel (their port 5199 → the VPS dev server; SSH port 2222, key auth) and the claude-in-chrome extension, so their
own Chrome, on their own GPU, became the check browser at full speed, with Claude driving and the user watching. A note learned on the
way: after a source edit, Vite serves the app's modules with `?t=` stamps, so a script must import the store at the URL the page itself
loaded (`performance.getEntriesByType('resource')`), or it drives a second store. Two consequences. (1) The three rounds' owed looks
(fu 526, 532, 537) were seen and closed; the user ruled the tiny-weight wording (`under 0.1 lb|kg`, never `about under`; `97b7b1e`).
(2) A sweep of every owed real-hardware and by-eye item that needed no phone, print or paid run
(`docs/browser-verification-real-hardware-2026-10-28.md`) closed 21 follow-ups and confirmed one bug, fu 347: section caps speckled and
a tenon or tail inside its socket unreadable. Two root causes, each proven by a one-line change watched in the user's Chrome: the cap,
a zero-thickness DoubleSide shadow caster that also receives, self-shadowed (now `shadowSide = BackSide`); and its outline lay ON the
plane behind its own polygon-offset fill (now lifted 0.01" toward the viewer, and lighter on a dark cap, `capOutlineColor`). Deployed
`74b6289`.

**What align and space evenly did (2026-10-28)** (feature-gaps §4; spec `2026-10-28-sloyd-align-distribute-design.md`, the user skipped
the brainstorm questions and approved the draft; plan `2026-10-28-sloyd-align-distribute.md`; branch `align` from `844a2a5`; inline
execution, then one whole-branch review). Three build tasks, test-first: the pure decisions (`align.ts`) — the plan's drift test, a
1e-12 equal-gap check, could NOT catch a running-sum placement (ulp drift ~1e-16: the mutant survived), so spec §4's formula was pinned
exactly per item and the mutant then failed; the store actions (one `edit` folding `translateItems`, `judgeHeld` after; the snap
mutation caught by a metric off-grid test); the Align section. Several hand fixtures were wrong (a flat part's Y extent is its
thickness; a refusal fixture that actually fit) — the code was right each time. The browser check spaced three shelves in a carcase
at 6.5625" gaps and aligned their fronts to a side, and two undos restored them.

**What part labels did (2026-10-28)** (feature-gaps §3; spec `2026-10-28-sloyd-part-labels-design.md`, the user skipped the
brainstorm questions and approved the draft as written; plan `2026-10-28-sloyd-part-labels.md`; branch `labels` from `dcfe2ec`;
inline execution, then one whole-branch review). Three build tasks, test-first: `labels.ts` (four sticker presets whose page fill is
tested by hand; one label per piece; `pagesOf` with Start at) — its metric test caught the spec's own size template printing
`508 × 89 mm × 19 mm` (a metric `row.dims` already carries its unit), so the size became ONE `formatSize`; the Labels sheet
(a mutation of the skip off-by-one survived because it is an equivalent mutant — the cell at Start at always holds the first label —
and was recorded as such, after first being logged as caught by mistake); the wiring (Labels opens in the cut list's place). The
browser check measured the printed PDF: one page per preset, Letter exactly and A4 within 0.32 pt, the first and last stickers within
0.0001", the page at the paper's corner; and found the true-size page overhanging the sheet on screen (fixed).

**What weight did (2026-10-28)** (feature-gaps §3 "Weight"; spec `2026-10-28-sloyd-weight-design.md`, the user picked option A —
density on the material, schema 28 — and skipped the brainstorm questions; plan `2026-10-28-sloyd-weight.md`; branch `weight` from master
`f824f89`; inline execution, then one whole-branch review). Six build tasks, each test-first with a mutation: the weight and density text
(`units/quantity.ts`); `MATERIALS[*].density` and `CustomMaterial.density` (a malformed one drops the field, never the material, so no part
turns pine), schema 28 and the version pins it moved; `weight.ts` (inv 63) — the volume of `boardBodies` through the existing
`bodyVolume`, so `partMass` and every check stayed untouched by construction instead of being refactored onto a shared helper as the plan
said, and the partition proven by a pairwise body-overlap test plus hand volumes for every feature kind; the cut list's group and project
weights (the edging mutation SURVIVED the first test, which asserted only "> 0", and was tightened to hand values); Properties' Weight line
(the spec's own hand number was wrong — 0.75·6·24/1728·44 is 2.75 lb, not 1.375 — the code was right); the Density field (each dialog row
carries its units, and the refusal's limit is rounded down so 2402 kg/m³, not 2403, is the one stated). The cut list got about 0.1 ms slower
on the fixtures (partGeometry's key per part), accepted: it is a modal sheet.

**What half-blind dovetails did (2026-10-27/28)** (dovetails chunk 3; fu 497's joint half; spec
`2026-10-27-sloyd-half-blind-dovetails-design.md`, approved with all five §9 items as proposed; plan `2026-10-27-sloyd-half-blind-dovetails.md`;
branch `half-blind` from master `48d2f92`; **schema 27**; subagent-driven, seven build tasks each task-reviewed, one fix round; NOT merged or
deployed when written). The user said "you pick, just start"; Claude picked the gap (feature-gaps §1). The scope split was Claude's call:
a front TALLER than its sides (fu 497's other half) touches the shared heights refusal in `planCorners`, so it moved to fu 485, re-worded
for box joints and both dovetail kinds together.
1. `5c5e9c9` — the proof first (the dovetails spec's SD1 named stopped sockets as the place view curves might not hold): `Dovetail.lap`,
   the pins' view curves from the LAP PLANE to the inside face, the `lap` fault before `depth`, the pins' `X = thickness − lap`, snap
   corners on the lap plane, `dovetailValues` omitting an absent lap (the builder check had found the `|undefined` suffix that would have
   changed every through row's key). 72 partition cases across layouts, laps, swaps, the drawer, a carcase and a width run, mutated; the
   mesh watertight, caps hand-derived. No fallback (the lap-slab split) was needed. The pre-flight scan had caught the plan's own narrow
   example not faulting as through; replaced with numbers that do.
2. `c319c67` — schema 27: `validateDovetails` drops an entry with a bad `lap`, copies a valid one on either role; seven tests' version
   numbers edited.
3. `5f29f04` — the planner: `JointKind.inset` and step 3a in `cornerPlan.ts` (`far` moved, not only `size`: the spec review's correction,
   mutated on the min side), `dovetailCornerStyle` the one tails-side and lap decision, `autoLap`, the narrow probe on the true extent (a
   1-1/2" front at 1:4 takes 3 tails half-blind, 2 through), the success lines. Rulings: `dovetailedLines` throws on a lap without units;
   the 3a-before-plain-stock order.
4. `78d1b6c` — the Joint select and the Lap field; a typed lap of 0 or less reads the field's parse sentence from the planner too (it had
   read `too thin for a 0" lap`).
5. `a6ef54c` — the checks: one lap-slab contact box; the half-blind drawer and carcass check clean. No verdict depends on the box.
6. `df2dc46`, `0a2a830` — the cut-list lines and the bench's lap (figure B `depth + lap` thick, the chain at the lap plane, the band and
   `lap <x>`; the bench key gains the lap). The review's one Important: one `dovetailLine` template for both kinds. The named risk (mirror
   twins in a mixed drawer) proved pre-existing for through drawers with unequal front and back (fu 519).
7. `7e6beae` — joinery, Refine and Repair pinned on a half-blind drawer (test only). Ruling: the through-groove exemption kept on the
   lapped pin part.
Then these records (inv 62 and inv 38's clause, versioning, module map, fu 485/497 and 516–521, the spec's *Amended (build)* block).
9867 tests across 272 files.
After the build (2026-10-28): Task 9's browser check passed headless (the X display was gone; a stale `DISPLAY` had to be unset for
WebGL); the final whole-branch review found nothing blocking, and its fix wave (`22a66f2`) retitled stale version tests, fixed a snap
comment and added three record-only notes to fu 521. Merged `33de29a` and DEPLOYED (`index-aWJcbSuP.js`, schema 27). The user approved
the *Amended (build)* block, then asked Claude to do the copy and label review itself (fu 518, 520): the pins line now names the lap
(`their narrow ends behind a <lap> lap on …`), the fault reads `the lap is too thick for the part`, and figure B draws the lap plane
dashed over unshaded wood (the tinted band read as neither wood nor waste); merged `fbe4bd2`, DEPLOYED (`index-BBLukTqT.js`, no schema
change). The user left fu 519 (mirror-twin sides in a mixed drawer) as is.

**What joinery features chunk 3 (bands) did (2026-10-22)** (fu 398's joinery and Repair half; spec
`2026-10-21-sloyd-joinery-features-design.md` §3.3, §3.4, §4.4, §5, §7; plan `2026-10-22-sloyd-joinery-bands.md`; branch `joinery-bands`
from `ae6dc58`; **no schema change** (20); subagent-driven, six tasks plus a final review and one fix wave; merged `1d39344` and deployed
2026-10-22 as `index-bKxsxRuC.js`). Add joinery and Repair stop refusing banded projects; Refine still refuses.
1. `aab9906`, `1623f60`, `b5bd62d` — the visible run (`banding.ts` `visibleRun`): strips, tape and glue lines count only the run a
   full-thickness cut through the band at a run end leaves, so a tenoned edged rail buys its plain length. The review found the first
   rule ignored the band's depth (a shallow end cut under-bought), so P12 was amended to "reaches through the band", with give-way kept
   at a shortened end; tape's depth is its type's thickness.
2. `abf0845` — band zones in `featureAllowed` (`featureRegions.ts` `bandRegions`, judged as stored in the original frame, P9–P11), with
   the user's planning-time dado ruling: an edged shelf is housed whole.
3. `96ec3ea` — the refusals lifted (`bandedRefusal` is Refine-only; `repairDocument` no longer withholds); `sameJoined` compares bands.
4. `a81e8a6` — the bands oracle (`bandsOracle.test.ts`, independent strips from the band types; 330 documents, 6372 joined runs).
5. Final review and fix wave: `66e6e4c` (F1, a negative strip and a backward glue line when give-way outran the visible run), `6b9be5a`
   (F2, the user's "Fix now": a 3/4"-edged receiver lost its stopped dado to the fixed 1/4 minimum inset; now the inset clears the
   band), `399e836` (minors). The fixer then measured that the common bookcase (front-edged sides, a shelf flush front and back) still
   lost its stopped dado, because one conflicting stop end ruled the kind out; the user ruled "Offer clear ends" (`b34e8f1`), which
   reverses chunk 1's execution ruling.
6. `72a3524` — the live check on the dev server (free checks pass; the paid run is owed to the user's approval).

Residue: fu 418–423 (the rest record-only). 7483 tests across 221 files.
7. fu 419, the same day (the user: "fix fu 419"; `ac799bb`, deployed at `3162e68` as `index-DoG-TXKm.js`): under Mitred a corner is
   mitred only where a mitre can be cut — a shortened corner, or one where a notch left a strip's mitred inner edge ≤ EPS, is joined as
   under Long there (`endModesOf`), so neither the neighbour's mitre over a square end nor the impossible mitred leftover is printed. The
   user then approved all paid runs: one Add joinery run on the edged bookcase (≈ $0.01) gave 2 stopped dados stopping 3/4" short of
   the front edging and 2 rabbets, with "mortise and tenon and dado ruled out — Left's edge band is in the way." 7484 tests.

**Band wording (2026-10-20, the user's choices on fu 395(2)–(3); branch `band-wording`)**: the band line lists three or more sides
(`the width min side, the width max side and the length max end`) and reads `all four sides` when one type bands all four (`bandText.ts`
`sideList`; the cut list and the diagrams' band note share it); Buying's unpriced tail counts band types apart (`unpricedTail`:
`2 materials and 1 band type have no price`; materials alone byte for byte as before). fu 395(4) left as is by the user. Every edge
banding spec amendment approved the same day. No schema change. Merged as `4a6d6a1`; DEPLOYED 2026-10-20 as `index-QDQAnB8n.js` (rollback to
`index-ymPlKpkL.js` free).

**Banding section on the additions' pattern (2026-10-20, the user's request; branch `banding-add-button`)**: an unbanded selection
shows only `+ Add banding ▾`; once any selected part is banded, the side selects, Corners, fault notes and `Band ▾` (bulk edits,
Remove all bands) appear, and one part's heading counts its banded sides. Both menus end with `New solid edging…` (the user: solid
edging was reachable only through the cut list's Materials & prices), which opens Materials & prices with a new Solid band type
row, its name focused and scrolled into view. The live check caught what jsdom could not: under the app's StrictMode the dialog's
`useState` initializer ran twice and the recorded new-row id named the DISCARDED row, so nothing took focus — the id is now read
off the kept state, pinned by a StrictMode render test. No schema change. Merged as `dc8d5c3`; DEPLOYED 2026-10-20 as `index-ymPlKpkL.js`
(CSS unchanged; rollback to `index-Vul7x2lO.js` free).

**What edge banding chunk 2 did (2026-10-20)** (spec §8; plan `docs/superpowers/plans/2026-10-20-sloyd-edge-banding-2.md`; branch
`edge-banding-2` from `69008a3`, MERGED to master as `5e55b17`; **no schema change** (19); **DEPLOYED 2026-10-20 from `834ce5a` as `index-Vul7x2lO.js`** (CSS `index-CgWDfdXW.css`; rollback to `index-Df8FpxEW.js` free); subagent-driven, four tasks plus the controller's live pass). Bands
are visible: on screen, on the Plans sheet and in part diagrams.
1. `44826d0` — `glueLines` (`banding.ts`): board-local glue lines per unfaulted SOLID band on both broad faces, trimmed per the
   corner rule (Q5: through → full side; gives way or Mitred → core corner to core corner; a mitre line once, on the long strip
   when solid). Memoised, frozen.
2. `49cbd6e` — the viewport (`viewport/bandFaces.ts`): `bandLooks`, `bandViewSignature` (in BoardMesh's memos), `bandedMesh` —
   a POST-PASS moving each triangle that lies on a banded side's outline stretch (float32 tolerance `8·2⁻²³·max(extents)`;
   thickness-free outward normal; all three vertices on one chord) into material group 6+i, its UVs rewritten along the stretch.
   `bodyMesh`/`partMesh`/`boardBodies` untouched; a banded part's bodies all go through `bodyMesh` (pinned to BoxGeometry's UVs).
   Glue lines join the edge buffer (clipped by the section plane). Tape: the part's long-grain look; solid: the band's colour.
3. `d959e9a` — the Plans sheet: `drawView(…, { bandTypes })` adds glue lines as `band`-tagged segments in the one hidden-line
   pass and tags outline edges on a banded side's plane; `partFeatures(b, units, bandTypes)` keys one line per (part, band type);
   PlanFigure's trio cache keyed on band types THEN parts (`withBandTypes` keeps `doc.boards`).
4. `f344cb8` — part diagrams: `bandText.ts` (`bandLine` moved verbatim from `cutlist.ts`, `coreNote`); `buildDiagrams(board, units,
   bandTypes)` opens a thickness view with `bands` marks and `bandNotes` (Q1, the user's ruling: drawn finished, core noted);
   `stripDiagrams` hatches each mitred end's waste (`mitres`).
5. Final review (`4b7633a`, `ffd8eb1`): the live pass's L1 (`Maple edging 1/4" 1/4"` — a name carrying its thickness keyed it
   twice; now left out when the name holds it as a bounded token — a plain substring test would drop `6 mm` from `Maple 16 mm`);
   tape on a rounded-corner side is band-tagged on its straight runs (the one-chord condition dropped); multi-cell UV pin;
   `fromWorldOffset` takes a frame; the one-mitre test checks which end.

Live pass: `docs/browser-verification-edge-banding-2.md`. Maple edging and plywood plies read alike by eye at full size, so the look
was checked with walnut on a 4 × 3 copy. The live pass's own Chrome GPU process (rendering the canvas, ~120% CPU) loaded the
host enough to fail wall-clock perf guards during the fix wave; closing the browser cleared it — close the MCP browser before a
full run. Rulings: the plan's Q1–Q7 (spec §8, *Amended (planning, chunk 2)*) and the ledger's (fixture words corrected to the
code three times; a dado side is two rectangles). Residue: fu 402 (the user's eye), 403 (record-only).

**What edge banding chunk 1 did (2026-10-19/20)** (fu 267's banding half; spec `2026-10-19-sloyd-edge-banding-design.md`, approved by
the user 2026-10-19; plan `…-edge-banding-1.md`; branch `edge-banding-1` from `f246943`; **SCHEMA 19**; code complete at `90e9bde`
plus this docs commit; the final whole-branch review's fixes `9f36387`; **MERGED to master as `b7f700b`** (2026-10-20, the user's word);
**DEPLOYED 2026-10-20 from `37ced13` as `index-Df8FpxEW.js`, CSS `index-_pn-uYEW.css`** (the user's go). Rolling back below 19 (to c2,
`90ef45f` / `index-Cqf9kRT7.js`) refuses every project saved since: export first. Deploy check: the build and a full run on master
(6785/6785); `200` on `/` and a deep route in-network and at the edge; both assets' sha256 matching `dist/` at both; the old
`index-Cqf9kRT7.js` 404s in-network; CSP `connect-src 'self' https://api.anthropic.com` at the edge; the edge bundle carries
`Iron-on veneer`; a real-browser load: the new bundle, 0 errors, the beacon present, "+ Add board" present; storage read empty first
from the CSS asset page, the load's two keys removed there, read back empty after 3s.

The user's rulings in the design conversation: banding first (the hardware bill of materials is a later spec); **the model is the
FINISHED size**, the cut list subtracts band thickness to give the CORE (cut) size; a solid band is a property of the part's edge, not a
part (a derived strip row on the cut list, priced with its species); ONE corner rule per part (long edges run through, ends run through,
mitred); band types named and per project, no browser library; bands follow the outline for zero thickness, a band WITH thickness needs a
straight side; strips cut oversize (width allowance 1/16", length allowance 1/2"); bodies untouched (§7, splitting is a follow-up); two
chunks — chunk 1 data, arithmetic, cut list, nesting, Buying and controls; chunk 2 viewport, Plans sheet, part diagrams.

Ten tasks and a final fix wave, fifteen branch commits, then the merge:
1. `dbd0039` — the stored model (`bandModel.ts`, imports only `ids` and `types`): `BandType` (tape | solid), `Band { side, type }`,
   `cornerRule`, `BAND_SIDES` canonical order, `mirrorBands` (a flag flip), `bands`/`cornerRule` SHARED in `LINK_FIELDS`.
2. `c85f612` — schema 19's loader: band types validated after materials and before parts, the built-in `band-iron-on` re-added first,
   an unknown kind STRING refuses the document, a solid type's material falls back to pine, dangling and duplicate-side bands dropped;
   `materialUses` keeps a band type's solid material (inv 49 amended).
3. `1e2588b` — write-back through mirrors (`lowerBands` the exact inverse), copies, groups; store actions (`setBands`,
   `updateBoards`' 4th argument, `applyMaterials`' 3rd), each refused while exploded.
4. `21de68d`, `6e5d6dd` — `banding.ts`, THE arithmetic: `coreSize`, `strips` (per corner rule, mitre angle `atan(n / t)`), `tapeRuns`
   (true arcs, a shared corner arc half to each taped side), `bandFaults` (`needs-straight`, `no-side`, `too-thick`, `tape-narrow`),
   `bandFaultText`, `cutStock`, `stripBoard`, `bandSignature`; memoised per (part, band types), deep-frozen, no `units` edge (`endWord`
   inlined).
5. `bddf259`, `1d8c5b2`, `2261ed3` — the band-free pin first (`bandFreeIdentity.test.ts`: cut list and Buying bytes of band-free
   documents), then the cut list: core dims and keys, band lines, the header note, strip rows sorted after their material's parts
   (`stripIds`, no `boardIds`), cores nested; `planBalloons` skips a partless row.
6. `e1a45c4` — Buying: strips into their material (board feet × waste, or packed by the piece as ripped off a board's edge), the `Edge
   banding` tape block (feet rounded up, priced per foot from the document).
7. `373fbc4` — `bandedRefusal`: joinery, Refine and Repair refuse a banded project; Curves refuses an edit that breaks a band (a preset
   that would is withheld).
8. `9067595`, `f11ea3a` — Properties' Banding section (`Banding.tsx`, `bandingRefusal.ts`): a select per side, `Band ▾`, Corners where
   adjacent thick bands meet and one is solid, options judged on focus and greyed with their reason, Mixed; `Popover` items with a
   `title` and items as a function.
9. `7428ef0`, `90e9bde` — the Materials dialog's Edge banding section (`bandTypesDraft.ts`): `+ Add band type ▾`, refusals, in-use
   delete refused, saved in the one project edit.
10. `4203a45` — the live pass and the docs.
11. `9f36387` — the final whole-branch review's fix wave (verdict "with fixes", one Important): the corner rule split identical cut-list
    rows where no corner qualifies, and Corners stamped a hidden, unresettable rule onto every selected part — now the row key carries
    the rule only where `bandsMeetAtCorner` holds and Corners reads and writes only the parts it reaches; also `bandLine` skips a band of
    an unknown type, Curves' band refusal is worded by kind (`Edging`/`Tape`) with a grammatical `no-side`, and an absent tape
    `pricePerFoot` loads as unpriced. Merged `--no-ff` as `b7f700b` (the merged tree byte-identical to the tested branch: 6785 tests,
    194 files; build clean).

**Planning amendments P1–P5** (in the spec, for the user's review): P1 `cornerRule` always stored (`'long'` default; an optional shared
field fails `_sharedPrimitives`' tsc check); P2 a solid type's thickness > 0; P3 the kind is chosen from the menu, never a select; P4 a
solid type's material is a built-in solid or one already in the project; P5 wordings (Buying's tape line in Buying's style, strips named
per strip, corner words only where adjacent thick bands meet).

**Execution rulings** (the ledger's; the product ones are in the spec's *Amended (implementation, chunk 1)* blocks): `too-thick` spares a
zero-thickness band opposite; a null `faceOutline` faults every band `no-side` (fu 396); core copies carry no bands (no double
subtraction); strip rows after their material's parts; a Curves preset that would break a band is withheld, not refused; the Materials
dialog judges an added fault against the STORED band types, refuses a name clash only for a typed name, and counts `Used by N` in world
parts. Process rulings: Task 4's tests import any Task 1 helper from `./banding`; the band-free pin drops `notes` only on the CutList
object and re-captured Buying's hashes before Task 6 touched `purchase.ts`; its fixtures use FIXED ids, because `nesting.ts` breaks ties
between identical parts by id string and a base-36 counter rollover within one millisecond flipped the order (one flake in Task 8's
run); the merge (Task 10 Step 4) is the controller's, after the final review.

**Mutations** ran in every task (each red, restored); notable: Task 4's seven (corner branches swapped, `atan(own / n)`, a shared corner
chord in full, an arc chord by its straight length, the memo keyed on the part only, a faulted band subtracting, half-weight by stretch
membership only), Task 8's judge-every-render and Mixed-writes-on-blur.

**Live pass** (`docs/browser-verification-edge-banding-1.md`, dev server, 2026-10-20): every number the plan computed matched — four taped
shelves `buy 21′` (8 × 30.5" = 244"); a solid `Maple edging 1/4"` type saved, undone, redone as one entry; a mitred tabletop's core
`35-1/2" × 19-1/2"` with strips `2 × 36-1/2" × 1/4"` and `2 × 20-1/2" × 1/4"` at `Maple — 13/16"`, `Trim flush; mitre both ends 45°`,
Buying `0.21 bd ft`; an arched apron greyed `Maple edging 1/4" — Needs a straight edge` and took tape at 30.610957" (the true arc,
24.110957"), Buying `buy 23′`; a real Chromium PDF of the cut list (4 pages) and Plans (balloons 3, 5, 4 — no strip balloon, no hidden
note); a reload kept every band at version 19. For the user's eye (fu 395): a banded row's diagram shows the finished size beside the
core dims; four sides join with repeated `and`; Buying's unpriced tail counts the tape as a material; strips can take the series' first
numbers.

**What chunk c2 did (2026-10-19)** (the restructure for swept rebuilds, fu 393(2) and 394(5); the follow-on to c1; spec
`2026-10-19-sloyd-swept-speed-c2-design.md`, plan `…-swept-speed-c2.md`; branch `perf-c2` from `113d840`, merged to master as `90ef45f` and **DEPLOYED 2026-10-19 as `index-Cqf9kRT7.js`**; no
schema change, so rolling back to c1 (`65fb1fe`, `index-TCisED7E.js`) is free). Commits: `d859fd9` (stage 1), `97bf8e0` (the seam index moved to `seams.ts`), `e31672f` + `1f0d6e5` +
`9aef27e` (stage 2 and its two fix rounds), `4a61f68` (stage 3), `a20e51b` (guards), `1fc9e97` and `88354ed` (browser baseline, after, live pass).

1. **Stage 1, `partMesh`:** a shaped part draws ONE geometry (six material groups) instead of one mesh per body (313 on the ogee loop).
2. **Stage 2, `seams.ts`:** an exact twin seam (an opposite, coplanar, equal face of another body) draws nothing without `minusCover`
   (`twinFaces`, `faceCover`); `withoutSeams` shares `twinFaces`, so the mesh and the edges cannot drift. Judged by area, grain and normals
   against the reference route (`twinSkip.test.ts`, which has its own part memo: 68 s -> 4 s).
3. **Stage 3:** in `bodyEdges`' fast path a face that the part's other bodies cover completely makes no edge candidate; it stays a wing.

**Planning prototypes** (master `52ebda5`, c1 as deployed, throwaway, reverted): twin skip in `curvedPart` took the ogee loop's mesh 28 -> 18 ms
(cove 19 -> 13, bead 16 -> 12, two-side cove 17 -> 13), all 54 `sweptIdentity` pins byte-identical; lazy per-face data in `bodyEdges` gained
nothing (521 of the ogee loop's 782 faces are read as wings anyway), so it was dropped; no candidate from a covered face took `bodyEdges` 14 ->
7.7 ms (cove 11 -> 6.7, bead 11.7 -> 9.9, two loops 7.6 -> 7.4, two-side cove 12 -> 8.4) with all 307 `sweepEdges` tests passing (of the ogee
loop's 416 judged lines only 52 draw anything). The plan expected the ogee loop at ~45-50 ms and said so.

**Amendments** (spec §5; for the user's review): **A1** stage 2 decides by the twin test alone, with no `internal` tag (a tag in `buildPieces`
would break the byte-for-byte bodies pins, contradicting spec §1; the twin test IS the spec's definition of "present"); **A2** stage 3 removes
CANDIDATES, never faces (b2's lesson: a dropped face drew phantom lines; a crease is always bounded by a visible face whose own edge makes
the candidate); **A3** no memo on `partMesh` (frozen bodies are shared by parts with one `geometryKey`, which holds no pose and no id, while
positions and UVs differ per part; BoardMesh's `useMemo` is the memo); **A4** stage 3 runs (rows were within 15% of 40 after stage 2).

**Mutations.** Stage 2 (`seams.ts`): (1) drop any face with ANY opposite coplanar face: failed (many `curvesWatertight`, `twinSkip`); (2) drop
none: failed (`the ogee loop has twins`); (3) loosen `same` to `verts[0]` only: survived 280/280 at first (the key hash gates it), so the fix
round added a synthetic `twinFaces` test (a vertex 2e-7 off in the same hash bucket) and it then FAILS. Stage 3: (1) skip any face with some cover:
92 tests fail (72 in the b2 sweep, 8 in the c2 describe, 5 N1/N2, 3 N1 station, 2 b2 fixtures, 2 every-swept-fixture); (2) covered faces also
removed as wings: 292 fail. Stage 3 moved 51 `sweptIdentity` edges slots (27 cases, both lengths; order only, bodies, meshes and caps slots
unmoved), each proved fast == reference, including at 1.000123x by a scratch describe.

**Stage table** (ms, min of 9, curvesPerf harness; before = planning measurement; after stage 2 and 3 = alone / full; stage 1 not measured in Node):

| Row | before c2 | after stage 2 | after stage 3 | final worst of 4 |
|---|---|---|---|---|
| ogee loop | 63-72 | 55.0 / 57.3 | 46.9 / 45.7 | 48.1 |
| cove loop | 45-49 | 40.4 / 41.5 | 36.2 / 37.5 | 38.2 |
| bead loop | 41-42 | 41.6 / 47.5 | 41.1 / 41.5 | 40.2 |
| two loops | 35-37 | 36.9 / 39.7 | 38.9 / 36.3 | 41.2 |
| two-side cove | 43-44 | 38.1 / 46.4 | 33.5 / 42.8 | 38.2 |

Breakdown after (bodies / edges / mesh / total): ogee 10.9 / 23.2 / 14.5 / 51.2; cove 8.3 / 16.0 / 9.5 / 34.0; bead 7.6 / 18.8 / 9.3 / 38.0; two loops
11.6 / 15.9 / 7.0 / 36.5; two-side cove 9.9 / 16.5 / 9.9 / 37.5. Before (bodies / edges / mesh): ogee 10.6 / 23.6 / 28-32. The mesh halved; the
edges barely moved in this harness (`g.edges` whole; the non-`bodyEdges` part dominates).

**Guards** (four runs: alone twice, full twice; worst + 25%, lowered only): ogee 89 -> 61, bead 71 -> 51, cove 62 -> 48, two-side cove 62 -> 48;
two loops stays 51 (its worst, 41.2, would give 52: never raised). Full suite 184 files, 6611 tests, twice green.

**Browser** (production build, vite preview, software GL, viewport 900 x 500, the ogee loop's Length commit; baseline at `113d840`, after at `a20e51b`):
two idle frames 320 -> ~183 ms median (-43%: one `<mesh>` where there were 313, each in the main and shadow pass); a commit's two frames
431 -> ~270-290 ms; the rebuild's own excess over idle ~112 -> ~85-106 ms, within the metric's noise (the Node rebuild fell ~63-72 -> ~47).
The live pass on the dev server (swept loop whole, picking once, section cap, shaded <-> plain with undo, fading, a stop and a two-side run,
0 console errors) is in `docs/browser-verification-swept-speed-c2.md`.

**Gate: MISSED.** The target "every rebuild under 40 ms" holds for cove and the two-side cove alone; the ogee loop's worst minimum alone is 48.1
ms, and bead (40.2) and two loops (41.2) cross 40 in full runs. Nothing further was started. The three levers left (the user's decision, a spec
amendment): `sweepBodies` (~11 ms), `sectionSeams` (~5 ms of the edges), per-body mesh emission and swept normals (~11 ms on the ogee loop); most
grow with the body count, which spec §1 holds fixed. The deferred review minors are listed in the round's final report (the ledger was removed with the workspace). The user
approved A1–A4 (2026-10-19) and gave the word to merge and deploy (below).

**Chunk c2 deployed (2026-10-19).** On the user's word ("Merge and deploy it"): merged `--no-ff` as `90ef45f`; the merged tree built,
and its first full run failed one wall-clock guard under load (the cove loop 48.4 ms against its new 48; the whole run was slow, the ogee
loop 56.2) and passed alone (32/32) and on a second full run (6666/6666); the tree is identical to the reviewed branch head. Deployed with
`docker compose up -d --build`: `index-Cqf9kRT7.js`, CSS `index-CXYEMHnU.css` unchanged. Verified `200` on `/` and a deep route in-network
and at the edge, sha256 of both assets matching `dist/` at both, the old `index-TCisED7E.js` 404 in-network, the CSP at the edge, and a
real-browser page load (the new bundle, 0 errors, the beacon, "+ Add board"; storage read empty first from the CSS asset page, the load's
two keys removed there, read back empty). The user then approved A1–A4 and ruled the ogee loop's 48 ms **left as is for now**
(fu 393(2) open by decision: the levers left need relaxing spec §1); fu 394(5) closed.

**What chunk c1 did (2026-10-19)** (the speed of swept rebuilds, fu 393(2) and 394(5); the user's target: every rebuild under
40 ms at idle). A throwaway spike timed the stages of the slowest rows: roughly a third each to bodies, edges and the mesh, all scaling
with ~300 seam-heavy bodies (an ogee loop: 313 bodies, 1926 faces); path, skeleton and faults ~1.5 ms; r3f reconciling 313 per-body
meshes ~100 ms on the DEV build (production unmeasured). Its finding: "all under 40" is not reachable byte-identically for the ogee
loop. The user chose two steps: **c1**, the byte-identical fixes (a bounded design approved in chat), then **c2**, a spec for the
restructure. c1 on branch `perf-c1`: first `sweptIdentity.test.ts` (54 swept fixtures at two lengths; bodies, edges, smooth joins,
meshes, holes, caps), taken on unchanged code; then five kept fixes, each green on it and on the five existing identity suites —
face plans and arc chords once per board, a faster `deepFreeze`, scalar `clipPolygon`/`minusCover`/`twiceArea`, `clip`/`ring`
without per-face arrays, `bodyMesh` into Float32Arrays with `bodyEdges`' setup as scalars. **Dropped:** the piece reject (its provable
form rejected nothing; the touching form cannot be bounded) and the twin skip (an earlier cover can split a face and leave a sliver;
the pin stayed green with its tolerance loosened to 1e-5, so it could not have guarded it). Alone, min of 9: ogee loop 80 → 61, cove
61 → 45, bead 56 → 46, two loops 58 → 36, two-side cove 56 → 43; wrapFour 39 → 29; six rows back under 40. Guards lowered only, to
the worst minimum + 25%, never below 40: bead 71, cove 62, ogee 89 (from a fresh 71.1 ms alone: the review's I1), two loops 51,
two-side cove 62. The final review (opus): ready to merge; every kept rewrite checked line by line against master's arithmetic; the
pin caught every value-changing mutation, misses sign-only, threshold-only and Float32-hidden ones (record); a memo-key test was
added (`facePlansMemo.test.ts`); swept drawings are covered only through the pinned bodies and edges (record). Merged as `65fb1fe` and **deployed 2026-10-19** as `index-TCisED7E.js` (CSS unchanged) on the user's "Merge and deploy it" — hashes in-network and at the edge, the CSP, a page load with 0 errors and storage read back empty. Next: c2.

**What profile runs chunk b2 did (2026-10-19)** (stops on a turned path and two-side runs, B3/B6; fu 390's last half; plan
`…-profile-runs-b2.md`, probe `docs/superpowers/plans/b2-probe/`; the user approved the plan's Planning questions Q9–Q27 as
recommended and its three spec fixes — §5's example names its face and the width MIN side; §4.1's run-out `stop-off` yields to
P13; Q6's I2 kept only for stops that fall back —, and chose subagent-driven execution; branch `profile-runs-b2` from `a291f92` + `f61bf81`,
code complete at `5027ff9`; **no schema change** (18): b2 lifts the loader's refusal of ends on two sides and nothing else).
1. **The probe** (Task 1, `dc18ee5`): a run-out in a chord's frame on today's code — 0/50,000 points misclassified, a step of
   1.32e-7" at the station, the end-chord zone's D1 swallowed and D2 built, a2-equivalent to 6.08e-13, watertight. Ruling: its
   guards are provisional (case B's 40 rested on 22.2 × 1.8 = 39.96); Task 6 measures the product and commits a guard only where it
   passes. Carried: Task 4's oracle must derive the bit axis independently (done, by hand, on a convex and a concave stop).
2. **The path** (Task 2, `74008d8`, fix `a1fc234`; `profilePath.ts`, `skeleton.ts`): `stationPoint` (B2, on the model chords,
   Q11), the `'stop'` end (tangent and normal from the station's FULL model chord, so `PathEnd` and the skeleton's clip are
   bit-identical), `stopZone` (Q13), `throughConsistent` (Q17), `stopRun`, `judgedPath`; `isSwept` per Q9. Two b1 tests went red
   across the T2/T3 boundary by design and were turned green by Task 3. Rulings: deviations accepted (a one-side run is consistent
   by construction once canonical; B1a reads a one-side neighbour canonically; a zone that would lengthen the walk returns null);
   **I1** a stop on an arc chord holding a B1a mitre point keeps its own trimmed extent (the mitre applies only where the run
   reaches it; the overlap that leaves was proved a true fault: 6383/6383 sampled points shared); **I2** Q13's zone snaps only to
   vertices strictly inside the walk, and no stop may silently build nothing — a fault path with no judged or built path is
   `too-tight` (cost if wrong: none); **M-d** a two-side walk that would re-enter Start's side is `stop-off` (cost: a near-full
   wrap must be authored as two runs or a loop); **m3** Q16's "up to three sides" means up to two whole sides BETWEEN (spec B3
   amended). Deferred: M-c (a hand-made monotone-breaking line waste could make one station name several points; no preset).
3. **The loader, faults and Q10's fallback** (Task 3, `7c65727`, fix `f72d5de`; spec amended under B10): the two-side refusal
   deleted; `canonicalRun` leaves a two-side run as stored; `stop-off` decided first; `stopFallsBack` (phase 1), `fallbackCause`,
   `runsStraightNote`, `isGeometryView`, `skeletonFits`; a two-side bench line reads Q21's head (it threw before). Rulings:
   `profiles.test.ts:456`'s "must stay clean" means what the USER sees — its stored judgement reads `[overlap]` while every reader
   (row, line, cut list, keys, notes, hole faults) shows none and it builds as a2 (cost if wrong: a `— check:` on a working saved
   profile); the phase-2 mutation could not fail on `i2Pair`, so `pairStops` (hashed on `dc49b01`) pins it; `fallbackCause` reads
   the judgement that DECIDED the fallback (phase 2 can be empty); `Opts.keep` (the profile being judged is present to the
   others). Fix round: **I1** the fault decision reads the reach the build uses (`bandReach`, a bead's quirk-wall margin), so a
   null built plan is `too-tight`, never clean; **I2** a stop that follows must never change a neighbour's build — it also falls
   back when following would ADD a fault to another profile (`harmFaults`), measured against b1's ALL-STRAIGHT baseline (the
   shape baseline let two half-stops jointly fault a saved End to end; `twoHalves` pinned = `dc49b01`; cost: such stops stay
   straight where one alone could follow); 78 orderings agree, no cycle. Cost: `profileFaults` ~1.5 ms per call on a worst-case
   trial part (later ~0.8 after Task 6). Deferred: M1 (a saved stop whose a2 form was already faulted and whose swept form faults
   builds nothing on upgrade — as Q10 approved, the b1 End to end twin), M2 (a following stop uses b1's cautious hole check: 40
   probe docs gain a hole `— check:`), M4 (a following stop still mitres against an End to end that ran straight — 393(3)).
4. **The run-out on a curve** (Task 4, `9a7b502`; `runout.ts`, `sweep.ts`, `bodies.ts`): `StopFrame`, `stopAxis`,
   `stopRunoutPieces` (a2's sectors exported, a2's run-out byte for byte), `sweptStops`; `sweepStops.test.ts` with an oracle that
   derives the frame BY HAND. Ruling: the brief's closed form for `twoSideSharp` counted the run-out's whole half turn (Pappus),
   half of it in air; ∫tau·ρ·acos(B/ρ) ds stands (the plan's arithmetic, not the code, was wrong; bodies +1.7e-4 in³, a2's sector
   shortfall). Parked: the `tauInscribed` allowance holds only for depth monotone in distance (roundover, cove).
5. **Probe, holes and snaps at a stop** (Task 5, `505bedc`, fixes `8a34bd1`, `0087f20`): `sweptWaste` takes stop ends; Q25's
   junction corners. Rulings: the brief's "air" point was stock under old and new code (the test could not fail; moved to 0.06"
   deep), and its 0.6"-beyond point lay in the corner's own waste. **The clip discoveries** (fix rounds, ruled to land in Task 5
   though they sit in Task 2/4 code): (a) every stop's half-plane clipped EVERY skeleton face, deleting a wrapping run's own band
   where it re-entered (`wrapThree` 88.7 vs ~89.5 in³; `wrapFour` 400.5 vs ~536) — a stop now never clips (its ray already ends
   the band in the stop plane), and the probe past a stop is band air ∪ cutter air (a union, by the triangle inequality); (b) a
   two-side run's B1 station did the same (`topCorners(2)`: 109.5 in³ removed vs ~1) — a B1 station now clips only its own END of
   the band, walking to the first face wholly kept (`clipFaces`/`clipWave`; `shortEnds` pins the walk, the clip being real only
   where the next side is under 2ε). The re-review confirmed deployed b1 byte-identical on `shortEnds` and 450 End to end parts.
   Parked: the R-a oracle does not model B1's ε, so it fails at r ≤ 1" on bodies identical to deployed b1.
6. **The mesh** (Task 6, `206b387`, `91adc20`, fixes `a43b67f`, `2e53a94`): `stopRunoutNormals`, `runoutFor` offers stop frames,
   18 b2 watertight rows, the product's perf rows; M5 (`withCurves` memo) and `sideStretch`/`skeletonFits` keys cut
   `profileFaults` to ~0.8 ms. Rulings: `wrapFour` guarded 57 ms (full-run min 45.5 + 25%, over the 40 ms frame; chunk c; cost: a
   four-side wrap's resize drag at ~45 ms/frame); the ~0.9° band/run-out crease at an arc stop was first ruled forced by Q12 —
   **superseded**: it was a shading choice, so a vertex ON the stop plane takes the band's normal (the junction override; 1e-6 at
   arc and straight stops; cost if wrong: the first sector interpolates a slightly bent normal). **The overlap intersection**: a
   plain 30 × 10 run with both stops within reach of one sharp corner built the UNION of both passes' kept wood (225.515 in³ in a
   225 in³ box; 16 of 36 `cornerGap` rows leaked) — the overlap now takes BOTH chords' kept sections (`SweptPlan.bands`/`restMore`,
   `endOverlaps`, `convexMinus`, `simpleLoops`, `trimWave`). Ruling (the implementer's, endorsed): NOT a fault — the spec's
   `overlap` is between profiles, and the router cuts both passes (cost if wrong: such a run should refuse). Fix round 2: a bead's
   phantom quirk line in the overlap — faces an overlap piece cuts are tagged `overlap` and left to `bodyEdges`; 14 per-kind
   `overlapCases`. Carried to Task 7: N4 (phantom lines at a tangent point after a split chord) and N5 (a bead's quirk crease ~1/16"
   into the other run-out).
7. **Edges, diagrams, the Plans sheet** (Task 7, `07bbac2`, fixes `5f400db`, `23617b3`, `5e9db85`): stops registered in a2's
   `stopped` map (no facet lines in a run-out). N5's cause: `sectionSeams` took an edge on a strip's PLANE as a line between the
   two strips — now only where both cover the stretch (`coveredBothSides`). N4's cause: the fast path dropped a face whole when
   all its edges were skipped, but a T-junction seam elsewhere needed it as a wing — the drop is gone (a design change beyond the
   brief; +0–6 ms a rebuild). A 153-case parametric fast == reference sweep (it caught both). **The join keying**: registering stops
   let a2's pairing join faces of DIFFERENT passes sharing a section-edge index (`cornerGap`'s ridge 6 segments → 0; N5's 112.5° wall
   line) — ruled: key on identity, a run-out joins only its own end's faces (`ownEnd`); then a stop + B1 station run tagged both
   run-outs 'lo' and joined across the passes (a cove rail: 8 joins of 84–115°, ~0.43" of ridge lost) — ruled: key a run-out on its
   PATH END, via a new `BodyFace.stop` on b2 stop faces only (a2/b1 bytes unchanged); then `runoutFor` shaded 1–3 vertices of
   narrow rails with the other cutter (44–49°) — partitioned by `face.stop`. CREASE_MIN 30° became a presence oracle (fixtures
   only: a 1/8" roundover steps 30°). Parked: N3 (a through→through run's B1 stations 0.002" apart join at 155° with zero drawn
   length), M2 (the Plans oracle checks visibility, not presence).
8. **Words and keys** (Task 8, `422dd0d`, `e15fdbd`): `stopWords`, `sweptRun`, keys `<name><fillet>, stopped`; diagram notes read
   stop words. Ruling: m1 keeps Q21 — a two-side through end at a rounded corner says nothing of its arc (cost: a line silent on a
   corner the run carries round). Parked: m4 (the two-side through-START wording unpinned).
9. **The row** (Task 9, `e802aed`, fixes `a389bb6`, `278781d`, `7ca9597`): B7 lifted, **Stop side**, `moveEnd` (Q26), the fallback
   note by cause, the refusal on ANY profile; a loaded two-side run's row no longer crashes. Rulings (all for the user's review;
   cost if wrong: select semantics reworked): **R5** what the person sees governs — a one-side run keeps a2's lo/hi display, and
   Stop side onto an ADJACENT side moves the station NEARER the shared corner, the short way round (`moveNearer`; it had moved the
   field labelled Start the long way); Side on a one-side run stays a2's (both ends, greyed when it runs off — M2); **R6** onto the
   OPPOSITE side keeps the station SHOWN as Start; **R7** where that would make an inconsistent through Start, keep the profiled
   extent on the kept side; a moved `through` end is always seeded per Q26 (it has no number to keep). Noted: the brief's Curves
   0.2" fixture passed for the wrong reason (its station landed on a straight), replaced; option judging costs 3–25 ms on focus.
   Parked: M2 (Side onto a shorter side greyed, not seeded), M3 (`The roundover overlaps another profile on this edge — move the
   roundover first.` cannot say which of two roundovers). A full run once read 40.47 ms on a 40 ms guard at load 4.5.
Final review (opus, `a291f92..7ca9597`): NOT ready — **I1**: a two-side run whose stations sit on the corner arc its two sides
share, in CROSSED order, built a 0.26" hop (0.0086 in³) while every word reader said two whole sides; a Curves edit (1/4" → 2" on
that corner) collapsed a 110" run into it unrefused. Ruling: crossed stations are `stop-off` (Stop's side stretch holds the first
chord of Start's, and the walk never leaves that arc; consistent with M-d and Q16; cost: a user wanting the hop uses a one-side
stop); the Curves refusal names the profile, `A stop on the roundover runs off the part — move it first.` (`5027ff9`). Re-review:
392 of 27,910 and 1,728 of 169,342 runs went to `stop-off`, nothing else changed. **M4**: the guards are honest at idle, thin
under load; the two-side cove's 102 tightened to 69 (55.0 ms measured). Left for the user: **M1** (a long-way run with ONE station
on the shared arc is refused as `stop-off` — the re-entry rule counts the arc in both stretches; conservative, but its words
mislead). Recorded: **M2** — the one break in byte for byte: a saved a2 ogee, cove or bead stop on a corner arc beside a B10 End to
end draws two FEWER edge lines than `dc49b01` (b1 drew two its own reference does not; Task 7's N4 fix; the pins are
roundover-only); **M3** — the fast path draws some smooth-join stretches twice where a stop or run-out lies on a loop's arc (1
segment in 300 in one Top view; present on `dc49b01`); **M5** — the rollback note below. Sound: section caps through stops,
run-outs and overlap pieces (0 cracks), cut-list grouping, 3600 mirror cases, 504 b1-legal configurations byte for byte on 11
readers, the loader round trip.
**Live pass** (`docs/browser-verification-profile-runs-b2.md`; dev server at `5027ff9`, software GL; project "Stops on curves check",
imported from a file built from `sweepFixtures.ts` through `migrateDocument`, left in place): confirmed the bench lines (Q21's
two-side line, the corner and arch stops, both fallback notes by cause, a stop to a through end), Stop side (R5) with one undo,
Curves accepting a 1" corner under a stop and refusing 0.2" with the typed text kept, the Plans keys (`, stopped`;
`docs/img/profile-runs-b2-plans.png`), the cut list notes, the b1/a2 check projects unchanged, 0 console errors. Could NOT confirm:
shading at a curved stop on real hardware (`…-front-and-ends.png` shows only a soft highlight under software GL), the opposite-side
Stop side (R6/R7), Face → Bottom, the neighbour refusal, crossed stations, a mirrored two-side copy (all pinned by tests), and a
resize drag on the two-side cove (~55 ms a frame). Suite 6360 tests across 180 files.

**Merged** to master as `0e41f87` on 2026-10-19 (guards re-baselined in `bbc46fd`); **deployed 2026-10-19** from `31d88fd` as `index-BhtaBf2G.js` (CSS `index-CXYEMHnU.css`, unchanged) on the user's "Deploy it" — verified by hashes in-network and at the edge, the CSP, and a page load with storage read back empty. No schema change (18); b2 deploys on top of b1 alone. **On upgrade**, a saved a2
stop on a turned path that the bit fits FOLLOWS on first open (its wood changes: `stopOnArch` 97.527 → 97.375 in³; its bench line
does not); one that does not fit, or whose following would add a fault to a neighbour, keeps a2's build and gains the `Runs
straight: …` note — say so in the deploy note. **Rollback** to `dc49b01` / `index-CDDCzMGJ.js`: a project holding a two-side run is
REFUSED (export first). A one-side stop on a turned path (on or across a corner arc, an arch, a notch or a bow, authorable since B7
lifted) loads SILENTLY on b1 — no fault, no note, the same bench line — and is built as a2's straight prism along the side, which
does not follow the curve; on an arch it cuts only air, so the profile vanishes (`stopOnArch` 0.0000 vs 0.1521 in³; `bowFront`
0.1297 vs 0.2984). Its data is intact (a b1 load, save and reload reproduces the JSON), and it follows again when reopened on b2.
Saved a2 stops that b2 made follow return to a2's build on b1. Everything else is identical.

**Perf guards re-baselined after the merge (2026-10-19).** After `0e41f87`, two full `npm test` runs each failed one
`curvesPerf` row: the cove stopped on a 2" corner arc measured 42.3 ms against 40 (load 5.2), and the two loops measured 80.0
against 78. Both passed alone; b2's fast-edge change (Task 7, N4) made b1 rebuilds 5–13% slower. **The user's ruling:**
re-measure each row alone and in a full run, and set its guard to the measured time + 25% (b1's Q4 precedent), loosening
nothing beyond that. Each row's minimum of 9 was logged through `SLOYD_PERF_LOG`: three runs alone (load 0.56–1.05) and two
full runs (load 1.1 → 4.4, then 4.4 → 4.6). Guard = ⌈worst full-run minimum × 1.25⌉. A 40 ms row stays at 40 unless that exceeds
40, and no guard was lowered. Changed rows (alone ×3 / full ×2, ms → guard):
four-edge ogee top 25.8 32.8 29.2 / 36.3 28.4 → 46 (was 40; over a frame);
2" roundover loop 30.2 29.0 28.7 / 30.6 35.4 → 45 (40; over a frame);
thumbnail loop 28.4 29.3 28.8 / 32.9 28.1 → 42 (40; over a frame);
B1 front 29.3 30.9 30.5 / 37.2 32.0 → 47 (40; over a frame);
bead loop 59.4 57.5 58.3 / 70.8 60.6 → 89 (73);
cove loop 63.1 67.0 62.7 / 68.1 66.5 → 86 (81);
two loops 61.1 64.3 62.8 / 65.6 63.3 → 82 (78);
cove stopped on a corner arc 28.9 30.1 29.7 / 32.5 31.2 → 41 (40; over a frame);
two-side cove 56.1 65.9 56.0 / 57.8 56.6 → 73 (69).
Kept: ogee loop 113 (worst 86.8 → 109), `wrapFour` 57 (43.1 → 54), the notch stop 60 (36.1 → 46), the two-side roundover 51 (31.4 → 40).
Every other row stays at 40; the highest of those were the stopped arch at 30.4 (→ 38) and the stopped ogee shelf at 27.0 (→ 34).
The bound is measured at load ≤ 4.6: the 42.3 ms that started this round came at load 5.2, above the stopped corner cove's new
41, so a heavier load can still fail it (fu 340's class; fu 394(5)).

**What profile runs chunk b1 did (2026-10-18)** (a profile follows the outline, fu 390; chunk b designed in a second brainstorm,
"Yes, that looks right" ×3, then "Yes, write the spec" — rulings B1–B9, split into b1/b2 —, B10 ruled by the user while planning;
plan `…-profile-runs-b1.md`, probe `docs/superpowers/plans/b1-probe/`; branch `profile-runs-b1` from `65947fd`, code complete at `fafc8b6`;
**no schema change** (18): b1 lifts the loader's refusal of `{ loop: true }` and nothing else, so a2 refuses a b1 loop while a b1
End to end loads on a2 unchanged, as a2's prism).
1. **The path** (Task 1, `9d49fa2`, `3e4c99f`; `profilePath.ts`): `faceOutline`, `sideStretch`, `profilePath`. Rulings: the arch-area
   test compares against the exact chord polygon plus `CURVE_TOLERANCE` × arc length (the plan's 2-decimal expectation was 0.079
   off at 16 chords); a chain covering a whole edge (a Bow) belongs to that edge with sharp ends (the plan's "non-adjacent → null"
   nulled every bowed part; cost: a Bow on a lengthened part reads as a corner arc, residue); `arc.concave` means the arc bows INTO
   the wood (the plan's "centre outside the wood" was the defect: a shallow Bow's centre lies off the part). Review Important: a
   through end's ray followed the rectangle edge, not the adjacent outline chord (wrong beside an end-side curve at the corner;
   Task 3 builds on it), fixed; a line-only clipped corner is a SHARP end (cost: no run-out there).
2. **The view, loader, faults, keys, one gate** (Task 2, `261fd0e`, `1248c62`, `e0e4fd8`; spec `97c874e`): `geometryBoard`'s
   `profiles` holds exactly the swept profiles, `shapedPart` replaces every `curves.length === 0` gate, loops load, path faults.
   Rulings: **B1a** — two profiles whose stretches share ONLY a corner arc mitre at its middle, not an overlap (without it a saved
   rounded top with four End to end profiles loaded all four faulted and built none: silent loss under B10; cost if wrong: a mitre
   where the user wanted run-outs); `runs-off`/`too-tight` for SWEPT profiles only (raising both on a straight one doubled its fault
   and broke byte for byte); two a1 tests changed by design (the "all round refuses" case removed; one profile moved to the uncut
   side, B10 making the arched side swept).
3. **The construction** (Task 3, `9bb921f`; spec `d948c07`; `sweep.ts`, `skeleton.ts`): skeleton bands × the kept section plus the
   rest, from curve-free cells; 0/50k points misclassified against the oracle. Rulings: frontOnly × cove takes a sector-sagitta
   bound past the stations (1.42e-3 in³, 0.034% of the waste: a2's SHIPPED run-out chord approximation, +6.0e-4 in³ per station;
   meeting 1e-3 meant changing a2's bytes); a cell no piece reaches is DROPPED; each swept profile builds or skips on its own
   faults; an odd-count mitre's end vertex is projected onto the outline chord; an end chord the offset swallows is `too-tight` (a
   notch 0.2" from the end under a 3/8" roundover now faults; cost: a refusal where a router would leave a ragged end — later
   softened for saved runs by the fallback, below); bodies ran 1.1–1.8× the probe, perf left to Task 5.
4. **Probes** (Task 4, `ce500c7`): swept waste is air to the stock probe; holes into it break out. Rulings: the brief's near hole at
   0.4" could not break out (reach + radius = 0.375), so 0.3 with a 0.37/0.38 boundary pair; arc ends and crowns in swept waste are
   no longer snap points (`topCorners(2)` offered 12 in air; inv 16); a faulted swept profile is neither air nor a hole fault.
5. **The mesh** (Task 5, `262d1a8`, `5b77a0e`, `c5e685a`, `528a27f`): smooth swept normals, watertight cases (a hinge cup and Review
   Focus 4/5 — two loops; a dado and a chamfer — included), one prism clip per skeleton face (byte-identical). The four binding
   40 ms rows missed (alone/full: 2" roundover loop 39.9/49.6, thumbnail 39.1/38.9, bead 56.2/62.5, B1 front 38.4/40.4), and cove
   97/113, ogee 126/141 and two faces 77/83 sat over Q4's 80/105. Rulings: the `findLine` lever was built, proved byte-identical and
   REVERTED (no faster); Task 6 builds a swept profile's edges from its section faces instead of finding them over the bodies (the
   curves precedent, inv 53); cove/ogee/two-faces guarded at measured + 25% meanwhile; normals per face, a ~0.005 rad step at a
   tangent point accepted (cost: a faint shading line on real hardware, for the user's eye).
6. **Edges and part diagrams** (Task 6, `f53a9d0`, `afaab7b`, then fix rounds `e96966f`, `135a6c2`, `2568869`, `f7719a5`,
   `ca97b2d`, `2094456`, `c841ab0`, `0f8a4af`, `a731625`): `sweptSmoothPair` both ways; built edges equal the reference on 25
   fixtures. Rulings: chunk 1 draws no tangent line (the brief's two lines were wrong); the bead's quirk wall drew 52 facet lines (an
   inv 16 defect) — its own tagged section face, held inside the band by `WALL_MARGIN` 1/64" (208 → 156 lines, smooth); B1
   stations' near-duplicate lines ~0.001" apart were a step — **B1 amended: ε = 2·reach·tan(φ/2) past the tangent point**, so band and
   run-out share one section (the near-duplicate pin 0.005": 1e-6 could not catch the step); a B1a mitre between EQUAL sections is
   smooth whatever the chord parity, between differing ones a line; the bead loop (53–58 ms after the quirk fix) became a chunk-c
   speed row at 73 (40 needs another decomposition of the kept section). Review NOT approved: I1 — ε counted in overlap, so a front
   End to end beside a side stop at the tangent point both faulted and vanished; I2 — ε assumed a straight next chord ≥ ε (a short
   end side faulted `too-tight`; a full-round end put the station on the opposite arc). **Ruling: ε is a BUILD detail, never a
   decision** — `profilePath` at the tangent point for every fault, `builtPath` carries ε, only past a straight next side longer than
   2ε (else the small step, ~0.0005–0.001", is accepted). Re-review clean. Diagrams: a swept profile opens its face's thickness view with its inner
   line.
7. **The Plans sheet** (Task 7, `b24fa56`): fine-path creases along path arcs, facet-chain silhouettes, lifts, tags; a ray oracle 0
   mismatches in four views; non-swept drawings byte-identical over 9 fixtures × 4 views + section (measured by the reviewer).
   Rulings: the fine-path test uses the cove loop (a roundover loop has no along-path crease); the per-body lift on swept parts (the
   fallback left two cove reach creases hidden in Iso); the swept profile's tag wins over the corner's (cost: an unkeyed corner);
   silhouettes along a path arc stay at model chords (P19); the cove's doubled Iso silhouette (~0.12" apart) is fu 386's rule, owed
   to a real print with 387(1)/392(2).
8. **Words and keys** (Task 8, `0a8e109`, `d26bcc7`, fix rounds `4b46617`, `9fcae95`, `10cdcb0`): `all round <face>`, `, round the
   corner(s)`; the curved identity hash sections through an a2 run-out too. Rulings (Q7 amended): one corner arc reads `, round the
   corner`, two or more `, round the corners`; an asymmetric LOOP facing the face carries no top clause (the filleted cove read "all
   round the thickness face (max side), top on the thickness face (max side)"), facing the edge `, top on the edge`; End to end
   keeps chunk 1's line; keys carry no facing. `4b46617` alone did not typecheck (fixed by `9fcae95`).
9. **The row, presets, Curves' refusals** (Task 9, `25d8ad9`, `d6ac56f`): All round in the Run select, Side hidden on a loop,
   Stopped greyed on a turned run (B7); the swept End to end row no longer crashes (Task 2's carried minor). Rulings: the brief's
   fixtures could not hold (All round's greying pinned on a stopped 3/8" run on `topCorners(0.25)`; presets on `topCorners(2)`);
   Curves' refusal NAMES the profile, `Too tight for the roundover — reduce the roundover first.` ("the size" in a Corner Radius row
   reads as the corner's); a swept profile made straight by a curve edit counts its new straight faults as added (rare, refused
   with words).
Final review (opus, 65947fd..d6ac56f): NOT ready — 0 Critical, 2 Important. **I1:** B10 turned a saved End to end that a2 built
cleanly into a swept profile faulting `too-tight` that built nothing (a 3/8" roundover on 1/4" corners; the default Thumbnail on a
10 × 2 part's 1/2" default corners) — a saved profile vanishing on upgrade. Asked the user: **"Fall back to straight"** — an End to
end (never a loop) whose swept faults are non-empty and straight faults empty is built, drawn, worded and keyed exactly as a2 built
it, one decision in `geometryBoard`, the row noting `Runs straight: too tight to follow the curve.`; authoring still judges it
swept, so a corner edit that ADDS `too-tight` stays refused (`bbac118`; pinned by hashes of every reader taken on a `git archive` of
65947fd; spec B10 amended). **I2:** a saved a2 stop inside a corner arc beside a B10 End to end on the adjacent side made both
fault `overlap`; the controller's ruling: a station run claims only its STRAIGHT side chords, arched sides too (`f2e3968`; spec Q6
amended; cost: a stop over an arch never overlap-faults against a swept neighbour). **M1** (re-graded by effect: ~15–20 ms per
resize frame in the panels): `profileFaults` memoised per geometry view, deep-frozen; Curves' before-faults hoisted out of the preset
loop (`923c664`; covers M2, `builtSwept`'s re-judging). `fafc8b6` removed an unused import the build caught. Re-review (sonnet):
I1, I2, M1 addressed, 0 new; 5696 tests, build clean. Left as residue (fu 393): the half arc beside a fallen-back neighbour, the
presets' ~8–9 ms per frame, the note saying "too tight" for any swept fault.
**Live pass** (`docs/browser-verification-profile-runs-b1.md`, committed as `f268170`; dev server at `fafc8b6`, software GL; project "Swept
profiles check", imported from a file built from `sweepFixtures.ts` through `migrateDocument`, left in place): confirmed the bench
lines (the arched apron's chunk 1 line unchanged; `all round`; `, round the corners`; the tight loop's `— check:` and `No profile
preset fits this part.`), the Run select's greyed Stopped and one-undo All round, Curves' refusal at 0.2" (typed text kept, corner
unchanged) and a 3" corner re-routing, the cove running round all four corners with no visible seam
(`docs/img/profile-runs-b1-cove-corner.png`), a mirrored copy's profile following the mirrored arch
(`…-mirrored-apron.png`), the Plans keys and the faulted loop listed as not shown (`…-plans.png`), the cut list notes, the a1/a2
check projects unchanged, 0 console errors. `…-iso.png` (the whole project in Iso after the 3" corner) is committed but not cited
by the verification doc. Could NOT confirm: shading on real hardware (software GL), a real print, the fallback live (pinned by
hash tests instead), a stopped a2 run inside a corner arc beside a swept neighbour, and the rebuild feel of a cove or bead loop
during a resize drag (wall-clock guards: cove 81, bead 73, ogee 113 ms). Merged to master as `dc49b01` 2026-10-18. Suite 5696
tests across 178 files.

**Deployed 2026-10-18** from `dc49b01` on the user's "Deploy it": bundle `index-CDDCzMGJ.js`, CSS `index-CXYEMHnU.css` (styles.css
+7 lines). No schema change (18); rolling back to `3ee667e` refuses only a project holding an All round profile (export first).
Verified: `200` on `/` and a deep route in-network and at the edge, both assets sha256-equal to `dist/` at both, the old bundle 404s
in-network, the CSP at the edge, the edge bundle carries the fallback note, a real-browser page load (0 errors, "+ Add board"), and
the load's two keys removed from the CSS asset page and read back empty after 3s.

**What profile runs chunk a2 did (2026-10-18)** (stopped profiles and the router's run-out; the user: "Write the a2 plan", the
station ruling "Where the full profile ends", then "Subagent-driven, go ahead"; plan `…-profile-runs-a2.md`; branch
`profile-runs-a2`; schema 18, unchanged by a2).
1. **Station runs load** (Task 1): one-side station runs build and load in travel order (P11); fu 391(1)'s gate hole closed (an end
   with `through` and `from`/`at`, or an unreadable `through`, refuses). The plan's load-order test sorted before comparing and could
   not fail; it now asserts against `travelSign`.
2. **Span, faults, words, keys** (Task 2): the view-only `span` (P18), `profileFaults` (stop-off, overlap), `, from <a> to <b>
   (stopped)` and `, stopped`; a stopped profile never collapses into "all four edges".
3. **The run-out** (Task 3, `runout.ts`): the plan's sector construction was circumscribed (a step and a tooth at each station,
   sliver bodies). It was ruled INSCRIBED (ρ_eff = m·(x−axis)/cos h), exact on every sector ray; the remaining chord scraps
   (≤ 1.9e-6 in³) are accepted and pinned.
4. **Probes** (Task 4): stockProbe, hole faults (P14), snap points (P17). The spanned waste was first CLOSED to the probe (violating
   P3); `profileAirTester` is its open form.
5. **The mesh** (Task 5): smooth run-out normals, watertight stopped rows, perf guards; the implementer's own fixes: the arc bound
   used `CURVE_TOLERANCE`, and caps at the ogee's inflection drew flat.
6. **Edges and diagrams** (Task 6): a stopped bead drew facet lines on its revolved quirk wall; fixed by per-section-edge tags
   (`profileEdge`) and `smoothPair`, smooth revolved walls.
7. **The Plans sheet** (Task 7): span-clipped silhouettes and the run-outs' facet-chain contours; the brief's facing rule and test
   views were wrong (ruled: fu 386's rule; corrected views); a ray oracle went from 47 mismatches to 0.
8. **The row** (Task 8): Face, Side, Run, Start, Stop; a preset over an existing profile was offered (fixed: `fits()` reads
   `profileFaults`).
9. **Live pass** (`docs/browser-verification-profile-runs-a2.md`): found that the overlap withhold left NO preset once the top long
   edge held a profile.
Final review (opus), "With fixes": I1 — in a full-suite run the stopped-ogee perf guard read 54–66 ms (40 bound) because
`runoutNormals` was rebuilt per `bodyMesh` call (memoised on `partGeometry`'s frozen bodies; mesh and edge hashes pinned at the
pre-fix head, checked by the re-review against a `git archive` of it); I2 — the preset block (a preset now takes the first edge its
default fits, spec I1); Minors fixed: a crossed Start/Stop refused, not swapped; a typed 0 or full length is a through end (spec I2,
so a half-stopped profile can be made from the row); an overlap's note drops "at this size"; one `profileEdge` builder and parser;
watertight rows for a stopped bead, thumbnail and a bore. Merged as `a0b0186`. The fix pass's suite failed once at 41.8 ms with the Playwright browser's GPU
process at ~250% CPU; with it closed, 5279/5279. Re-review (opus): approved. Residue fu 392. Suite 5279 tests across 168 files.

**What profile runs chunk a1 did (2026-10-17)** (fu 390 and 365's stopped half, designed together — brainstorm: "Both,
equally", "Following + stopped", a new profiles list, store → follow → speed, the router's run-out, mitred sharp corners; spec
`2026-10-17-sloyd-profile-runs-design.md`, "Yes, write the spec", "Approved, write the plan"; chunk a split into a1/a2 by the
user's choice when planning showed the run-out is itself doubly curved; plan `…-profile-runs-a1.md`, "Subagent-driven, go ahead";
branch `profile-runs-a1`; **schema 18**).
1. **The probe** (before the spec, throwaway): subtracting a swept profile's waste as convex pieces costs 220–326 bodies and 43–86 ms
   (bodies and raw edges only) — not viable; building the kept wood directly is (a roundover along an arch 9 ms, around 2" corners
   17 ms), but a cove/ogee/bead keeps a non-convex section (48 ms: chunk c), and the offset must handle a chord swallowed beside a
   sharp corner (the probe's notch case got the volume wrong).
2. **The stored form** (Task 1): `ProfileCut` on parts and shapes, its conversions to and from chunk 1's curves (byte-identical over
   every kind × edge × facing), `mirrorProfile` (flag flips; the review's "swap only along the run dimension" was wrong — every
   reflection reverses travel — and the real defect, the thickness case not swapping a station run, was fixed), `geometryBoard`.
3. **Loading schema 18** (Task 2): every recognised profile curve moved into `profiles` on every load, ids sharing the curve scope;
   a loop, a station end, ends on two sides or an unknown kind refuse the document, so rolling a2 back to a1 refuses instead of
   drawing a stopped profile full length.
4. **One view** (Task 3): every geometry, word and fault reader through `geometryBoard`; `profilesView.test.ts` compares 91 cases
   reader by reader against the v17 part (the implementer found the brief's test order let two memoised readers pass vacuously and
   added migrated-first cases).
5. **Write-back** (Task 4): mirrors (`lowerProfiles`), copies, Link, groups and the store's add/update/remove actions.
6. **The Profiles section** (Task 5) reads and writes `profiles`, no visible change.
7. **Live pass** (`docs/browser-verification-profile-runs-a1.md`): master and the branch side by side on one v17 fixture — the
   Properties rows, the cut list text and SVG, the Plans key list and sheet SVG hash identical (React `useId` ids aside); the branch
   autosaved the projects as v18.
Final review (opus): one Important fixed — the schema-18 gate refused only the three run forms a1 knows (an unknown run key was
drawn full length); now every later-build form refuses, its last hole recorded as fu 391(1) (deploy a1 with a2). Merged as
`305934d`; suite 4963 tests across 166 files on the merged tree. Earlier on the branch: 4954 tests; build clean (the four-edge cove and ogee perf guards read 44 and 55 ms once in a full run at
load 9.9 with a browser open, then 11/11 alone).

**What fu 388 did (2026-10-17)** (the user's ruling after edge profiles chunk 1 went live: "greying out a choice makes sense";
"Yes, go ahead"; branch `profile-select-grey`). The Profile select follows the Curves Kind select: options judged only while it
has focus, afresh when the profile or part changes under it, dropped on blur; a refused option disabled with the refusal's own
words up to its dash (`optionReason`, moved out of Curves into `curveRefusal.ts`). Three tests, four mutations (never
disabled, judged every render, never re-judged, kept on blur), each caught. Suite 4827 tests across 164 files; build clean. Merged as `b64b7a1`; deployed 2026-10-17 on the user's word as
`index-B_aEoJl0.js` (CSS unchanged): hashes match `dist/` at the edge, the old bundle 404s, CSP correct, a real-browser load clean,
its keys removed and read back empty.
The user also approved edge profiles' look on real hardware, and reported that a profile does not follow a curved edge (fu 390).

**What edge profiles chunk 1 did (2026-10-17)** (fu 365's full-length half and fu 386; spec
`2026-10-17-sloyd-edge-profiles-design.md` — "Yes, write the spec", then "Approved, write the plan" —, plan
`…-edge-profiles.md`, executed subagent-driven — "Subagent-driven, go ahead" —; branch `edge-profiles-1`; no schema change).
1. **Fu 386 (Task 1).** The loss of lines on a four-edge rounded top was single-axis, not two-axis, and not an occluder seam
   (the top is one convex body). An odd-chord roundover's 45° middle chord is edge-on to the isometric, and `silhouetteLines`'
   product test and its lift test classified it differently (+2.8e-16 against ≤ 1e-9), so its silhouette drew hidden. One
   `EDGE_ON` / `facing()` now serves both. The brief's three pins were replaced (one geometrically impossible, one comparing the
   wrong things, one passing before the fix) by visible-length pins.
2. **Profiles are curves.** `profiles.ts`: five kinds (Roundover, Cove, Roman ogee, Bead with its quirk, Thumbnail with size and
   depth), an optional fillet, eight edges (the long edges and the ends; never through the thickness), a facing for asymmetric
   kinds (symmetric ones stored at `v`), written by `profileCurve` and recognised by `profileFields` (rewrite, then an exact
   `sameCurve`). Defaults scale per axis on small parts.
3. **Words.** `profileName` and bench lines, four equal unfaulted profiles on one face collapsing to one line (faulted ones
   do not: each keeps its `— check:`), Plans key lines, and `curveWord`, the one home of hole-into-curve words (a review found a
   roundover called "the rounded corner" and other kinds "a curve cut" in two places).
4. **Rows.** `panels/curveRefusal.ts` holds the refusal rules Curves and the new Profiles section share. Curves skips profiles and
   offers Rounded corner only through the thickness. A pre-chunk through-length rounded corner now reads as a Roundover.
5. **Live pass** (`docs/browser-verification-edge-profiles.md`): everything read as specified but the Plans sheet, whose exploded
   view dropped a thumbnail shelf's far long edge.
6. **Final review (opus) and its one fix pass.** F1 (the live finding): a curved part's edges were hidden by their own DRAW_EPS-grown
   wood whenever their most viewer-facing face met the view shallowly (n·toward ≲ 0.25) — also on master for the Curves presets;
   `curveEdgeLifts` gives every model edge an along-view probe lift, checked by an independent ray oracle (281 wrong verdicts → 0
   over kinds × edges × facings × views). F2: the key line carries the fillet words, so a filleted and a plain profile get different
   letters. F3: four-edge cove/bead/ogee tops rebuilt in 45–60/52–60/142 ms; `subtractPieces` now keeps a part whole when it shares no
   volume with a piece, and `splitPieces` peels a waste's diagonals last (ogee 131 → 51 bodies, ~30 ms; bead 57 → 4, ~6 ms; cove ~24
   ms), with byte-identical `bodyEdges`/`clip` speedups (A/B over 120 fixtures), the same wood (volume to 1e-8 and a point oracle),
   watertight meshes and new ≤40 ms guards. The mixed ogee + bead shelf the Task 8 ruling had kept at ~27 ms now rebuilds in 4–7 ms.
Residue fu 387–389. Suite 4824 tests across 164 files; build clean. Merged as `7b04744`; deployed 2026-10-17 on the user's word
("Deploy it") as `index-D9D90lOX.js` (CSS unchanged): hashes match `dist/` at the edge, the old bundle 404s, CSP correct, a real-browser
load clean, its keys removed and read back empty.

**What presets minors did (2026-10-17)** (the user picked "Presets minors batch"; a bounded design approved in chat, "Yes, go
ahead"; branch `presets-minors`). The presets batch's three deferred final-review minors:
1. **The curve Kind select is judged on focus, not on every render.** Before, every edit frame (a resize drag included) ran
   `curveAs` and `refusalFor` for three options per curve row: ~10 ms on a realistic part, ~150 ms on four arches over eight
   pin rows. Now the options are judged only while the select has focus. They are re-judged when the curve or part changes
   under it (`worldParts` is cached per document, so the part's identity is stable and the effect does not loop) and dropped
   on blur. A change still goes through `set`.
2. **A greyed option says why**, in the refusal's own words up to its dash: `Half-round notch — runs past the width max side`
   (a 12"-deep notch on a 5" apron runs off the face, not through it; the plan's guessed wording was corrected to the code's),
   and `Bow — puts hole 1 into the bow`.
3. **Preset menu details read the project's units.**
   - Raised panel's tongue and Half-round notch's width go through `formatLength`, which in imperial prints exactly the old
     `1/4"` and `2"`. The first mutation showed an `isMetric` branch there was redundant, so it was removed.
   - Shelf-pin row and Hinge cup keep their imperial `¼"`/`½"` glyphs and read 0.1 mm in metric (`holeLengthText`).

Every test was mutated. The stale-judgement mutation first survived, because the arch's and the corner's verdicts agreed on
Bow; an assertion on the notch, which differs between them, now catches it. Suite 4729 tests across 161 files; build clean. Merged as `e776ecc`: on the merged tree the wall-clock guard
`holesPerf` read 54 ms against 40 ms once, under a load average over 8, then passed twice alone (fu 340's known sensitivity; no
viewport code changed). Deployed 2026-10-17 on the user's word as `index-fwemJPwC.js` (CSS unchanged): hashes match `dist/`
in-network and at the edge, the old `index-JgTwUVAc.js` 404s in-network, CSP correct, a real page load clean, its two keys removed
and read back empty.

**What presets batch did (2026-10-17)** (the user picked "Small presets batch" from the open feature list; brainstormed, spec and
plan approved; "Native, go ahead"; branch `presets-batch`). Three shortcuts and controls over geometry that already existed;
no schema change. The user's rulings: two taper items, four faces and the leg's two inside faces, with one amount so a square
leg stays square (R1); two leg fields plus a Raised panel preset of 1-1/2" into the face with a 1/4" tongue (R2); a Kind
select that keeps placement and takes preset sizes, Arch ↔ notch keeping the span (R3).

- **fu 278**: `defaultTaperFaces(board, TAPER_TWO | TAPER_FOUR)`, independent Taper rows in one `addAngleCuts` (one undo entry),
  never withheld (spec §2: no part can refuse it).
- **fu 298**: the Chamfer row's Size field became `Into the <face>` / `Into the <along>`, each its own stored leg (never
  mixed). The max is the larger of the dimension and the stored leg, so a leg a resize pushed past its part can be reduced and
  never deepened (fu 296). `defaultRaisedPanel` gives four canonical chamfers on the thickness-max face's edges; the corners
  mitre themselves (half-space bodies). It is withheld under 1/2" thick.
- **fu 367**: the curve presets were rewritten onto placement helpers (`archAt`/`notchAt`/`bowAt`/`cornerAt` at a
  `CurvePlacement`), pinned byte-identical by an inline snapshot committed BEFORE the refactor. `curveKindChoice`,
  `curvePlacement` (stored flags only) and `curveAs` are new. `CurveRowView`'s Kind select disables an option whose candidate
  `refusalFor` would refuse, and still routes the change through `set`.

Every new test was mutated; two plan expectations were wrong and ruled (the units API's shape; a corner-flag mutation the
min/min preset snapshot cannot see). The final review (fresh, opus) checked mirrored and linked parts empirically and found no
Critical issues. It found one Important issue, fixed test-first: the Edge refusal still said "reduce the size first", naming
the retired field, and now names the leg. Its minors were deferred:
- the Kind select's per-render cost (~10 ms realistic);
- no reason shown on a disabled option;
- Arch → notch keeping the span is disabled from nearly every preset arch;
- `1/4"` in the menu detail in a metric project.

The live pass is recorded in `docs/browser-verification-presets-batch.md`: four-face leg, raised panel in the viewport, on the
Plans sheet and in the cut list, metric, and the Kind round trip. It opened fu 385: the panel's end chamfers give a cut-list
`Short point 17"`. Merged as `ec795fb` (the merged tree built and passed 4721 tests across 161 files). Deployed 2026-10-17 on the user's word as `index-D8voXrmI.js` (CSS unchanged): hashes match `dist/` in-network and at the edge, the old `index-CosJqZi4.js` 404s in-network, CSP correct at the edge, a real page load clean (0 errors, the beacon present), its two keys removed from an asset page and read back empty.

Afterwards (2026-10-17), shown both cases in the dev browser, the user ruled on fu 385 ("Omit the short point for chamfers"): `shortPointLine`
leaves out an end chamfer that keeps part of the end face standing; a full-depth one is a miter by geometry and still counts
(`a37bc54`). R3 (Arch ↔ notch keeps the span) was reconfirmed. The bevels' look on real hardware was approved ("The shading and
grain looks good"). Deployed as `index-JgTwUVAc.js`. The user also retired cleaning up test projects on the dev server.

**What section views did (2026-10-17)** (the user: "start on section views (256)"; brainstormed, spec and plan approved;
"go with native"; branch `section-views`). Fu 256's sheet half. The user's rulings: the viewport's cut is the source (no
sheet control, nothing saved), the whole piece only, a full section. `drawView` gained a `section` option. Inside the one
hidden-line pass, each segment is clipped by `keptBySection`'s test on its chord parameter, and each occluder is intersected
with the kept half-space (a box stays a box; a planes body gains the plane). It returns `caps` projected from `sectionCaps`.
Without a section the drawing is byte-for-byte unchanged: the identity hashes held, because the rewritten span walk is the old
one for t in [0, 1].

The new pure module `sectionView.ts` holds:
- the views (a flip gives the proper opposite view: Back, Left side, Underside);
- the heading (measured from the piece's own minimum, because paper has no origin; a change from the brainstorm the user
  accepted with the spec);
- the cutting line (on the Plan for Front and Side cuts, on the Front for Top cuts);
- the hatch assignment (touching caps differ, from four patterns).

`PlansSheet` renders `SectionBlock` as its own block after the piece trio, at the trio's scale through a cached `trioScale`.

The final review (fresh, opus) found one Important issue and three Minor ones. Re-graded by effect, three were fixed
test-first:
- a removed part whose face lay ON the plane drew its whole face over the section (a cut typed at a joint);
- `hatchPatterns` took 4.5 s on drilled caps (shelf-pin panels), now checked by bounding box first;
- the A–A line was drawn off the piece when the cut missed the wood (the exploded-viewport case).

Every new test was mutated. Measured on 60 dadoed parts: 8.0 ms plain, 7.6 ms sectioned.

The live pass covered a table cut from the side, a dadoed bookcase cut from the front, a flipped Top cut and a metric table,
plus a real Chromium PDF; it is recorded in `docs/browser-verification-section-views.md`. The residue is fu 384. Merged as
`114f449` (the merged tree built and passed 4694 tests across 161 files); no schema change. Deployed 2026-10-17 on the
user's word as `index-CosJqZi4.js` (CSS `index-gCtQCsSI.css`, changed: the cut-line and hatch rules): hashes match `dist/`
in-network and at the edge, the old `index-D-v_Ne4g.js` 404s in-network, CSP correct at the edge, a real page load clean (0
errors, the beacon present), its two keys removed from an asset page and read back empty.

**What follow-ups 6 did (2026-10-17)** (the user: "Go ahead with the small items next"; branch `follow-ups-6`). The last
code-sized opens. **8**: `storage/index.ts` is the one import site of the adapter; 14 files repointed, mocks included, and a
test scans `src/` for a stray `storage/browser`. **17**: the gizmo flip-fix patch moved verbatim to `viewport/gizmoPatch.ts`,
which made it testable: **19** (the patch discarded the library's showX/Y/Z) was fixed test-first on a three-stdlib-shaped
stand-in, which also pins the flip fix itself. **27**: `pointer.ts`' click-pair tracker and slop pinned; the r3f wiring stays
hand-verified. **126/128**: an honest title; a test under the right describe; two casts' premises commented. **169**: a
mid-stream `api_error` is a retryable server error. **175**: a client whose cost function throws stranded a whole batch (no
run started, the batch live until a reload) — now an unknown cost; briefs, the plan's abort signal and every fallback kind
pinned; the batch status announced to screen readers. **234**: the concept planner learned assemblies, and was found still
forbidding tapered parts the designer has built since AI tapers — fixed. **12** closed by decision (no projection re-frames on
add), **31** by measurement (0.7 µs a render; materials keyed per slot). **269 measured** against a brute-force optimum over
every split of 3–6 parts: the packer loses often (104 of 150 jobs on 1×4 priced dearer per foot when long, worst 44%) because
it always opens the longest size; a multi-start candidate (each size as the preferred opener, swap down, keep the cheapest) is
never worse and cuts the losses to 23 (worst 17%). Not applied on the branch: it changes what Buying recommends, so it went to
the user, who said "go ahead with the multi-start fix, then deploy both". Applied on master: Buying keeps the strictly cheapest
of the largest-first plan and one plan per preferred opener — only when every board has a price; unpriced stock (the default
pine) stays largest-first, a ruling for the user, after a measured 150-part default project went from 37 boards to 53 when
unpriced plans were compared by wood. $26 → $20 live on the measured job. Both deployed 2026-10-17 as `8212cbe`
(`index-D-v_Ne4g.js`, CSS unchanged) on the user's word: hashes match `dist/` in-network and at the edge, the old bundle 404s,
CSP correct, a real page load clean, its keys removed and read back empty.
Merged as `51f022f` (the merged tree built and passed 4649 tests across 159 files); not deployed.

**The user's print and rulings (2026-10-16, after follow-ups 5's deploy).** A real print "looks good": fu 70, 79, 84, 94, 254,
345, 374, 379, 380(4) and 381(3) closed. 381(1) tags on dimension lines approved. 381(4) changed by ruling ("no we don't need to
label duplicate assemblies (too busy on the plans sheet)"): `keyedHere` claims each stored part for the first trio that keys it.
151's look approved; 207 record-only ("a rare sequence of actions"). New fu 383: the printed cut list splits across pages
messily. Design approved in chat ("yes, new page per section", over keeping a section whole when it fits) and closed the same
day: print rules start every material section after the first, and Buying, on a new page; headings never end a page; the
subtotal never starts one. Checked with a REAL Chromium PDF — `page.pdf()` works through the Playwright code runner, which
earlier rounds (fu 70, 79, 254) wrongly thought impossible: 29 parts, three materials, 7 pages, every break clean
(`docs/img/fu383-cutlist-pages.png`). Deployed 2026-10-17 as `237e5fa` (`index-BGflwWYN.js`, CSS `index-BGMlD6Uu.css`) on the
user's word: hashes match `dist/` in-network and at the edge, old files 404, CSP correct, the edge CSS carries the section break,
a real page load clean (in screen media — the PDF check's print emulation had persisted on the Playwright page and hid the
toolbar), its keys removed and read back empty.

**What follow-ups 5 did (2026-10-16)** (the user's pick: a small round led by 216; branch `follow-ups-5` from master
`0b2ae73`; no spec, the fixes were written down). **216 reproduced, then closed**: a probe of 4008 mm dados found 2591 storing
a different offset or width at 180° than at 0°, and turn 0 was not exact either (`mm(37) − mm(12)` need not equal `mm(25)`), so
a part's POSITION split rows too; two rails cut alike, one turned, printed as two rows of 1. No float order makes a reflected
difference exact, so the remedy is where the cut is stored, as the entry said: `pocketFor` stores each number within its own
EPS of a 1/64" or 0.1 mm grid point as that point's float (dyadic first; 0.1 mm as `parseLength` stores a typed mm). Generate's
dyadic cuts are unchanged byte-for-byte (the whole suite, joinery fixtures included, passed untouched). A re-store (`storedAsShape`) after it is off the grid but
deterministic — both turns and every position agree (pinned with a housing beside a back rabbet, and a flush-max rabbet
still reaching its end); residue 382 with `rebaseCuts`. **7** also reserves COM0/LPT0 (Microsoft's list). **7**: device filenames get `-project`. **51**: `nextId` mints `id_` (a kind per call site judged
not worth 33 sites of plumbing). **71**: sweep case 4 pins that the shifted `3/4"` label still reaches its band. **78**:
measured first — the ulp sliver was covered by both cuts and marked `crossing` at different depths; boundaries within 1e-9
merge. **151**: KEYBOARD focus inside a project row reveals both actions (`:has(:focus-visible)`; `:focus-within` was dropped after
review — Duplicate focuses itself on click, so mouse users would have kept both lit); seen live both ways
(`docs/img/fu151-row-focus.png`), the look owed to the user. **207 not changed**: its one remedy (`controls.dragging = false`) fires drei's `dragging-changed`, which re-enables
orbit mid-press — judged only with a real mouse. Every new test watched fail first and every fix mutated. Merged as `007ea3a`
(the merged tree built and passed 4627 tests across 156 files). Deployed as `4e15e7d` (`index-uIgR_wtf.js`, CSS
`index-DrcAQ1SN.css`) on the user's word: hashes match `dist/` in-network and at the edge, old bundle and CSS 404, CSP correct,
the edge CSS carries fu 151's rule, a real page load clean, its two keys removed and read back empty. No schema change.

**What the feature callouts round did (2026-10-16)** (spec `2026-10-16-sloyd-feature-callouts-design.md`, plan
`…-feature-callouts.md`, run inline; branch `feature-callouts` from master `b8e70fe`). Fu 333, 279, 362: the Plans sheet's
elevation trios now key every hole row, angle cut and curve. The user's rulings: where in the piece, not full bench numbers
(R1, from research into magazine plan practice: leader notes in shop words, positions on part views); the elevations only
(R2); lettered tags with a key list under the trio (R3); hidden features keyed on their dashed lines (R4); each feature once,
on the innermost listed assembly's trio (R5); every instance marked, coincident ones merged (R6); short bench words (R7).
`featureKeys.ts` builds each key line (hole sizes through `holeSizeText`/`holePitchText`, now the bench line's one home);
`drawView` tags each segment with its feature — holes by row, curves by chord and silhouette, angle cuts by plane membership,
so `bodyEdges` is untouched — and the drawing is otherwise byte-for-byte master's (`drawingIdentity.test` hashes it with tags
stripped: all four views equal master's hashes); `planKeys.ts` picks each feature's view, letters, anchors and places tags.
Implementation rulings: the plane is `n·x + d = 0` (the plan had the sign wrong); two plan fixtures were wrong (a "compound"
normal that was true in Plan; an anchor whose leader the clamp shortened); three plan tests could not fail as written and were
tightened (silhouettes asserted in Side; both tags placed when there is room; a no-room test added). Live (dev server): a
bookcase (arch in Front; inward shelf-pin rows hidden in every view, keyed on dashed rims in Side and merged, 2×), a table
(miters in Plan 4×, tapers at the feet 8×), a metric cabinet assembly (hinge cups keyed on its trio only, in mm, 2×).
Residue 381. No schema change. Final review (opus): a densely drilled part (~450 holes on one panel) overflowed the stack in
`planKeys` and blanked the app — fixed (centres one loop per view); a no-op angle cut was keyed — fixed; a never-listed definition
under two listed assemblies keyed twice — kept, for the user (381(4)). Merged as `ec438c9`, 4604 tests across 155 files. Deployed as `f1773b4` (`index-CaMRIw2a.js`, CSS `index-CovHntf8.css`): hashes
match `dist/` in-network and at the edge, old bundle 404s, CSP correct, a real page load clean, its keys removed.

**What the 179–380 triage did (2026-10-16)** (docs only, on master, after the plans balloons deploy; the user's ask). Most of
these entries already carried `**Status:**` lines, but several held more than one and the first often still read `open`; the
LAST one governs. Three had none (187, 212, 260 — all closed long since) and four used non-standard words (242, 266, 318, 336).
Every entry whose last line was open or irregular was read, and the code-sized ones checked against the code: 213 and 221
became record-only (221's `repairLinks` is retired; a below-v11 file's members now load as plain parts), seven "open,
record-only" entries were normalised, 256's viewport half was found shipped (the section cut), and 216's reach was found
WIDER than recorded (metric projects' whole-mm sizes reach `pocketFor` through Add joinery; not reproduced). 68 Status lines
added, no entry text changed. Result for 179–380: 114 closed, 35 record-only, 29 feature-sized, 13 owed to the user, 7 by
decision, 4 open as work (207, 216, 234, 269). CLAUDE.md's Open follow-ups section was rewritten as the triage's open set (it
had drifted: 252, 297 and 314 still listed open). No code changed.

**What the plans balloons round did (2026-10-16)** (spec `2026-10-16-sloyd-plans-balloons-design.md`, plan `…-plans-balloons.md`,
run inline (the user's choice), branch `plans-balloons` from master `4d017c4`). Fu 252: `buildCutList` numbers every row in
display order and carries its parts' ids; the cut list leads each row with the number; `planBalloons.ts` anchors each row on the
midpoint of its most visible part's longest visible segment and packs balloons in left/right columns beside the exploded view
(`packRow`; the figure grows toward `TRIO_MAX_HEIGHT` only for a tall column; with no balloons the layout is `layoutSingle`'s);
rows with nothing visible, or past the cap, are listed in a note. The user's ruling at Task 2 (screenshot of the clash): the
sheet and board layouts label small parts with their ROW number, not their own 1, 2, 3 — one series. Plan defects ruled and
ledgered: a numbering fixture already in display order (its mutation could not fail), a dead zero-length guard, a leader test
whose anchors all coincided. Live: a side table (5 rows) and a 13-row bookcase on the dev server, print emulation (black ink).
Residue 380 (column balance; the real print). 4559 tests. No schema change.

**What follow-ups 4 did (2026-10-16)** (branch `follow-ups-4` from master `b16deb9`, merged as `c27f8ff`; the user asked for the
triage's remaining test gaps and small items in order). Test gaps: 127 (an added cut consuming an older cut's held shoulder; a
grab surviving another cut's edit), 13 (negative feet-and-inches; a throwing autosave read — the third branch is
indistinguishable since fu 208), 54 (`groupFields`: the group key became the row key's prefix, and every group has a row), 2
(Add board's one-shot focus; the import fallback-timer clear, whose existing test could not fail — a 500 ms read now pins it).
Small items: 98, a Saw kerf field in the cut list header (`setKerf`, refused outside the loader's [0, 1)); the header now wraps
between controls (checked live: 4 sheets at 1/8", 1 at 0). 154 measured closed — every index write re-reads storage — and
pinned with two interleaved adapters. 6: spaced mixed lengths parse, one hyphen only. Every test red before its fix or
mutated. 4539 tests. No schema change.

**What fu 96 did (2026-10-16)** (branch `fu-96` from master `4f64740`; the user's rulings). Measured first: a layout draws at
1000/stock-length units per inch and an index number is 25 units tall, so any part under ~2.4" on a 96" sheet overflowed its
number — every part on a 1×2 board strip did. `holdsIndex` (diagramLabels.ts) is the measured test; a part that fails it draws
no number inside, and its number goes in a row just outside the drawing's nearer long edge (`packRow`, measured boxes) with a
leader from the part. Shown live on the dev server (edge cleats, a 1×2 strip, an interior cleat whose leader crosses another
part); the user accepted the long interior leader over a waste-space placement rule. A drawing with no callouts keeps its
viewBox. Mutated: no callout branch, no margin growth, crossed leaders — each red. Real print owed (70/79/84).

**What follow-ups 3 did (2026-10-16)** (branch `follow-ups-3` from master `847ed06`, merged as `11743cd`; the user asked for the
triage's code-sized opens in order). 168: a failed Generate/Refine run reports what it spent (`spentOnFailure`; joinery already
did) and a sub-cent spend reads `< $0.01` (`formatCost`). 53: the cut offset field refuses past `posDim - width` (refused, not
the clamp the entry named). 152: Escape in the project menu focuses the caret. 95: the sheet count names the parts it leaves
out (the subtotal stays its rows' sum). 35: `storage.readProject`; a project that cannot be opened reopens the menu on its row
with the reason (a newer version's own message). Tidy-ups 3, 18, 9 (one `isTextEntry`), 23, 40, 14, 57 (`--scrim`); 11's named
remedy was measured and rejected (three's Raycaster calls `raycast()` unconditionally, so `null` would throw). 96 was measured
REACHABLE (any part under ~2.4" overflows its index label) and held for a design ruling; 37 was made, rendered before/after on
the dev server, and reverted (the new centre band crosses its neighbour) for the user's eye. Checked live on the dev server: 35
(a version-999 project), 152, 53, 95, 57, the gizmo (18) and F framing (9); the pass's three keys removed, read back empty. Every
new test red before its fix or mutated. 4505 tests. No schema change.

**What the 1–178 triage did (2026-10-16)** (docs only, on master, after the follow-ups 2 deploy; the user's ask). The oldest
follow-ups predated the `**Status:**` convention. Five read-only agents checked each entry against the current code, a sample of
their closures and defect claims was re-verified by hand (1, 3, 4, 6, 14, 37, 53, 95, 96, 98, 152, 168), and one proposal was
overruled (134 reopened against invariant 24: the board-precise `grabbed` clause is deliberate, so record-only). Every entry
(189 headers counting the closure notes and the six doubled numbers) gained a `**Status:**` line tagged `(triaged 2026-10-16)`;
no entry text changed. 65 closed (fixed, superseded or moot, each with its evidence), 69 record-only (lessons, non-goals,
decisions), 15 owed to the user or open by decision (real hardware 26a/34/39, real prints 70/79/84/94, touch/pen 106, 130, 147,
153, 172, 176/177), 40 open as work. No code changed.

**What follow-ups 2 did (2026-10-16)** (branch `follow-ups-2` from master `fe5eba3`; the user approved fu 296's and 262's
rulings and asked to keep going). The recent rounds' code-sized residue: 297 (`miterFields` returns null for an offset line,
as `bevelFields` does), 290 (measured: no Float32-degenerate triangle over 17 fixtures; pinned, the skip itself unreachable),
314 (closed unreachable: Generate writes no rectangular cuts), 287 and 292 (asked: record-only; the wording kept). Then the
multi-select round's reachable bugs: an undo mid-drag popped the drag's snapshot and left its later edits with no entry, and a
delete mid-drag merged into it — `undo`, `redo` and `deleteBoards` are refused while `gesturing` (208, 209); a mixed field
emptied after typing no longer errors (210). Every fix test-first and mutated. No schema change.

**What fu 368 did (2026-10-16)** (branch `perf-368` from master `4d2a4c7`; the user's choice after the follow-ups 1 deploy). A
hand-edited non-convex waste (the L-shaped notch) rebuilt in ~52 ms. Each of the entry's three hypotheses was measured
first: frozen bodies were not slower in fresh processes (dropped); `bodyEdges`' linear lookups were most of the edges (lines
bucketed, faces grouped by plane — output byte-identical, A/B over 21 fixtures; 35 → 19 ms); the unmerged ear-clip
triangles multiplied the bodies (Hertel–Mehlhorn in `convexPieces`: 83 bodies → 16, the rebuild ~6 ms, the guard's bound
100 → 40 ms). No schema change.

**What follow-ups 1 did (2026-10-15)** (branch `follow-ups-1` from master `8dd789a`; the user asked for the follow-ups from the
recent feature-gap rounds "in priority order"; no ranking was written down, so it was ranked: real defects, then latent
bugs, the user's rulings, performance, fail-safe losses). **No schema change** (17). Each entry's closure in
`docs/follow-ups.md` carries the measurements and the mutations.
**369 (a live defect, reproduced first):** with the holes' mesh in the watertight check, an arched apron with a pin row
left 4229 unmatched edges (a holed uncurved part: 0). The split arch cuts the broad face into strips, so a mouth
straddles a seam and took `faceTriangles`' wedge fallback — also most of the rebuild (63 ms for an arched side with two
pin rows, over the 40 ms bound). Neither named remedy: each plane a CLEAN hole opens into is merged (`unionLoops`, a
directed `unionOutline`), triangulated once with the wall's own rings as holes, each triangle conformed
(`mergeHoledPlanes`); faulted or overlapping rings keep the per-face path. A perf case that timed `holesMesh` too failed
one full-suite run in two under load; `holesMesh` costs the same without curves (measured) and stays with holesPerf.
**375:** silhouettes clipped to the part's bodies. **339:** AngleCuts' Angle fields return their refusal (unreachable
today; adopted). **262/261:** `EditLock` wraps editing regions only, the ActionBar locks its own non-`view` actions;
review before the merge found Copy in a row's form left outside every lock (fixed, pinned); 261 did not reproduce.
**338, 359:** the user's rulings (a count-1 row's pitch not compared; no imperial plane note that reads the same).
**335:** bookkeeping. **348:** a drilled cap's outline built from the unbored pieces and the rings (15.7 → 10.6 ms; the
named triangulation would need earcut in `document/`). **344 + 263:** the exploded figure skips always-hidden hole lines
(41 → 18 ms on a drilled pair) and follows the sheet slider through `useDeferredValue`, the figures memoised.
**316:** placements compare cuts in any order. **296:** an overrun a resize caused is noted, and an edit refused only when
it overruns further (angle-cuts spec §7 amended, for the user's review).
Browser (dev server, software GL): an arched part with a pin row draws its mouths open and the face whole; the exploded
Properties panel lays out as before with Hide others live. Owed: fu 370's real-hardware look (the only proof the
pinholes are gone) and the sheet slider's feel.

**What curves chunk 2 did (2026-10-15, fu 361)** (plan `docs/superpowers/plans/2026-10-15-sloyd-curves-chunk2.md`, spec §5, branch
`curves-2` from master `3b4abdb`, HEAD `8d176a3`). **Merged as `1e16c01` and deployed 2026-10-15** (`index-C-5a29hA.js`). **No schema change** (17), so rolling back to chunk 1 is free.
The plan's rulings Q1–Q6 were approved by the user with it. **Q1 (a live defect on master):** a probe found the Plans sheet drew no
silhouette for a curved surface: a four-corner top's Front and Side elevations had open ends and an arch's Side view lacked its
hidden crown, because a smooth outline point's line along `through` is suppressed (inv 16) and nothing replaced it. `silhouetteLines`
adds that line at each smooth MODEL vertex whose two faces turn opposite ways to the view. **Q2:** visibility is decided on the model
chord and the fine path (0.001", ≤96 chords, nodes ON the true arc) is drawn with that split, so the visible/hidden split is
chunk 1's. **Q3:** an edge-on view keeps the model chords (96 chords fold back over themselves, the holes R2 lesson). **Q4:** a chord
a dado or second curve splits keeps its split end on the chord. **Q5:** part diagrams hatch the waste, draw a sharp-vertex line only
on a face the vertex lies on, and open a curve's through min view only when neither side exists, after holes' entry views. **Q6:**
`curveLineEntries` keeps the four-corner collapse by returning `{ ids, text }`.
**Tasks:** 1 `curveDrawEdges` (`0e3c27a`); 2 `drawView` takes it, with a pin of uncurved drawings first (`00fb0f2`, `2f2b7d7`; timing
~6 ms per view, unchanged); 3 silhouettes (`6372509`, `1b2661c`); 4 diagrams, pin first (`32e078d`, `10e611f`); 5 `PartDiagram`
(`7674e85`); 6 the live check and these records.
**Review findings.** Task 2 (three plan-test corrections accepted: the dado filter, a one-to-one 1e-9 mirror match, an added occluder
test, each fixing a plan-test defect without weakening the pin). Task 3 implementer: the plan's code hid the rounded top's near end
line (a DRAW_EPS graze on the shallow first chord); a 1e-4 lift toward the viewer was added, and the review (Important) found that fixed lift
failed gentle bows (30 × 0.25, 60 × 0.1 read hidden): **fix round 1** probes from 4×`DRAW_EPS` along the viewer-facing adjacent faces'
outward normals (an execution ruling beyond the plan), with Side hidden totals and drawView-pinned bow tests. Final review
(opus, `3b4abdb..7674e85`): no Critical or Important; endorsed the T2, T3 and T6 rulings. **Final fix wave** (`3f6fba4`): the stale
drawView doc; the draw edges deep-frozen; fine nodes at chord parameter 0 or 1 dropped (Q4 exactness; no constructed case reaches the
guard, kept by ruling); a curve run wholly off its face still lists its note in the view it opened (its `— check:` line would appear
nowhere); the T2 occluder-test comment. Re-review: all five addressed. Record-only: Q2's split up to 0.005" off an oblique occluder edge.
**Live check** (controller, dev :5181, software GL): the rounded top's elevations close, the arch is smooth, the bow's hidden arc dashes
continuously, Explode with 0 errors; the cut-list diagrams read as specified (one note for four corners, the dado's thickness-max view
opening no min view); print notes black; metric notes in mm. The 96-chord line weight on a real print and the user's Brave print are
owed (fu 254, 345, 357, 379). The profile read back intact; the joined project's `savedAt` moved (the switch flush).
**Follow-ups:** 361 closed; residue 374–379 (the edge-on fold, a silhouette through another cut's air, chord ends off the arc,
the unreachable node guard, deferred minors, the drawView timing). Tests: 4436 across 151 files (4374 across 148 on master).

**What curves chunk 1 did (2026-10-15, feature gaps §1)** (spec `docs/superpowers/specs/2026-10-15-sloyd-curves-design.md`,
plan `docs/superpowers/plans/2026-10-15-sloyd-curves-chunk1.md`, branch `curves` from `4be8d00`, HEAD `0ccb64f`). **Merged as `54ea740` and deployed 2026-10-15**
(`index-D4nh2vvL.js`). **Schema 17**: a build below 17 refuses every project saved since (export first). Picked by Claude at the user's request. The user's rulings while brainstorming:
curved profiles cut clean through a part first (no edge profiles, no bent parts); arcs now, splines later without a schema
bump (a stored path of segments; an unknown segment type refuses the document); through any of the three dimensions,
default the thickness; Claude features refuse curved projects this round; approach 1, measured — curves become part of the
ONE geometry (`boardBodies`) and a curved part's edges are BUILT, not rediscovered; the grain seam on a curved face is
accepted (with fu 336). Two *Corrected (writing)* notes went to the user with the spec: an arc stores the `side` of its
chord it bows toward (a `bulge: wood | waste` cannot be decided for an arch until it is placed), and the lines use the one
face vocabulary (`the width min side`), not "bottom" or "left".
**The timing spike** (throwaway, the real code with injected bodies, minimum of several runs) decided approach 1's edges:
an arched apron 30 × 5 (24" span, 1-1/2" rise) at 18 chords splits into 20 bodies with `bodyEdges` 25 ms, one drawing 25
ms, mesh 1 ms, cap 0.6 ms; a 36 × 20 top with four 2" corners (12 chords each) stays one body, `bodyEdges` 18 ms, drawing
19, mesh 2, cap 2; the arch at 48 chords: 50 bodies, `bodyEdges` 135 ms, drawing 131. `bodyEdges` grows with the square of
the faces on the two broad planes, so curved edges are built from `unionOutline` plus sharp vertices.
**What shipped on the branch:** `CurveCut` (`Board.curves`, `Shape.curves`): a closed waste outline of `line` and minor
`arc` segments (`rise` or `radius`, `side`) in a face's stored (u, v) from named ends, extruded through `through`.
`curves.ts` is the one model (arc maths, chords ON the arc at 0.005" and ≤24 per arc, inside tests, `curveFaults` —
`runs-off`, `cuts-through` — the canonical writers/readers and `deriveCurveKind`, presets, `mirrorCurveCut`).
`boardBodies` CLIPS a convex-wood curve (corners, a full-span bow) by chord half-planes and SPLITS the rest (arches,
notches) along the waste's ear-clipped convex pieces; `curvedEdges` builds the edges; `bodyMesh` gives chord faces radial
normals and drops seams; snap points at arc ends, crowns and centres; holes into a curve's waste are `breaks-out`; bench
lines (`Arch on the width min side, 3" in from each length end: 24" span, 1-1/2" rise (radius 48-3/4")`, the radius for the
trammel) and cut-list grouping by `CURVE_FIELDS` as a multiset, four equal corners as one line; joinery, Refine and Repair
refuse a curved project; store actions; the Curves section (Arch, Half-round notch, Bow, Rounded corner, Rounded corners).
A curved part still buys its box (inv 18).
**Planning rulings P1–P7** (spec gaps found while writing the plan; approved by the user with it): P1 explicit closure (the
last `to` `===` `start`); P2 a Bow is stored at its edge's length when written and refit by every edit, a resize never
stretches it (`over 18" from the length min end` on the line, a note on the row); P3 the waste is air to the stock probe
except a point on an arc or on a straight side off the face boundary; P4 fault words (`runs past the length max end`,
`cuts right through the part`, `hole 3 runs into the arch`); P5 snap kinds (ends `corner`, crown `edge-mid`, centre
`face-center`, nothing off the face); P6 the clip decider (every arc into the waste, every straight side on the boundary);
P7 `, cut through the width` after the radius bracket.
Subagent-driven, sixteen tasks, each reviewed; rulings while executing:
- `curveKindWord` lives in `curves.ts`, not `curveText.ts` (the pre-flight scan found a duplicate declaration and a
  `holeText` ↔ `curveText` import cycle in the plan).
- The fixtures ARCH and CORNER live in `curveFixtures.ts` (TEST-ONLY): ~10 files imported them from `curves.test.ts`, and
  importing a test module re-registers its suite in every importer.
- Task 4: `wasteContains` closes the chord band PER ARC (strict for an arc bowing into the wood, closed for one into the
  waste) — the plan's uniform closed band read a band along an outward arc's chord as waste (spurious cuts-through on
  non-canonical curves, which the spec says render and print). Spec §2.5's example "an arch or bow deeper than the part is
  wide" is not a cuts-through under the stated rule (the curve leaves the face first); the code follows the rule and such a
  curve reads `runs-off`, which still flags and refuses it. Spec amended in these records.
- Task 6: the implementer STRENGTHENED P6 — CLIP also requires one arc run and convex wood at every off-boundary vertex and
  arc–arc join. P6 as written clipped 28 in³ of real wood off two arcs meeting in a reflex wood corner (hand-edited only);
  the guard only moves curves to SPLIT, which gives the same wood. Accepted and marked for the user's review. The review
  added the containment half of the clip/split agreement pin (volume alone was there) and replaced the plan's
  "no curves byte-for-byte" test, which compared a value with itself.
- Task 7: smooth-line suppression dropped whole lines, erasing a real crease where a dado wall meets a corner's tangent end
  (the oracle shared the filter, so it could not see it) — now per interval, with an independent fixture; and `slanted`
  tested against every through axis made a two-axis part nearly the slow path (5.7 vs 8.0 ms) — now the matching plane's
  own axis. `unionOutline` moved to `outline.ts`.
- Task 8: the controller-added L-shaped notch (a non-convex waste: 14 pieces, 83 bodies, 477 faces) measured 48–54 ms
  against 40 (bodies 4, edges 35 on frozen bodies, mesh 8); ruled a 100 ms bound (the holes guard's precedent for an unusual
  case — no preset authors a non-convex waste), the presets and a two-axis part at 40; the upstream causes are fu 368.
- Task 10: a hole edit adding a hole-into-curve fault crashed the Holes panel's refusal (`edgeName` of a fault with no edge);
  it now reads `Puts hole N into the arch — move it first.`
- Task 14: Span and a Bow's Rise also refuse an arc past a half circle (the loader DROPS `rise > chord/2`, so an unrefused
  edit was silent loss on the next load); the review found a SELECT change (a faulted Bow re-seated through the length,
  refit to a 0.75" span at its old rise) stored one too — the check now runs on every candidate (`pastHalfCircle`).
**Plan defects the reviews and implementers caught** (fixed in code or test, never by weakening): mutations that survived
the plan's tests (a non-closing outline and a 71-segment one were dropped anyway by the area test; the outline's sweep sign;
`curveFaults`' arc extremes (no test of a crown alone past the far side); a notch's `>=`; `intoCurve` in `holeInStock`; withholding a preset that
faults; the re-seat on a thickness→length switch, where the writer puts the arc on v anyway); a one-user shape that
dissolves on load used as a "shape's own curves" fixture; a test fixture on 3/4" stock whose re-seat cuts through; the
plan's `convexPieces` loop that could stop with waste untriangulated; extended piece planes slicing cells the waste never
reaches (a disjointness pre-check); the circle search for a chord's arc replaced by index.
**The live check** (Task 15, dev server :5181, software GL, `docs/browser-verification-curves.md`, the profile restored
after: 6 keys, 3 projects, hashes unchanged): Properties and the cut list read Task 11's strings; four corners in one undo
entry; a Bow through the width reads `Bow the thickness min side 1/2" (radius 225-1/4"), cut through the width`; the tape
reads 24" arch end to arch end and 12-1/16" to the crown; the section's cap follows the arch (Front, for an on-edge apron);
a length of 26 keeps the arch with its note and `— check:` suffix, Span 20 clears it; a Rise into a hole refused in the
field; a mirrored copy's off-centre arch mirrors and follows edits; joinery and Refine refuse with no call; the Plans sheet
draws arches dashed where hidden; 47 undo/redo steps one entry each. It found **light pinholes in the arched apron's ground
shadow** along the arch and faint specks on its section cap (`docs/img/curves-shadow-speckles.png`).
**The final review** (opus, whole branch; "With fixes") traced the pinholes to T-junctions — 90 unmatched directed edges in
the default arch's merged mesh, 92 for the notch, 14 for a lengthened bow, 86 for the L-notch — and found a box cell beside
the slices still drawn as a `BoxGeometry` (T-junctions against them too); a `faultKey` collision (a hole ALREADY past an
edge could be edited into a curve's waste unrefused, since both faults keyed `breaks-out`); and a Bow's select refusal
saying "reduce the Span" (a Bow has no Span). The fix wave (`f1292ee`..`6fb1f4d`): `bodyMeshIdentity.test.ts` written FIRST
(holed multi-body parts without curves hash the same on master and after); every body of a curved part through `bodyMesh`
(`drawsAsBox`), its seams dropped, vertices welded (a crown at mid-length gives 0 in one slice and 1.8e-15 in the next),
every part vertex inside a face's edge inserted (the uncovered remainder's corners included: a dado floor's), centroid fans
(`conform.ts`); the cap fan moved to `capFill.ts` and conformed for curved parts; `curvesWatertight.test.ts` (exact Float32
keys; every directed edge matched by its reverse; caps matched or on the outline). The L-notch went from ~54 to ~65 ms
(bound 100). `faultKey` now keys `:edge` / `:curve:<id>` and `distinctFaults` shares it (so a hole past an edge and in a
curve can still be edited back; its line reads `(and 1 more)`). A select refusal names the field that sizes the kind (a
Bow's Rise; and a corner's Radius, `A radius can't run past … — reduce it first.`, the same defect, fixed beyond the brief).
Re-review: all three addressed, nothing new. **The re-check** (`0ccb64f`): the shadow solid, matching a plain board, the
cap clean, the bow clean, 0 console errors (`docs/img/curves-shadow-fixed*.png`, `curves-section-fixed.png`).
**Not confirmed here** (software GL, fu 26a; fu 370): smooth shading on the curved faces; the grain seam on a curved face
(fu 336); arch-end edge lines and the absence of facet lines (indistinguishable at screenshot scale); a faded curved part
beside a dado (strips at the dado — the box path's control shows the same); drag smoothness (no gizmo resize exists;
in-browser frame times were llvmpipe's: ~1.1–1.4 s with or without the arch; node rebuilds under 16 ms for every preset,
two-axis the least margin). The shadow and cap fix is confirmed on llvmpipe only; a real-hardware look closes it.
**Deferred:** chunk 2's drawings (fu 361), spec §12's list (362–367; the grain seam appended to fu 336), the non-convex
rebuild cost (368), a holed face of a curved part keeping T-junctions (369), real-hardware looks (370), record-only minors
(371–373). Test count 4189 → 4374 (141 → 148 files).

**What fu 357 did (2026-10-15)** (bounded, in-chat design; branch `fu-357`). The approved mechanism — the note as a print-only
header group repeated per page — was measured not to work: Chromium repeats neither a CSS `table-header-group` nor a real
`<thead>` on later printed pages. The user, printing from Brave, took the `@page` margin box instead: a metric sheet carries
`.sheet-metric`, which prints on the named page `metric-sheet`, whose `@top-right` reads `Dimensions in mm` on every page (cut list
16/16, Plans 3/3 in the live check; imperial unchanged). Browsers without margin boxes (Firefox, Safari) print as before.
`docs/browser-verification-metric-display.md`, "fu 357". Merged as `7f851f9` (4189 tests, build clean on the merged tree) and
**deployed the same day**: bundle `index-BZDp6iOz.js`, CSS `index-G3ndwYrP.css` (the CSS changed); the old bundle and CSS 404
in-network, CSP at the edge, a real-browser load with 0 errors, production storage cleared after. No schema change; rollback to
`a927d1e` (`index-BIWe_ffw.js`) is free. A real print from Brave is still owed for the user's eye.

**What fu 360 and fu 355 did (2026-10-15)** (bounded, one in-chat design for both; branches `fu-360` and `fu-355`, merged as
`0f2be31` and `3b7455c`; deployed the same day, `index-BIWe_ffw.js`). **fu 360**: the user chose giving built-in pine the nominal set. Pine keeps its own 1× list (6′ and 8′,
its own ids, so no 1× pick changes) and adds `NOMINAL_DEFAULT_STOCK`'s 2× (8/10/12′) and 4×4 (8′) — 36 sizes; a 2×4 in pine
(1-1/2 × 3-1/2, or 38 × 89 mm in a metric project) buys `2×4 × 8′`. It reaches only a browser whose pine settings were never
saved (or Reset). As for a custom nominal solid, a 3/4" part longer than 8′ or wider than a 1×12 now buys 2× stock with a plane
note. **fu 355**: a `Violation` may carry `shown`, the person's copy, set only in a metric project when it differs; `checkDesign`
and `jointFaults` take display units (default the checked document's; Refine passes the original project's, since it checks the
model's imperial conversion); `collapseViolations` suffixes both; the dialogs render `shownText`. Lengths to 0.1 mm (a 2.6 mm
part must not read "3 mm; the minimum is 3 mm"); taper advice floored to whole mm. The user ruled `too-large` stays in inches —
a fault reads in the unit its limit was typed in. The converter's rejections stay inches. Model feedback and imperial violations
unchanged (pinned). Unit-tested only: a live dialog check needs a paid run.

**What fu 354 did (2026-10-15)** (bounded, in-chat design; branch `fu354`, merged as `bf0bdc2` and deployed the same day,
`index-yiFC6fXl.js`). In a metric project, round-mm parts missed nominal lumber (89 mm = 3.504" > a 2×4's 3.5"), so they were
unnamed and Buying refused them. The user chose matching at display precision: `nominalName(t, w, units)` matches when both
sides read the same whole mm, and every stock-fit decision (sheet nesting's stock bounds, Buying's thickness filter, `fitsIn`,
the packer, the reason) uses `fitsStock` — reads no more than the stock at whole mm — through the one `mmTicks` rounding the
fields use; shelves stay exact (inv 23); imperial exact as before. The review caught the first cut's literal half-mm slack
disagreeing with the naming for decimal mm (89.45 mm named 2×4 but refused; 19.5 mm bought from 3/4"). Live: a 286 mm shelf is
bought as `1×12 × 6′ (19 × 286 × 1829 mm)`. Found on the way: built-in pine has no 2× default stock (fu 360).

**What metric display chunk 2 did (2026-10-15)** (plan `docs/superpowers/plans/2026-10-15-sloyd-metric-display-chunk2.md`,
branch `metric-2` from `133d22a`; chunk 1 merged as `80d41fb`). **Merged as `b993ac7` and deployed with chunk 1 the same day** (`index-BhtsAcfC.js`). No schema change. At the deploy gate the user ruled sheet sizes in cut-list prose read in trade form (`96" × 48" (2438 × 1219 mm)`; placed-part labels stay bare) and shipping with fu 354 and 355 open. Subagent-driven, four tasks plus a final
review: (1) drawings in bare mm — `dimensions.ts`, `diagram.ts`' own labels, `nesting.ts`' `formatDims` and `packOnto` take
`Units` and format through `formatLengthBare` (one string measured and drawn, inv 19), `PlanTrio` memoises on `units`;
(2) one `Dimensions in mm` note in the cut-list and Plans-sheet headers, metric only, shown whenever the sheet is open
(bare-number prose appears with no drawing) and printed black; (3) Buying — parts in the project's units (`formatSize`),
trade sizes imperial with mm in brackets (`tradeLength`/`tradeSize`, then one `mmBracket` home after the final review),
nominal names, `8′`, board feet and money unchanged; (4) the metric grid ladder 10 mm / 100 mm / 1 m with 10× sections.
The final review caught `plane 3/4" (19 mm) stock to 19 mm` — a 19 mm part bought from 3/4" stock (0.05 mm thinner);
ruled: in metric the note is omitted when stock and part read the same whole mm. Deploy-gate questions put to the user:
sheet sizes in cut-list prose (bare vs trade form), fu 354 (round-mm parts miss nominal sections — now printed beside
bracketed stock), fu 355. Live pass appended to `docs/browser-verification-metric-display.md`. Follow-ups 357–359.

**What metric display chunk 1 did (2026-10-15, feature gaps §3)** (spec `docs/superpowers/specs/2026-10-15-sloyd-metric-display-design.md`,
plan `docs/superpowers/plans/2026-10-15-sloyd-metric-display-chunk1.md`, branch `metric-1` from `06409b6`). No schema change
(R6: an older build reads a metric project as imperial; rollback free). **Merged, not deployed: chunk 1 deploys with chunk
2** (the user's ruling at plan review — a metric cut-list sheet would otherwise mix mm rows and imperial diagram labels).
User rulings: per-project (`units.display`); whole mm; Buying keeps trade units; a bare typed number is mm in a metric
project; free drags snap to 1 mm; hole diameters and pitches to 0.1 mm; drawings bare numbers plus a sheet note (chunk 2);
approach A (the document's `Units` passed explicitly, inv 52). Plan-review rulings: Materials dialog sizes and Generate's
limits stay imperial; `snapStep` in `geometry.ts` (no `→ units` edge). Subagent-driven, six tasks plus a final review:
(1) `units/length.ts` — `Units`, metric format/parse, `formatMm`, `formatLengthBare`, `formatSize`, `floorToTick`; the
review caught metric `- 19` parsing as INCHES (the bare-number test ran before the sign strip), and the plan's rounding
mutation could not fail (18.5 mm is exact in float; 0.5 and 6.5 mm sit below the half and test the nudge); (2) the
document's `units.display`, `setUnitsDisplay`; (3) cut list, bench lines, the taper refusal (`floorToTick`), Refine's change
list (`formatSize`, the unit once); (4) every field, the tape, guides, dialogs; (5) the Units switch and 1 mm drag snap;
(6) the temporary number/no-units forms removed so the compiler proved every caller converted, plus an ad-hoc length-text
grep (nothing person-facing left but `designCheck`'s messages, fu 355). The final review caught a metric max refused by
float subtraction (`posDim − offset` is not exact under n/25.4 storage — a 1e-9 bound tolerance, inv 22) and drags storing
k·(1/25.4) where typing stores k/25.4 (`snapToGrid`). Live pass: `docs/browser-verification-metric-display.md`. Follow-ups
353–356.

**What the section cut did (2026-10-15, feature gaps §2)** (spec `docs/superpowers/specs/2026-10-14-sloyd-section-cut-design.md`,
plan `docs/superpowers/plans/2026-10-14-sloyd-section-cut.md`, branch `section-cut` from `e56170f`). **Merged to master as `71e8d19` and deployed the same day** (`index-DwixxasK.js`). No schema change; view
state only, so a rollback costs nothing. User rulings: viewport only (no Plans-sheet sections, fu 256 stays its own item);
axis planes placed by slider + exact field + Flip; solid caps built from the exact model, not a stencil trick; editing left
free (picking and snapping filtered to the kept side); approach A (GPU clipping for meshes and edges, exact caps on the
CPU). At plan review the user approved one spec amendment: a body face lying ON the plane and facing the removed side is
capped, because a holed body's mesh subtracts seam faces (inv 50) — a plane typed at a dado's shoulder would otherwise show
a hole into the part; any face exactly on the plane therefore reads as cut. Subagent-driven, seven tasks plus a final
review: (1) `section.ts`' side test (`keptBySection`, the ONE), plane and span; (2) `localCapPieces`/`sectionCaps` — each
convex body clipped by `clipConvex` in board-local coordinates (the plane is always one of the part's own axis planes), the
on-plane face cap, every piece normalised to one winding (pocketCells MERGES cells, so clip caps and face caps mix), bores
subtracted by `minusPrism`; checked against an independent inside-test over every posture, quarter turn and mirror, tapers,
miters and bevels; (3) `unionOutline` — the boundary of the pieces' union, opposite collinear stretches cancelled;
(4) store `section`/`setSection` (reset only with `explode`); (5) the Section toggle and group (stacked under the View group
in one right-hand column — the first placement, bottom-right, collided with the tape readout); (6) BoardMesh: one shared
`THREE.Plane` with `clipShadows`, the cap inside BoardMesh (shares its click handlers and fade/selection), a raycast wrapper
dropping removed-side hits, Move/Tape candidates filtered (guide points exempt: guides are drawn unclipped — a ruling); the
task review caught every cap BACK-facing (board frames are improper, so world pieces wind clockwise as seen by the
viewer; DoubleSide then flipped the explicit normal away) — fixed by rewinding each piece by its Newell normal; (7) the
perf guard — the first measure was 36–38 ms across 42 bores; bucketed line grouping + a sweep, an affine world map and a
per-hole box prefilter brought it to 13–14 ms (fu 348). Plan mutation claims were wrong twice (a kept-side mutation the
pose sweep could not see — a plane through cell interiors caps the same from either side; a guard the store's own refusal
already covered). The final review found a cap material not remounted on fade (three bakes OPAQUE), the right-hand
column swallowing canvas clicks, and caps rebuilt every drag frame — fixed (a per-part cache of the local cap: a move that
keeps the plane's place costs 0.35–0.55 ms instead of 12–14). Live pass: `docs/browser-verification-section-cut.md`.
Follow-ups 347–352.

**What holes chunk 2 did (2026-10-14, fu 327)** (spec `docs/superpowers/specs/2026-10-14-sloyd-holes-design.md` §3.4, §4.3,
§7, plan `docs/superpowers/plans/2026-10-14-sloyd-holes-chunk2.md`, branch `holes-2` from `fc4875e` — master `0a1060c` plus
the §4.3 amendment). **Merged to master as `d74e5c5` and deployed the same day** (`index-DFCdm3n1.js`); no schema change, so a rollback to
chunk 1 (`2ded5cc`, `index-CTpNZw9F.js`) is free. Drawings and the last preset; a part with no holes draws byte-for-byte as
before (the final review compared hole-free `drawView`/`buildDiagrams` against master on 112 cases: identical, the SVG
differing only by the 20 `M` commands chaining drops). Subagent-driven, five tasks, each reviewed:
(1) the Plans sheet — `holeDrawing.ts`' `holeDrawingSegments`: every rim (entry, and a through hole's exit or a blind
hole's bottom) as a `DRAWING_HOLE_SEGMENTS` = 96-gon (the viewport keeps 48), then the wall's two silhouette generators
(none looking down the axis), all built from `toWorld` of board-local points (inv 44); `drawView` runs them through the
same hidden-line pass as the board edges, against the hole-free occluders (inv 47: you cannot see through a hole; a
through-bore's far rim seen down its axis is hidden, pinned). Ruling R1 replaced the plan's self-comparing "no holes draws
the same" test (it compared the code with itself) with `holeDrawingSegments` returning `[]`, the existing drawing tests'
unchanged expectations guarding byte-identity. **The review caught hidden rims rendering SOLID**: 96 separate `M…L`
subpaths each restart the 4-3 dash, and the chords are far shorter than a dash; edge-on rims also zigzagged twice along one
line in the elevations. R2: (a) a rim whose plane is edge-on to the view (|A·T| ≤ 1e-9·|A|) is ONE segment across its
diameter at its depth — its exact projection; (b) PlanFigure's `pathOf` chains a segment into the previous subpath when its
start meets the previous end (1e-9), so a hidden circle dashes continuously. Folded minors: the exploded test asserts hole
lines exist; the front filter checks both ends; an absolute turned case (upright, turn 90, FRONT) with a hand-derived
silhouette x. Timing: `drawView` with 42 holes, 20–28 ms per view.
(2) the part-diagram data — per view `holes` (circles down the axis: the entry face's view opened, the exit view only if it
already exists), `holeSides` ({axis, bottomAt}: the dashed depth box across the axis, only in views that exist for another
reason) and `holeNotes` (each row's bench line, `holeLine`, inv 19). **The review caught a row-order bug**: a through
hole's far-side circle depended on row order (the exit view was looked up before later rows opened their entry views). R3:
three passes — open every row's entry view first, then circles and sides, then notes in STORED row order. Folded minors:
`dir = +1` (entry from min → `bottomAt` `hmax`/`vmax`) and axis `'h'` (an end-grain hole seen in a width/thickness view)
cases, every side index checked, the two-row order test. Two re-review minors (a duplicate row id repeats a note; a
zero-count row opens a view) are unreachable: `takeId` makes ids unique and validation keeps count ≥ 1.
(3) `PartDiagram` draws them: ellipses (the schematic diagram's unequal scales), centre crosses, dashed sides
(`stroke-dasharray: 3 2`), and the notes under the figure beside the angle notes. Review clean.
(4) the **Hinge cup** preset (35 mm × 1/2" deep, 3" from the min end, 22.5 mm in, on the broad face's max side), withheld
where it would fault (thin stock: too-deep). Review clean.
(5) the live check, the final review and its fix wave, these records.
**The §4.3 amendment** (planning chunk 2, approved by the user 2026-10-14): a row's diagram label is its bench line as an
HTML note under the figure, as angle cuts' notes are — not the measured SVG label `21 × Ø1/4" × 3/8"` the spec first named.
Part diagrams have unequal scales (circles draw as ellipses) and `Ø` is non-ASCII (inv 19 would require a browser
measurement); circles, centre marks and dashed outlines carry no text. Inv 19 now says so.
**The live check** (dev server :5181, software GL, `docs/browser-verification-holes.md` "Chunk 2", the profile's fixture
project deleted and its active project restored after): a cabinet side standing on edge (a dado, a 12-pin 32 mm row on its
far face, a 3/8 through-bore) and a door lying flat with a hinge cup. The exploded view drew the cup and bore as ellipses
and omitted the far-face pins (no hidden lines there, as specified); the plan view drew the cup as a circle and the pins as
short dashed depth marks; the Front elevation (down the pins) drew the bore visible and the pins hidden, the hidden path
34 subpaths over 2421 segments (chained, R2); the Side elevation drew 72 single-segment edge-on rims plus silhouettes;
every plan path `fill: none`, hidden lines `4px, 3px`; the cut-list diagrams drew 13 ellipses with centre marks on the side
and one on the door, each row's bench line as a note; 0 console errors.
**The final review** (a fresh reviewer, no Critical; "With fixes") found the ellipse scale untested (rx and ry swapped
survived), the bottom line's position untested and the records unwritten. R4, one wave: rx = r·sx / ry = r·sy pinned on an
sx ≠ sy part; the bottom line's coordinates pinned (one `v`, one `h` case); hole notes keyed by row (`{row, text}`, the
old `key={line}` could collide on identical lines); a FRONT `drawView` through-hole test; `pathOf` chains only within ONE
part (`Seg2.part`: coincident points of different parts no longer join); the Hinge cup label written with ½".
**R5:** the Hinge cup runs along the LONGER of the face's two dimensions (the shelf-pin convention) — spec §7's "length
min end" assumed length is the longer, as on any door; pinned by a test with width > length, where the cup sits 3" from the
width end. **The user's ruling (2026-10-14): keep the cup on the longer side** (fu 343 closed; spec §7 amended).
**R6:** in FRONT the through-bore's edge-on rims lie in the top and bottom face planes set back from the front face; the
view ray grazes the stock, so they are correctly HIDDEN, drawn beneath the coincident visible edges — the fix brief's
"visible" was wrong and the implementer pinned the actual behaviour (no visible difference). Re-review: all seven items
addressed, nothing new.
**Not confirmed here:** a real print-to-PDF (fu 254: no `pdf()` on this host) — the look of the dashes on paper, the
chained dash phase around box corners and at corner joins (chaining continues the phase through a part's own corners), are
for the user's eye (fu 345). An attempt to re-render the sheet's SVG standalone at 4× lost its stylesheet and showed filled
dots; it was discarded as evidence. Deferred: the exploded view computes ~8k hidden hole segments it discards (~25 ms per
sheet; fu 344, with 263's slider lag); record-only minors as fu 346. Test count 3882 → 3932 (135 files). NEXT: none chosen.

**What holes chunk 1 did (2026-10-14, feature-gaps §1)** (spec `docs/superpowers/specs/2026-10-14-sloyd-holes-design.md`,
plan `docs/superpowers/plans/2026-10-14-sloyd-holes-chunk1.md`, branch `holes` from `fbe5ed9`). **Merged to master as `2ded5cc` and
deployed the same day** (`index-CTpNZw9F.js`); **schema 16** (a rollback below 16 refuses every project saved since: export
first). The user's rulings while brainstorming: holes only (a dowel joint is two holes placed by hand); rows
STORED with a count and a pitch (one entry is the jig); Claude features refuse holed projects this round; strict geometry
(a hole sits wholly on one flat face); station / pitch / inset from named ends. A `HoleRow` (face + from, diameter, depth
or `'through'`, along + alongFrom, station, count, pitch, acrossFrom + inset) is board-local, so resizes keep it on its end
and turns and postures cost nothing. Subagent-driven, twelve tasks plus one inserted, each reviewed:
(1) the primitive, schema 16, validation (malformed dropped, faulted kept), `LINK_FIELDS` `holes: 'shared'`;
(2) copies carry rows (`copyBoard`, Make Unique, Group/Ungroup, `resolveBoard`);
(3) `holeInstances` and the geometry helpers, and `holeFaults`, the ONE strict-rule decider (breaks-out, off-flat,
meets-hole, too-deep; exact closed forms, tangent passes);
(4) mirroring by flag flips (`mirrorHoleRow`) with `lowerHoles` its exact inverse;
(5) `partGeometry`'s frozen `holes`, the mouth as air to `stockProbe`, hole-centre snap points;
(6) the 3D view: holed faces triangulated with the rings as holes (shared rim vertices with the wall), the clip split as
the fallback, walls with radial normals, bottoms, rims; a part with no holes byte-for-byte unchanged;
(7) `holeText.ts`' bench line and cut-list grouping by `HOLE_FIELDS` as a multiset;
(8) joinery, Refine and Repair refuse a holed project (`holedRefusal`);
(9) store actions `addHoleRows`/`updateHoleRow`/`removeHoleRow`;
(10) the Holes section ("+ Add hole ▾": Hole, Shelf-pin row; Count as a whole-number field);
(11) the live check; (11b, inserted) rebuild performance; (12) these records.
Planning amendments, approved by the user with the spec: the clip split leaves T-junctions at every rim, so a face every
ring lies strictly inside is triangulated with the rings as holes from the wall's own ring vertices (the split kept as the
fallback); prism caps pushed out by `PRISM_EPS = 1e-7`; a blind hole draws its bottom rim; the mouth is air (every lattice
point lies on the box surface, so "strictly inside" withheld nothing) and centres reuse `'face-center'`; the pitch prints
at 1/64 at least with whole millimetres shown (`every 1-17/64" (32 mm)` — at 1/16 a jig set to `1 1/4"` drifts 1/5" over 21
holes); a faulted row's bench line ends `— check: hole 20 runs past … (and 1 more)` (the user's ruling); the menu reads
"+ Add hole ▾"; an edit is refused only when it ADDS a fault (else a row a resize faulted could never be edited back);
Every hidden, not disabled, at count 1.
Rulings while executing:
- R1: work on branch `holes` in the main checkout, no worktree.
- R2: `links.test.ts` defines its own row rather than importing `holes.test.ts` (importing a test module re-registers its suite).
- R3: axial contact with a rectangular cut's region is off-flat (zero skin at a dado floor breaks through); in-plane tangency stays allowed.
- R4: the strict triangulation also requires the reaching rings pairwise disjoint; overlapping (faulted) holes take the fallback split.
- R5: raising Count from 1 when the stored pitch would make holes meet seeds the pitch in the same edit (32 mm if it clears the diameter, else 2 × diameter).
- R6: a caller-refused DimensionField edit keeps focus and text (`onCommit` returning `false`) — superseded by R7.
- R7: `onCommit` may return a refusal MESSAGE, shown as the field's own error until its own next commit or a resync; no sibling clears it.
- R8: a blurred caller-refused field keeps its text and visible error, as its own min/max refusals do; a later blur may commit it once it fits.
- R9: the wall-grain seam deferred to the user's texture/shader session (fu 336).
- R10: a bounding-box reject before the face × hole test, though it changes the (equivalent) triangulation in ~180 of 245,700 pairs.
- R11: a holed body skips internal seam faces (inside the stock, invisible; the main earcut cost); unholed parts byte-for-byte.
- R12: helpers may take a precomputed `axisFrame` (a frame-bound mapper through inv 44's helpers, never `board[dim] - u`).
- R13: the permanent perf test bounds ≤40 ms per healthy case (median of 7), passing 3 runs in a row on a quiet machine — the median superseded by R19.
- R14: R11 generalised to covered-region subtraction (exact coincidence matched nothing in the dado fixture).
- R15: a CLEAN hole's wall and bottom are emitted unclipped; a faulted hole keeps the per-body clip.
- R16: the 16 ms target is judged in node (vitest adds ~1.5×); too-deep joins the clean predicate (else a blind hole past the back face would draw outside the part).
- R17: the final review's fix wave (below).
- R18: count-1 rows still compare `pitch` exactly (spec §4.2) — recorded for the user (fu 338).
- R19 (after the records): `holesPerf.test.ts` times the MINIMUM of 9 runs instead of the median (load can only inflate a run); bounds unchanged, the revert mutation still fails the faulted case (fu 340).
Reviews caught: zero skin at a cut floor passing while zero skin at the back face was too-deep (Task 3, R3); the strict
triangulation capping the mouths of overlapping holes (Task 6, R4); a single hole that could never become a row, and a
refused field edit blurring with the refused value showing (Task 10, R5–R8). **The live check** (dev server :5181, software
GL, `docs/browser-verification-holes.md`, two passes, the profile restored after each) confirmed the import, the Holes
section's lines equal to the cut list's, holes rendering open with lit walls, a through-bore showing the ground, no membrane
at the dado seam, a shrunk part keeping its faulted row with its note and `— check:` line, Count refusals owned by the field,
and the joinery/Refine refusals; it found (1) rebuilds of a holed part at 107 ms (two 21-pin rows), 131 ms (with a clear
dado) and ~580 ms (a row crossing a dado) against 0.5 ms unholed — **the user: fix before merge**, so Task 11b (R10–R16):
node medians 11.9 / 12.1 / 24.7 ms, guarded by `holesPerf.test.ts` (≤40 / ≤100 ms in vitest); (2) the wall-grain seam —
**the user deferred it** to a texture/shader session (R9, fu 336); (3) rims indistinguishable at screenshot scale; (4)
"Row Of 6" (CSS capitalisation). Software GL could not confirm shading and grain inside a bore, rims, drag smoothness
(in-browser timings were 1.5–9 s per edit with or without holes), faded holed parts, or cracks at overlapping holes (fu 337);
Tape centre-to-centre and a mirrored holed copy were unit-tested only. The final review (a fresh reviewer, no Critical)
found: the bench line counting too-deep per hole while the note counted it once; one mesh and six materials per hole (42
meshes on one drilled side); unchecking Through seeding half the face dimension (15" on an end-grain row); `mm` multiplying
(n × 0.03937… ≠ n / 25.4 for 5 and 22.5). R17 fixed all four in one wave (`distinctFaults`, `holesMesh`, a 1/2" seed cap,
`mm(n) = n / 25.4`) with its minors: snap centres pinned in upright and on-edge poses at turns 90 and 270, an explicit expect
for the shaped Refine case, `sharedPatch` copying rows, "Row of 6". Deferred minors as fu 340–342. Test count 3724 -> 3882
(134 files). Next: chunk 2 (fu 327).

**What custom materials chunk 2 did (2026-10-14, fu 266's second half)** (plan
`docs/superpowers/plans/2026-10-14-sloyd-custom-materials-chunk2.md`). Nominal lumber names: `src/units/nominal.ts` (the
seventeen US softwood sections, an EXACT matcher at 1e-9 in either order, whole-foot stock lengths as `8′`); pine sold in
nominal sizes; a new nominal custom material starts from a 29-size yard list (1× at 8′, 2× at 8′/10′/12′, 4×4 at 8′); cut-list
rows lead their names cell with the section only when EVERY board is exactly it; Buying reads `2×4 × 8′`; a Properties
"Nominal size" select (one edit; keeps a part's stored thickness/width order when the selection shares it); the dialog's
"Sold in nominal sizes" switch (a new row's prices follow it, a stored row's never). User-approved amendments: the name's
place (the names cell, not the 11em dims cell), the select's label, the layout key label staying actual, the order rule.
Subagent-driven, five code tasks; reviews caught the name printing cream-on-white (the print colour list) and, at the final
review, a missing space (`1×4Rail` in copied text), an amendment with a wrong reason, and an untested approved rule — all
fixed. Live check on the dev server, free. No schema change. 3724 tests across 128 files. Residue fu 326.

**What custom materials chunk 1 did (2026-10-14, fu 266's first half, feature-gaps §3)** (spec
`docs/superpowers/specs/2026-10-14-sloyd-custom-materials-design.md`, plan `…/plans/2026-10-14-sloyd-custom-materials-chunk1.md`).
The user chose all four purposes (more species, other sheet goods, construction lumber, nominal names everywhere),
storage in BOTH a browser library (`sloyd.materials.v1`) and each project file (`doc.materials`, schema 15), Refine keeping
custom materials (Generate staying on the built-ins), nominal names by a per-material switch, edits applying where you
make them, and an explicit catalog over a global registry. While planning, the kind moved INTO the id (`m-s-`/`m-v-`/`m-p-`;
an amendment the user approved), so every kind-only reader kept its `(id)` signature and shop validation stopped depending
on the open project. Lumber & prices became Materials & prices (a pure `materialsDraft.ts` plan; one Save = one undo entry +
library + prices); Properties' picker lists built-ins, the project's and the library's materials (one label each) and
New material…. Ran subagent-driven, ten tasks, each reviewed; the reviews caught real data hazards: the old prices dialog
dropping custom prices on Save (Task 3), untouched sheet sizes rounded to 1/64" and rewritten on every Save and a library
able to hold two "White ash" (Task 6), the dialog's rows going stale after a half-failed Save (Task 7), and Refine's
converter turning custom parts to pine before the carry (Task 9 — a plan defect; the converter now takes `materials`).
The final review added: prices' `extra` lost across write → read (pre-existing, made reachable by a v14 rollback), the
definition-part load path unpinned, unsaved new rows unremovable; all fixed. Live check on the dev server with the user's
two approved paid calls: the per-project Refine schema compiled (`req_011Cg1QMMMwRho2oZCqsS4XQ`), and "make the Ash board
cherry" kept the untouched Baltic-birch part's custom material and pruned Ash (`docs/browser-verification-custom-materials.md`).
3694 tests across 127 files. Residue fu 324, 325; nominal names are chunk 2.

**What AI angles chunk 2 did (2026-10-14, fu 277)** (plan `docs/superpowers/plans/2026-10-13-sloyd-ai-angles-chunk2.md`).
Generate and Refine read and write miters, bevels and chamfers. `angleWorld.ts` is the one crossing between the design's
world words and stored cuts (through the Properties writers), recognising stored cuts structurally; the design schema gains
`miters`/`bevels`/`chamfers`; one stored order (tapers, miters, bevels, chamfers); Refine refuses only a cut it cannot
describe or the converter would reject on the re-encoded part (`'angle-form'`), and keeps untouched angles exactly through
an exact-angle map (measured while planning: rewriting run × (depth ÷ run) is exact in 18,879 cases); the design fault
widened to `angle-joint` (renamed from `taper-joint`); the change list names each kind (change kind `taper` → `angle`); role
linking re-stores every kind under turns. The live Generate was first REFUSED by the API — the schema's compiled grammar
was too large once the part (written twice, loose and in assemblies) gained three arrays; the unit suite cannot see that
limit. With the user's approval, three tiny probes showed `$defs` fixes it (the inline expansion refused, the `$defs` form
and even that plus two more arrays compiled; fu 322); `DESIGN_SCHEMA` now defines the part and the direction once. Then
both paid runs passed: a Generate gave four chamfered legs linked through turns, a top chamfered on four edges and a flat
45° frame (≈ $0.08); a Refine changed only the top's chamfers, everything else back byte for byte (≈ $0.04)
(`docs/browser-verification-ai-angles.md`, "Chunk 2"). Plan defects ruled while executing: Refine's design needed the empty
arrays from Task 2, not Task 4; four mutants survived until tests were added (edge order, the runRefine wiring of the
exact-angle map, the map in linking — a Refine-kept 0.7 slope). The final review (a fresh reviewer) found: Refine refused a
hand-made miter or bevel after a resize (fixed: any stored run is the same plane); the change list hid one of two bevels on
a face (fixed: keyed by face and long point); a false "no wood" for two miters (fixed: the pair check removed — two miters
always leave wood at their shared long-point corner); and the prompt's mitered box on a thin bottom tripped chunk 1's joint
rule at the rabbet — the user ruled a miter on the rabbeted part passes. Minors as fu 323. Test count 3501 -> 3568. No
schema change (SCHEMA 14). Merged to master as `a4914f1`; deployed 2026-10-14 (`index-D6x3XODA.js`).

**What AI angles chunk 1 did (2026-10-13, fu 276/277's remainder, fu 307)** (spec
`docs/superpowers/specs/2026-10-13-sloyd-ai-angles-design.md`, plan `docs/superpowers/plans/2026-10-13-sloyd-ai-angles-chunk1.md`).
Add joinery and Repair stop refusing mitered, beveled and chamfered projects. The user's rulings: accept the angles with no
new joint kinds; a miter does not hold (a sloped face is never a contact); world words for every kind (chunk 2); two
chunks; and, ruled while writing the spec, the tenon-clearance exception (a chamfer or bevel running the length of a rail
through its tenoned end is allowed when it clears the tenon's section, so chamfered rails stay joinable). Every angle cut
gets a touched box (`touchedRegion`: the smallest box holding all it can remove); contact (`contactRegions`) applies the
taper rule unchanged, then splits what is left around each other cut's touched box (`splitRegion`, disjoint pieces, never
removed wood). `angleConflicts` refuses a cut whose touched box overlaps a joint's patch by more than TOUCH, except a cut
on the entering part that clears the tenon; `jointRefusal` is the one sentence-per-part message (a taper's sentence wins
on its part). `rebaseAngleCuts` keeps every angle cut on its wood when joinery grows or trims a part (fu 307 closed).
`isTapered` became `isAngled`. Three spec examples were corrected while planning against the code (an upright mitered
frame reports its top rail, `unsupported`, not its stiles, whose long points reach the floor; the refused rail chamfer is
5/8in, since a 1/2in width leg exactly meets the 1/2in shoulder; Repair never read the joinery refusal). Executing, three
plan fixtures were too weak (two mutants survived until strengthened; a flush-apron fixture used absolute coordinates on
a centred design). Live, on a fresh dev origin (port 5241): the joinery dialog showed the miter sentence for a rail
mitered at its leg and listed "Rail X → Leg: end into face" for the 1/8in-chamfered rail
(`docs/browser-verification-ai-angles.md`). The final review (a fresh reviewer) found: the unjoin gate did not undo the
rebase, so a joined Refine or Repair refused a re-anchored cut and blamed the user (fixed, `resizeAt`); and a hairline cut
under TOUCH on a growing joined end passed the joint rule, then bit the tenon as the part grew through its fixed line —
the spec contradicted itself (§3 allowed it, §4 assumed it refused), so it went to the user, who ruled: refuse it,
however small. Minors recorded as fu 321. Test count 3474 -> 3501. Merged to master as `be4c87c`; deployed 2026-10-13 (`index-DQwrQ8u9.js`). No schema change (SCHEMA 14); rollback is free.

**What standard views + image export did (2026-10-13, feature-gaps §2, fu 260)** (spec
`docs/superpowers/specs/2026-10-13-sloyd-standard-views-image-design.md`, plan
`docs/superpowers/plans/2026-10-13-sloyd-standard-views-image.md`, executed inline with one whole-branch review): the View
group gains Front · Side · Top · Iso, read from the Plans sheet's own `FRONT`/`SIDE`/`TOP`/`ISO` so the viewport and the
sheet name the same faces, and a Save image button that downloads a clean PNG of the view through a new
`StorageAdapter.exportImage`. The framing arithmetic moved into a pure, tested `viewport/framing.ts`; F, Home, the
projection swap and the views now frame exploded parts where they are drawn (fu 260). Two spec amendments came from
reading the source while planning: the camera's `up` stays +Y (three-stdlib's OrbitControls orbits about `object.up`;
Top tilts 1e-4 rad toward +Z instead), and the tools are hidden by a `hidden` prop for the clean frame, never unmounted
(their unmount cleanup ends gestures). The capture renders one clean frame and reads it with `toBlob` in the same task,
so `preserveDrawingBuffer` stays off. A plan-supplied axis test compared against the module's own table and could not
catch a swapped table; it was rewritten to read the sheet constants. The live pass (`docs/browser-verification-standard-views-image.md`)
found the dev origin was not fresh (the user's 16 projects and key); only the check's projects were deleted.

**What fu 302/303 did (2026-10-13)**, at the user's word, bounded and done directly with an independent review: a pair with a
tapered part is measured for overlap on the two parts' real world bodies (their intersection through `clipConvex`, reported
by its extents, only when their boxes overlap), and the tip check weighs a tapered part by its real bodies (`partMass`,
tetrahedra from an interior point). Untapered results are byte-for-byte unchanged. The review measured the first version at
~28x slower on 240 tapered legs (no box prefilter, bodies rebuilt per pair) and found a part with no wood would poison the
centre with NaN; both fixed and pinned. A chunk-1 tip test relied on box weight and was widened (6in top) to keep its reason.

**What turned links did (2026-10-13, fu 301)** (spec `docs/superpowers/specs/2026-10-13-sloyd-turned-links-design.md`, plan
`docs/superpowers/plans/2026-10-13-sloyd-turned-links.md`, subagent-driven): a generated or refined table's four inside-tapered
square legs are ONE linked component. `linkByRole` aligns angle-cut ids to the class representative (identical tapered parts
had never linked: the converter minted fresh ids and `sameShared` compares them) and tries each part at the other quarter
turns that keep its world box and grain axis (`turnCandidates`, tapers re-stored through `taperWorld`), so the legs are stored
at 0/90/180/270 on one Shape. The prompt gives inside-tapered legs one role. Mid-task ruling: cut ORDER is not geometry —
`regroupShapes` groups order-insensitively and the unjoin gate matches cuts as a multiset — or joinery split the legs back
into two pairs and Refine would refuse a joined linked table. Final review: a non-square size edit on one turned leg grows
legs along different axes; the user accepted it (fu 318). Live (free): editing one leg's taper start moved all four.

**What fu 313 did (2026-10-13)**, at the user's word: the AI-tapers test and wording residue. `taperCutsFor` tested in every
pose with two adjacent faces (a four-face version let a min/max mutation survive), NaN and a second-entry fault; a
non-finite taper number rejected as `taper` with its own words; the plural `taper-form` message pinned; a test that could not
fail removed; the prompt's typical-start sentence reworded and all four corner rows pinned. By decision, the same face named
in two entries toward one end stays allowed (Properties allows it; refusing would make Refine refuse such hand-made parts).

**What fu 310 did (2026-10-13)**, at the user's word: `designDiff` compares tapers face by face (a sloped face toward one end)
at display precision, so only faces added, removed or changed get a line ("taper removed (-x)" when one of two goes), faces
sharing a kind and values share a line, and a regrouping or a sub-display difference is not a change. Done directly
(bounded), five tests, two mutations.

**What fu 311 did (2026-10-13)**, at the user's word after AI tapers shipped ("show the fault only once"): when a joined Refine
comes back unjoined, the dialog no longer lists the model-facing `taper-joint` violation under the "Joints were not
re-applied." note; it still counts as an issue and `violations` is unchanged. Done directly (bounded), one mutated test.

**What AI-tapers chunk 2 did (2026-10-13)** (plan `docs/superpowers/plans/2026-10-13-sloyd-ai-tapers-chunk2.md`, subagent-driven,
a review per task and a whole-branch review; spec amended while planning, user-approved): Generate and Refine read and write
tapers. The design schema carries `tapers` in world directions (`taperWorld.ts`: the one world↔stored crossing, through inv
44's helpers; generated tapers stored through `taperCut`); a taper running into a meeting is a `taper-joint` design fault in
`evaluateDesign` (advice floored to 1/16 so following it passes); Refine describes standard-form tapers exactly, refuses
before any call one it cannot describe or the converter would reject (`taper-form`), counts the original's own taper
conflicts as preexisting, and KEEP_LINE keeps tapers; joined Refine proves angle cuts in its gate, refuses an original whose
taper already runs into a joint, and returns an unfixed result unjoined with a note (the spec's "cannot refuse" was false);
the change list names taper changes; the prompt teaches inside-face tapers corner by corner. The final review caught Refine
sending the model hand-made tapers its own converter rejects (knife edge, opposite faces, a part wider than long, start past
a shortened length) — fixed before merge. Live: one paid Generate ("Shaker side table with tapered legs", $0.05) gave four
inside-tapered legs below 5" aprons with no repair round; one paid Add joinery ($0.03, estimate $0.02–$0.14) gave 8
mortise-and-tenons with the tapers byte-identical. The user approved the joined table by eye. Residue: fu 310, 311, 313.

**What AI-tapers chunk 1 did (2026-10-13)** (spec `docs/superpowers/specs/2026-10-13-sloyd-ai-tapers-design.md`, plan
`docs/superpowers/plans/2026-10-13-sloyd-ai-tapers-chunk1.md`, subagent-driven, a review per task and a whole-branch review):
Add joinery and Repair joints accept tapered parts (every other angle kind is still refused; Refine refuses all until chunk 2).
A taper whose sloped wood reaches a joint's patch refuses the whole run before any call (`taperConflicts`, one decider
`joineryRefusal` shared by `runJoinery` and the dialog), naming the part, the other part and a start floored to the display
grid so following the advice passes (the final review caught it rounding up). The checks read `contactSolids` for a tapered
part — only its still-flat wood holds, grounds or forms the tip footprint; untapered pairs are byte-for-byte unchanged.
Residue: fu 301–308. Rulings surfaced to the user: joinery's angled message reworded (spec §4.3 amended), a 1e-9 boundary
tolerance, fu 304 closed by decision, fu 307/308 recorded rather than fixed.

**What fu 299/300 did (2026-10-12)**, the user's wording ruling after angle cuts shipped: one face vocabulary (`faceName`
— a length face is "the length max end" in every angle line, as miters and tapers already said), short chamfer Edge labels
(`Width max side · thickness max side`, no longer clipped), and one refusal pattern (`Removes more than the <dimension> —
reduce the <control> first.`). Done directly (bounded), three mutated tests, checked on the dev server.

**What angle cuts chunk 3 did (2026-10-12)** (plan `docs/superpowers/plans/2026-10-12-sloyd-angle-cuts-chunk3.md`,
subagent-driven): the Bevel and Chamfer presets, completing angle cuts. A bevel (Face, Long point, Angle) runs along the
length and slopes across the other cross dimension, its slope stored as a ratio like a miter's; a chamfer (Edge — any of
twelve, canonical face-before-along — and Size) stores its legs exactly. Final bench wording, approved with the plan:
`Bevel 15.0° off the width face (max side), across the thickness, long point on the thickness min side`, `Chamfer 1/8" on
the edge between the width face (max side) and the thickness face (max side), along the length`. Reviews tightened the
bevel reader (an offset hand-edited line becomes read-only instead of being rewritten), made chamfer legs exact for
decimals, kept a chamfer on a resized part editable, rewrote two plan tests that could not fail, and added the missing
refusal tests (each half of the edge-change guard, the Bevel menu gate). Residue: fu 298–300. No schema change.

**What angle cuts chunk 2 did (2026-10-12)** (plan `docs/superpowers/plans/2026-10-12-sloyd-angle-cuts-chunk2.md`,
subagent-driven): the Miter preset. Properties' Angles section gets a "+ Add ▾" menu (Taper, Miter, Miter both ends — the
pair is one undo entry and a picture-frame trapezoid) and a Miter row (End, Across, Long point, Angle). Fields carry the
stored slope RATIO, not degrees, so 45° stays depth = run exactly through any edit of side or end; DimensionField gained
parse/format props and AngleField wraps it (one set of edit rules). Reviews and the live check found the angle field
stating a rounded-up maximum it then refused (fu 293, now floored), presets allowed on parts wider than long (now
withheld), and — the user's call — a miter line that did not say which side the long point is on (fu 294: it now ends
"long point on the width min side"). Residue: fu 295–297. No schema change.

**What angle cuts chunk 1 did (2026-10-12)** (spec `docs/superpowers/specs/2026-10-12-sloyd-angle-cuts-design.md`,
plan `docs/superpowers/plans/2026-10-12-sloyd-angle-cuts-chunk1.md`, run subagent-driven with a review per task):
**schema 14** adds `Board.angleCuts` — single-angle plane cuts, each a half-space (two points on a line in the
`face` × `along` plane, straight through the third dimension) with a stored `kind` (taper / miter / bevel / chamfer) that
names it but never decides geometry. `boardSolids` became `pocketCells`; the new `boardBodies` clips each pocket cell into
a convex body, and everything that draws, edges, occludes or probes stock reads bodies through one cache
(`partGeometry`): the 3D view (grain on sloped faces from the nearest axis's plan), `bodyEdges` (an edge where faces meet
and are not coplanar; agrees with the old grid rule on a 200-board sweep), snap points (removed corners withheld, sloped
corners offered), the Plans sheet's hidden lines. The cut list prints bench lines (`Taper 5/8" off the width face (min
side), from 24" from the length min end to that end`) and a short point (the least, over the end-face corners, of the
length less both ends' depths — the user approved this correction to the spec's formula after the final review found
parallel ends printed 13" for 16-1/2"); part diagrams hatch the wedge in every through-face view. Mirrored instances
reflect angle cuts by a flag flip; write-back keeps a taper on its world face through a flat↔upright change (a bug the
Task 4 review reproduced, in both the plan's code and the first fix). Add joinery and Refine refuse angled documents;
Repair is not offered. Properties gets an Angles section with **+ Add taper** only (Miter is chunk 2; Bevel and Chamfer
chunk 3). Reviews caught a dozen real defects the plan's own code carried (duplicate snap markers off the origin, a
taper deepening toward the far end losing its start, a print-invisible wedge outline, a face switch writing a removal
past the face, a per-drag-frame 28 ms snap recompute, a hooks-order crash class). Residue: fu 275–292; sloped-face
shading and grain await the user on real hardware (fu 282).

**What the 254 / 264 / 273 fixes did (2026-10-12)**, each asked for by the user after its round shipped, each deployed:
**fu 254** — the plans trio's scale also fits `TRIO_MAX_HEIGHT` (1250 units, Letter's printable ratio), and every plans
figure is drawn at its share of the page width rather than stretched to 100% (which would have undone the cap and also
affected the exploded figure); a 36x12x72 bookcase now prints 82% wide, aspect 1.523. **fu 264** — a container with ONE
child is not a level: explode weights stay full until the first branching container, and the sheet skips a definition
whose every placement is a sole child (its drawing repeated the one above it). **fu 273** — the priced-size rule is
unchanged, but the Buying section now names a smaller unpriced size that would hold a board (once per pair, with a
count). Session close: the user chose **tapers and miters** (`docs/feature-gaps.md` §1) as the next round, to start in
a fresh session.

**What the lumber yield & cost round did (2026-10-12)**: the cut list ends with a **Buying** section — per material
what to buy and what it costs — and a project total; no schema change (spec
`docs/superpowers/specs/2026-10-12-sloyd-lumber-yield-cost-design.md`; `docs/feature-gaps.md` §3). The user's rulings:
both buying modes (hardwood by the board foot with a waste factor, dimensional lumber by the piece), prices in THIS
BROWSER rather than the project (`sloyd.shop.v1`, through `StorageAdapter`; per-project overrides are a later round),
several stock sizes per material with the packer choosing the mix. By the piece reuses the sheet packer's shelf core
(`packOnto`): grain locked along the board, the largest size opened first, then each board swapped down to the
cheapest size that still holds its parts (proved by re-packing) — a heuristic, said so. Three amendments while
planning: a part comes from the thinnest stock that can actually HOLD it (a 10"-wide ¾" shelf from 1"×11¼", planed,
rather than "unplaceable"); board layouts reuse `SheetLayout` with a `noun`; defaults are `defaultShop()`. The plan's
code was prototyped and run before the plan was written (the whole tree applied cleanly: 3038 tests), and the round ran
inline. Browser pass on a fresh dev port (`docs/browser-verification-lumber-yield-cost.md`): every check passed;
cleanup removed only the check's own keys. Residue: fu 265–274 (273, 274 from the final review; it also fixed a false "$0.00" total, the dialog losing a material's settings on a mode round trip, end grain priced as long grain, and unknown materials erased on save).

**What the plans-sheet round did (2026-10-11)**: a printable **Plans** sheet and a live exploded view, no schema change
(spec `docs/superpowers/specs/2026-10-11-sloyd-plans-sheet-design.md`; `docs/feature-gaps.md` §2). The sheet holds an
exploded isometric, then dimensioned third-angle elevations (front, right side, plan, one scale) of the whole piece and
of each assembly (a placed-twice definition once, "× 2", with a mirrored copy noted). The viewport gets an Explode
slider that makes the model **read-only while exploded** (invariant 47). Drawings are exact vector geometry: edges from
`boardEdges` (inv 16), occluders from `worldSolids` (inv 38), no rendering, so 26a does not apply to them. New:
`document/{drawing,explode,dimensions,plans}.ts`, `panels/{PlansSheet,PlanFigure,planDims,planLayout}.tsx|ts`, and
`toWorld` exported from `snapPoints.ts` as the one local-to-world mapping.
**Three spec amendments found while planning.** (1) **Telescoping weights**: the first explode used weight k on every
level, and the per-level terms telescope to `k·(centre(p) − centre(root))`, plain radial explode, not the hierarchical
option the user chose. The top level keeps weight k and every deeper level takes `EXPLODE_INNER` (0.5, must stay below
1), so an assembly moves out as a unit and then opens a little. (2) **Closed-box seams**: occlusion by the strict
interior of each box called a mortise wall visible, because `boardSolids` splits a cut board into abutting boxes and the
ray along the seam is in neither interior. A ray along a seam is inside; a point is hidden by a box when the ray travels
a positive length inside the CLOSED box grown by half of `DRAW_EPS`. (3) **The layer split**: `dimensions.ts` (document
layer, values and strings as exact differences) versus `planDims.ts` (panels, fitting with `labelWidth`, inv 19).
**Store.** `explode` (0..1) is view state; `setExplode` is its one writer and leaving 0 goes only through
`setTool('select')`. The review found that a gate in `edit()` alone is not enough: `editRekeyed`, Group, Ungroup,
`removeGuide`, `clearGuides`, `deleteBoards` and `addBoard` mutate state (re-key, drop hidden ids and held points, set
`pendingLengthFocus`) BEFORE calling `edit()`. Each now has a `readOnly()` entry guard; `edit()`, `undo` and `redo`
remain the backstop, `setTool` refuses all but Select, `renameItem` returns the stored name. The UI lock is a
`<fieldset class="edit-lock" disabled>` with `display: contents`, so the sidebar's flex layout is unchanged (the first
version made the guides footer the flex item and lost its 34% cap).
**Browser pass (user watching; `docs/browser-verification-plans-sheet.md`)** found four things. F1: every chain on
casework was omitted as "too dense" (the one-third-dropped arm of spec §5.3 always fires with 1/4"-3/4" panels); **the
user's decision**: drop only the narrow segments, with a note ("N small spacings not labelled"), and omit a chain only
past `CHAIN_MAX` (12) labelled segments. F2: the plans SVG printed in the screen's light ink; fixed with the cut list's
print rule. F3: Move and Tape did not look disabled while exploded; fixed. F4: at 100% the lower drawer sank below the
floor; **the user's decision**: lift the exploded set by `dy = max(0, assembledMinY − explodedMinY)`. Final constants:
`EXPLODE_SPREAD` 1, `EXPLODE_INNER` 0.5, `CHAIN_MAX` 12; the user approved the spread on software GL. Not confirmed:
real print-to-PDF (fu 254; Playwright has no `pdf()`) and the spread on real hardware (fu 255).
Residue: fu 252-258 (callouts, user-placed dimensions, print-to-PDF, spread constants, section views, joint-direction
explode, live dimensions). Test count 2933 -> 2998. No schema change (SCHEMA 13); rollback is free. On `plans-sheet`,
merged to master the same day; **not deployed**.

**What the ui-polish round did (2026-10-11)**: a restyle and regroup, every control kept, by the user's choices
(spec `docs/superpowers/specs/2026-10-11-sloyd-ui-polish-design.md`). Measured first on the dev server: at 1440×900
the header wrapped and overlapped (⚙ over the Origin checkbox, Guides over "Saved locally"), an assembly's six
actions wrapped into a 3×2 grid, the Mirrored checkbox split from its label, a part with a cut scrolled the panel.
Decisions: **palette A** — a warm grey toolbar and floating chrome (`--grey-*`; the plan once said slate, the user's
mockup was grey), walnut panels and dialogs (`--walnut-*`), a honey-oak accent (was brass), a pale maple viewport
(`GROUND` `#ebe3d4`, grid and hemisphere ground warmed, selection emissive oak; snap colours unchanged); rules read
surface ROLES (`--surface`, `--control`, `--rule`, `--ink`…) and the grey context re-points them, so one button rule
serves both materials; no `--graphite`/`--brass` survives. **Layout B** — the header holds project-level actions
(project, Add board, Cut list, **Claude ▾** holding Generate/Refine/Add joinery, undo/redo, ⚙, save state, Export);
tools, projection and Grid/Origin/Guides float over the viewport (`ViewportControls`; the three toggles became
`aria-pressed` buttons), the Move hint bottom-left, the tape readout still unconditionally mounted bottom-right
(inv 28). **The action table** — three visible actions per selection kind, the rest under **More ▾**, Delete a
right-aligned trash icon (`ActionBar`, spec §4.2); `CopyInRow`'s open state lifted so More can open it. Properties
fields side by side (Size, Position, Orientation & stock as grids; kind chip; "Runs" → "Grain runs"; cuts as cards
with a ✕ and a count). **Guides auto-open** — the one behaviour change: Guides became a footer (`GuidesFooter`),
closed by default, opening itself when the guide count goes up, never closing itself; the state is component-local
view state. Dialogs and the cut list sheet are walnut, one control rule styles every select/checkbox/radio (oak
`accent-color`), Generate's limits one row of three and its Generations radios inline. Files added:
`src/panels/Popover.tsx` (a disclosure menu with ProjectMenu's closing rules; it focuses the trigger before running
an item so App records the opener; ProjectMenu keeps its own copy), `ViewportControls.tsx`, `ActionBar.tsx`,
`GuidesFooter.tsx`, `src/palette.test.ts` (twelve ink/surface pairs at ≥ 4.5:1, and the retired tokens). Test churn
moved routes only (tests open Claude ▾ or More ▾ first); assertions stayed. What the reviews and passes caught: the
plan's claim that no test named "Stop short of" (eleven did), Generate's radios stacking under the new `.field` until
Task 8, Copy in a row's radios jammed against their text by the global control rule, a missing `props-title` on the
group panel. Live pass on the dev server (`docs/browser-verification-ui-polish.md`) at 1920×1080 and 1366×768: the
header fits on one line with nothing overlapping at both; focus returns to ⚙ and to the Claude trigger after a real
click; More ▾ and Claude ▾ close on Escape and outside click; at 1920 a part with a cut shows without scrolling; the
assembly action row fits the 380px panel floor; Generate's radios share the legend's line at 1366; the printed cut
list is pixel-identical before and after; contrast measured (lowest `--alert` on walnut-800 at 4.73:1); the snap
markers legible on maple, cyan edge midpoint the weakest at 1.86:1 (unchanged from the old ground). Could not
confirm: the colours on a real GPU (26a; fu 248), real print-to-PDF (70/79/84), browsers other than Chromium on
Linux (fu 250). Residue: fu 248–251. Test count 2881 -> 2925. No schema change; rollback is free.
Merged to master 2026-10-11 (`14609fe`, `--no-ff`; merged tree 2925 tests, build green) after the whole-branch review and one fix wave. Deployed the same day as `index-pwj6gaFP.js` / `index-snqYHkpL.css` (commit `2429c51`): hashes at the edge and in-network, CSP at the edge, a page load with 0 errors, the verifying browser's `localStorage` cleared and read back empty.
**After the deploy, the same day — three follow-ups closed:** fu 248, the user looked on real hardware: "The viewport
colors look fine." Fu 250, at the user's request: ProjectMenu got Popover's null-`relatedTarget` focusout guard, and its
caret, Duplicate and arm buttons focus themselves on click (unlike Popover's items, those two leave the popup open, so
Escape needs focus inside); seven tests in `ProjectMenu.test.tsx` plus Popover's missing stale-press test, every part
mutated red; real clicks in Chromium unchanged; Safari itself unavailable here (`af3928d`, live as
`index-c2pDi0bK.js`). Fu 249, at the user's request ("they do kind of stick out"): the snap markers recoloured to muted
milk-paint tones — moss `#3a6028`, verdigris `#378988`, mulberry `#753c60`, slate blue `#5469a6` (also the tape) —
found by a search under floors now written in `SnapMarker.tsx` (≥ 3:1 on the ground, ≥ 3.4:1 against the ring,
mutually distinct under simulated deuteranopia/protanopia, clear of the selection oak); the old cyan was 1.86:1 on the
ground and the old violet/blue pair indistinguishable to those viewers. The user judged them on the dev server; a
scripted per-wood hover sweep was stopped by the user as unnecessary (`d5dc553`, live as `index-DrjjRDmM.js`). Test
count 2925 -> 2933. Residue: fu 251 only, record-only.

**What the mirrored-instances round did (2026-10-11)**: fu 225's first item, a LIVE mirrored copy, by the user's
choices (live copy, assemblies only, Copy mirrored + a Mirrored checkbox, approach A: the mirror inside the one
composition). **Schema 13** (`Instance.mirrored`, stored only when true; no step; harm one version back: wrong
geometry). `placeBoard`/`placeInstance` reflect a child first (turn negated, cuts mirrored along the posture's turn-0
X dimension with `mirrorCutAlong`, moved verbatim to `mirrorCut.ts`, min corner reflected); every world part stays an
ordinary board, so the viewport, cut list, sheet, checks, snapping and joinery are unchanged. Write-back is the exact
inverse (`lower`/`lowerDelta`/`lowerCuts`, positions as deltas, an untouched cut maps back to the same stored object;
a Properties resize keeps stored cuts, keepWorld re-mirrors at the new size); world->local vectors go through
`toLocal(containerLinear(...))` (`containerTurn` removed). `setMirrored`/`mirroredCopy` share `placedBox`/
`replaceKeepingBox` with `turnInstance`; Ungroup lifts a shaped part through a mirror as plain; Refine refuses a mirrored
assembly. What the reviews caught: a Properties resize through the mirrored copy rewrote every copy's cuts (ruled
against spec §4); a copy-in-row test that could not see the mirror; a near-copy of turnInstance's box rule; and, in
the final review, Link flipping the source's cuts across a mirror (Shape built from world cuts) and a posture change
throwing on a Shape spanning both mirror sides. The user decided: Link refuses a part with no occurrence on the
source's side (narrowed from "any mirror crossing" so linking inside a mirrored pair works) and a flat<->upright change
is refused only when a Shape user has no occurrence on the edited side; two further rounds removed the last
"disagreeing edits" throws (Link now writes no shared field through an occurrence). Live check on the dev server
(`docs/browser-verification-mirrored-instances.md`): Copy mirrored abuts and badges; the cut list splits the one-handed
Side and merges the symmetric Top; an offset edited on the right half appears mirrored on the left. Residue: fu 247.
Test count 2811 -> 2881. Rollback: a build below 13 refuses every project saved after the deploy; export first. **Deployed 2026-10-11** as
`index-Ck21KxtH.js`, CSS `index-DzUjIHyD.css` (deployed commit `a11ec0b`, docs-only past the merge `e553f57`), confirmed
by page load, bundle hash and the CSP at the edge and in-network; the load's fresh project stored `version: 13`;
`localStorage` cleared and read back empty twice.

**What the 229/233 round did (2026-10-11)**: two follow-ups whose remedies were written down; the user asked for
"whichever follow-ups make sense" (221 fails safe and its remedy was judged not worth it; 234 is an unmeasurable
prompt change; 225, 232 and 241 are open by decision). **No schema change.** Fu 229: `ungroupItem` returns a `Lift`;
a hidden assembly dissolved in another copy passes its hidden-ness to its lifted children (deduped; several ungroups
compose in order). Fu 233: `evaluateDesign` drops the placed ceiling's report when the distinct cap fired and the
counts are equal (no repeated assembly). Final review (opus): ready to merge, 0 Critical/Important; the stale
`editRekeyed` comment fixed and inv 46 notes the lift. Test count 2808 -> 2811. **Deployed 2026-10-11** as `index-CUMg8UjZ.js` (CSS unchanged; deployed
commit `43b4928`), confirmed by page load, bundle hash and the CSP at the edge and in-network; `localStorage` cleared.

**What the 246/226/227 round did (2026-10-11)**: three follow-ups, a bounded change (design in chat). **No schema
change.** Fu 226: `removeItems` drops every placement of a definition the delete emptied (held something before),
cascading up and across shared copies; an already-empty assembly stays; `deleteBoards` closes the open level to the
deepest one left. Fu 227: a dead eye says why ("<name> is hidden with <nearest hidden assembly>", or "<name> is open
and can't be hidden"); `cleanName` turns `›` into `>` where a name is written (`renameItem`, Generate). The approved
design put it in `uniqueName` (so on load too); that renamed every assembly part on joinery's write-back, because
flat documents carry " › " and pass through `migrateDocument` (47 tests red), so it moved to the write sites and the
prohibition joined inv 8. Fu 246: stale vUp comments fixed; the overlap sweep re-run on all six views (12 views, 54
rotated labels): no overlaps, nothing outside the viewBox; its P3 check predated the leader columns and flagged every
column label, now exempt when wholly in the column band; three test gaps pinned. Final review (opus): ready to merge,
3 minors, all fixed. Test count 2793 -> 2808. **Deployed 2026-10-11** as `index-Dz_13Lc-.js` (CSS unchanged;
deployed commit `26e088f`, docs-only past the merge `39b465b`), confirmed by page load, bundle hash and the CSP at
the edge and in-network; that origin's `localStorage` cleared and read back empty twice.

**What the posture-handedness round did (2026-10-10)**: follow-up 215, by the user's decision to do both
steps as one round. **Schema 12.** The probe: flat and upright mapped (length, width, thickness) onto the
world as mirrors, on-edge as a proper rotation, so a posture change mirrored a one-handed part's cuts; the
sheet drew every face with the earlier dimension right and the later DOWN, so one side of each face was a
mirror image; and the cut list's row key omitted posture, grouping flat and on-edge parts that were mirror
images. Decisions: `axisFrame` reverses thickness for on-edge (all postures det -1, flat and upright
byte-identical); `onEdgeToV12` mirrors on-edge parts' stored cuts along thickness with `mirrorCutAlong`
(root parts, definition parts and Shapes; after validation and `linksToShapes`, before `repairTree`, guarded
by `version < 12`, not idempotent) so nothing moves on screen; sheet views thickness/min, width/max and
length/min draw vertical upward (`DiagramView.vUp`, cells and leaders via `drawnSpan`/`orientColumn`), so
every view is a true view, pinned for every posture x turn x face x side. Task 4 added the cut-list test (a
flat and an on-edge part with one stopped dado share a row AND are congruent by a proper rotation, derived by
hand; mutating `axisFrame`'s toggle fails it) and recorded the docs. What the reviews caught: without the
migration a joined on-edge design fails the joint gate (`gateUnjoin` refuses), and passes with it. The pins are
unjoin.test.ts's two on-edge describes (the symmetric-tenon rail, and the final-review ONE-SIDED pocket in an
on-edge rail, which a mirrored joint cannot pass) and throwGuards.test.ts's `plainForRefine` on fixture 5; the
unjoin gate tests are real pins, not decoration. Test count 2763 -> 2793 across the
round. The live browser check (an on-edge part with a stopped dado saved under v11 reloads unchanged, six
sheet views read true) is the controller's, run on the dev server after the final review. Rollback cost:
a build below 12 refuses every project saved since the deploy; export first. **Deployed 2026-10-11** as
`index-DUH2frTq.js` (CSS unchanged, `index-NXp0eTQP.css`; deployed commit `52df4c4`, docs-only past the merge
`1a52fec`), confirmed by page load, bundle hash and the CSP at the edge and in-network; the load's fresh project
stored `version: 12`; that origin's `localStorage` cleared and read back empty twice.

**What the opposite-end-cut round did (2026-10-10)**: follow-up 245, a bounded change (design in chat;
spec §2 of the joinery-end-cuts design amended). **No schema change.** A full-span cut stored into the
OPPOSITE end (a full-length back-edge rabbet as `face: 'length', from: 'max'`) also reaches the moving end, so
`rebaseCuts` now re-faces it too (`reachesMovingEnd`: stored from the moving end, or depth ≥ the whole of `d`);
it then runs out the grown length like its other two forms. A partial far-end cut is left as stored — the
"re-face every cut" mutation lands it in the same place, so its STORED form is what the test pins (no
cut-list churn). The trim case was already right and is kept as a non-regression test; a 180°-turned shelf
gives the unturned answer. Tests 2758 → 2763.

**What the joinery end cuts round did (2026-10-10)**: follow-ups 205 and 206, from
`docs/superpowers/specs/2026-10-10-sloyd-joinery-end-cuts-design.md`. **No schema change.** Follow-up 205:
`cutIntoEnd` asked `rebaseCuts`' throwing condition (`face === d && from === end`), which reads how a cut is
STORED, so a corner notch stored with its depth along the length skipped the far dado while the same notch
stored on the width face joined. The cause is two equally valid storage forms that `storedAsShape` keeps as
given. The new `refaceFromEnd(b, c, d)` (recipes.ts) re-stores a cut stored into the resized end from another
face its box reaches, guarded by the exact same box within 1e-9 per axis; it returns null for a cut reaching no
other face or extending outside the board (shallower span first, ties thickness, width, length; a full span
enters `from: 'min'`; the cut keeps its id). Both `rebaseCuts` and `cutIntoEnd` use it. A cut that runs along
`d` to the moving end (a bookcase bottom's rabbet) is not stored into the end and is never touched; an
end-grain mortise still refuses. Skips that became joins or clips: the shelf-notch and rail-notch tenon and
dado tests, the 180-turn describe's shelf and rail fixtures and the rigid-turn describe's shelf fixture, both "shelf grooved into its back edge" trim tests, the
back-panel end-notch trim tests, and "blockers judge solids > a cut making only PART of the room". New tests
cover both storage forms of the probe, the end-grain mortise (also at 90/180/270), a trim through a notch,
turned shelves at 90 and 180, end-grain cuts pinning both trim-path refusals, and an end-grain fixture in the
180-degree equivariance set. Follow-up 206 closed by the user's decision: the two-axis half-lap refusal is
pinned by a test with hand-built sites (`findSites` cannot reach it: a crossing needs E's thickness axis to be
the contact axis, and a part has one), mutation-tested by restricting the coplanar filter to the site's axis.
A whole-branch review then moved the re-facing AHEAD of the `storedAsShape` pass in `rebaseCuts`, so a
re-faced cut spanning all of `d` (a full-length back-edge rabbet stored into the end) is re-stored as running
and runs out on growth like its run form, instead of stopping 1/4in short; the end-grain mortise was added to
the rigid quarter-turn describe so the refusal is exercised under 90/270. One residue recorded as fu 245.
Tests 2732 → 2758.

**What the older-record-only round did (2026-10-10)**: follow-ups 211, 214, 217, 220, 222, 228, 230,
231, 235 and 239 — every item triaged FIX / TEST / CLOSE in
`docs/superpowers/plans/2026-10-10-sloyd-older-record-only.md` (approved by the user), then run as four
subagent batches (A store/panels, B1 tree fixes, B2 tree tests, C turn/joinery tests, D generate/refine),
each task-reviewed and merged, then a whole-branch review and one fix wave. **No schema change.**
The user ruled on 214: consecutive hide/show toggles share ONE undo entry (inv 43 updated), so visibility
toggling can no longer push real edits out of the 50-entry history. Behaviour fixes: no-op `edit()`s push
no undo entry; `copyInRow` refuses a sign other than ±1; `commitSnapMove` refuses a twin target
(`sharesStorageWith`, now the one twin predicate, shared with `moveCandidates`); `linkPlan` refuses fewer
than two distinct stored parts; `copyBoard` keeps a shaped part's own fields; `translateItems` drops
covered descendants; Select linked counts visible mates only; `distinctParts` counts only definitions a
placement reaches; Refine has one status region (the bad-limit message now sits below Detail). The final
review caught a cross-batch bug the per-batch reviews could not see: undoing a LATER edit re-exposed a
hide run's entry, so one undo then removed two hides — fixed (undo/redo end a run) and pinned, along with a
latent `editRekeyed` overwrite once no-op edits push nothing. Closures are item by item in
`docs/follow-ups.md`; some items proved already covered or untestable (equivalent mutations) and say so.
Tests 2594 → 2732.

**What the record-only round did (2026-10-10)**: follow-ups 243 and 244, a bounded change (design in
chat, no spec). **No schema change.** The user chose these two of the twelve record-only entries.
One latent fix: `repairDocument` and `plainForRefine` run inside the dialogs' memos, so a throw there
would have broken the dialog's render; both now catch, log the cause, and return their usual
refusal (the user asked for `plainForRefine` too). New tests: the guards (the write-back made to
throw through `vi.mock`), `runJoinery`'s `alsoPresent` excusing only problems that name parts (a
faked `checkDesign`: joinery can hardly cause a tip), `repairDocument` passing a refusal through,
and `unjoin`'s whole internal reason — which showed a hand cut crossing the back rabbet makes the
rabbet read as unexplained too (refused either way). The rest closed with reasons (follow-ups 243/244).
A live pass drove the refused text, a storage failure and the turned/nested fixtures. Tests 2589 → 2594.

**What the join-repair-text round did (2026-10-10)**: follow-up 242's remaining half, a bounded change
(design in chat, no spec). **No schema change.** A joined Refine's joinery call has repair rounds of
its own, but `progressPatch` kept the `stage: 'join'` marker only for the first joinery call, so its
rounds read exactly like the design's. `RefineRun` now carries `join` on EVERY patch (false included —
patches merge into the run, so an omitted field would carry over), and the dialog says "Choosing
joints — fixing N issues (round r/3)…" / "Choosing joints — retrying (round r/3)…". A new run test
pins that `runRefine` tags joinery's retry with the stage. Generate and Joinery dialogs unchanged
(one kind of call each). Tests 2585 → 2589.

**What the refined-name round did (2026-10-10)**: follow-up 237, a bounded change (design in chat,
no spec). **No schema change.** The user chose counting over stripping or numbering against the
library, and widened it to Duplicate. `derivedName` (`src/document/names.ts`) names every derived
project: Refine, joinery, repair and Duplicate. "Box — refined" → "Box — refined 2" → "… 3"; "Bench copy" →
"Bench copy 2". The count reads only the source's name, so refining one project twice still gives
two rows alike (project names are not unique, by `duplicateProject`'s stated reasoning); a different
suffix underneath stacks ("— joined — refined"); "— refined 1" and "— refined 02" are not ours. The
mutation pass found a real gap: without the stem check, "Shelf unit 2" refined became "Shelf unit 3"
— now pinned. No browser check: the dialogs show the name they are given. Tests 2573 → 2585.

**What the estimate-range round did (2026-10-09)**: follow-up 236, a bounded change (design in chat,
no spec). **No schema change.** The user chose a range over a typical figure or a labelled floor,
and approved two small paid runs to calibrate. They showed the old Refine estimate under-read for
reasons other than thinking — ~2 characters per token rather than 4, the cached prefix (system
prompt plus output schema) missing, output ~1 token per design character — while joinery's flat
2,000-token output over-read. `src/generate/estimate.ts` now prices one call low and every repair
round high; both dialogs show `≈ $low–$high`. Tests 2558 → 2573.

**What the repair-joints round did (2026-10-09)**: follow-up 240, repairing projects whose joints
the pre-`a899b51` joinery doubled, with a spec and plan
(`docs/superpowers/specs/2026-10-09-sloyd-repair-joints-design.md`). **No schema change.** The user
chose a repair action over a warning, prune-and-prove over rebuilding, and recreated fixtures (no real
affected projects exist). The fixtures were made by running the buggy commit (`4a340f7`) in a scratch
worktree, and they corrected the spec before any code: only receiving pockets were doubled (no
stray tenon shoulders), so the undamaged fixture became the null case; an exact compare misses a
metric twin's last-bit difference; the stored order already matched the re-join (reorder pinned
synthetically). Self-review added the evidence rule (designs not damaged this way get no message)
and the emptiness rule (a stray must be a pocket nothing occupies). Found during execution:
`applyJoints`' own `migrateDocument` re-mints `/` ids, so tests of "today's joinery" must go through
`writeBackFlat` as the app does, or they pass at the pre-check for the wrong reason; and only a
SHORTENED hand-resized part needs the emptiness rule (a lengthened one fails the re-join match). The
final review found an undamaged design that still got the note (a copy Made Unique, then its rail
deleted, leaves an empty mortise matching the other copy's); the user ruled that a stray's twin must
be the same stored part (`storedKeys`). Live
check (`docs/browser-verification-repair-joints.md`): fixture 2 imported, repaired from Refine (3
stray cuts, Front/Back split), the repaired project passes the gate. Tests 2486 → 2558.

**What the refine-joined round did (2026-10-09)**: follow-up 238, refining designs with joints, with a
spec and plan (`docs/superpowers/specs/2026-10-09-sloyd-refine-joined-design.md`). **No schema
change.** A throwaway spike first measured that joinery can be read back from the joined design
alone: 126/126 joined designs (all five joint kinds, mixed designs, the lowered drawer) re-joined
exactly. `unjoin` turns a joined design into plain boxes plus joint records; `gateUnjoin` proves it
by re-joining (refusing anything it can't reproduce, before any call); Refine refines the plain
design and re-joins with the records as `fixed` choices, so only genuinely new or no-longer-fitting
meetings reach one joinery call. The user's rulings: keep joints where possible, infer them (not
record them at joinery time), the model chooses only new meetings, all five kinds; after the final
review, the gate compares within 1e-9in (metric/typed designs were refused over float noise) and
kept joints that collide are re-opened. Found during execution: meetings the original left butt had
no record and were re-chosen on every refine (now fixed butts), the original joined design's
problems re-reported as new (now already present), joinery's own thin-post tenons failing the
strict check, and an older joinery bug — shared assembly copies storing every joint twice, with
phantom mortises (`a899b51`, fu 240). Live check with the user watching
(`docs/browser-verification-refine-joined.md`): a model-joined bookcase (10 stopped dados, 3
rabbets) refined "2in taller" kept all 13 joints in one call; "add a third shelf" kept 13 and asked
about 2. Tests 2207 → 2486.

**What the refine round did (2026-10-09)**: follow-up 179, refine by instruction, with a spec and plan
(`docs/superpowers/specs/2026-10-09-sloyd-refine-design.md`). **No schema change.** "Refine…" sends
the open prototype, in Generate's own format, plus an instruction through the same repair loop and
evaluation step (now one shared `evaluateDesign`); the result is a new unopened project with a list
of what changed. The user's rulings: fresh prototypes only (a design with a cut is refused before
any call; also turned or nested assemblies and > 60 distinct parts), a new project, the whole design
back plus a change list, one result per run, and only new problems drive repairs. Amended while
planning: the spec's "most common offset" realignment would have lifted a lowered case back into
the air, so Refine keeps the model's coordinates (`centre: false`, floor rule only). The final review
(probes) found the already-present filter swallowed every size limit (part-less problems all keyed
alike) — the user ruled limits are judged on the result; also exact values are kept for untouched
off-grid parts, detail is preselected with 3 parts of headroom, and definitions are normalised so a
Group'd assembly does not read as moved. Executed subagent-driven (five tasks, one final review on
the most capable model, one fix wave). Live check with the user watching
(`docs/browser-verification-refine.md`): a side table refined with "legs 2in longer, add a drawer"
came back clean, untouched parts exactly in place, the change list matching storage; a project with
a cut was refused before any call. The estimate read $0.02 against $0.07 actual (fu 236). Tests
2147 → 2207.

**What the generate-assemblies round did (2026-10-09)**: Generate can describe a multi-part unit
once and place it several times, and links same-role identical parts, with a spec and plan
(`docs/superpowers/specs/2026-10-09-sloyd-generate-assemblies-design.md`). **No schema change**
(v11 structures only), so rolling back costs nothing. The user's rulings: approach B (the model
authors assemblies — local frame, translation only, one level; Sloyd decides components), the cap
counts DISTINCT parts with a 4× placed ceiling, components need a shared `role` AND exact equality,
reuse `linksToShapes` (invariant 45 amended to name it the ONE label→shape builder), and collapse
repeated violations by authored part. Amended while planning and after the final review: roles
normalised; a non-finite placement rejected alone; magnitudes beyond 10,000in rejected (a huge
value overflowed the centring shift — crashed the run, or silently dropped a placement); "›" in
model names replaced with ">"; "fix the assembly" said only for overlaps inside every placement,
with an inside/between flag in the merge key (without it a drawer's own overlap merged with a
spacing overlap between drawers). Executed subagent-driven (five tasks, each reviewed; one final
review on the most capable model and one fix wave). Live check on the dev server with the user
watching (`docs/browser-verification-generate-assemblies.md`): "A three-drawer chest" came back
clean with one drawer definition placed three times and three linked pairs; an edit inside one
drawer changed all three; joinery kept the drawer definition shared. Tests 2080 → 2147.

**What the components round did (2026-10-06/07)**: round 2 of 2. Copies of an assembly share one
definition, and part links became shared shapes, with a spec and plan
(`docs/superpowers/specs/2026-10-06-sloyd-components-design.md`). **Schema 11.** Claude drove its
live check headless, because the SSH display the user watches from had gone; the user did not watch
(`docs/browser-verification-components.md`). Merged (`9012e1e`) and deployed 2026-10-07 at the
user's request as `index-3fpWh8yo.js`, confirmed by page load, bundle hash and the CSP at the edge
and in-network. Rolling back past it strands v11 documents; export first.

- **The user's rulings.**
  - **Duplicate shares; Make Unique splits.** One kind of assembly, not SketchUp's
    group/component split.
  - **Links fold into components.**
  - **Joinery shares where identical.**
  - **Storage is shared shapes** (approach A): a linked part stays a part, and its shared fields
    are stored once in a `Shape`.
- **Shape.**
  - `SloydDocument.shapes`.
  - A stored part is a `StoredBoard`: a plain `Board`, or a `ShapedBoard` holding only id, name,
    position and turn plus `shape`. Both types derive from `LINK_FIELDS`.
  - `resolveBoard` is the one place a shape is read into a part, and `worldParts` resolves before
    it places.
  - `applyWorldEdits` keys on the storage target (`<definition or ROOT>:<part>`). It writes shared
    fields of a shaped part into its shape, merges agreeing edits field by field, and throws on
    disagreeing ones.
  - The store sends one edit per storage target (`oneEditPerTarget`) and judges every held point
    after an edit (`judgeHeld`).
  - Duplicate and Copy in a row share the definition (`shareInstance`); Make Unique copies one
    level deep, keeping ids (`makeUniqueItem`); Select copies.
  - Link, Unlink, cut actions and copies of a linked part work on shapes. `Board.link`,
    `repairLinks` and `dissolveSingletons` are retired; `dissolveShapes` turns a one-user shape
    back into a plain part.
  - `linksToShapes` migrates v10 links on load; `repairTree` copies a definition placed twice only
    below v11.
  - `writeBackFlat` splits definitions and shapes by identical results.
  - Panels show `×N` on a shared copy, "Shared by N copies", Select copies and Make Unique.
- **Rulings during execution** (the spec's §8 amendments, each with its cost in the ledger):
  - a resolved part carries `shape`;
  - `FlatDocument`;
  - the migration runs after validation;
  - a malformed shape claims no id, and a `ROOT` definition id is dropped;
  - joinery splits shallowest-first;
  - exact comparison may split by a last bit;
  - Make Unique is offered by references;
  - hidden ids and tape points are re-keyed under every placement.
- **What the reviews caught.**
  - **Task 3:** the plan's ungroup test expected the wrong root instances.
  - **Task 4:**
    - the plan's shared-parent test could not fail, so a position-patch test that can was added;
    - Move, Delete and Turn still judged held points only on the edited copy (fixed);
    - a plan step listed five actions where the spec meant every edit.
  - **Task 7:** BFS split order broke on a drawer placed at the root and inside cabinets, so the
    order changed.
  - **Final review:** hidden ids and tape points in OTHER copies were not reconciled after Delete,
    Group or Ungroup inside a shared definition. That gave a false "Show all (1)" and made a hidden
    part reappear. It is fixed with an all-placements re-key, plus six small fixes. One mutation
    survives by ruling: `judgeHeld` after a re-key is a fail-safe.
- **Live check (headless).**
  - A v10 file with four linked legs and a drawer loaded as one shape, with nothing moved.
  - Duplicate shared; an edit and a cut inside one copy reached all three; two undos restored.
  - Make Unique split the third copy off.
  - The legs: a cut on one reached all; a posture change re-pivoted each about its own centre.
  - Unlink, Link and Select linked behaved as before.
  - The joinery dialog listed its sites.
  - A reload was byte-identical; a v9 file imported unchanged.
- **Evidence.** 2005 tests across 72 files before the round, 2080 across 75 after; build clean.
- **Residues:** follow-ups 229-231; 223 and 224 are closed.

**What the assemblies round did (2026-10-06)**: parts grouped into assemblies, which can be nested,
duplicated, moved, turned, opened and edited in place, with a spec and plan
(`docs/superpowers/specs/2026-10-06-sloyd-assemblies-design.md`). **Schema 10.** It is round 1 of
two in the user's order: assemblies first, so Duplicate makes an independent copy; components, with
shared definitions, second. Claude drove its live check on the dev server
(`docs/browser-verification-assemblies.md`); the user approved the merge without reporting
hands-on results. Merged (`699cc45`) and deployed 2026-10-06 as `index-hmc0odAl.js` (deployed commit
`f8f76e8`), confirmed by page load, bundle hash and the CSP at the edge and in-network. **Deployed at
the user's request.** Rolling back past it strands v10 documents; export first.

- **Why it exists.** The user found linking (v9) too narrow. A drawer's five parts could not be
  duplicated or moved as one. They asked for SketchUp's component system, researched first.
- **The user's rulings.**
  - **Model A:** a real definition/instance tree, rather than group tags on flat parts.
  - **Two rounds**, assemblies first.
  - **SketchUp's click model:** a click selects the outermost assembly, a double-click opens it,
    Escape closes it.
  - **Names unique per level.**
- **Shape.**
  - `SloydDocument` gained `instances` (the root's) and `definitions`. A `Definition` is
    `{ id, boards, instances }`. An `Instance` is `{ id, name, definition, position, rotation }`;
    `position` is its frame's ORIGIN, not a min corner.
  - Occurrence ids are paths (`i1/i2/b3`), and root parts keep plain ids.
  - `frames.ts` holds the one composition step: `placeBoard` and `placeInstance`, with `rotateVec`
    and `cornerShift`.
  - `tree.ts` holds `worldParts`, the one walk to placed parts, cached per document object, plus
    the path helpers, `isCovered`, `flatDocument` (path names for the cut list and joinery) and
    `treeRows`.
  - `treeEdit.ts` writes edits back: `applyWorldEdits`, `mapWorld`, `translateItems`,
    `writeBackFlat`.
  - `treeOps.ts` holds the structural operations: group, ungroup, copy, remove, turn and prune.
  - `treeRepair.ts` holds the load repair.
  - The store gained `openPath`, plus `openAssembly` / `closeAssembly`, `selectItem` /
    `clickPart` / `openPart`, `groupSelected` / `ungroupSelected` (Ctrl/Cmd+G, Ctrl/Cmd+Shift+G),
    `turnAssembly` and `renameItem`.
  - The viewport fades what is outside the open assembly and keeps it clickable, and a
    double-click opens an assembly.
  - The parts list became a tree, and Properties gained an assembly panel.
  - Invariant 46 is new; invariants 8 and 33 were restated per level.
- **Schema.** v9→v10 is document-level: absent `instances` and `definitions` default to `[]`. The
  bump's argument is silent data loss, stronger than v9's: a v9 build drops both, so every part
  inside an assembly vanishes and is autosaved away.
- **Plan-time amendments** (spec §10):
  - `worldParts` keeps each part's own name;
  - Ungroup is exact for direct child parts only;
  - `position` is compared element by element;
  - every move is a world delta rotated into the container's frame;
  - joinery maps parts back by index and throws on a count mismatch.
- **Execution rulings** (the ledger's, each with its cost if wrong):
  - **Joinery keeps world geometry; Properties keeps the stored local position.**
    `applyWorldEdits` gained `keepWorld`, and only `writeBackFlat` passes it. Cost: two
    write-back rules side by side, so a future caller must pick the right one.
  - **A malformed board inside a definition refuses the file**, as at the root, rather than
    dropping the assembly. Cost: a hand-edited file with one bad nested board will not open.
  - **Group and Ungroup are refused while `gesturing`** (invariant 43's argument). Cost: Ctrl+G
    mid-drag does nothing.
  - **Select linked selects the members at the open level**, and is shown only when another
    member is there. Cost: linked parts in different drawers cannot be selected together until
    round 2.
  - **The eye is disabled** under a hidden ancestor, and on the open assembly and its ancestors.
    Cost: one more click to reveal.
  - **Ungroup keeps selected plain parts selected.** Cost: none.
  - **The empty-assembly and ` › `-in-a-name gaps ship as follow-ups 226 and 227.** Cost: a
    lingering row; a rare rename.
  - **The plan's `turnInstance` test was wrong** (it compared min/max corners, which swap
    diagonals under a turn). The implementer's all-8-corners version stands.
  - **`lower()`'s duplicate early return was deleted**, and the `moved` guard is pinned by an
    identity assertion.
- **What the reviews caught.**
  - **Task 11, critical.** Joinery inside an assembly turned 90° or 180° wrote a lengthened rail
    back keeping its LOCAL position, so the growth went to the wrong side and pulled the tenons
    out of their mortises. The tests used identity frames only. Fixed with `keepWorld`, and now
    tested at all four turns.
  - **Task 10.** The hidden-ids patch on the past entry could overwrite a gesture's lazy
    snapshot. Fixed by refusing Group and Ungroup while `gesturing`.
  - **Final review, critical.** `App.tsx` computed the joinery dialog's sites on the TREE
    document, so a grouped design showed none. No task touched that file, so no per-task review
    could see it. It is now computed on `flatDocument`, and the live check saw 12 sites.
- **Live check.**
  - A v9 drawer was imported, grouped bit-exactly, duplicated independently, moved, turned in
    place and opened (with the fade).
  - A Properties edit inside the turned copy behaved as predicted, and a gizmo drag there moved
    world X only. Escape closed.
  - The drawers were nested in a cabinet and the cut list read by path. Hiding the cabinet hid
    everything below it.
  - The joinery dialog found 12 sites. A reload was byte-identical, and Ungroup was exact.
  - **` › ` measured 12.03px**, the same as ASCII in `--font-num`, under `CHAR_W` 12.4, so it
    stays.
  - **One layout fix:** the five-button action row clipped Delete, so `.row` now wraps
    (`1cb478f`).
  - **One input fix** (`4814900`). An orbit followed by a click opened the assembly under the
    cursor, because a dblclick's travel is measured from its second press. Click pairs are now
    tracked on the canvas element. The first check of this used Playwright's default
    `clickCount: 1` and could not have failed.
- **Evidence.** 1883 tests across 64 files before the round, 2003 across 72 after; build clean.
- **Residues:** follow-ups 224-228.

**What the linking round did (2026-10-06)**: linked parts, which stay identical, with a spec and
plan (`docs/superpowers/specs/2026-10-06-sloyd-linking-design.md`). **Schema 9.** Its live check
passed on the dev server with the user watching (`docs/browser-verification-linking.md`). Merged
(`d3120cf`) and deployed 2026-10-06 as `index-BwdHsyEM.js`, confirmed by page load, bundle hash and
the CSP at the edge and in-network. The LAST of the three repeated-parts rounds (quarter turns, copy in a row, linking).
Rolling back past it strands v9 documents; export first.

- **The user's rulings.** Copy and link are separate actions; a link is made on existing parts.
  Shared: length, width, thickness, material, grain, **posture** and cuts. Per part: name,
  position and turn (four legs share their mortises, each turned to face its own rails). Linking
  parts that differ: the **FIRST SELECTED part wins** and the others take its values. **Copies
  join**: Duplicate and Copy in a row produce members of the source's link.
- **Shape.** `Board.link` is a label, not a separate definition, so every part stays
  self-contained and no reader of a part changed. `links.ts` holds `LINK_FIELDS` (the one
  shared/own table, `satisfies`), `sameShared`, `repairLinks` and `linkPlan` (the one decider,
  read by the store and the panel). The store gained `linkBoards`, `unlinkBoards`,
  `selectLinked` and the private `mates`; `updateBoards` and the three cut actions reach every
  member in the same `edit()`. The group panel has Link, Unlink and the "will match" line; the
  single panel a linked block with Select linked and Unlink; the parts list a chain icon.
  Invariant 45; invariants 33 and 40 were amended to match.
- **Schema.** v8→v9 is document-level: an absent `link` is an unlinked part. The bump's argument
  is v6's, silent data loss on round-trip. `repairLinks` runs after validation on every load and
  unlinks, never moves.
- **Planning ruling.** Joinery's output would be repaired at `runJoinery`'s result, not at save,
  so any caller gets a consistent document. Cost if wrong: none (the load repair).
- **Execution rulings.**
  - **Four plan-supplied tests could not fail** and were strengthened. Task 1: the `repairLinks`
    reference test passed with the member compared against the PREVIOUS member instead of the
    first, and the `linkPlan` no-op test passed with the no-op check ignoring `changing`; a test
    was added for each. Task 2: the "own fields do not propagate" patch carried no shared field,
    so `sharedPatch` came back empty and sending the FULL patch to the mates survived (`length`
    was added to the patch); and the pivot test's parts were already upright, so it only
    exercised `updateBoards` and a plain spread in `linkBoards` survived (a Link-pivot test was
    added).
  - **The plan told Task 2 to leave `copyBoard` alone, and that was wrong.** `copyBoard` minted
    fresh cut ids, so a copy of a linked part with cuts joined the link with DIFFERENT cut ids:
    every cut edit skipped it, `linkPlan` reported it changing, and the next load unlinked it.
    The review caught it. Fixed (`bccf663`): a linked source's copies keep its cut ids (legal,
    cut ids are per board, invariant 33); an unlinked source's copies still get fresh ones. Both
    directions were mutated red, including the over-fix of keeping ids for every copy.
  - **The planning ruling was superseded.** `applyJoints` already ends in `migrateDocument`,
    whose load path runs `repairLinks`, so `runJoinery`'s result was already consistent and
    `run.ts` needed no change. Task 3 added two tests that pin it (two linked legs cut
    by joinery come out unlinked, even with identical mortises, because `pocketFor` mints fresh cut ids per board; a linked pair joinery does not cut keeps its link); making
    `repairLinks` the identity turns the first red.
  - **The single panel's linked count is a selector returning a number**, not a `useMemo` over
    the boards: cheaper, and it re-renders only when the count moves (invariant 43's selector
    rule).
- **Evidence.** 1843 tests across 63 files before the round; 1859 across 64 after Task 1, 1873
  after Task 2, 1875 after its fix, 1877 after Task 3, 1882 after Task 4, 1883 after the final-review fix wave (sharedPatch copies cuts; a compile-time guard that a shared field other than cuts is a primitive); build clean. Mutations,
  each shown red: rotation marked shared, the cut-id compare dropped, delete instead of unlink,
  `linkPlan` ignoring unselected members, an empty `link` kept, the full patch to mates, mates
  skipped, a cut id per member, no `dissolveSingletons` in Unlink and in Delete, `copyBoard`
  stripping `link` or adding `link: undefined`, the cut actions and `updateBoards` dropping held
  points for the edited part only, `linkBoards` by plain spread, identity `repairLinks` on
  joinery output, and in the panels the note shown whenever a plan exists, Link always shown,
  Select linked as a plain select, and the icon inside the name button.
- **Residues:** follow-ups 221-223.

**What the copy-in-a-row round did (2026-10-05)**: N ordinary copies of the selection along an
axis, with a spec and plan (`docs/superpowers/specs/2026-10-05-sloyd-copy-in-a-row-design.md`).
No schema change. **Merged (`7487aca`) and deployed** (`index-B8i7dotN.js`). **Live check passed**
with the user watching (`docs/browser-verification-copy-in-a-row.md`). The second of the three repeated-parts rounds (quarter turns, copy in a row, linking).

- **The user's rulings.** Copy and link are separate actions; copies are ordinary and
  independent. All three spacing modes (gap, centre-to-centre pitch, fit N across a distance).
  Direction is +/-X, +/-Y or +/-Z. The count is the TOTAL in the row, the original included.
  Controls are an inline form in Properties; a dialog and dragging in the viewport were rejected.
- **Shape.** `rowLayout` (`document/row.ts`) is pure and returns step, gap and row length, or a
  refusal CODE (no `units` import; the panel words it). `copyInRow` (store) makes N-1 copies, copy
  k at `original + k*step*sign`, as one `edit()` so one undo entry; it shares `copyBoard` with
  `duplicateBoards`. `CopyInRow.tsx` holds its values locally until Apply and sits inside each
  Properties panel's selection-keyed root.
- **Placement ruling (planning).** The "Copy in a row..." button sits on its own line under the
  Duplicate row, not inside it, because the component owns its open state. Cost if wrong: a
  one-line move.
- **Execution rulings.**
  - The plan's exactness test used 7 parts, whose step (30 - 0.75)/6 = 4.875 is on the 1/16 grid,
    so rounding the step could not fail it. Changed to 8 parts ((30 - 0.75)/7, not on the grid),
    with a guard asserting the step is not a multiple of 1/16. The rounding mutation is now red.
  - `key={mode}` on the measurement field was first recorded as an unobservable mutation (the field
    adopts a changed `value` when not editing). A reviewer then showed it is observable: a refused
    draft survives a mode switch when the new mode's value equals the old one. The final-review fix
    wave added that test (Gap 7, a refused `abc`, then Fit across, whose default is also 7); removing
    the key turns it red.
  - `--danger` does not exist in the stylesheet; the invalid summary uses `--alert`, as
    `.field-error` does.
- **Final review fixes.** Apply took the last GOOD value while the field showed a refusal; it is
  now disabled then (fu 218), through `DimensionField`'s new optional `onErrorChange`. A typed
  Pitch/Across equal to the live default was not recorded (the field skips a commit equal to its
  value), so a direction change replaced it; the user's ruling was that defaults follow the
  direction only until the person types, through the new optional `commitUnchanged`. Also: the
  count is marked `aria-invalid` when refused, the closed form no longer computes the selection,
  and `rowLayout`'s `s > 0` guard (fu 219), the group copy's selection order and a −X row are
  pinned. 1843 tests.
- **Evidence.** 1831 tests across 63 files before the final review, 1843 after, build clean. Mutations run on rowLayout (rounding,
  guards) and copyInRow (drift, one undo entry, refusals), each shown red.
- **Residues:** follow-ups 218-220 (218 and 219 closed by the final review).

**What the quarter turns round did (2026-10-05)**: four true quarter turns about the vertical, with a
spec and plan (`docs/superpowers/specs/2026-10-05-sloyd-quarter-turns-design.md`). **Schema 8.** On
branch `repeated-parts`; **merged (`a24287f`) and deployed** (`index-bSuJPbkx.js`). Live check passed with the user watching, one
paid joinery run on four legs at 0/90/180/270 (`docs/browser-verification-quarter-turns.md`). Rolling back past it
strands v8 documents; export first.

- **Decomposition.** "Repeated parts", the third round the user asked for after multi-select and
  hide/unhide, was split into three rounds of its own, in the user's order: **quarter turns**, then
  **copy in a row**, then **linking**. Copy and link are separate actions; a link will share
  dimensions, material, grain and cuts, while each linked part keeps its own position and its own
  turn (the user's example: four table legs with the same mortises, each turned to face its rails).
  This round is the turn that example needs.
- **The finding: 90° was a mirror.** `rotation` was `0 | 90`, and `axisDimensions` only said WHICH
  dimension ran along each world axis, never in which direction. So 90° swapped the two
  horizontals, a reflection across the X=Z diagonal, not a rotation. Two parts with identical cuts
  could face them toward (+X, +Z) or (−X, −Z) but never (−X, +Z): one corner of a frame was
  unreachable.
- **The user's rulings.** Three rounds, quarter turns first. **True rotations, and migrate**:
  existing 90° parts with cuts are rewritten on load so they look exactly as before; a separate
  mirror flag was rejected.
- **The change.**
  - `axisFrame` in `geometry.ts` is the one turn table (spec §2): per world axis an `AxisMap`
    `{ dim, reversed }`. `axisDimensions` derives from it. Four helpers plus `endFacing` are the
    only part↔world crossings (invariant 44).
  - Every crossing a search found now uses them: `solidWorldBox`, `pointToLocalXYZ`, the
    `boardSnapPoints` filter, `toWorld` (cut snap points), `worldSolids`, `pocketFor`, `resize`,
    `cutIntoEnd` and `boardUVs` (per geometry axis, before invariant 35's sign and swap).
  - `trueTurnsToV8` (v7→v8, per board, raw data) mirrors each cut of a 90° part with cuts along
    h0: exactly one of `from` flipping, the stops swapping, or `offset → size − (offset + width)`
    (on the interval clipped first as `validateCuts` clamps it; final review C1) applies, because face, across and position axis are three different dimensions. Everything
    else passes through byte-identical. The bump's argument is wrong geometry, as v7's was.
  - Properties' Turn offers 0/90/180/270. Generate still emits only 0 and 90.
- **Rulings made while planning.** `faceGrainKinds` needed **no code change**: both faces of an
  axis pair share one grain kind, so swapping the ± slots on a reversed axis is a no-op. It got a
  comment instead; the UV test covers what is drawn.
- **Rulings made during execution.**
  - **The plan split one mapping change across Tasks 2-4 and left the tree red between them.**
    Once `worldSolids` and `solidWorldBox` carried direction, `pocketFor` (Task 3) and `boardUVs`
    (Task 4) still did not, so the checks and the cuts disagreed: 34 failures. The joinery and
    texture CODE moved into Task 2; Tasks 3 and 4 became tests plus mutation evidence against code
    already present, with no RED-first run possible. **Two intermediate commits on the branch are
    red** (`bc42990`, `73e0e65`); HEAD is green. Accepted rather than squashed, because the ledger
    cites the reviewed SHAs and the `--no-ff` merge keeps master's first-parent history green; the
    cost is that a bisect inside the branch can land on a red commit.
  - **Existing tests that pinned the old mirrored 90° were updated to the true-turn values**, each
    proved to differ only by the mirror before it was changed:
    - 7 `snapPoints.test.ts` pins on the `posed` fixture (world Z = 14 − old Z), plus 2 negative
      assertions that had become vacuous at the old Z (proved by wrapping the real functions in a
      Z reflection: the old file then passed 80/80);
    - 2 oracles that reimplemented the mirror: `assertCarves` in `pocket.test.ts` and `worldOf` in
      `recipes.test.ts`, now on `toWorldOffset` / `spanToWorldOffset` with no assertion changed;
    - 5 part-frame tests carrying 6 assertions on the turn-90 bookcase sides (`recipes.test.ts`
      and `cutlines.recipe.test.ts`): the back rabbet's `from` max → min on both sides (Right's
      was masked by Left's), the sheet's "(min side)" → "(max side)", the housings' "short of the
      max end" → "min end", `stopMaxLabel` → `stopMinLabel`, and the housings' stops swapped. The
      world cut is the same in every case. **So joinery on a 90° part now names the opposite end
      on the sheet for the same world cut**; spec §4's stated cost, reaching new joinery runs too,
      because Generate's sides arrive at 90°.
  - **A plan-supplied `boardSnapPoints` equivariance test could not fail** — green before the
    implementation and green under the filter mutation — because no lattice point of `chiralPart`
    sat in removed stock. `chiralPart` gained `c3`, a stopped rabbet that takes a box corner; the
    test then went red under the mutation. All three cuts are off-centre on every axis, so each alone is one-handed.
- **Test evidence.** 1806 tests across 61 files (from 1749 across 59), build clean. Mutations, each
  red: every site's helper dropped (worldSolids, solidWorldBox, edges, cut and box snap points,
  pocketFor, resize, cutIntoEnd, boardUVs part-frame spans and reflection after the swap), the
  migration's chain line, each of its three per-field cases, mirroring h1 instead of h0, touching
  0° parts, and the 270° option. The store anchor tests (a box-corner anchor kept on a 180° turn,
  a cut-point anchor dropped) were not separately mutated.
- **Residues** are follow-ups 215-217: 215 the handedness-across-postures question, 216 the
  millimetre ulp finding, 217 the record-only gaps.

**What the hide/unhide round did (2026-10-05)**: hiding parts from the 3D view and bringing them
back, with a spec and plan (`docs/superpowers/specs/2026-10-05-sloyd-hide-unhide-design.md`). No
schema change. **Merged (`366eb37`) and deployed** (`index-BpdcUlXf.js`). **Live check passed** with the user watching (`docs/browser-verification-hide-unhide.md`).

- **Decomposition and order.** The second of the three rounds the user asked for: multi-select
  (shipped), hide/unhide, then repeated parts. Five tasks: the store (hidden set, history
  entries, `selectionPatch` filter), the viewport readers, the panels, the keys, the docs.
- **The user's rulings.** Hidden-ness is view state, not saved. All four controls offered: an
  eye per row, H, Show all (Alt+H and a button), hide others (Shift+H and a Properties button).
  A hidden part cannot be selected. Undo was asked for after the first draft, so a history
  entry became `{ doc, hiddenIds }`; the accepted cost is that a hide after an undo discards
  the redo list.
- **The change.** `hiddenIds` in the store with four user writers through `applyHidden`
  (invariant 43), which never runs `edit()` and pushes an entry holding the same document.
  `undo`/`redo` share one `restore`. `visibleBoards` is the one filter the viewport reads:
  hidden parts are not drawn, not snap points in either tool, and not framed by Home.
  `moveCandidates` takes `hiddenIds`. PartsList has the eye and Show all (N), Properties has
  Hide others in both panels, and App's keydown effect has H / Shift+H / Alt+H. Invariants 24,
  34 and 42 were amended to match.
- **A pre-existing bug the live check surfaced: the projection swap framed beside the model.**
  The user saw the ortho/perspective toggle zoom in and look off to the side of the visible parts.
  Diagnostic logs showed the cause, and it reproduced with nothing hidden:
  - the swap effect ran when the camera changed, while drei's OrbitControls were still bound to
    the OUTGOING camera, so the framed target went into the old controls;
  - the rebuilt controls came up targeting [0, 0, 0] and turned the new camera to face the
    origin.

  It hid until now because the whole model's centre usually sits near the origin; a few visible
  parts far from it made it obvious. The effect now waits for `controls.object === camera` and
  frames once per swap. Re-measured with one leg visible: both directions frame on the leg's
  centre, and the live controls keep it.
- **Two spec corrections found while planning.**
  - The selection is filtered STRUCTURALLY, inside `selectionPatch`, rather than by each
    caller remembering to skip hidden parts.
  - Undo and redo used to clear every held point unconditionally. The undo of a hide restores
    the SAME document, so they now keep held points then; otherwise Ctrl+Z after hiding a part
    would drop a tape measurement the hide itself was forbidden to drop.
- **Placement ruling.** Show all (N) renders inside PartsList directly under the Parts heading,
  not on the heading line.
- **Rulings made during execution.**
  - Task 1: a plan-supplied test of invariant 24's prohibition was vacuous — `hideUnselected`
    ran with an empty selection, so it did nothing and the tape fields survived trivially. It
    now re-selects first and asserts the set at each step. A mutation (`restore` using the
    entry's set unfiltered) survived the plan's tests, so a ghost-id test was added.
  - Task 4: two plan-supplied tests (Alt+H, and H then Ctrl+Z) passed with the whole H block
    deleted; both now assert the hide happened first. The text-field test was masked by the
    gesture refusal (focusing the project-name field opens a gesture, so the hide was refused
    for the wrong reason); found by controller mutation, it now uses a bare input and asserts
    `gesturing` is false. The plan matched H by `e.code` for all three keys, which made the key
    that types `d` on Dvorak/Colemak hide parts; plain and Shift+H now match by `e.key`, and
    only Alt+H by code (Option+H types `˙` on a Mac).
- **Residues** are follow-ups 213-214.

**What the multi-select round did (2026-10-05)**: selecting and editing several parts at once, with a
spec and plan (`docs/superpowers/specs/2026-10-05-sloyd-multi-select-design.md`). No schema change.
**Merged (`232917f`) and deployed** (`index-D7ySMvky.js`). **Live check passed** with the user watching and doing the drags (`docs/browser-verification-multi-select.md`).
- **One change came out of it (follow-up 212).** The user found clicking away to commit a field
  awkward. Enter already committed but showed nothing, so by the user's ruling Enter now commits and
  blurs, in `DimensionField` and `NameField` alike. A refused entry keeps focus.

- **Decomposition.** The user's wish, hide/unhide and repeated parts, was split into three rounds in
  the user's order: multi-select, then hide/unhide, then repeated parts. Only the first is built.
- **Scope rulings.** Operations: move together, delete/duplicate, shared properties. Gestures:
  Shift/Ctrl-click and Ctrl/Cmd+A. Group fields: length, width, thickness, grain and material.
- **The change.** `selectedIds` in the store with one writer for user selection changes (undo, redo
  and `replaceDocument` reconcile it); `commitSnapMove` and `moveGroupTo` move the group by one
  delta; `updateBoards`, `deleteBoards` and `duplicateBoards` are one undo entry each; the gizmo
  drags the group; `DimensionField` takes `value: null` for mixed; Properties has a group mode.
  Invariant 42 states the writer rule, and invariants 5 and 24 were widened.
- **Spec corrections found while planning.** `f` with nothing selected is a no-op, and
  `replaceDocument` clears the selection.
- **Controller ruling (found by the Task 5 implementer).** A selection change mid-drag ENDS the
  gesture. A group keeps a gizmo target across the change, so unlike the single part (which got this
  by unmounting) the drag would otherwise commit the new group's size against the old proxy and the
  parts would jump. Cost if wrong: a drag interrupted by Ctrl+A must be restarted.
- **The reviews' catches.**
  - A grab whose owner is toggled out of the selection could become a target; the selection patch
    now drops the grab (tested).
  - MoveTool had to withhold every selected part's points, not only the grabbed one's; carried from
    Task 2 to Task 4.
  - The invariant 42 wording was corrected to one writer for user changes.
  - The final review asked for two stale comments fixed (`commitSnapMove`'s duplicated self-snap
    paragraph, `isBoardOwned`'s reason) and a test that a grab owned by a non-first group member
    is dropped; mutating the clause to `ids[0]` alone turns it red.
- **Residues** are follow-ups 207-211.

**What the joinery residues round did (2026-10-05)**: follow-ups 182, 186, 188, 191 and 201–203,
no spec (the user ruled the design in chat: 201 = trim, 188 = shorter default tenons down to 1/4in
and butt below, 182's `stopped rabbet` accepted; 202, 204 and 186's blamed `tips` closed by
decision). No schema change. **Merged as `2b96eb2` and deployed 2026-10-05 (`index-D_wzi7Bx.js`). Live check passed** with the user
watching (`docs/browser-verification-joinery-residues.md`).

- **182 / 201:** a rabbeted panel's sites on one face are one unit, resolved from its FINAL box;
  every pocket is cut against it, and any other part in the panel's path is trimmed by the
  intrusion (a pass-through refuses the unit).
- **188:** default tenons shrink to 1/4in where the collision cap is under 1/2in, else the site
  butts. The model's range and the prompt are unchanged.
- **203:** every blocker, trim and pass-through test judges solids through the one exported
  `worldSolids`; the half-lap plane guard refuses before E moves; `movedFace` is per (part, axis).
  Every `resize` caller asks rebaseCuts' throwing condition first (`cutIntoEnd`).
- **191 / 186:** `findTenons` merges breakpoints within `FLUSH_EPSILON`; `problemKey` is a JSON key.
- **Probe first, and it found more than the ledger said.** 182's voids were not a back-stopped-dado
  oddity but one ORDER root cause: each rabbet site cut its pocket against the panel as it stood
  then, so a side's rabbet ran full height and a later top rabbet trimmed the back off its end. The
  unfilled corner pockets were present in the cabinet live-checked the round before (0.0117 in³ a
  corner), the drawer (0.0078 a side) and the 72in bookcase (0.0234 a side), and `checkDesign` reported nothing, because it cannot see a void. A void
  metric (pocket volume minus what other parts' solids fill, no `filled > 0` filter) now asserts
  the geometry. 188's first probe sat exactly on the 1in boundary; the advisor caught it before it
  was trusted. 201 reproduced with a
  shelf 1/8in short of the back, which the back drove 1/8in into.
- **The reviews' catches.**
  - Trimming a part already cut into its trimmed end threw inside `rebaseCuts`, and the new gap
    trim had WIDENED that from butting parts to gap parts. The task report first called it
    pre-existing; it is now a refusal decided before any change.
  - A surviving mutation (the panel's solids not clipped to its final box) was recorded as
    unobservable; the review built the overhang that kills it.
  - After blockers moved to solids, the rabbet trim loop still judged boxes; it was moved too.
  - The final review found tenon and dado growth could still throw on a hand-made part already cut
    at its growing end (on master too); it is now a skip with a reason.
- **Rulings:** a model tenon with no length at a site whose default is butt takes the butt, with a
  note, rather than the 1/2in floor and a certain collision. Residues are follow-ups 205 and 206.

**What the joinery fixes round did (2026-10-05)**: follow-ups 190, 185, 183 and 184, no spec (the
user ruled the design in chat: 183 = outer-face chain, 190 = defaults only, no prompt change). No
schema change. Merged as `c31dd82` and deployed 2026-10-05 (`index-BzWa2ZGT.js`).

- **190:** default tenons from opposite faces of one receiver are capped at down(depth/2 − 1/32)
  (13/16″ each in a 1-3/4″ post), combined with the adjacent cap by `min`. Unit-verified only: the
  collision is reachable solely through the fallback defaults.
- **185:** crossings run bottom-up, grouped by axis, so each part is final before anything lands on
  it and moves once. Half-laps need only to still cross in plan with R wholly below E, and a
  swept-volume check replaces the butting-face blocker. The "carry riders" design was rejected: a
  part with two lap partners would be carried twice.
- **183:** a rabbeted panel carries its outer-face chain; a carried part that would collide makes the
  site a skip, decided before any trim, move or cut.
- **184:** `JoinResult.lowered`, and the dialog's "Moved relative to the rest" wording.
- **Probe first, and the ledger was partly off:** 183's floating part measured as `unsupported`, not
  `hangs`; 185 had a silent-void variant (a stack whose top and bottom parts share a footprint
  finished with no violation and two empty notches), now a skip with a reason.
- **Review catch on 183:** the task report argued the receiver exclusion in the carry walk was
  unreachable (a surviving mutation). The review showed it reachable through a panel rabbeted on
  both faces, which would carry its own receivers; a test now pins it.
- **Live check:** passed on the dev server with the user watching, three paid runs (≈ $0.05 in all): a cabinet whose cleat rode with the rabbeted back (183), a lap stack ending in one plane with every notch filled (185), and a drawer box whose dialog reported the 1/4in lowering (184). 190 is fallback-only and unit-verified. See `docs/browser-verification-joinery-fixes.md`.
  Residues are follow-ups 201-204.

**What the fu 197 round did (2026-10-05)**: a bounded round, with the design approved in chat.

- **The change:** `clippedRegion` (the cut's box ∩ the board, which is exactly what it removes) is
  now the one clip that everything showing a cut reads:
  - the drawing's leader spans;
  - the snap points;
  - and, because the review asked for one home for the rule, `cutShape`, `openSides` and
    `findTenons`, whose inline copies did the same arithmetic.

  `cutRegion` stays unclipped for building solids. A cut inside the board is provably unchanged
  (a sweep shows the two boxes are equal there).
- **Found while exploring:** the issue had a second instance the follow-up did not name. The snap
  points were spread over the stored box, so the same cut offered different points depending on how
  far it overhung. The review then found a third case: an over-deep dado's floor points sat outside
  the board, and that is now pinned by a test.
- **A live-check false start:** an overhang written into a file is clamped by `validateCuts` on load,
  so the first test file showed an honest 1-1/4″ rabbet. The real path is in-session: shrinking a
  board under an end cut.
- The browser pass is `docs/browser-verification-fu197.md`.

**What the fu 200 round did (2026-10-05)**: a bounded round, with the design approved in chat.

- **The change:** `runAxis` and the word table compared the opening's computed extents EXACTLY, so a
  square typed in millimetres went by its last bits. They now compare within `FLUSH_EPSILON`, which
  is invariant 22's rule (tolerance for computed values), and the same tolerance the open-end tests
  already used. Stored values stay exact.
- **Measured before it was designed.** A reverted probe compared exact against tolerant over 6,000
  random mm cuts, 6,000 sixteenth cuts and the joined workbench and bookcase. Every change was an mm
  opening equal to the last bits; the sixteenth cuts and both designs had none. Putting the tolerance
  in the word table too was what fixed the six mm corners that had tipped from notch to stopped dado.
- **Two things the review got right.**
  - The implementer reported a "hang". It was the implementer's own unbounded search loop, not the
    app: `storedAsShape` is bounded at 17 evaluations, measured at about 0.1 ms per call.
  - The implementer concluded the Match guard was now unreachable. The reviewer showed it fires at the
    tolerance boundary itself, 186 of 20,000 constructed cases, and the guard is now pinned there.
    Deleting it had kept the whole suite green.
  - The general lesson: a random search that finds nothing has sampled where it looked, not where the
    rule bends. Search at the boundary.
- The browser pass is `docs/browser-verification-fu200.md`.

**What the 198/199 round did (2026-10-05)**: a bounded round with the design approved in chat and no
spec, closing the cut storage round's two open questions.

- **198:** `CutShape.runByDefault` marks a run decided only by the square tie's length-first
  default. Properties shows no Match note then, by the user's ruling.
- **199:** `rebaseCuts` re-stores a growing part's cuts by shape before applying its rule, so how a
  cut follows a growth no longer depends on how it was stored.
  - My brief had it judge the shape on the already-grown board. The implementer showed that was
    wrong, since `resize()` changes the dimension first, so the shape is read on the part as it was
    before growing.
  - The final review's 648-case probe went from 72–144 storage-dependent cut-list differences per
    design to none.
  - It also found that the "stays put" half had no test and that a mutation survived; that test now
    exists.
- **Follow-up 200** is filed: a square typed in millimetres is not a float-exact tie.
- The browser pass is `docs/browser-verification-fu198-199.md`.

**What the cut storage round did (2026-10-04)**: follow-ups 195 and 196, the cut lines round's
open questions. There is no geometry change, no schema change and no load-time rewrite.

- **What it does.**
  1. **A square opening's direction reads only its shape (196).** On an exact tie it runs from the
     edge with exactly one open end, otherwise along length, then width, then thickness.
     `runAxis` no longer reads the stored `across`. It had to stop, or storing `across = run`
     would have let storage and direction decide each other.
  2. **Joinery stores each cut the way the sheet reads it (195).** `pocketFor` passes every cut
     through `storedAsShape` against the board with its existing cuts, so a shelf housing beside
     the back rabbet is stored across the width. A 248-variant joinery corpus showed no change in
     any board, line, check or region.
  3. **Properties offers one click (195).** A row stored the other way says *"The cut list reads
     this cut as running across the width."* and offers **Match the cut list**: one undo step, the
     same stock, and focus to "Runs across".
- **Measured before it was specified.** Of 108 joinery cuts in the three live-check designs, only
  the 4 stopped housings were stored the other way.
- **The final review found that the format cannot always store a cut exactly.**
  - A cut's far end is computed as `dim − stopMax`. For a far end under half the board, typed in
    millimetres, no float `stopMax` reaches it, so re-stored mm cuts drifted by an ulp.
  - On exactly square openings that drift flipped the direction, so the note came back and a
    second click flipped it again.
  - The fix searches each far end one ulp at a time and lands on the side that keeps the run.
    That took run flips from 282 to 0 in an 8,114-cut sweep.
  - Six exact-square corners would still read as a different word. **The user ruled: guard the
    sheet.** The button is offered only when the re-stored cut prints the same word, direction and
    stops. The general lesson: "the same stock" is a claim about floating point, and it needs
    measuring before it is promised.
- **Reviews.**
  - One planned mutation was equivalent: `openSides` only looks outside the cut's own box, so it
    was accepted as such, with a test covering the real intent.
  - One plan test could not fail (a board shrink did not reach the removes-nothing guard) and was
    replaced with a depth-0 cut.
  - Follow-ups 198 (the note on a square tie's default) and 199 (`rebaseCuts` and the two stored
    forms) are its residues.
- The browser pass is `docs/browser-verification-cut-storage.md`.

**What the cut lines round did (2026-10-04)**: follow-ups 192, 193 and 194, the cut words round's
residues. It changed what the sheet prints: no geometry, no schema, no change to how rows group.

- **What it does.**
  1. **One description of a cut.** `cutShape` reads the clipped opening once and gives:
     - the word;
     - which way the cut runs (`run`: the axis open at both ends, else the longer extent, else
       the stored `across` on an exact tie);
     - where it sits;
     - its stops, at closed ends only.

     `cutLabel` is its `.word`.
  2. **The setup line and the drawing's labels are both formatted from it (192).** One pocket
     stored two ways now prints one line and one drawing. A through word can no longer carry a
     stop. The live case: the front-stopped shelf housing reads `3/4" stopped dado … 24" from the
     length min end, running across the width, stopped 3/4" short of the max end`.
  3. **`groove` (193).** A channel whose run axis is the board's grain says `groove`, `stopped
     groove` or `blind groove`, on solid wood and plywood. MDF has no grain and keeps `dado`.
  4. **194 was closed by decision.** Follow-up 55a's ruling covers it.
- **The spec missed the drawing.** It said "words and lines only", but the drawing beside each line
  printed the same stored numbers, and an existing test requires the two to agree. Planning caught
  it, and the spec was amended before any code. The general lesson: when a printed value changes
  its source, find every other place that prints it.
- **Measured before it was specified.** A throwaway probe compared the old and new lines over the
  three live-check designs. 38 lines were unchanged and 4 changed, all of them 192's own housings.
  The tests pin the unchanged ones as literals, run once against the old code to show they pass.
- **Reviews.**
  - Mutation testing found one rule (the axis open at both ends wins) with no test that could fail
    it. It now has one.
  - The final review raised three design questions, filed for the user as follow-ups 195–197:
    - Properties still shows each cut as stored;
    - a square opening prints one of two lines;
    - an overhanging cut's drawn band is unclipped while its labels are clipped.
  - Cost was unchanged: `buildCutList` on the joined workbench took 8.1 ms before and after.
- The browser pass is `docs/browser-verification-cut-lines.md`.

**What the cut words round did (2026-10-04)**: follow-ups 180, 181 and 189, the three wording
residues the joinery round left. It changed words only: no geometry, no schema, no change to how
cut-list rows group.

- **What it does.**
  1. **A cut is named from its shape, never from how it is stored.** `cutLabel` reads the opening
     the cut's clipped box makes on its face: which sides are open, plus its proportions. So one
     pocket stored two ways gets one word (181), and a closed shallow housing reads `blind dado`
     (189).
  2. **A tenon is recognised from its cuts.** `findTenons` looks for at least two end cuts that
     share one length and leave exactly one tongue. It prints as one line, `1-1/4" tenon, 1/2"
     thick × 4-1/2" wide — at the length min end`, in place of four rabbet lines (180). Properties
     labels its cuts `tenon shoulder`.
- **The live check changed the rule, at the user's call.** A shelf housing running out into a back
  rabbet printed `stopped dado … stopped 1/4" short`, but at the bench it is a through dado.
  - "Open" now means **no stock remains** between the side and the board's edge (spec §2.4,
    `openSides`). The word and the stop clause read the same helper.
  - The user then left three calls to Claude, with research (spec §2.5–2.7):
    - a full-thickness corner cut is a `notch`;
    - a mortise must be deep relative to its length, at most 8× its depth;
    - writing the whole line from the shape was deferred, as follow-up 192.
  - A 4× length-to-width rule for mortise was rejected **because it would have renamed the
    workbench's real mortises**. Checking a proposed vocabulary rule against the user's own fixture
    caught that before any code.
- **Reviews mattered as usual.**
  - Mutation testing found four guards with no test that could fail them:
    - `findTenons`' fill check;
    - its ℓ tolerance, where a real ULP case exists at L = 17.9;
    - the max side of `openSides`;
    - its stop clause.
  - The Task 5 review measured `buildCutList` about 20× slower. One `boardSolids` per board instead
    of one per cut brought the joined workbench from 50 ms to 14 ms.
- **Follow-ups 191–194** are its residues, recorded in `docs/follow-ups.md`. The browser pass is
  `docs/browser-verification-cut-words.md`.

**What the joinery round did (2026-10-04).** This is phase 2, follow-up 171. The user chose
"Add joinery" as phase 2's first job, ahead of refining a design by instruction. It ran
straight after the stopped-cuts round, which supplied the mortise, and the phantom-cut round,
which keeps a resized part's dead cuts off the sheet.

- **What it does.**
  1. The code finds every place two parts meet: end into face, a thin panel's face against an
     edge, or two parts crossing.
  2. One model call picks a joint for each of those places, from what the place allows.
  3. Pure recipes build the joints through ONE converter, `pocketFor`, which turns a world box
     into a cut (invariant 41).
- **Two checks changed.**
  - `checkDesign` measures overlap between SOLIDS, and the contacts `hangs` reads come from
    solids too (invariant 38, rewritten).
  - Only problems the joinery introduced drive repairs.
- **Reviews: the plan and spec were wrong several times, and every time it was caught before it
  shipped.** Each fix is recorded in the spec.
  - Hanging rails: the box-based `hangs` would have reported every tenoned rail as hanging.
  - The back panel: a centre partition would have silently lost half the back, and rule 3 was
    corrected.
  - Half-laps:
    - in a grid, they moved a part once per crossing;
    - a drop could run a part into a block;
    - tolerances could add up and strand a part out of plane.
  - The floor: a rabbeted bottom lifted the piece off the floor.
  - Labels: `pocketFor` labelled a stopped dado a "notch".
  - Default joints:
    - an ordinary rail defaulted to a dado;
    - legs defaulted to housings in a top that would crack.
  - Test gaps: tests could not see the max-face recipe branch.
  - Errors: the fallback reported our own bugs as model failures.
  - **The worst:** a part's existing cuts did not move when the part grew. Tenons landed wrongly
    depending on document order, and the model could never repair it. The final review found it
    by reordering the user's workbench legs. The fix's own run-out rule then needed narrowing,
    which the user approved.
- **Live pass** (`docs/browser-verification-joinery.md`), four paid calls, about $0.13:
  - **The workbench:** 16 mortise and tenons, no new problems.
  - **A generated bookcase:** 13 dados, no new problems. Shelf housings print "mortise" (189).
  - **A forced corner collision:** the model avoided it.
  - **Not seen live:** a rabbet and a repair round.

**What the phantom-cut round did (2026-10-04)**: follow-up 178. This was a bounded round, and
it came straight after the stopped cuts round. It went before phase 2 for one reason: phase 2's
"refine" step will resize boards that already carry cuts, which is exactly what produces a cut
that removes nothing.

- **The detection.** `cutRemovesNothing` in `cuts.ts` asks whether the cut's box, clipped to
  the board, has any volume. Clipping matters because `cutRegion`'s all-zero sentinel catches
  crossed stops but not an offset past the end.
- **Readers that skip such a cut:**
  - the cut list's text and its row signature (the latter through `cutsThatRemoveStock`);
  - the diagrams;
  - the snap points.
- **Properties keeps the cut and flags it.** The user chose this over dropping it at the edit,
  so that growing the board back restores the joint.
- **What the review found.** It approved the change. Its one real catch was that the test
  meant to prove the predicate agrees with `boardSolids` never called the predicate. The
  rewrite asserts the agreement for every case and caught a NaN disagreement as well.
- **Docs.** Invariant 40 gained a paragraph. The row key now depends on exact board dimensions
  through the predicate, which is invariant 18's rule, and that is recorded so nobody rounds
  it away.
- **Live pass:** `docs/browser-verification-phantom-cut.md`.

**What the stopped cuts round did (2026-10-04)**: chosen by the user as the step before
phase 2 (follow-up 171). Their question was whether the joint vocabulary should grow before
phase 2 does. The answer: a `Cut` could already express dados, rabbets, grooves, half-laps,
tenons (as four rabbets), bridle slots and finger joints. It could not express anything that
**stops short**, so there was no mortise for a tenon to sit in. Without one, 171's "overlap
accounted for by a cut" rule would be written against the wrong joint set.

- **What changed:**
  - `Cut` gains `stopMin`/`stopMax`, and the schema goes to v7. The bump is argued from
    **wrong geometry**: a v6 build would show a blind mortise as a through-dado.
  - `cutRegion` honours the stops.
  - `cutLabel` names seven shapes, with the vocabulary set by the user.
  - The cut list prints the stops, and its drawings label them on a second leader.
  - A cut's mouth now offers its whole opening as snap points.
  - Properties gains two "Stop short of…" fields.
- **The user's rulings:** labels derived from the shape; entry as two stop distances; stops
  labelled on the drawing, not only in text.
- **Reviews caught three plan-supplied test gaps and one real defect:**
  1. The 2D/3D agreement test probed only cell centres, so it passed with the old
     full-length hatch (invariant 20).
  2. Four mutations to the new stop leader all survived the plan's drawing tests.
  3. The final whole-branch review found `boardUVSignature`, BoardMesh's memo key, still
     building its cut part from a hand-written list without the stops. A stop edit would
     never reach the 3D view until a reload.
     - That last one is why invariant 40 names **two** readers.
     - It is also why the field table now lives in `cuts.ts` (`CUT_GEOMETRY_FIELDS`).
  4. The same review also found a Properties cut row that locked after a board shrink. It is
     fixed: the "leave no cut" refusal fires only on a transition into that state.
- **Deferred:** a cut a shrink has left removing nothing is still printed until reload, as a
  shrunken dado already was. That is follow-up 178, open for the user's decision.
- **Live pass:** `docs/browser-verification-stopped-cuts.md`. It includes a stop edit and its
  undo redrawing without a reload, and a tenon snapped into a mortise with zero overlap.

**What the key check round did (2026-10-03)**: follow-up 174, a bounded round with a design
approved in chat and no spec. During the batch variety live pass, three pastes into Settings
were saved and then rejected by the API one call later. The error said only "check
Settings". The fix measured before it chose:

- **A shape check alone would have caught two of the three.** The third key was well-formed
  and invalid. So Save now refuses a key with whitespace or non-printable-ASCII inside it,
  instantly and offline.
- **Save then verifies the key with one free call** that lists models. A 401/403 refuses the
  key with the API's own reason; anything else saves it with a note. A generation's auth
  error now appends the API's reason too.
- **No prefix rule.** A key that works does not start with `sk-ant-api`, so a prefix rule
  would refuse a valid key, and a mutation proves the tests would catch one being added.

The live check was free: Claude drove both refusal cases, and the user pasted the real key.
Deployed the same day (bundle `index-BhhW2iNw.js`). Tests went from 1163 to 1180. There is no schema change.

**What the held and stable round did (2026-10-03)**: follow-up 165. `checkDesign`'s support
rule only asked whether parts connected to the floor through face contacts, in any direction,
so the user's live workbench passed with its lower shelf hanging by four corner patches
under its low rails. The user chose two failure classes to catch: tipping, and parts that
hang. They then exported the actual workbench to the server, and **reading it changed the
rule**. "Held between two parts" passes that shelf, because legs touch both its ends; what
was wrong was 19% coverage of each end. So `hangs` measures coverage:

- (a) resting on something;
- (b) between two parts covering ≥ 50% of each opposite side;
- (c) lapped on a broad face, so a backrest screwed to a post's face still passes.

`tips` compares the grounded parts' volume-weighted centre of mass with the floor
footprint's hull, using a 1in margin that shrinks for narrow bases. The model is also told
both rules up front.

**The round is mostly the story of rule (c), and every turn in it was a probe, not an
argument.** The task reviewer set a crate on the hanging shelf, and (c) counted the crate's
contact on the shelf's top face, so the shelf passed. The user ruled the top face out. The
final reviewer then built cleats under a bench seat, which now failed, and showed that the
prompt's own "fasten its broad face" advice steered a repair to a non-fix. The user ruled
the top face back in, but only when the part above is held without this part. The fix-wave
re-reviewer then stood a box, and separately two lapped uprights, on the hanging shelf.
They held each other and so held the shelf. The user ruled that the part above must also
still reach the floor without this part. **Three rulings, three proven holes.** Invariant
39 records the result and prohibits "simplifying" any of it back.

**The tests had the usual weakness, and the reviews caught it again:**
- The test named for rule (a) could not fail without (a), because a flat top's underside is
  also a broad face.
- The `tips` margin boundary survived a `>=` → `>` mutation.
- Only the +X tip direction was ever asserted.

Each was replaced by a test that a deliberate break turns red. Two approved plan deviations
apply one-fault-one-report: a floating part adds no weight to `tips`, and an overlapping part
is not also reported as hanging.

**The live pass**, driven by Claude with the user watching:
- The same workbench request put the shelf **on** the stretchers, first time.
- The side table batch produced a plinth cabinet where it had produced a spine cantilever.
- All four designs check clean when the shipped `checkDesign` runs on the stored documents.
- No `hangs` or `tips` message was ever sent, so the repair round trip is still unseen
  (follow-up 177).

Deployed the same day (bundle `index-B9DOKF_H.js`). Tests went from 1134 to 1163. There is no schema change.

**What the batch variety round did (2026-10-03)**: follow-up 164, the Generate round's
own top finding. Phase 1's whole purpose was variety, and a batch of three Sonnet side
tables had come back as one design three times. The cause was structural: N identical
requests, so any difference was down to sampling. Telling each run to "be different"
cannot fix it, because a run designing alone cannot see its siblings, and every run reaches
for the same second-most-obvious idea. So the design is **one planning call that sees all
N at once**.

**What it is:**
- `concepts.ts` asks for N concepts that differ in *structure*: support, construction and
  arrangement, with "only the dimensions differ" explicitly excluded. It also states what
  Sloyd can build (rectangular boards, face to face, no joinery, curves or tapers), so the
  planner cannot propose what a run cannot make.
- It reuses the runs' own `userMessage`, so planner and runs read one set of constraints.
- The parse is **all-or-nothing** over the first N, so a batch never mixes planned concepts
  with the built-in roles.
- Each concept rides as one line at the end of its run's first user message, so the system
  prompt stays a fixed prefix and repairs carry the concept for free (invariant 37).
- In `useGenerations`, a rejected key or a cancel during planning ends the batch before any
  run starts. Any other failure falls back to three built-in roles: Conventional, Minimal,
  Different support. A cancel landing as planning resolves still starts nothing.
- A batch of 1 is byte-for-byte unchanged, pinned against a literal.

**The process caught three tests that could not fail.**
- Task 4's review found a row's concept rendered *after* its status, contrary to the spec.
  The only test checked that the text existed.
- The fix round's order test then wrapped its assertions in an `if`, which passes vacuously
  when a class is renamed. The final review caught that by mutation.
- The final review also found that the spec's required "batch of 1 unchanged" mutation
  survived every hook test. Only `userMessage` was pinned, not the hook's wiring.

That is follow-up 155's shape twice more in one round. **Mutate the test, don't just run
it.** It held here only because the final review did.

**The live pass was the first driven by Claude with the user watching** the same Playwright
browser: the route the Generate round's record named, after that round had been deployed
early because it was assumed unavailable. The verdict, *structurally different*, was the
user's. Two findings outlived the round:
- **Prompt caching works.** Follow-up 167's premise was wrong; the real gap is a batch's
  cold parallel start.
- **Settings saves text that cannot be a key** (follow-up 174). Diagnosing it produced a
  wrong claim, that keys start with `sk-ant-api`, which the working key disproved. It is
  recorded so the eventual check does not encode it.

**Deployed the same day** (bundle `index-CHx6ZAo-.js`). Tests went from 1094 to 1134 across 45 files. There is no schema change.

**What the Generate round did (2026-10-03)**: the first feature round since the project
library, and the first with a network dependency. The user asked whether a person could
describe a piece, pick some settings and get a prototype built from Sloyd boards by an LLM.
The design discussion settled on three phases. **Phase 1, this round, is variety and
exploration** (the user's option C): 1–3 independent designs per click. **Refine and joinery
(B) is phase 2.** A budget cap and "use what I have" come later, and materials take little
effort because the user can change them in one field.

The shape, in one pass. The user stores a Claude API key in Settings, held in
`sloyd.llm.v1` and never in a project or the index. Generate takes a description,
max width/depth/height, material, style and detail. Each run sends one request with a
structured-output JSON schema: a design is `{ name, parts: [{ name, material, at, size }] }`
in world inches. `designToDocument` converts it into boards, getting length, width,
thickness and posture from the size via `axisDimensions` (inv 13), snapping to `SNAP_INCHES`,
translating onto the floor and centring, then passing everything through `migrateDocument`
like any other load. `checkDesign` then reports overlaps, unsupported parts, too-large and
too-many. A design with problems goes back as a repair turn, up to three times (four calls),
in an append-only history (invariant 37). The run keeps the attempt with the fewest
violations and lets a later attempt win a tie. A design that still has violations after the
last call is saved anyway and reports them, because a flawed prototype is still a
prototype.

**Where it sits.** `llm/` is the provider seam (`LlmClient`, with `LlmMessage` opaque) and
imports nothing from the app. `generate/` is the prompt and the run loop and imports only
`document` and `llm`. `useGenerations` beside `App` owns the batch: one batch at a time,
" — A/B/C" name suffixes, an auth error aborting every run, and a post-run abort guard so
a cancel that lands after the answer writes nothing. Results go into the library through
`createProject(doc, { activate: false })` and nothing else (invariant 36). The user is
never pulled out of their work, and invariant 32's token is never touched. The dialogs
share the cut list's modal flag, generalised to `modalOpen` (invariant 27).

**Four deviations from the spec, all approved with the plan:**

1. **Vectors are `{x, y, z}` objects, not tuples.** Structured outputs cannot enforce a
   fixed-length array, but they can enforce three required number fields.
2. **The dialogs use the cut list's overlay pattern, not native `<dialog>`.** This keeps one
   modal mechanism, the one invariant 27 already reasons about. The spec's §6.2 now carries
   an as-built note.
3. **"An export never contains the key" is tested as "no stored key except `sloyd.llm.v1`
   contains it".** Export serialises a document with no field the key could ride in, so
   the reachable mistake is the adapter writing settings into the wrong key. This version
   of the assertion can fail on that.
4. **Spec §6.4's reason was wrong and was corrected before execution.** Typing in the
   description is never at risk because `isTextEntry` returns first. The exposure is focus
   on the sheet or a button, which is the state the dialog opens in.

**What the reviews caught**, worth knowing because each one passed its task's own tests:

- `parseDesign` used `in MATERIALS` and so accepted `"constructor"`. `validateBoard` had the
  same hole and predated the round; both now use `Object.hasOwn`, so there is one rule for
  one question.
- When a refusal triggered the server-side fallback, the client joined text across both
  answers. It now parses only after the last fallback block, while still sending the whole
  turn back verbatim.
- API errors surfaced as a bare status. They now carry the API's own message, and a 5xx
  gets *server error* wording.
- An unusable attempt displayed "Fixing 1 issue". It now reads "Retrying".
- A snap could overflow `1e308` to `Infinity` after the finiteness check, so finiteness is
  re-checked after the snap.
- Two tests that could not fail without the code they guard were added: the post-run
  abort guard, and the appended assistant turn's identity.

**The SDK added 58.8 kB gzipped** (336.72 → 395.52 kB), under the 150 kB threshold that
would have made it lazy-loaded. **Tests went from 954 to 1094 across 44 files.**

**The live pass**: Opus bookcases 2/2 with no repair; a Sonnet workbench with one repair, a
workable design with MDF chosen for the top, but one piece the user judged badly supported
(follow-up 165); Sonnet side tables 3/3 after one, one and two repairs, but **essentially one
design three times** (follow-up 164). Variety is phase 1's stated purpose, so 164 is the
finding to carry forward.

**What the ply-sign round did (2026-08-31)** — the tenth round of the day and the only one
of the ten that started from a user bug report rather than the ledger. `FACE_AXES` recorded
which world axis each of `BoxGeometry`'s default UV axes runs along and threw away **which
way** it runs, with a comment stating that as a decision: *"signs are irrelevant here — grain
is mirror-symmetric, so all that matters is which axis carries u and which carries v."*

That is true of a whole board and false of a solid, and the distinction is invariant 17 —
`boardUVs` looks a SOLID up in the BOARD's tiling, so a solid's span is a sub-range, and
reversing the axis puts that sub-range on the wrong side of its face. On a 3/4in plywood panel
with a 1/4in dado the two solids meeting at the split plane handed each other **v = 0 from one
side and v = 1 from the other**: the outermost ply butted against the innermost, one
double-width light band in the middle of the stack and a part-ply at each edge. Which is the
report word for word — *"the middle layer is too wide and the outer layers are too narrow"*.

**Three of the box's twelve UV axes run backwards** (`+X`'s u, `+Y`'s v, `-Z`'s u), so three
of six faces had been wrong on every board the app ever drew. Four things hid it and all four
had to hold at once: an uncut board shows the whole tile either way; solid wood's figure is
near-random, so a mirror reads as a different board rather than a wrong one; MDF has no
structure to misplace; and plywood's edge is the one texture in the app where **position
within the tile carries meaning**. Plywood plus a cut is the only combination that shows it,
which is exactly the combination the user narrowed to on their second message — the first
described it as an orientation problem, and an orientation problem is what the first pass
spent its time not finding.

**The most portable part of the round is that negative pass, because it was rigorous and
wrong.** Three things were measured before the cut was mentioned and all three came back
clean: the texture (five equal bands, read off the canvas at texel rows 0/102/205/307/410),
the UV scale (`tileInches[1] === thickness` in all 24 posture × rotation × grain combinations,
on both narrow faces), and the render (five bands equal within 3% in all 48 face/orientation
cases). **A 48-case sweep written during the diagnosis passed with the bug live**, and so did
every uv assertion already in `grainTiling.test.ts`, because all of them assert a **scale** —
how much of the tile a face covers — and the defect was a **direction**. A reversed axis maps
`[0, 1]` to `[1, 0]`: same span, same min, same max, mirrored content. **A test that reads
only the extremes of a mapping cannot see the mapping.** That is 155's shape in a new place,
and it is why the fix ships with a test that asserts one interior number rather than a range:
`uv - position / tileInches` is `boardUVs`' additive constant, so it must be identical for
every vertex of every solid of a board — varying *within* a face catches a reversed axis,
differing *between* solids catches a misplaced sub-range.

**The ordering in the fix is the half a tidying pass gets backwards, and it is stated as such
at the code.** A sign belongs to the pair (face, GEOMETRY axis), which is the same thing as
the drawn u/v only when `swap` is false. So the flip runs BEFORE the swap; flipping after it
applies `+X`'s u sign to the drawn v — precisely the upright faces the defect showed on. That
version reds four tests; the original no-flip reds six; one wrong sign in the table reds five.

**Both new tests build a real `THREE.BoxGeometry`**, which is the point rather than a
convenience: the vertex layout and the default UVs belong to three.js, a fixture would be this
module's own belief about them, and this module's own belief about them was the bug
(invariant 23's rule). No WebGL is involved, so it stays inside the no-unit-tests-for-the-r3f-
viewport rule.

**One change nobody asked for, recorded rather than left to be found**: the fix mirrors the
drawn texture on `+X`, `+Y` and `-Z` for every board, cut or not. Invisible on plywood edges
and streaky faces; visible on **wood end grain**, whose ring pattern has its pith off-tile at
v = 1.8, so flipping `+Y`'s v moves it to -0.8 and the arcs curve the other way. A board's
`+Y` and `-Y` ends used to disagree with each other and now agree.

**And one thing the round deliberately did not do.** The first pass also measured why five
correctly-placed plies are hard to read at 3/4in — 2 px boundary rules that go sub-pixel at
any real board size, a 7% light/dark step, and the mesh outline covering a share of the outer
plies only. That was put to the user, who looked and said the layers read as even. It is
filed under 163 as open-by-decision; bundling a taste change into a correctness fix would have
made both harder to judge.

**What the key-list round did (2026-08-31)** — the ninth and smallest round of the day, one
CSS rule, closing **162** the same day the browser pass for 161 raised it. The sheet's key
list drew the browser's default disc in front of an `<li>` whose text already begins `1. `,
so an entry read `• 1. Side — 15" × 18" turned`. Pre-existing, and newly visible because 161
made the index tier common enough to look at.

**What it turned out to be is better than "a stray bullet".** `.parts`, `.guides`,
`.cutlist-rows` and `.cutlist-setup` all carry `list-style: none` with `padding: 0`;
`.cutlist-layout-key` was the **one list in the app that never got that reset**. So the fix is
the app catching up with its own idiom, not a new opinion about how a key list should look —
which is why it needed no design question of its own, unlike 161.

**The `<ol>` version was rejected for 161's own reason.** Making it an ordered list and
dropping the `n. ` prefix would let the browser number the entries — but the number inside the
part's rectangle comes from `nextIndex`, so the two numbers would then have **two deciders**,
agreeing only while DOM order and counter order happen to match. One counter printed in both
places is the point, and `styles.css` carries that as a prohibition at the rule itself.
`padding-left` went with the marker rather than surviving it: it existed to make room for a
disc, and zero puts the key's left edge on the same pixel as the `Sheet n` caption and the
drawing — measured at 453px for all three.

No unit test, and that is a classification rather than a gap: CSS is the same class as the
r3f viewport — verified by driving a real browser, not by asserting on a stylesheet. The pass
used a **two-entry** key list, a fourth turned part added to 161's fixture, because a one-line
list can show neither alignment nor numbering. 947/947, build clean. **Deployed the same day,
bundle `index-CePWNaxg.js` -> `index-DU8uasNy.js` with the CSS at `index-CtYur9k3.css` — the
fourth deploy of 2026-08-31.** Both hashes move: the JS entry references the CSS asset name,
so a CSS-only change is not a JS-identical build.

**What the turned-index round did (2026-08-31)** — the eighth small round of the day, the
first since the duplicate-error round to change what the app draws, and the one that closed
follow-up 92's residue. **161** recorded that `fitLabel`'s `name` tier draws the name and
nothing else, so a part whose rectangle fits its name but not its dimension line prints
neither its dimensions nor the word 92 put on that line — the one tier 92's fix does not
reach. The entry stopped there deliberately: the remedy is a legible-sheet judgement, not a
correctness question.

**The design question was put to the user with the affected band measured rather than
asserted.** On a 96" sheet, `24" × 18"` needs about 11.9" of part width to print and
`24" × 18" turned` needs about 20.2", so a turned part roughly 12" to 20" wide fell to the
`name` tier and printed nothing about itself. Three options: demote a turned part to `index`;
retire the `name` tier altogether (uniform, since an unturned part at that tier also prints no
dimensions — but it repaints sheets with no defect); or leave it, on the entry's own bound that
no dimensions are printed to be transposed. The user chose the demotion.

**The rule went into `fitLabel`, not into `SheetLayout`.** The tempting version is a panel-side
override, and it would leave the ladder with two deciders — invariant 31's shape, a rule
written twice holding in one place after the next edit. Instead `fitLabel` gained
`options?: { requireDetail?: boolean }`, which **removes the middle rung**: `full` or `index`,
nothing between. Default off, so every existing caller is untouched, and `SheetLayout` is the
only one that ever passes it. It travels as a **boolean argument, never a search of the
strings** — recovering `turned` by looking for the word in the dimension line would parse a
formatted string to learn a fact the caller already holds, which is exactly why `nesting.ts`
keeps `turned` beside `dims` instead of only inside it.

Nothing else had to move, which is the sign the tier was the right lever: the key entry is
already `name — dims` and `dims` already carries the word, so a demoted part's entry is
complete for free, and `nextIndex` already counts only parts that reach the index tier, so the
new route feeds the existing counter rather than opening a second one.

**`SheetLayout` got its first tests, and the mutation pass is why they exist.** The component
had none — 92's browser pass says so in as many words. Five mutations, all caught: dropping the
`requireDetail` branch reds four tests across both files; skipping the `name` rung
unconditionally reds six, including the unturned-part assertion that bounds the change;
returning `index` whenever the flag is set reds two; inverting the flag reds three. **And
dropping the argument from `SheetLayout` reds only the component tests** — the `fitLabel` unit
tests sail through it, which is the entire justification for the new file. `PAD` is exported so
the tests size their parts from `labelWidth` rather than keeping a second copy of the number.

One thing the round did **not** do on its own authority: a bullet the key list draws in front
of a line that already numbers itself (`• 1. Side — …`), which `.cutlist-layout-key` never
suppresses. Pre-existing, but this round makes the index tier common enough to notice it.
Filed as **162** rather than folded in — it is a visual change to a printable sheet and was not
in the approved design.

**The browser pass was built so the geometry decides nothing**: `Side` (turned) and `Back`
(unturned) sit on rectangles of exactly the same size, 187.5 × 156.25 drawing units, and only
the flag separates their results; a third part, `Rail`, is unturned at the `name` tier to show
the rung survives. All three tiers were computed against the real `buildNesting` output before
the browser was opened, then confirmed in it — the turned part drawing `1`, the key reading
`1. Side — 15" × 18" turned`, its twin printing both lines, and the numbering staying one
sequence. `docs/browser-verification-turned-index.md`. 947/947 tests across 36 files, build
clean, no schema or storage-layout change — but the bundle does change, so unlike the two
rounds before it this one shipped. **Deployed the same day as `5985ee2`, bundle
`index-8v7-ukbU.js` -> `index-CePWNaxg.js`, the third deploy of 2026-08-31.** Confirmed by
page load and bundle hash at both the edge and in-network, `localStorage` cleared afterward;
the demotion itself was not exercised against production, since seeing it needs parts on a
sheet and that would write a document. `DEPLOYMENT.local.md` carries the runbook entry.

**What the delete-token round did (2026-08-31)** — the seventh small round of the day, the
second in a row to close a follow-up by rejecting the remedy that follow-up named, and the
second to ship no source change at all. Follow-up **160** recorded that
`onDeleteProject`'s in-flight token (invariant 32) covers its adoption but not the adapter's
own move of the index `activeId`, so a delete overtaken by a later-started switch could leave
the persisted id on the replacement rather than on the project now open. It named a fix —
`deleteProject` taking the caller's intended active id, the shape of `autoSave`'s explicit id
— and deferred it as worth doing if the adapter were touched anyway.

**Both the named remedy and the obvious restructure turned out not to close it.** The named
remedy cannot: `onDeleteProject` captures `activeId` **before** its awaits, so on the only
path that matters the captured value names the project being deleted, and writing it would
leave the index naming something that no longer exists — strictly worse than naming the valid
replacement. An argument computed at call time cannot know a switch that starts after it. The
restructure that looked like invariant 32's own pattern — `{ activate: false }` plus a
caller-side `setActiveProject` after the token check — helps only if the adapter's index
read-modify-write is atomic; where it is, the residue does not arise, and where it is not, the
delete's write is derived from a stale read and can clobber the winner's id with a **deleted**
one, a dangling `activeId` that makes `autoSave` refuse and raises the storage banner. Since
`createProject`, `autoSave`, `setActiveProject` and `deleteProject` all read-modify-write the
index, an adapter without that atomicity is already broken for all four. **The property belongs
to the seam, not to one method's signature.**

**And the residue is unreachable on the current adapter, which the entry never checked.**
Every index write in `deleteProject` lands in the same synchronous run as the
`readIndexForWrite` it derives from — no `await` between them on either branch that moves
`activeId`, and the last-project branch writes through `createProject`, whose body is
synchronous end to end. The claim generalises: **every method on `BrowserStorageAdapter` is
synchronous-bodied**, so no two of `App`'s four adopting handlers can overlap in production at
all, because microtasks drain before the next click is dispatched. That is why 157's race tests
have to hang a mocked `loadProject` to build a race, and it puts 160 in 157's class — latent,
reachable only on a future adapter with real async I/O. `importProject`'s `await file.text()`
is the one genuine suspension in the file and is not a counterexample: it sits before
`importIntoLibrary`'s token bump, so no token-holding critical section spans it.

**So what shipped is the pin, because the property was an accident and is now a decision.**
`deleteProject`'s doc comment carries an explicit prohibition against an `await` between the
index read and the index writes, and two tests call `deleteProject` **without awaiting it**,
reading the committed index straight out of the store — one per branch that moves `activeId`.
Awaiting the call is exactly what would make them unable to fail, so the comment says not to
tidy them that way. Mutated rather than merely run: an `await Promise.resolve()` between the
read and the write turns both red, and one inside `createProject` before its own write turns
the last-project test red on its own, showing it covers the callee rather than the caller. No
other test in the file caught either mutation. 937/937 tests, build clean, no source, schema
or storage-layout change — nothing to deploy.

**What the duplicate-error round did (2026-08-31)** — the sixth small round of the day, and
the first since the project library to add a control surface rather than only correct one.
Follow-up **159** had recorded that `onDuplicateProject` reports the storage layer's verdict
like its three siblings, but that `duplicateProject` returning null for a missing or
unreadable source moves no verdict to report: `storage.available` stays true, correctly,
because the store is working and one project's data is gone. The user pressed ⧉ and nothing
happened — no row, no banner, no message. The entry stopped there on purpose, because the
honest fix is a surface and a surface is a design question.

That question was put to the user with four options — a message on the failing row, one
message at the foot of the popup, marking the row unopenable instead, and (implicitly, from
`importIntoLibrary`) throwing. The row-level surface was chosen, which is also the one the
app's own idiom already argues for: a cut's error lives with its cut.

**The cause is carried rather than collapsed to a boolean**, because `duplicateProject`
returns null for two reasons that need different sentences. `source-missing` is 159's case;
`write-failed` is storage refusing the new key, which raises the banner too, and telling that
user their data is "missing" would send them looking for the wrong thing. This is
`TapeReadout`'s cause-carrying `TapeError` applied one component over.

**The two are told apart by `storage.available` — the adapter flag, never the `available`
React state**, which is a render behind and is not updated synchronously by `setAvailable`.
Mutation pinned that: swapping them turns the write-failure case red. The same mutation pass
also killed a claim of the round's own — that the read had to sit *after* `setAvailable`. It
does not; that call touches React state and mutates nothing on the adapter, so hoisting the
read changes no behaviour and no test. The comment was corrected to say which half is real,
so a later reader does not preserve an ordering that means nothing while feeling protected by
it. That is the ledger's recurring "a constant whose stated justification doesn't reproduce"
shape, caught this time inside the round that wrote it.

**One clearing rule, as an effect keyed on `open`**, not a reset beside each of the popup's
six close paths — invariant 34's argument, one component over. The per-row error also dies
with its row for free, since it renders inside `projects.map`.

Ten mutations, with both survivors reported rather than hidden. Caught: never reporting (6
red), never clearing on success, dropping the clearing effect, showing the message on every
row (4), one message for both causes (2), always `source-missing`, always `write-failed`,
never reporting from `App` (2), and reading React state instead of the adapter flag. Survived:
the `setAvailable` ordering above, which is why the comment changed instead of the code.

**The browser pass covered what no fake could.** The unit tests drive a stubbed `onDuplicate`
and a fake store, so they pin the wiring; only a real browser shows the real adapter taking
its null branch for a key that is really absent. `localStorage` was seeded with a library
index naming two projects and only one project key written — the state the two-tab case
(**154**) or a hand edit produces. The message appeared under the failing row and not the
healthy one, in `.field-error`'s existing `--alert` colour at 11px, wrapping to two lines
inside the 20rem popup without overflowing it; the banner correctly stayed away; nothing was
written; and both clearing rules held live, including a success on the healthy row clearing
the broken row's message. `docs/browser-verification-duplicate-error.md`. 934/934 tests,
build clean, no schema or storage-layout change.

**What the agreement-test round did (2026-08-31)** — the fifth small round of the day, and
the only one to close a follow-up by rejecting both remedies that follow-up named. **140**
recorded `depthField.agreement.test.ts`'s heaviest case ("rabbets on all four edges plus
crossing dados") timing out at 5,000 ms about one run in four, diagnosed it as legitimately
heavy geometry sitting close to the ceiling, and named two fixes: raise `testTimeout` for the
file, or split the case.

Both treat the cost as irreducible. It was not. The two probe helpers, `stockAtMinFace` and
`removedDepthAtMinFace`, each called `boardSolids(board)` **on every invocation** — and the
test probes 21 cells twice over plus a 96 × 48 converse sweep, so one case made **4,650
calls** to a pure function of a board that never changes inside it, every one returning the
same six regions. Hoisting it to a single call per case changes what the test costs and
nothing about what it checks; the assertions are untouched, and `depthField.ts` was not
edited at all.

Measured inside a full-suite run, which is the contended condition the flake needs — the file
run standalone never reproduced it — the heaviest case went from **1,549–1,690 ms** (a third
of the ceiling) to **11–19 ms** (a fraction of a percent). No `testTimeout` was added: a
per-file ceiling is the tool for work that is genuinely irreducible, and setting one here
would have preserved the waste and hidden the cause.

**Two things reported rather than glossed.** The timeout itself was **not reproduced** this
session — eleven full-suite runs on the unmodified file all passed, consistent with a rate
quoted at ~1 in 4 on a day when the box was running many parallel agents, and not evidence
the flake was imaginary. And the first attempt to demonstrate the fix was a bad measurement:
a background Chromium left over from the previous round's browser pass was taking 262% of
this box's four cores, which inflated whole-suite duration from ~18 s to ~33 s and briefly
looked like the change had made things slower. It had not; the comparison was re-run old
against new under one condition.

**The test was mutated afterward**, because a hoist that quietly broke the assertions would
also be fast and green — and invariant 20 records that this very file's first version passed
with its cover step broken. Four mutations of `depthField.ts`, all caught: `Math.min` for
`Math.max` (3 red), every depth shaved by 1/64 (6 red) — the right-coverage, wrong-number
case invariant 20 exists to warn about — dropping cells covered by a single cut (6 red), and
emitting a cell everywhere (6 red).

The portable lesson goes in the same family as the ledger's long-running one about
plan-supplied text, turned on the ledger itself: **a remedy an entry names is a hypothesis
recorded at diagnosis time, not a prescription.** Both of 140's were reasonable and both
would have turned the suite green. Neither would have noticed the test was doing 4,650 times
the work it needed to. 926/926 tests, build clean, no source change.

**What the turned-label round did (2026-08-31)** — the fourth small round of the day, and
the first of them with anything a user can see. Follow-up **92** had been open since the
sheet-nesting round with two unrelated halves, and both are closed here.

The first half was structural. `` `${formatLength(length)} × ${formatLength(width)}` ``
appeared verbatim in the placed-part path, the unplaceable-part path and — unnamed by 92,
but the same expression over a `SheetStock` — the sheet-size label, with nothing pinning
that the three stayed in agreement if one were ever edited alone. `nesting.ts` imports
`formatLength` in the first place so that one dimension cannot read differently in two
places on one printed sheet; three spellings is that guarantee held by convention rather
than by construction. It is now `formatDims(length, width, precision)`, taking two numbers
rather than a `Board` so the sheet-stock caller can share it. No test came with it,
deliberately: two spellings that must agree needed one pinning them, one spelling does not.

The second half was the user-visible one. `PlacedPart.turned` existed in the data and was
asserted in tests, but nothing on a rendered sheet said it in words, so a near-square
rectangle could not be told apart from a transposition of the printed dimensions. Four
options were put to the user — a word, a symbol, printing the placed footprint instead, and
a corner tick with a legend — and the word was chosen. A turned part now reads
`23" × 24" turned`, and its key-list entry `1. Cleat — 5" × 6" turned`.

**The word rides on `PlacedPart.dims` rather than being concatenated in the panel, and that
is invariant 19 rather than tidiness.** `SheetLayout` hands `[name, dims]` to `fitLabel` and
then draws those same two strings; a panel-side concatenation would measure one string and
draw a longer one, and every unit test would still pass — the tests assert the arithmetic,
not the render. It is appended and never a transposition, so the pair still matches the
cut-list row for the same board; the test that pins that now also asserts the swapped pair
is absent, since a whole-string `toBe` would go on passing if a future edit swapped the
numbers and kept the suffix. An unplaceable part never gets the word: it fit no sheet in any
orientation, so it was never placed and has no orientation to report.

**The browser pass earned its keep, and would have earned more against the option not
chosen.** `SheetLayout` has no panel tests at all — its only coverage is `buildNesting`'s
unit tests and this pass — and the change lands on invariant 19's arithmetic, whose failure
mode is invisible by construction: `labelWidth` is characters × `CHAR_W`, and a glyph with a
different advance makes that number unrelated to the render while everything stays green.
Measured in Chromium: ASCII letters, digits, `"` and the non-ASCII `×` all advance 12.0345
at the applied 20px, against `CHAR_W`'s 12.4 — an over-estimate of about 3%, the safe
direction its own comment says it is rounded up for. The rejected symbol option is exactly
what that measurement exists to catch. All three label tiers were driven (`full` turned,
`full` unturned, `index` via the key list) and no label exceeded its rectangle; the longest,
at 192.6, sat in a 250-wide box. `docs/browser-verification-turned-label.md` has the tables.

The accepted cost is seven characters, so a turned part reaches a smaller label tier sooner
than an unturned one. That has a residue, filed as **161** rather than fixed: the `name`
tier prints neither dimensions nor the word, so it is the one tier where a turned part still
says nothing. The remedy — demote a turned part from `name` to `index`, where the key entry
carries everything — is a legibility judgement about mid-sized parts, and the round's design
question had already been asked and answered. Mutation: never appending (2 red), always
appending (3 red), transposing inside `formatDims` (7 red). 926/926 tests, build clean, no
schema change.

**What the gesture-flags round did (2026-08-31)** — the third small round of the day, and
the one with the least user-visible surface: nothing about the app changes, and the defect
it closes was only ever reachable in tests and in a browser path nobody had hit. Follow-up
**148** had the diagnosis, the reproduction and the named remedy already written down, so
there was no spec and no plan — the same shape as the day's first two rounds.

`store.ts` held `gesturing` and `gestureSnapshotTaken` as `let` bindings in the closure
`create()`'s factory opens, not as fields on the store. Everything else that must not
outlive a document — the document, the history, all three held points, the tape axis —
is state, and `replaceDocument` rewrites it; these two were the exception it could not
reach. So a component that unmounted **while a gesture was open** left `gesturing` true for
the rest of the session, and invariant 4's lazy snapshot then skipped every undo snapshot
from that point on. The symptom is not an error: it is missing undo entries in code that
never opened a gesture, which reads as a defect in whatever runs next. In RTL, where
`cleanup()` tears the tree down between tests and jsdom fires no blur on unmount, "whatever
runs next" is every later test in the file.

The fix is the first of the two remedies 148 named, and it named it the better one for a
reason worth restating: a flag reset by convention at every call site is the same shape as
the held-point clearing rules invariant 24 had to enumerate, and what makes those
enumerable at all is that they live in the state. The entry attached a precondition to it —
`beginGesture`/`endGesture` cost no re-render precisely because the flags were outside
state — and that was checked rather than argued: every `useStore` call site in `src/`
passes a selector and none names either field, so the move costs one `set()` at each
gesture boundary (focus, blur, gizmo mousedown and mouseup — never per frame) and re-renders
nothing. The fields are public by necessity and private by intent, and `StoreState`'s
declaration says so.

**The interesting part of the round is the test, and it is a 155 lesson applied
prospectively rather than learned again.** The obvious test — assert `gesturing === false`
after `replaceDocument` — cannot fail: the field initialises false, so it passes with the
reset deleted. The test written instead leaves a gesture open, replaces the document, edits,
and asserts `past` grew; with the flags left standing the edit coalesces into a snapshot
nobody took and `past` stays empty. Mutation confirmed it turns **7** tests red, six of them
the contamination crossing into later tests — the reported symptom, reproduced from the
other side.

**Two mutations survived, and reporting them is the point.** Deleting
`gestureSnapshotTaken: false` from `replaceDocument` passes 137/137, because `!gesturing`
short-circuits the snapshot test and `beginGesture` clears the flag regardless; it is kept
as symmetry with `endGesture` — "the gesture is closed" said once, wherever it is said —
and not claimed as covered. `takeSnapshot = gesturing` can be written `= true` with nothing
observing the difference, for the same reason and pre-dating this round. Both semantic
mutations — the `gesturing` reset, and persisting `gestureSnapshotTaken` out of `edit()` —
fail loudly. 924/924 tests across 35 files, build clean, no schema change and no storage
change.

Two comments were corrected rather than left to drift. `Gizmo.tsx`'s mid-drag guard called
`gesturing` "the store's private flag" and said a leak lasts "forever"; both are now false,
and the guard stays primary anyway, since nothing about a mid-drag unmount implies a
document is about to be replaced. `App.test.tsx`'s `.blur()` workaround was **kept** — the
reviewer who confirmed the leak also confirmed the blur was legitimate rather than masking,
because it ends the test in the state a real browser would end in, which is true no matter
where the flag lives.

**What the id-uniqueness round did (2026-08-31)** — the second small round of the day, and
like the first it had no spec: follow-ups 97 and 131 had the remedy written down, and 131
explicitly deferred to "whichever round closes 97", so closing either alone was ruled out
before the work started.

The gap was that `validateBoard` minted an id only when one was **missing**. Two boards
arriving as `id: 'a'` both kept it — and by the sheet-nesting round that had become
load-bearing without anyone noticing: `buildNesting`'s tiebreak (`a.id.localeCompare(b.id)`)
needs a total order or the layout can reorder between renders, and `SheetLayout` keys its
groups by board id. Guides had the same exposure by a different route, where a duplicate id
makes `removeGuide` delete two rows at once. Only reachable through Import, which is the
only door a hand-edited or badly-merged file comes through.

**The rule was already in the file.** `validateCuts` had been re-minting a duplicate cut id
since the joinery round; it just had it inline and nobody had given it a name. So the round
is an extraction rather than an invention: `takeId(raw, seen)`, called by all three
validators, with `seen.add` **inside** it — a call site that forgets that turns the whole
rule into a no-op, and no test of that call site's own behaviour would see it.

Two design points were decided rather than inherited. The first is that it is a threaded
`seen` set rather than a `dedupeIds` pass beside `dedupeNames`, which is the symmetric-looking
option and the wrong one: a name needs a replacement computed *from* its siblings, which is
precisely why `dedupeNames` cannot live inside `validateBoard`, whereas an id needs nothing
from them but "is this taken". A second pass would have left two deciders for one field. The
second is that cut ids stay scoped **per board** while board and guide ids are per document —
`Properties.tsx` keys `CutRow` by cut id within one board, so two boards may each carry a cut
called `c1` and neither is wrong.

What makes re-minting the later duplicate safe is a property of the schema rather than luck,
and it is written into invariant 33 so it can be checked when it stops being true: nothing
inside a document references a board or guide id. `Board.cuts` is inline, `GuidePoint` is
`{ id, at }`, and every id lookup in the app reads runtime state set after a load. A future
field pointing at a board BY ID would turn this single expression into a two-pass rewrite.

**Four mutations, all caught.** `takeId` returning `raw` unconditionally (4 red), `seen.add`
deleted (4 red), re-minting *everything* (9 red), and cut ids sharing one document-wide set
(3 red). The third is the one worth keeping: re-minting every id passes every distinctness
assertion just as well as the correct rule does, and would quietly rewrite the ids in every
file that was already correct — so there is a test whose whole job is to assert that an
already-distinct document comes back untouched, and the others pin the surviving id by its
literal fixture value rather than by counting the set.

923/923 tests across 35 files, `npm run build` clean. No schema change: `CURRENT_VERSION`
stays 6, because an id repair is a normalisation in the same family as the name and material
fallbacks, not a migration.

**What the switch-token round did (2026-08-31)** — no spec and no plan; both remedies
were already written down in the ledger as follow-ups 157 and 158, which is why this
went straight at the code. It closes the project library round's own two loose ends.

**157 — one shared in-flight token.** The four handlers that adopt a new active project
are all async before they mutate, so two can be out at once and adopt in either order.
The library round guarded only `openProject`, on the ruling that it was the one path a
user could double-click. Executing the fix turned up three things the ledger entry did
not say.

The first is that the shipped guard was not merely narrow, it was the **wrong shape**.
It was a boolean that DECLINED the second click — so a user who clicked row A, reopened
the caret and clicked row B ended on **A**, the row they did not choose. That is the
same casualty the entry was filed about, arriving by the other road. Worse, the test the
entry itself specified — "two rows clicked and resolved out of order" — is unreachable
under a decline, because the second click never issues a `loadProject` at all. The
ledger had specified a test its own code could not run. So the guard was deleted rather
than generalised, and the rule became one sentence: **the last handler to start owns the
outcome.**

The second is that the token check alone did not fix the thing it was supposed to fix.
A superseded `onNewProject` had already let `createProject` move the index's `activeId`
to the project it wrote, so abandoning the adoption still left the persisted id on a
document the user was not looking at. `browser.ts` had already ruled on exactly this for
`duplicateProject` — an implicit activate "leaves the trap armed for the NEXT caller" —
and `onNewProject` and `importIntoLibrary` **were** the next callers. Both now pass
`{ activate: false }` and call `setActiveProject` themselves after the check, so moving
the persisted id and adopting it are one step on one side of it. `onDeleteProject`
cannot be made to do this (its index write is intrinsic — the project is gone and a
replacement must be named in the same write), so it keeps a narrower guarantee, written
down as follow-up 160 rather than left as a silence.

The third is small and was decided rather than inherited: the bump sits *before*
`openProject`'s `id === activeId` early return, so clicking the already-open row while a
switch is out means "stay here" and cancels it. Uniform last-click-wins is one sentence.

**158 — a `tsc` receipt instead of a review comment.** The pending autosave write was
`{ id, doc, timer }`, and invariant 29's matched-pair requirement was doc-enforced only:
rewriting the flush to `storage.autoSave(activeId, p.doc)` reintroduced exactly the
forbidden mismatch and passed all 51 `App.test.tsx` tests. The record is now
`{ write, timer }`, where `write` is a thunk built inside the autosave effect — the one
scope where `activeId` and `doc` are each other's counterpart by construction, because
the effect reran for exactly those two values. The flush has no id and no document, so
the forbidden line does not compile. A branded pair type was considered and dropped: it
relocates the mismatch (`projectWrite(activeId, p.doc)` is still constructible) and
costs a `StorageAdapter` signature change across a dozen test call sites. The other half
of 158 was comment-only — `App.tsx` claimed "ONE RULE FOR ALL FOUR HANDLERS" about
reporting the storage verdict, which is false for `onDuplicateProject`, and the comment
now states the rule and its limit. Flipping `_available` there was rejected: the store is
working, one project is simply gone, and the banner would be lying. What that leaves —
a failed duplicate being silent — is follow-up 159.

**Everything here was mutated before it was believed**, which is the project library
round's own lesson (follow-up 155) applied to its own leftovers. Deleting `openProject`'s
supersede check turns both new App tests red; making `onNewProject` read the token
without bumping it turns the first red; the `activate` contract is pinned against the
**real** adapter in `browser.test.ts` and mutated in both directions. That last choice
was forced: `App.test.tsx`'s fake `createProject` took one parameter and activated
unconditionally, so an assertion about the persisted active project written against it
would have passed for reasons unrelated to the change. That is the **sixth** divergence
between the App fake and the real adapter, after the five follow-up 156 enumerates; the
fake was taught the parameter rather than the divergence being left silent.

916/916 tests across 35 files, `npm run build` clean. No schema change, no storage layout
change, nothing user-visible except that the project you finish on is the project that
reopens.

**What the project library round did**, design in
`docs/superpowers/specs/2026-08-14-sloyd-project-library-design.md` (amended mid-round —
see §2.2 below), browser pass in `docs/browser-verification-project-library.md`. Opened
2026-08-14 by the user: *"There doesn't seem to be a clear way to store, switch, or create
new projects."* That was an accurate reading of the app, and this round makes it false.
Sloyd had exactly one project and nothing said so: `sloyd.autosave.v1` was the whole of the
user's persistent state, the only way to start a second project was to empty the first, and
Import replaced what was on screen behind a `window.confirm`. There are now an index at
`sloyd.library.v1` and one `sloyd.project.<id>` per project, with a caret beside the
toolbar's project-name field opening a list that switches, creates, duplicates, deletes and
imports. The seam had anticipated this — `StorageAdapter` already declared `listRecent()`
and a `capabilities.recentFiles` flag, and the browser adapter answered `[]` and `false` to
both; much of the round is making those honest.

**Why the project id lives in the index and not the document — the decision the whole
layout hangs off.** A project needs an identity that survives renaming, and `SloydDocument`
has a `name` and no `id`; keying the library by name breaks the moment two projects share
one, which the app cannot prevent and should not try to. The id is therefore minted by the
library and stored **only in the index**, so the document gains no field and
`CURRENT_VERSION` stays **6**. That is a deliberate reading of the rule that a version bump
exists for the refusal gate at the far end, applied by checking what a *lost* id would
actually cost: a `.sloyd` file carries no id, so importing one into any build produces a new
library entry — which is not v5's wrong number and not v6's silent data loss, it is the
behaviour you would want from an import anyway. Neither bump argument reaches this field, so
no bump. The payoff is stated in the status section and is large: **rolling back past this
round costs nothing at the document level**, which is not true of the two rounds before it.

**Two things now carry a version, and they are separate on purpose.** `migrateDocument`
versions the *document*; nothing versioned the *arrangement of keys the documents sit in*,
because until now there was one key and no arrangement. `layout: 1` in the index is that
version. They move on their own schedules because they change for unrelated reasons, and a
`.sloyd` file written by this build is byte-identical to one written before the library
existed.

**Why adoption verifies before it commits.** `sloyd.autosave.v1` *is* the user's project on
a pre-library build — no server-side state, nothing to restore from — so an adoption path
that orphans that key destroys real work and the round has no way to apologise for it. The
order is therefore: read the legacy key, migrate it, write `sloyd.project.<id>`, **read that
key back and confirm it parses**, and only then commit the index. Write new, verify, commit;
never overwrite in place. If the verify fails, the index is not written, the legacy key stays
authoritative, the session runs the pre-library path, and adoption is simply retried on the
next boot — since the absent index is the only thing that triggers it. **A failed adoption
must degrade to *today's app*, not to an empty one.** And the old key is never deleted: it
costs a few kilobytes and it is the entire rollback story, so the adapter carries a comment
saying so at the point where deleting it would be natural. All of that is invariant 30 and
31; the browser pass confirmed the byte-identity of the legacy key in all four of its
adoption cases, comparing against a pretty-printed seed so that an equivalent-JSON rewrite
could not pass as no rewrite.

**§2.2 was amended mid-round, and the amendment is the round's most important correction
(R7).** The spec said adopt "when `sloyd.library.v1` is absent"; the implementation
broadened that to "absent **or** unusable", which meant a `layout: 2` index naming real
projects would be silently rewritten to a layout-1 index holding the stale pre-library
document. The argument that settled it is an appeal to a rule the codebase already had: **the
document layer refuses a `version` it does not understand rather than guessing at it — that
is exactly what the v6 bump bought — so the storage layer owes the same refusal to a `layout`
it does not understand.** Adoption was narrowed to the spec's literal words and the spec was
amended in the same commit, evidence governing over authored plan text. A present-but-unusable
index now writes nothing and degrades to a genuinely read-only legacy session with the storage
banner showing (R16 — the first cut of that branch left `available` true, so the app claimed
"Saved locally" while writing nowhere). Two neighbouring branches were then enumerated rather
than discovered later: an index that parses but names a missing project falls back to another
loadable one, and one with `projects: []` creates a fresh `Untitled` — **never a re-adopt**,
for one reason, that an index existing means adoption already happened and the legacy
document is stale by definition.

**Why the menu's Escape sits outside `App`'s single keydown effect.** Invariant 27 requires
every **window-level** shortcut to live in that one effect and any new `window` listener to
take the cut-list-open flag explicitly. The menu's Escape is bound to the menu's **own
subtree** and its outside-click listener is mounted only while the menu is open, so neither
is window-level in invariant 27's sense: the hazard that invariant exists for is a listener
that cannot tell which subtree an event came from, and a listener scoped to `root` can. The
positive reason not to route it through `App` is that doing so would mean threading menu
state upward and re-deriving a `cutListOpen` guard. That guard's job is to stop a shortcut
acting on a hidden subtree — and by the time the cut list could be open, the popup's own
close-on-focusout has already closed it, since opening the sheet is a toolbar click that
moves focus out of the popup first. Worth recording that the *first* version of this comment
overclaimed: it said the popup was provably unreachable behind the cut list, and it is not —
Tab out of the open popup to the Cut list button and press Enter, and the resulting `click`
fires with no preceding `pointerdown`, which the outside-click handler never sees. No stuck
state results, because focusout closes it during that same Tab; but the closing is doing real
work there rather than being a formality, and the comment now says so.

**Why the ARIA menu roles were dropped rather than backed with roving tabindex (R19).** The
first cut claimed `role="menu"` with generic `div` wrappers inside it, plain buttons as
descendants, a bare `div` divider and no arrow-key navigation — so assistive technology in
menu-navigation mode might not expose the duplicate and delete controls at all, defeating the
keyboard-reachability constraint at the semantic layer even though the DOM and the CSS were
right. The choice was between implementing the full pattern and dropping the claim. **Dropped
it:** a row carries a name plus two independent actions, which is grid-shaped rather than
menu-shaped, and the full menu pattern is more machinery defending a role this popup does not
need. Plain buttons in DOM (Tab) order are the honest interaction, `aria-expanded` stays on
the caret, `aria-current` marks the open project the way a nav landmark would (not
`aria-checked`), and close-on-focusout was added to cover the Tab-out that no pointerdown
accompanies. The browser pass then had to earn that back: Tab order was walked in both
directions, both row controls were reached and operated by keyboard alone, and a full two-step
delete was armed and confirmed without a pointer.

**Two more decisions stated rather than left implicit.** Import's `window.confirm` is
**retired**: it existed because the outgoing document was about to be destroyed, and once
every project autosaves to its own slot nothing is destroyed by opening another one — so
Import, New and picking a row all switch without prompting, which is written down precisely
because inheriting the confirm by analogy is the obvious thing to do and would be wrong. And
delete is a **two-step inline confirm** rather than a native dialog — the app throws exactly
one native dialog today and this round retires it, so adding a second would move against that;
keeping the confirmation inside the row also keeps the project's name visible while you
confirm, which is the fact you actually need. Deleting the active project switches to the most
recently saved remaining one; deleting the last immediately creates a fresh `Untitled`, so
there is never a no-project state and no component has to render one.

**The bug that reached the fix round, and why it was invisible (R21/R22).** `createProject`
had a hidden side effect — it set the stored `activeId` — which two of its three callers
wanted and `duplicateProject` did not. After duplicating, the stored `activeId` moved to the
copy while React's `activeId`, the on-screen document and the menu's `aria-current` all stayed
on the original: nothing looked wrong, and the **next boot opened the copy**. It was fixed at
the adapter by making the side effect explicit in the signature —
`createProject(doc, { activate })`, so every call site states which it means — rather than by
patching `duplicateProject` to restore the prior id, which would leave the trap armed for the
next caller. The reason no test caught it is R22 and is the more useful half: `App.test.tsx`'s
fake `duplicateProject` never touched `activeId` where the real adapter did, so the fake could
not model the bug. The browser pass checked the fix at the byte the bug lived in — duplicate,
reload, and read `activeId` out of the index — rather than at what looked selected.

**Six distinct plan-supplied tests in this round could not fail, and that belongs in the
record.** (*Distinct* is load-bearing: the ledger's own running count calls R18 the sixth
instance, which it is only because the dep-array observation was logged twice — as a Task 4
deferred minor and again as R17 — so R22 is the seventh ledger entry and the sixth distinct
test. Both counts are right; follow-up 155 carries the derivation, because a bare number
copied into several homes is 146's shape.) The
repo already tracks this failure class — invariant 23 is the canonical case, and CLAUDE.md's
"code and justifications supplied verbatim by a plan have been wrong" chain is the ledger —
but six in one round is the sharpest single data point in it, and one of the six was hiding a
real shipped bug rather than merely being weak. Enumerated in follow-up 155; in brief: the
write-verify-commit ordering survived being inverted (22/22 green), the byte-identity
guarantee survived an equivalent-JSON rewrite of the key it protects, "a background delete
leaves the open project alone" survived an early return that made it vacuous (55/55), the
switch-race test passes with `activeId` removed from the dep array, the
`libraryAvailable: false` gate survived being flipped to `libraryAvailable ||` (all 889), and
the App fake's `duplicateProject` diverged from the real one in exactly the field R21's bug
lived in. Five were found by a reviewer mutating the code and re-running; the sixth by asking
why a known bug had produced no red. The pattern is narrower and more actionable than "write
better tests": **a test whose subject is an ordering, a refusal, or a "cannot exceed" property
must be mutated before it is believed**, because all three shapes admit a test that observes
the end state and cannot see the step that was skipped.

**The autosave race, and a correction to how it is prevented (R17).** If the active project id
lived inside the adapter, a debounce armed while project A was open would fire after a switch
and write A's document into B's slot — real, silent data loss. So the id is an explicit
argument, `autoSave(id, doc)`. The plan said the `activeId` entry in the effect's dependency
array was what closed the race; mutation testing showed that is false — with `[doc]` alone
the race test still passes, because the id is captured in the same closure as `doc` and `doc`
changes on every switch, so the effect's existing cleanup clears the pending timer before the
new one arms. The dep entry is nevertheless load-bearing, for a different reason found in the
same investigation: there is exactly one path where `activeId` changes and `doc` does not —
the restore effect's edit-wins branch — and without the entry that adoption never re-arms
autosave, killing every save for the session while the indicator still reads "Saved locally".
Both halves are now invariant 29, written so a future reader who deletes the entry because
"the race doesn't need it" is warned off.

**The write-verify-commit ordering ended up in one primitive because it was on its way to
three (R10).** `adopt` and `addUntitledProject` each carried a copy and `createProject` was
about to add a third; a safety rule written out three times is a rule that holds in two places
after the next edit. It is now `writeVerifiedProject`, called by all three — invariant 31. The
same seam carries the refusal (R13): a mutating operation reads the index through
`readIndexForWrite` and refuses when it is unusable, rather than trusting every caller to
check `libraryAvailable` first, because a convention that has to hold in `App.tsx` to protect
`localStorage` is not a seam. `deleteProject` refuses before touching the project key itself —
a partial delete is worse than no delete.

**What the browser pass confirmed and what it could not.** All five adoption cases passed,
including the two the tests can only approximate: a v1-era document migrating *before*
adoption (asserted on the payload — rotation 270 → 90 and `standing: true` → `on-edge`, since
invariant 11's failure mode is a legal-but-wrong value that looks fine in any render), and the
refusal gate, where a `layout: 2` index left every byte untouched, the caret was absent from
the DOM, the storage banner rendered with its real text, and — beyond the brief — an edit made
in that degraded session still wrote nothing anywhere after the debounce elapsed. Switch,
duplicate-then-reload, all three delete shapes and two imports were driven for real, with
every result read out of `localStorage` rather than judged from the screen. Zero console
errors throughout. What it could not reach: a genuinely quota-full `localStorage` (153), two
tabs sharing one origin (154, a materially new situation this round creates and nothing was
designed for), any browser but Chromium, any window size but one, and touch input. Two
cosmetic findings were recorded rather than fixed (151, 152).

**What the snap-move round did**, design in
`docs/superpowers/specs/2026-08-02-sloyd-snap-move-design.md`. Chosen 2026-08-02, after
the sheet-nesting round shipped and production caught up to `master`. Point-to-point
board placement, and the first thing in six rounds that is not about the cut list: with
the Move tool active, hovering the viewport marks the single nearest *snap point* — a
board corner, an edge midpoint or a face centre — within a pixel radius of the cursor;
clicking it grabs it; clicking a point on another board moves the grabbed board so the
two points coincide exactly. No button is held between the two clicks, which is the
whole payoff of click-move-click over press-drag-release: the camera stays fully usable
mid-move, so you can orbit around to find the face you are aiming at and the grab
survives it.

- **26 points per board, and the volume centre is deliberately not the 27th.** A board
  is always an axis-aligned box — `rotation` is only 0 or 90 about Y and `posture` merely
  names which dimension points up — so its candidates are exactly the 3×3×3 lattice of
  `{min, mid, max}` on each world axis, read off `position` and `boardExtents`. There is
  no arbitrary transform to invert and no oriented bounding box. The count of axes
  sitting at `mid` is what names the kind, out of the same loop rather than from a
  separate classification: none is a corner, one an edge midpoint, two a face centre.
  Three would be the volume centre, and `boardSnapPoints` skips it — it is the one
  lattice point that floats inside the solid where nothing draws it, so its marker would
  hang in mid-air with no feature under it, which is the opposite of an inference
  indicator's job. All 26 are distinct for any board with non-zero dimensions, so no
  de-duplication step exists to go wrong.
- **`SnapOwner` is the one decision in the round that outlives the round.** The picker
  consumes `SnapPoint[]` and never sees a `Board`, and a `SnapPoint`'s `owner` is a
  discriminated union (`{ type: 'board'; id: string }`) rather than a bare board id.
  At that point there was exactly one member, which made the union look like ceremony
  until you looked at the named follow-ups: a guide point is a bare position the user
  placed, a guide line contributes its endpoints and its intersections with other guides,
  and the tape measure's anchor was expected to be transient and owned by the tool itself.
  None of those belongs to a board. With a bare id, every one of them would have to reopen
  the picker's signature — and the cheapest shortcut at that moment would be to synthesise
  a fake `Board` to carry a guide point, which would put a lie in the document layer.
  Taking `SnapPoint[]` cost nothing and made each follow-up a new *provider* instead.
  The cut-aware points deferred in §8 landed the same way: dado shoulders are a second
  provider over the same board, not a different picker (follow-up 99). **The
  guide-points round then added the second member and settled two of those predictions,
  one of them the other way**: guides are indeed a provider and the picker's signature
  never moved, but the tape's anchor turned out to need the *store* rather than the tool
  (it holds a captured world position, so it needs invariant 24's clearing, which a
  `useState` in the component cannot get), and guide lines were dropped outright
  (follow-up 130). The widening also has a cost this bullet could not foresee — see
  invariant 26.
- **Screen space, not raycast-first — chosen against the cheaper option for a concrete
  reason.** The obvious approach is to raycast the board under the cursor and offer only
  that board's points; it is cheaper and it disambiguates for free. It is also wrong,
  because **a corner silhouetted against empty space has no board under the cursor at
  all**. Raycast-first would make exactly the corners that are easiest to see the
  hardest to hit, which is the reverse of what the tool is for. `pickSnapPoint` instead
  projects every candidate to canvas pixels and takes the nearest within `PICK_RADIUS_PX`,
  breaking ties by depth. `project` is a **callback, not a camera**, which is what keeps
  the module free of THREE and therefore unit-testable — the repo's rule that the r3f
  viewport is verified by driving a browser still holds for how the tool *feels*, but
  which point is nearest is arithmetic, and arithmetic does not need a browser. The same
  argument covers occluded candidates staying pickable: from some angles the silhouetted
  corner *is* the occluded one (follow-up 104).
- **The move is one subtraction through `updateBoard`, and is deliberately unsnapped.**
  `position += target.at − grabbed.at`, applied through the existing action, which earns
  undo, autosave and gesture coalescing without a line of new bookkeeping. It is **not**
  rounded to `SNAP_INCHES` — see invariant 25 for why that is the opposite of what
  `Gizmo.tsx` correctly does. Two guards sit in front of the edit and both have named
  failure modes rather than being defensive habit: a **zero-delta guard**, because
  `edit()` unconditionally pushes an undo snapshot and clears redo, so a no-op move would
  leave a no-op undo entry (invariant 4) and silently wipe the redo stack; and a
  **self-snap guard**, deliberately redundant with `MoveTool`'s candidate filter, which
  already withholds the grabbed board's own points so the case draws no marker and cannot
  be clicked. The filter makes the rule true of the UI; the guard makes it true of the
  action. Snapping a board's corner onto its own opposite corner is a legal subtraction —
  it translates the board by its own length — and never what a person means.
- **`tool` and `grabbed` live in the store, which departs from `shortcutsSuspended`'s
  reasoning on purpose.** Both are view state beside `selectedId`: outside the document,
  outside the undo stack. CLAUDE.md's existing text says `shortcutsSuspended` is
  prop-drilled from `App` because putting one flag into shared state *"to save one prop
  would move it into the app's shared state for no gain"* — that reasoning is still
  correct there and does not reach here. `tool` has four consumers at three different
  depths: `Toolbar` renders the pair, `Viewport` hides the gizmo, `MoveTool` decides
  whether to listen at all, and `BoardMesh` (via one prop) stops selecting. Threading one
  flag to four places through two levels is the worse trade, and the store already holds
  exactly this category of state. Read the two as one rule applied to two different fan-
  outs, not as a contradiction.
- **Four existing behaviours had to be gated, and none was hypothetical.** Board
  click-to-select (the commit click lands on a board having travelled ~0 px, so it passes
  the slop test and the panel jumps to the board you just dropped onto); click-to-deselect
  via `onPointerMissed` (cancelling a grab in empty space would clear the selection, and a
  modal tool must not change selection as a side effect); the gizmo, whose handles sit
  over the very board whose corner you are trying to grab and which captures the pointer
  first, so it is not rendered in move mode; and Delete/Backspace, which would delete the
  board being carried. `OrbitControls` needs **no** gate — a drag past
  `CLICK_DRAG_SLOP_PX` is not a click — and that is the payoff that justified
  click-move-click over press-drag-release.
- **The design's §5.5 was corrected during implementation (`88fd8e1`), and the corrected
  version is both cheaper and more correct.** The design originally said `Escape` would
  be a *new* `window` listener joining the standing list of shortcuts that must take the
  cut-list open flag explicitly. It is not. All three keyboard bindings — `M`, `Escape`
  and the Delete guard — went inside `App`'s **existing** keydown effect, which already
  early-returns on `cutListOpen` at its top. That is not merely one fewer listener: it is
  the behaviour the round actually wants. Pressing Escape while reading the cut list must
  close the sheet and leave any grab behind it untouched, which is exactly what the
  existing guard produces, and which a second listener would have had to re-derive and
  could drift from. Below that guard, Escape backs out one level at a time — drop the
  grab if there is one, otherwise leave the tool.
- **Three off-palette colours, with the user's explicit approval.** Corner green
  (`#2e9e5b`), edge-midpoint cyan (`#22b8d4`), face-centre violet (`#8a5fd0`), each with
  a light ring (`#f5f2ec`) because a flat fill legible on the near-white ground is not
  reliably legible on walnut. CLAUDE.md records brass as *"the one live colour in the
  app"*, and these break that deliberately: an inference marker is transient chrome, not
  part of the model, and it has one job — telling you which *kind* of point you are about
  to snap to before you commit. Shape cannot carry that at the ~9 px a marker must be to
  sit on a corner without hiding it; hue can. All three are cool and saturated against a
  palette that is entirely warm and desaturated, so they read as not-part-of-the-model
  rather than as a clashing member of it. Browser-settled in the sense of follow-up 60,
  not test-settled.
- **Known, deferred, and verified in a real browser** — see
  `docs/browser-verification-snap-move.md` for Task 9's pass (marker colour and
  legibility for all three kinds on all three woods, screen-constant marker size across
  zoom, a silhouetted corner, a deliberately constructed occluded corner, exact
  coincidence read out of `localStorage` rather than judged by eye, an off-grid move
  confirming no 1/16" rounding, one `Ctrl+Z` reverting a whole move, all four gates, and
  the cut-list Escape interaction) and `docs/follow-ups.md`'s "From the snap-move round"
  section (99-108) for the deferrals and the round's own two lessons: a plan-supplied
  test whose *fixture* put two boards at one default position so the delta was
  legitimately zero — the seventh instance of that chain, and the cleanest one, because
  the implementer stopped rather than editing the assertion — and a verification report
  that claimed broader marker coverage than it had checked, closed by taking the missing
  screenshots rather than by narrowing the prose.

**What the selected-board grabs round did**, design in
`docs/superpowers/specs/2026-08-03-sloyd-selected-board-grabs-design.md`. Chosen
2026-08-03, immediately after snap-move deployed, because the tool as shipped offered
**every** board's snap points as grab candidates — and boards in a real project touch,
which is what the tool is *for*, so two of them routinely share a corner and
`pickSnapPoint`'s depth tie-break silently decided which board was about to move. The
tie-break is deterministic but invisible: the marker sits at a position both boards
share, so nothing on screen said which one it named. Before a grab, the candidates are
now the **selected** board's points only; after a grab, the target set is unchanged.

- **The asymmetry is the design.** Two coincident *target* points produce the identical
  delta, so which one wins is unobservable — the board lands in the same place either
  way. Two coincident *grab* points name two different boards. Only one side is harmful,
  so only one side is restricted, and restricting targets "for symmetry" would be
  actively wrong: the board being moved is by definition the selected one, so a
  selected-only target set would leave nothing to snap **to** (follow-up 110).
- **Two sets, not one set with a filter.** `MoveTool`'s memo now branches: no grab →
  the selected board's points (empty when nothing is selected); grab live → unchanged,
  every board's points minus the grabbed board's own. The dep list gains `selectedId`,
  which is invariant 15's exact failure mode and would have looked like it worked.
- **The grab must not survive the selection moving.** Written at `edit()`'s `selection`
  callback rather than at each caller — `addBoard` and `duplicateBoard` both select what
  they create through it, so a grab plus **+ Add board** was a live path to the state
  this prevents — plus `selectBoard`, plus a redundant refusal in `commitSnapMove`. See
  invariant 24's second list: this clears a grab because the *user retargeted the tool*,
  not because the world moved under a captured position.
- **A toolbar hint, and the Move button stays enabled.** *Select a part to move*, shown
  when `tool === 'move' && !selectedId`, because with nothing selected nothing is
  markable and the tool otherwise reads as broken rather than as waiting. Disabling the
  button was rejected: it takes a control away to explain a state, and it would need its
  own rule for the selected board being deleted mid-tool — which the hint needs no rule
  for, since `deleteBoard` already clears both and the app lands in the hinted state.
- **Known, deferred, and verified in a real browser** — see
  `docs/browser-verification-selected-board-grabs.md` and `docs/follow-ups.md`'s "From
  the selected-board grabs round" section (109-118). That pass found **no defect**, and
  it changed the repo's browser method in two ways worth reusing: the projector is the
  app's own `project()` run against the live r3f camera (reached through the Vite dev
  server's module graph) rather than a re-derivation, and every interaction backing a
  recorded result was real `page.mouse`/`page.keyboard` input rather than a synthetic
  `PointerEvent` — which closes half of follow-up 106 and leaves touch/pen open. 115 also
  records how that second half was earned: the pass started synthetic, review caught the
  report claiming otherwise, and the fix was to re-drive the affected checks under real
  input rather than to narrow the claim.

**What the cut-aware snap points round did**, design in
`docs/superpowers/specs/2026-08-03-sloyd-cut-snap-points-design.md`, browser pass in
`docs/browser-verification-cut-snap-points.md`. Chosen 2026-08-03, closing follow-up 99
ahead of the guides round that had been picked a day earlier. A dado's shoulders are now
snap points, which closes the operation the Move tool most obviously exists for: cut a
dado in a side panel, grab the shelf's end corner, click the inside corner where the dado
floor meets its shoulder, and the shelf seats exactly instead of being snapped to a face
centre and nudged. No schema change — `CURRENT_VERSION` stays 5 — no new tool, no new
document state, no new store field, no new UI surface.

- **The governing constraint is not new, and it decides everything.** *A marker must sit
  on a feature that is actually drawn.* That rule was already written twice in this repo:
  the snap-move design excludes a board's volume centre because it floats inside the solid
  where nothing draws it, and invariant 16 is the same rule for edges, which is why
  `boardEdges` exists rather than per-solid `EdgesGeometry`. Applied here it rules out
  three tempting shortcuts. **Deriving from `boardSolids`** — which follow-up 99 itself
  pulled toward, saying *"`boardSolids` already yields them"* — is wrong for exactly the
  reason invariant 16 already litigated: the canonical dado leaves three abutting solids
  across a continuous uncut face, so the solids' corners include phantom seam corners that
  correspond to no real feature. Solid corners are not the shape's corners. **Reusing the
  3×3×3 rule verbatim on the cut's box** is wrong because the cut's mouth is an *opening*:
  its face centre and the edge midpoints spanning it hang in void. And **offering points
  unconditionally** is wrong because two cuts can overlap and the shallower one's floor may
  no longer exist.
- **A cut DEFINES up to 15 points and OFFERS those touching remaining stock.** The floor
  rectangle contributes all nine combinations of `{min, mid, max}` on the two in-plane
  axes; the mouth contributes only its two shoulder lines, six points, because its middle
  row spans the opening. A plain dado offers all 15. **A rabbet offers 12**, because its
  flush end has no shoulder — and that falls out of the filter with **no `cutLabel`
  branch**, which is the cleanest evidence the filter does real work: *"is there a shoulder
  here"* and *"does this point touch stock"* are the same question. Nothing downstream may
  treat 15 as a count it can rely on.
- **`stockProbe` is `boardEdges`' rule generalised from a segment to a point.**
  `cuts.ts`'s one new export builds the same cell grid `boardSolids` and `boardEdges`
  already share, once, and returns a predicate. For each dimension it takes every cell
  index whose **closed** span contains the coordinate — one when the coordinate falls in a
  cell's interior, two when it lands exactly on a split plane — and the point touches stock
  iff any combination of those indices is a filled cell. Up to eight cells rather than
  four; same shape of rule, same reason. One rule, not a case each: a consumed board's
  points, a floor corner a deeper cut removed, and a rabbet's flush end all fall out of it.
  A board with no cuts returns before any grid arithmetic runs, the same zero-cost
  guarantee `boardSolids` makes in its first line.
- **The existing three `SnapKind`s cover all 15, and `SnapMarker.tsx` is unchanged.**
  Follow-up 99 worried that `boardSnapPoints`' rule — count the axes sitting at `mid`, and
  the count names the kind — would not transfer. It transfers; it applies **within the
  rectangle**, counting mids among the two in-plane axes only. The depth axis never
  contributes a mid, because a mid-depth point would sit on the shoulder wall rather than
  on either rectangle, and shoulder-wall points are declined (follow-up 119). A fourth kind
  was rejected because hue encodes *which kind*, position encodes *which feature*, and a
  new off-palette colour would have imported follow-up 60's whole browser-settling
  obligation to say something the marker's location already says.
- **`boardSnapPoints` is now filtered too, and that fixed a defect older than the round.**
  Design §5.1 was written *after* the browser pass, which found the round's own governing
  constraint failing on the oldest code in the feature: a rabbet's flush-end mouth
  positions are also board box-lattice points by construction, so `boardSnapPoints` —
  which never consulted `cuts` — offered markers hanging a quarter-inch out in the air over
  removed stock. True of every rabbet since joinery shipped, and live in production today.
  It is filtered through the same probe, with **one explicit exception**: when
  `boardSolids(board).length === 0` all 26 box points stay, because the ghost box at the
  AABB *is* drawn (invariant 21) while nothing at all draws a consumed board's shoulders.
  The exception is a literal `boardSolids(board).length === 0` check rather than being
  inferred from the filtered set coming back empty — those two conditions are not
  equivalent, and the explicit one is the rule the design states. See follow-up 122.
- **Local→world is the round's one invisible-to-numbers trap.** Cut points are the first
  snap points where posture and rotation actually matter: the box lattice is
  posture-agnostic because `boardExtents` has already folded both in, but a cut is defined
  in part-local `length`/`width`/`thickness`. The mapping is
  `position[axis] + local[axisDimensions(board)[axis]]`, a bare addition only because
  `position` is the min-corner (invariant 2). **Neither existing helper does this and both
  look like they do** — `pointToLocalXYZ` and `solidWorldBox` return coordinates relative
  to the board's *centre*, because `BoardMesh` hangs solids in a `<group>` at
  `boardCenter(board)` — so reaching for either puts every point off by half the board,
  which looks entirely plausible in a screenshot. Two poses with hand-derived world
  coordinates are what pin it; a flat, unrotated board at the origin passes with a
  completely wrong mapping, because every axis is the identity there.
- **`snapPointsFor` is one function called in BOTH of `MoveTool`'s branches, and the
  post-grab one is not optional.** The roadmap text that preceded this round described it
  as extending "the pre-grab branch", and read alone that would have shipped the feature
  half-working: the headline operation grabs a corner **on the shelf** and clicks the dado
  shoulder **on the side panel**, so the cut point is a *target*, on the board that is not
  selected. Pre-grab only and the operation this round exists for does not work; post-grab
  only and a shoulder cannot be grabbed. One exported union rather than two concatenations,
  so the branches cannot drift — follow-up 113's rule applied before it can bite rather
  than after. No new memo and no dependency-list change: `cuts` rides inside `boards`,
  already a dependency, so invariant 15's failure mode is not reachable here.
- **Invariant 24 gained three names and a third *reason*** — see the invariant itself for
  the mechanism. `addCut`/`updateCut`/`removeCut` do not invalidate a captured position;
  they can destroy the *feature underneath it*, which is why their clear is point-precise
  rather than blanket. `sameSnapPoint` moved from `viewport/snapPick.ts` into
  `document/snapPoints.ts` to make that possible, because the store cannot import from
  `viewport`; `snapPick.ts` imports it from `document` instead — one home, not a re-export,
  so there is no second name for it to be found under.
- **Known, deferred, and verified in a real browser** — see
  `docs/browser-verification-cut-snap-points.md` (the main pass, plus a narrower "Re-check
  after the box-lattice fix" section appended to it) and `docs/follow-ups.md`'s "From the
  cut-aware snap points round" section (119-129). The pass found **no defect in this
  round's code** and two findings, both adjudicated with the user: the box-lattice gap was
  **fixed now** and became design §5.1, and the pick ambiguity was **accepted**. That
  second one is the round's honest negative result and is recorded with its numbers rather
  than as an impression: at the default camera (14.08 px/inch) a dado's floor corner and
  its mouth corner project 3.6 px apart, both `corner` so both the same green, and the
  marker is ~9 px wide — so the two discs overlap almost entirely. Aim tolerance is ±1.8 px
  there and ±4.2 px at 43.25 px/inch, with parity against `PICK_RADIUS_PX = 12` needing
  roughly 45-50 px/inch. **No radius can separate two candidates that close** — any radius
  large enough to aim with contains both — so retuning the constant, which design §9.1 had
  proposed as the remedy, is not one. The remedy is zoom, which is what anyone aiming at a
  ¼" feature would do anyway. See follow-up 123.

**What the sheet-nesting round did**, design in
`docs/superpowers/specs/2026-08-02-sloyd-sheet-nesting-design.md`. Chosen 2026-08-01,
closing the cut list's last §7 non-goal — nesting was deferred with a reason (a real 2D
packing problem, not a cheap addition; the cut list declined it outright and the
board-feet round chose square feet over a sheet *count* for the identical reason), and
that reason is now answered rather than expired. For every sheet-goods group, one
purchasing number and its evidence: a sheet count (*3 sheets (96" × 48")*) beside the
square feet already there, and, behind its own toggle, one SVG drawing per sheet
showing where each part sits — guillotine-cuttable by construction, so it is a sheet a
reader can actually take to the panel saw.

- **Three facts, three homes.** Sheet size and rotation policy are facts about the
  *material*, not the project: `MATERIALS.sheet` changed from `boolean` to a
  `SheetStock` object (`{ length, width, rotate: 'grain' | 'free' }`) — plywood is
  `{ 96, 48, 'grain' }` (a part turned 90° would run its face veneer the wrong way),
  MDF is `{ 96, 48, 'free' }` (no grain to protect). `isSheetGood` keeps its exact
  signature; `sheetStockOf` is new. Kerf is a fact about the *shop*, so it lives on the
  document as `stock: { kerf: number }`, default 1/8". A part's orientation is a fact
  about the *part*, and nothing new was stored for it — `Board.grain`, already
  part-local since v3, is what `footprintsOf` reads to decide whether a part lies on
  the sheet turned.
- **Schema 5, and the first migration step in the chain that is not a per-board
  upgrade.** `stock` is document-level, so unlike `foldRotationToV2`,
  `addPostureToV3` and `addCutsToV4` it has no `rawBoards.map` step at all — it is
  read defensively off the raw document and defaulted to `0.125` when absent,
  non-numeric, or outside `[0, 1)` (not clamped to that range's nearest boundary —
  a `kerf: 1.5` becomes `0.125`, not `0.999`), exactly the way `units.precision`
  already was, rather than joining the per-board chain. The version
  bump exists for the gate at the *other* end, not for upgrading old files (an absent
  `stock` simply defaults): without it, a v4 build would open a file with a
  user-set kerf, silently drop the field, and print a different sheet count than the
  build that saved it. See the Architecture section for the worked contrast with the
  four `rawBoards.map` steps before it.
- **`src/document/nesting.ts` — shelf first-fit-decreasing, because guillotine
  cuttability is a domain fact, not a quality tier chosen for simplicity.** Every cut a
  shop makes on a sheet runs edge to edge; a denser maxrects packer routinely produces
  placements — an L-shaped remainder needing a cut that stops mid-sheet — nobody can
  actually cut. `buildNesting` takes `doc.boards`, never `CutListRow`s — the fourth
  instance of the 55/55a representative-row shape (follow-up 82), resolved the way
  board feet resolved it: a row's rounded, representative dimensions can overflow a
  real sheet, so every rectangle carries its own board's exact footprint, and
  `buildCutList` packs each sheet-goods group from that group's boards in the same
  pass that already accumulates its square footage. Stock, not remainder — `cuts` are
  never read, the same rule `stockInchesOf` states for board feet, for the identical
  reason: a part is cut from the sheet at its stock size, and joinery happens
  afterward, out of material already on the bench. A part too big for any sheet is
  recorded in `Nesting.unplaceable` and named on the printed sheet, never dropped —
  follow-ups 48/49's shape, applied here rather than repeated.
- **`src/panels/SheetLayout.tsx` draws one SVG per sheet**, deliberately not an
  extension of `PartDiagram` — a sheet with parts on it and a board with cuts in it are
  different drawings that happen to both be SVG. `fitLabel` (in `diagramLabels.ts`)
  degrades a label through a three-tier fallback ladder — name and dimensions stacked,
  then name alone, then a bare index keyed to a list printed beside the sheet — using
  the same measured `labelWidth`/`LABEL_BOX_H` the diagrams already rely on, because
  every label here lives inside its own disjoint rect and so needs a fallback rather
  than `packRow`'s collision arithmetic.
- **`MATERIALS.sheet`'s new shape is deliberately what a future custom-materials round
  fills in.** Customisable ply count, veneer colour, grain on/off, custom sheet
  sizing are planned but not part of this round; when they land, `MATERIALS` entries
  move from a module constant into document data, and nothing in `nesting.ts` changes
  when that happens — it already reads `sheet.length`/`.width`/`.rotate` off whatever
  entry it's handed.
- **No UI for editing kerf.** The field is migrated, defaulted, validated, undoable and
  used by the packer — but changing it means editing the saved JSON directly. This is
  a deliberate deferral to the custom-materials round's own settings surface, not an
  oversight: a kerf control needs a store action and a toolbar or preferences panel
  that nothing else in this round needs.
- **Known, deferred, and verified in a real browser** — see
  `docs/browser-verification-sheet-nesting.md` for what Task 8's pass checked (sheet
  counts against rendered figure counts, zero label bleeds across ten placed parts,
  the unplaceable line and its exclusion from every sheet's part list, zero overlaps
  and zero out-of-bounds rects, print colours including the exact two-class selector
  that broke in follow-up 81) and `docs/follow-ups.md`'s "From the sheet-nesting
  round" section (85-98) for what it found in review before that pass — including a
  test whose own stated justification didn't reproduce (the sixth instance of that
  lesson, follow-ups 64/68/80) and a guillotine-cuttability test that could not fail
  until its bound stopped being self-derived.

Sheet-nesting closed the cut list's §7 list entirely — see the updated "Deferred behind
it" paragraph below — and snap-move was the successor picked, deliberately in a
different part of the app rather than a sixth cut-list descendant.

**What the guide-points round did**, design in
`docs/superpowers/specs/2026-08-03-sloyd-guide-points-design.md` (amended twice during
execution), browser pass in `docs/browser-verification-guide-points.md`. Chosen
2026-08-03 and executed 2026-08-04. This is the expensive round the two cheap ones were
sequenced ahead of — it had been moved back one place to let cut-aware snap points go
first, because guides are the general-purpose *workaround* for the absence of cut points
and shipping them first would have taught people to reach for the workaround. That
reordering is spent. It is also the first round in the repo to start from a design **and**
a committed plan written a day earlier, which is what made a pre-execution revision pass
possible — see the lesson at the end.

A third tool, modal, beside Select and Move. With **Tape** active (`T`): hovering marks
the nearest snap point exactly as Move does; clicking sets the **anchor**; hovering
elsewhere marks a second point, draws a line between them and shows the distance in an
overlay; and then **clicking** places a persistent **guide point** at the hovered
position, or **typing a length and pressing Enter** places one at
`anchor + normalize(hover − anchor) × typed`. No button is held between the two clicks,
for the reason snap-move chose click-move-click: the camera stays fully usable
mid-measurement.

- **Schema v6, and the bump's argument is NOT v5's — copying v5's wording would have been
  wrong.** `guides: GuidePoint[]` is a document-level field, so it takes `stock`'s
  migration shape and has no `rawBoards.map` step at all; that makes it the **second**
  instance of that shape, which is what turns it into the stated pattern for
  document-level fields rather than an exception. But v5's justification was a *wrong
  purchasing number* — a v4 build would drop a user-set kerf and print a different sheet
  count. Guides produce no number: nothing on the cut list, in the nesting or in the
  board-feet totals reads them, and a build without them prints exactly what a build with
  them prints. The argument here is plainer and weaker, and it is still what the gate is
  for: **silent data loss on round-trip**. A v5 build opens a v6 file, drops every guide
  the user placed, autosaves, and they are gone with nothing indicating it. As with v5 the
  bump is **not** needed to upgrade an old file — an absent `guides` defaults to `[]`
  cleanly regardless of `CURRENT_VERSION`. `validateGuides` drops a malformed guide rather
  than refusing the file (`validateCuts`' rule and its reason), and dropping is the only
  available repair because a guide has no nearest-legal-value to clamp toward.
- **A guide has no name, and that is a schema decision rather than a UI one.** Its
  position is what identifies it. A naming scheme would have dragged in `uniqueName`,
  invariant 8's four-place enforcement and a rename field, for a marker whose only job is
  to be somewhere. Guide ids are deliberately **not** deduplicated — see follow-up 131,
  which inherits 97's exposure rather than closing half of it.
- **`SnapOwner`'s widening is the round's single most dangerous edit, and the answer was a
  TYPE rather than eight checks.** Both union members carry an `id: string`, so every
  existing `owner.id` read keeps typechecking while quietly meaning something else. Eight
  reads in `store.ts` assume `owner.id` names a board, and seven of them are correct only
  because `MoveTool` never offers a guide as a grab source — an invariant enforced two
  modules away, which is exactly the kind of accident the next round breaks and which no
  comment can hold. `BoardSnapPoint` moves that enforcement into tsc. See the new
  invariant 26 for the full rule, and follow-up 135 for what a type does **not** buy.
- **Follow-up 125 was closed by a document, not by code, and the absence is deliberate.**
  125 asked whoever shipped second to merge design §3.1's board-owned candidate filter
  with the selected-board rule into one predicate. There was nothing to merge:
  `MoveTool`'s pre-grab branch is already the selected board's points, board-owned by
  construction, so the filter was **discharged** — writing it would have produced the dead
  code 113 and 125 exist to warn about. Guides join the **post-grab** branch only. A
  reader looking for a merged predicate will find a comment; that is the resolution, not
  an oversight.
- **`tapeAnchor` is invariant 24's second instance and `tapeHover` its third, and the
  third earned it the hard way.** An anchor holds a world position captured at click time,
  exactly as a grab does. A *hover* would normally be too transient to go stale — the next
  pointermove re-picks it — except that `TapeTool` **latches** it while anchored, because
  the only route to typing a distance is off the canvas and into the readout. So it can
  sit unreplaced across an arbitrary number of edits. All three are cleared through one
  generalised helper, `dropHeldIfGone`, and the clearing rules differ per field in ways
  invariant 24 now spells out — including a `grabbed`/`tapeAnchor` asymmetry at
  `updateBoard` that is deferred **with a condition**, because it is a trap in both
  tidying directions (follow-up 134).
- **A fourth `SnapKind` and a fourth off-palette hue (`#4f6fd0`), which reads against
  follow-up 121 rather than contradicting it.** 121 *rejected* a fourth kind for cut
  points because hue encodes which *kind* and position encodes which *feature*, and a dado
  shoulder is a corner — a new colour would have said what the marker's location already
  said. A guide is not a corner, an edge midpoint or a face centre of anything; it is a
  position the user placed. Same rule, opposite answer.
- **A guide draws differently resting than hovered, and that is not decoration.** Every
  other snap point exists only while hovered, so its marker *appearing* is the confirmation
  that it is what you are about to snap to. A guide is drawn whenever guides are shown,
  which takes that signal away. `SnapMarker` gained a `resting` variant (`RESTING_PX`,
  no ring) so a guide under the cursor **grows** into exactly the marker every other kind
  uses. This is the one place the round touches `SnapMarker`'s geometry rather than its
  palette.
- **The Guides checkbox gates candidates, not just pixels.** While guides are hidden they
  offer no snap candidates, in **either** tool — a marker over an invisible point is the
  same defect snap-move avoided by skipping the volume centre. `showGuides` is local view
  state in `App`, prop-drilled: it joins `shortcutsSuspended`, **not** `tool`/`grabbed`.
  Read the three together as one rule applied to three fan-outs.
- **The guides list has no selection model**, deliberately — no `selectedGuideId`, no
  Delete-key path, nothing touching `selectedId`. It exists to remove guides. This also
  sidesteps invariant 21's trap rather than meeting it in a browser: a guide's marker is
  far smaller than a board, so click-the-guide-in-the-viewport is a known-bad hit target,
  recorded before anyone builds it.
- **Known, deferred, and verified in a real browser** — see
  `docs/browser-verification-guide-points.md` (20/20 checks, **no defect** in the round's
  code, neither browser-settled constant retuned) and `docs/follow-ups.md`'s "From the
  guide-points round" section (130-141) for the deferrals and the round's lessons. 141 is
  the one to read: the plan-supplied-code chain took **four** instances in this round plus
  a fifth from a brief-supplied comment, and three fixtures passed for the wrong reason —
  two of them sharing one root cause, that `boardSnapPoints(board)[0]` is the min corner,
  which *is* `board.position`, so a length change never moves it. The most obvious point to
  grab in a fixture is the one point that survives the edit you are testing.

**What the type-anywhere round did** (2026-08-04, no spec — the diagnosis was one
sentence from the user and the remedy followed from it). The guide-points round shipped
the typed path as the tool's whole value and left it effectively undiscoverable: the
distance box sits in the corner of the canvas, appears only after anchoring, is
deliberately not autofocused, and announced itself with the placeholder *distance*. Using
it meant taking the pointer off the target you were measuring to — which is precisely why
that round had to build the hover latch. The verdict was the user's: *"I can't place guide
points anywhere that isn't a snap-point, so I can effectively only duplicate existing
grab-points, which adds nothing."* No schema change (`CURRENT_VERSION` stays 6), no new
tool, no new document state.

- **Typing a digit anywhere routes it into the box and focuses it — SketchUp's VCB.** It
  went into `App`'s **existing** keydown effect rather than a listener of its own, which
  is the standing rule for every window-level shortcut, and here the inheritance buys the
  behaviour rather than merely satisfying the rule: `cutListOpen` above means nothing
  seeds a box hidden behind a sheet, and `isTextEntry` at the top is *why only the first
  character needs capturing at all* — once the input has focus every later keystroke
  matches that guard and returns early, reaching the field directly. `TapeReadout` takes
  focus from an effect keyed on the text rather than being handed a ref by `App`, so
  neither module knows the other exists.
- **`canBeginLength` lives in `units/length.ts`, beside the grammar it is derived from,
  and its set is `{0-9, ., -}`.** Not `/`: `FRACTION_RE` is `^(\d+)\/(\d+)$` and
  `MM_RE`/`FEET_RE`/`MIXED_RE` all require a digit first, so nothing this app parses
  begins with a slash and capturing one would swallow a keystroke *and* seed a value that
  can never parse. Whitespace is the one exclusion the grammar does not justify
  (`parseLength` trims, so `' 4'` parses) and it is rejected anyway, with its own test so
  it does not read as an oversight. The predicate stays *can begin a length* even though
  the write appends — that question is asked afresh on every unfocused keystroke, and
  widening it to *can appear in a length* would hand `/` and `"` to a possibly-empty box.
- **The capture APPENDS, and the first version replacing was a real defect rather than a
  taste call.** A drag past `CLICK_DRAG_SLOP_PX` is an orbit, not a click — the camera is
  left deliberately usable between anchoring and placing, and CLAUDE.md sells that as the
  payoff — but a pointerdown on the canvas **blurs the input while the anchor lives**. So
  the gesture the tool is built around is *type `1`, orbit to see the face, type `2`*, and
  replacing answers `2` while the box read `1` the whole way round. The rule is that the
  displayed text and the next keystroke's effect must not disagree; appending is what
  makes the box behave the same whether or not it has focus.
- **`tapeTyped` is in the store and is deliberately NOT invariant 24's fourth instance.**
  The three fields beside it hold captured world positions and go stale when the boards
  move under them; this holds a string, and `"3 1/2"` means the same thing after an undo,
  a resize or a deleted cut. Giving it clearing rules by analogy would wipe a half-typed
  number on every unrelated edit. Two tests hold both halves — `setTool` clears it (the
  anchor is gone, so there is no ray for the number to be a distance along), and it
  **survives** an edit that clears the anchor it was typed for. Its other clear is owned
  by a panel effect rather than the store, which is the right home and also a coupling —
  see follow-up 143 for why `TapeReadout` must stay unconditionally mounted.
- **The preview is DERIVED every render and never stored**, which is the same rule the
  app already applies to snap points generally. A stored preview position would be a
  fourth held world position needing every clearing rule invariant 24 spells out; derived
  from the anchor, the hover and the text, it evaluates to `null` the instant any of them
  goes and cannot be stale because it is never a fact. It shares `offsetPoint` with the
  commit path, so the marker and the placement agree by construction rather than by two
  pieces of code being written to match. The measuring line runs to the preview when there
  is one — otherwise an overshooting or negative distance leaves the marker floating free
  of the line.
- **`SnapMarker`'s prop narrowed from `SnapPoint` to `{ at, kind }`.** The preview belongs
  to nothing and is in no candidate list, so typing it as a `SnapPoint` would have meant
  inventing an `owner` — and `owner` is read by `pickSnapPoint` and by the store's
  point-precise clearing, so a fabricated one invites handing the preview to logic that
  would be meaningless for it. A narrower prop makes tsc refuse instead.
- **Known, deferred, and verified in a real browser** — the round's own defect (the
  `invalid` marking outliving its cause, an invariant-5-family staleness reached from a
  new direction: the path that writes the text is no longer the path that clears the
  error), the two-digit browser check that is the only one able to distinguish a landed
  focus from a failed one, and follow-ups 142-143. Two tests in this round passed for the
  wrong reason and were found by mutation, not by reading: one asserted `canBeginLength`
  rejects letters while actually pinning that the `M` block sits above the capture, and
  one named the `key.length` guard while every key it listed was rejected by the character
  range anyway.

**What the cardinal guides round did**, design in
`docs/superpowers/specs/2026-08-04-sloyd-cardinal-guides-design.md`, browser pass in
`docs/browser-verification-cardinal-guides.md`. Chosen 2026-08-04 by the user immediately
after confirming both tape rounds work in real use, and executed the same day — the third
round in a row on the tape's surface. A guide could land in exactly two places, and both
borrowed their direction from a feature that already existed: **on** the hovered snap
point, or along the **anchor→hover ray**. So the tool could only ever measure *between
things that already exist*, and in a model made of rectangular parts the direction you want
is usually one no feature points along yet. With an anchor set, `X` / `Y` / `Z` now locks a
world axis and a typed distance places a guide that far along it. Negative distances go the
other way. **No schema change** — `CURRENT_VERSION` stays 6, `validateGuides` is untouched,
and no migration step was added, which is the point rather than a coincidence: nothing about
how a guide was created is stored, and nothing should be.

- **The round's own stated "central question" COLLAPSED under §2, and that is the thing a
  later reader would otherwise re-litigate.** The question was world axes or board-local
  axes, and it was recorded as genuinely open. It is not a balance of arguments:
  `axisDimensions` is by construction always a **permutation** of the world axes — `posture`
  names which dimension is up, `rotation` is only 0 or 90 about Y, so each of
  length/width/thickness lands on exactly one axis and no two share one, and the document
  can express no oblique case at all. Board-local axes therefore reach the *same six
  directions*: they would buy a **label**, not a capability. The guide-anchor asymmetry
  (a guide-owned anchor names no board, so board-local is not reachable from every anchor)
  survives as a second, independent reason, but it was not the deciding one. Written into
  `towardFor`'s doc comment so the argument sits beside the code it justifies. The browser
  pass is what turns it from a reading of the code into an observation: the same three keys
  produce the same three world offsets from a `flat` board and from an `upright` board
  turned 90°.
- **`towardFor` is the round's one real idea, and it exists so the marker and the placement
  cannot disagree.** One exported function, called from **both** `TapeTool`'s preview memo
  and `TapeReadout`'s `commit()`: locked, it returns the anchor plus exactly one inch along
  the axis; unlocked, it returns the hovered point unchanged. Round 2's guarantee was that
  the preview and the placement agree by construction because both call `offsetPoint`, and
  axis mode changes what `toward` **is** — so had each side computed its own direction that
  guarantee would have been half true, arithmetic shared and direction not. The one-inch
  length is deliberate and never zero: the magnitude is normalised away, so any non-zero
  value would do, and it makes `offsetPoint`'s zero-length refusal unreachable in axis mode.
- **The axis WINS over a hover rather than falling back to it**, which is the trap §5.1
  closes. `TapeTool` latches its hover while anchored (invariant 24's third instance exists
  because of that latch), so a hover captured before the lock can sit unreplaced across an
  arbitrary number of events — and a lock that a value the user cannot see can override is
  not a lock. The hovered marker is still **drawn** while locked, because it truthfully says
  *this is what you would snap to if you unlocked*, and suppressing it would make the tool
  look broken. The browser pass produced an accidental proof of the rule: in all six of
  check 1's placements the latched hover was the anchor corner itself, which on the ray path
  is a zero-length direction `offsetPoint` refuses — so every one of them would have failed
  had the hover won.
- **`tapeAxis` is store state and is deliberately NOT invariant 24's fourth instance**, for
  `tapeTyped`'s reason rather than its own. The three fields beside it hold captured **world
  positions**, which is what makes them go stale when the boards move under them; this holds
  an enum, and `'x'` means the same thing after an undo, a resize or a deleted cut. Giving
  it clearing rules by analogy would silently unlock an axis mid-measurement on every
  unrelated edit. Its one rule is **structural** instead — an axis with no anchor names no
  ray, so it lives exactly as long as `tapeAnchor` — and that rule is stated over the
  anchor-clearing set rather than as a list of writers, because a list here is a count that
  goes stale. Read it at `tapeAxis`'s declaration in `store.ts`; do not restate it anywhere
  else, including here.
- **Two keyboard handlers, and the second one is forced rather than redundant.** `X`/`Y`/`Z`
  went into `App`'s **existing** keydown effect beside `M` and `T` — CLAUDE.md's standing
  rule for every window-level shortcut, and here the inheritance buys behaviour: `cutListOpen`
  above means nothing arms an axis behind a sheet. But `isTextEntry` at the top of that same
  effect is exactly why `TapeReadout` needs its **own** branch: once the first digit lands
  the box has focus, and `App`'s listener never sees another key. Escape had already set that
  precedent for the identical reason. Both call one `tapeAxisFromKey`, which lives beside the
  type it produces — the drift shape follow-up 64 recorded, refused before it can start. One
  spelling detail is load-bearing: the modifier test is part of the *condition*, not an early
  `return` like `M`'s and `T`'s, because `Ctrl+Z` is `e.key === 'z'` and a returning guard
  would swallow undo. That branch is also the one thing in the round no jsdom test can prove
  — the question is which handler an event reaches — and the browser pass drove it both ways
  (from no axis, and changing an existing lock), confirming the letter never enters the text.
- **A click while locked RE-ANCHORS and keeps the lock rather than placing a guide.**
  Placing at the clicked point was rejected: a click and Enter would then place guides in two
  different positions while one direction is drawn on screen, which is the disagreement the
  lock exists to prevent. `setTapeAnchor` preserving the axis is the half a "clear it
  everywhere" implementation breaks while passing every other test.
  **What that does NOT buy is a lock outliving a COMMIT** — `commit()` ends with
  `clearTapeAnchor()`, which is the structural rule above doing what it says, so walking a
  row of corners costs one axis press per guide. The design's §5.2 illustrated the bullet
  with a gesture (*click, type, Enter, click, type, Enter*, one axis press) that its own §3.1
  makes false, and the claim had been copied verbatim into three code comments. Found by
  driving it end to end in a browser, not by reading — every individual task's code was
  correct. All three code comments are corrected; the design and the plan are left as the
  record. The third copy sat in `TapeTool.tsx`, on the locked-click branch — the one piece
  of code in the round whose behaviour is unambiguously correct, which is exactly why its
  prose went unchecked, and it was caught only by a review sweeping for the sentence rather
  than for the behaviour. See
  follow-ups 146 and 147, and note that whether the axis *should* survive a commit is a §3.1
  amendment and a human decision, not a bug fix.
- **Follow-up 144 is CLOSED, and the axis is what made it stop being cosmetic.** `error`
  became `'no-direction' | 'unparseable' | 'degenerate' | null` and the one over-wide effect
  split in two: `[text]` clears only `unparseable`, `[hovered, axis]` clears only the two a
  pick or a lock can answer. 144 was filed as not-worth-fixing because its one broken case
  was cosmetic; axis mode turns *there is no target* from a refusal into a legitimate state
  by construction, and pressing `X` after a `no-direction` refusal genuinely cures it — a
  cure a hover cannot express and one bit cannot distinguish. The cause is also **printed**
  now, one short line in the hint's own slot so the box does not change height when a commit
  is refused. Note the names moved from the ones 144 proposed (`no-target` → `no-direction`,
  `zero-length` → `degenerate`), because the question stopped being *is there a target*.
- **Locked with nothing typed draws NO measuring line**, chosen on scope grounds rather than
  as an omission: the honest thing to draw is a semi-infinite axis line, which is follow-up
  130's construction line and is out of this round's scope. §9.1 named a 1" stub as the
  remedy if the browser pass found it read as broken. It reads as **waiting** — the chip
  appears in the same instant, the hint changes to *Along Y — Enter to place*, and one
  keystroke restores both a line and a preview marker — so the stub was **not** applied. The
  sharpest observation in the pass is recorded with it: the line does not merely fail to
  appear, it *disappears*, and a thing vanishing is a weaker confirmation than a thing
  appearing. See follow-up 150.
- **The axis chip is the app's existing active-control idiom, not a fifth off-palette hue.**
  Brass on graphite with a brass-dim border, borrowed from `button[aria-pressed='true']`.
  The reasons `SnapMarker` went off-palette — a ~9 px disc that must read on walnut — do not
  reach a text badge on a dark DOM panel, so nothing here imports follow-up 60's
  browser-settling obligation beyond "is it legible", which the pass answers directly.
- **Known, deferred, and verified in a real browser** — see
  `docs/browser-verification-cardinal-guides.md` (all 8 checks run, **no defect in this
  round's code**, no constant retuned, and the two-posture fixture that is the check the
  cut-points round's local→world trap exists to demand) and `docs/follow-ups.md`'s "From the
  cardinal guides round" section (146-150). 148 is the one to read even if nothing else here
  is touched: `store.ts` holds `gesturing` and `gestureSnapshotTaken` as module-level closure
  variables that `replaceDocument` does not reset, so a component unmounting mid-gesture
  leaks them into every later test in the file and silently breaks undo bookkeeping.
  Reproduced, worked around in-file, and independently confirmed by a reviewer; the real
  remedy is store-level and was not attempted.

**What the empty-solids placeholder did** (2026-08-01, closing follow-ups 48 and 49; no
spec — the diagnosis and the chosen fix were already in the ledger). A board whose own
cuts consumed all of its stock drew *nothing*: no meshes, and no edges either, since
`boardEdges`' rule draws only where filled and empty cells meet. It sat in the parts
list showing its dimensions while being invisible and unclickable, and a reload silently
repaired it (`validateCuts` drops the cut), which made the state read as a rendering
glitch rather than as something the user did. `BoardMesh` now falls back to one
translucent ghost box at the board's AABB whenever `boardSolids` returns `[]`.

- **The ghost is a mesh because "selectable" demands one.** `THREE.Line` raycasting
  only hits within ~1" of a drawn line, so the wireframe the ledger first sketched
  would have made the part legible without making it clickable — half of what 48 asked
  for. The fill is what makes the whole face pickable; the outline (taken from the
  ghost's own box, since `boardEdges` yields nothing here) is what carries its shape.
- **It rides in the existing `geometries` memo**, which is now `{ placeholder, items }`
  rather than a bare array. A separate memo would have needed its own hand-written
  dependency list — invariant 15's exact failure mode — where riding along inherits the
  `boardUVSignature` key and the disposal effect unchanged.
- **No guard was added to dimension writes**, 48's other candidate fix. One state, one
  mechanism: the placeholder covers both routes and any future one, and a dimension
  guard would have to refuse an edit the user is entitled to make.
- **Verified in a browser, both routes, before and after** — the repo's rule for
  viewport work. `GHOST_OPACITY` is a browser-settled constant in the sense of
  follow-up 60, not something a test could fix. No schema change, no new tests: the
  precondition (`boardSolids` returning `[]`) was already pinned in `cuts.test.ts`.

**What the cut list did**, design in
`docs/superpowers/specs/2026-08-01-sloyd-cut-list-design.md`, plan in
`docs/superpowers/plans/2026-08-01-sloyd-cut-list.md`:

- **Stock rows, then setup lines.** `buildCutList(doc)` groups parts by material and
  thickness (*Pine — ¾"*), collapses identical parts into one row carrying a
  quantity and the names it covers, and hangs one bench-readable setup line under each
  part that has joinery — *¾" dado, ⅜" deep — into the thickness face (max side), 6"
  from the length min end, running across the width*. Joinery was deliberately
  built first for this reason: a cut list that does not know about dados reports the
  wrong numbers for every part that has one, so a board's cuts join its row identity
  and two otherwise-identical boards split apart the moment one of them is dadoed.
- **Pure derivation, no new state.** `src/document/cutlist.ts` is a pure function of
  the document and `panels/CutList.tsx` calls it on every render — there is no cached
  copy and therefore nothing that can go stale. No schema change: `CURRENT_VERSION`
  is still 4, because everything the sheet reports was already stored.
- **The layering amendment.** `cutlist.ts` is the first thing in `document` to import
  from `units` — see the Architecture section for why identity has to be spelled by
  the same function that does the printing.
- **Asymmetric tolerance.** Dimensions collapse at display precision, cuts must match
  exactly — see invariant 18.
- **Printable, and print is the point.** The sheet is a full-screen modal that
  `@media print` strips to ink on white: toolbar, viewport and panels are hidden, the
  Print and Close buttons with them.
- **A modal is inert twice over, and the second half is easy to miss.** While the sheet
  is open the rest of the app — everything under `.app-shell` — carries the `inert`
  attribute, which takes the whole subtree out of the tab order, out of hit-testing and
  out of the accessibility tree in one attribute; the sheet takes focus on mount and
  `App` gives it back to the opener on close. That is what stops Tab reaching
  `NameField`, the project-name field and the `DimensionField`s behind the scrim, all of
  which commit on change or blur — the failure mode was *silently editing the document
  while reading a sheet that shows no selection*, not merely an aria gap. But `inert`
  cannot touch a **`window` listener**, which never sees which subtree an event came
  from, so every window-level shortcut needs the open flag passed to it explicitly:
  `App`'s own keydown effect early-returns on it (Delete/Backspace, undo/redo, and —
  since the snap-move round — `Escape` and `M`, which joined that same effect rather
  than adding a listener), and
  `Viewport` takes it as the `shortcutsSuspended` prop for `f`/`Home` — without which
  `f` re-frames the camera invisibly and hands back a moved view. A prop rather than
  store state on purpose: the open flag is local view state, outside the document and
  the undo stack — see the snap-move round for the fan-out where that reasoning
  correctly does *not* reach, and why `tool`/`grabbed` went into the store instead.
  **Any new `window` listener must join this list.**

**What the cut list diagrams did**, design in
`docs/superpowers/specs/2026-08-01-sloyd-cut-list-diagrams-design.md`, plan in
`docs/superpowers/plans/2026-08-01-sloyd-cut-list-diagrams.md`:

- **One view per `(face, across)` pair — SUPERSEDED by the per-face diagrams round,
  below.** `buildDiagrams(board, precision)` grouped a board's cuts by which face they
  were cut into and which dimension they ran across, because within a view the
  horizontal axis was always the implied position axis and every cut was a band
  touching two opposite edges. This fragmented a face carrying perpendicular cuts into
  two figures instead of one — see follow-up 72. The per-face diagrams round re-keys on
  `(face, from)` instead; near/far is now which figure you're looking at, not a dash
  inside one, so read this bullet as history, not current behaviour.
- **A schematic, not a scale drawing.** `diagramScale.ts`'s `fitView` maps board
  inches to drawing units uniformly except at two extremes — a sliver clamp
  (`MAX_ASPECT`) keeps a long thin rail's cross-section wide enough to draw a dado on,
  and a height ceiling (`MAX_HEIGHT`) keeps a square panel from growing off the sheet.
  `band`'s own widening (`MIN_FEATURE`) is centred, not left-anchored, so a narrow cut
  still reads as being where the setup line says it is. All four constants are named
  exports precisely so a browser pass can retune them without touching the geometry —
  see the browser-verification report for the ones this pass exercised.
- **`PartDiagram.tsx` formats nothing.** Every label string arrives ready from
  `buildDiagrams`, the same rule `CutList.tsx` already followed for the row text, so
  display rounding stays in one place. The hatch is an SVG `<pattern>` fill —
  foreground content, not a CSS background — specifically so it survives print with
  Chrome's "Background graphics" turned off; a CSS background would not, and the
  near/far distinction would silently collapse to solid-versus-dashed.
- **A three-state toggle, not a boolean.** `CutList.tsx` defaults to drawing only
  parts that have joinery — a plain board's outline adds nothing prose doesn't already
  say — with "All parts" and "None" as the other two states. Local view state, same
  reasoning as `shortcutsSuspended`: it's outside the document and the undo stack.
- **No schema change.** `CURRENT_VERSION` is still 4; the diagrams are derived from
  `cuts`, which was already stored.
- **The second `document → units` import.** `diagram.ts` imports `formatLength` from
  `units` for the same reason `cutlist.ts` does — a label has to be produced by the
  function that does the printing — which makes that edge a settled boundary rather
  than the one-off exception it read as when `cutlist.ts` opened it.
- **Known, deferred, and verified in a real browser** — see
  `docs/follow-ups.md`'s "From the cut list diagrams" section for which constants
  turned out to need browser judgement rather than a test, and what the browser pass
  actually checked versus what it could not. The depth-label collision on close cuts
  was shipped open on purpose; it is closed by the label layout round below, not by
  this one.

**What the label layout round did**, design in
`docs/superpowers/specs/2026-08-01-sloyd-diagram-label-layout-design.md`. Chosen
2026-08-01, after the cut list diagrams shipped and deployed. The subject was
follow-up **59**, whose diagnosis was one sentence: *every `<text>` in
`PartDiagram.tsx` is positioned by geometry alone, and nothing measures the width of
the string being placed — SVG text has extent, and the code treated it as a point.*
Sharpened: a label overflowed whenever its run was shorter than the label was wide.

- **Measured, not estimated — and arithmetic because the obvious tool doesn't exist
  under test.** The fix needed to know how wide a label is before drawing it. The
  obvious way, `getComputedTextLength()`, returns `0` under jsdom — invisible to
  vitest by construction, which is the exact hole the whole defect class came through
  in the first place. So `diagramLabels.ts`'s `labelWidth` is arithmetic instead:
  character count × `CHAR_W`, where `CHAR_W` rests on `--font-num` (the monospace
  stack already used everywhere else numbers print in this app) advancing at a fixed
  rate per glyph. Measured in a real browser: **≈12.03 units/glyph** at font-size 20
  (two independent probes, 12.042 and 12.029, identical for digits, punctuation and
  mixed strings) — a real monospace face, not an assumption. `CHAR_W = 12.4` bounds
  that from above with **0.358** units/glyph of headroom against the higher of the two
  probes, so the bound errs toward spacing labels slightly too far apart rather than
  too little (see follow-up 66 for what happens on a machine where the headroom isn't
  enough).
- **One-row-per-cut closes cross-cut collisions by construction.** Every number a cut
  owns now lives in that cut's own stacked leader row, `ROW` units apart with no
  arithmetic involved — two different cuts' labels cannot collide regardless of
  string length, because nothing has to compute whether they do. Only the up-to-three
  labels sharing one row (offset, width, depth) can still collide, and those are
  settled by `packRow`, which measures each label via `labelWidth` and runs in two
  phases: labels cascade RIGHT, in board order, during the left-to-right sweep; only
  if the row still overflows `max` afterward does the WHOLE row then shift LEFT as
  one, which is what preserves every gap. See follow-up 71 for a worked case
  (`flush-max`) where that left shift pulls a label past the band it names.
- **Depth moved into the row for a reason deeper than the collision that prompted
  it.** Depth runs perpendicular to this view — it has no position on the page, so
  centring it on its band was never spatially meaningful in the first place. Placing
  it beside the band, in the row, is honest about that; the collision was the symptom
  that surfaced a placement that was wrong on its own terms even before two labels
  ever got close enough to overlap.
- **End ticks fixed a defect the collision fix hadn't touched.** Adjacent leader-row
  runs (the offset run, the band run) were collinear with identical stroke and read as
  one continuous line, so the offset label appeared to measure all the way to the
  cut's far side. A human looking at a rendered diagram found this, not the sweep
  (which only reads `<text>`) or any test. Fixed with a short tick (`TICK`) at each
  run boundary.
- **The honest boundary: the unit tests cover layout logic, not font metrics.** Eight
  geometries are pinned as unit tests and pass because `packRow`'s arithmetic is
  correct given `CHAR_W` — they cannot, and do not claim to, prove that `--font-num`
  actually advances at that rate in any given browser. That claim is browser-measured
  (above) and re-verified by the sweep (`docs/diagram-overlap-sweep.js`), which came
  back **ALL CLEAN: 8 geometries, 0 issues** at a re-derived `TOL = 0.1` (see follow-up
  65). See follow-ups 59, 62, 65-70 for the full record, including the round's own two
  new instances of plan-supplied code being wrong (68) and what "sweep clean" does and
  does not mean (69).

**What the per-face diagrams round did**, design in
`docs/superpowers/specs/2026-08-01-sloyd-per-face-diagrams-design.md`. Chosen
2026-08-01, after the label layout round shipped. The subject was a defect the label
layout round didn't touch: a board with perpendicular cuts on one face — a dado across
the length and another across the width of the same broad face — wasn't having a cut
dropped, it was having the face **fragmented** into two figures, both headed the same
thing, each showing one cut and neither showing where they cross. Verified in a real
browser with a twelve-cut board before any code changed — see follow-up 72.

- **One view per physical face, not per `(face, across)` pair.** `buildDiagrams` now
  keys on `(face, from)`: six possible views, drawn only where that physical face has at
  least one cut. Splitting on `from` (near versus far) rather than `across` means every
  cut made into a given face-and-side appears in the same drawing regardless of which
  in-plane dimension it runs across, so two perpendicular dados on one face draw
  together, crossing, in one figure — see follow-up 72 for the fragmentation this
  replaces and follow-up 73 for what the re-key retires.
- **The depth field: `cuts.ts`'s split-cover skeleton, one dimension down, with the
  cover step assigning a maximum instead of dropping a boolean.** `boardSolids` splits
  the board into cells and drops each one whose centre falls inside any cut — a boolean
  decision. A face's depth field splits the same way in 2D, and each surviving cell
  takes the **maximum** depth among the cuts covering it (0 if none) — emitted as one
  cell per grid rect, with no merge step. Same skeleton, different operation — this is
  deliberately **not** `cuts.ts` reused, and the distinction is load-bearing: reaching
  for `boardSolids` here would not fit, because a depth field needs a number where
  `boardSolids` only ever needed a keep/drop bit. One rule produces the crossing case,
  the parallel-overlap case, and the three-or-more-way overlap case together, the same
  way invariant 16's `boardEdges` rule makes the outer silhouette, the convex corners
  and the concave dado shoulders fall out of one rule.
- **Agreement with `boardSolids` is asserted by a test, not argued as a property.** A
  cell has depth > 0 exactly when the corresponding 3D column has stock removed at that
  face — design §4 states this as the reason the drawing and the 3D model can't
  disagree, and `depthField.agreement.test.ts` turns the claim into a test across a set
  of boards rather than leaving it as prose. See the new invariant below for how that
  test earned its current shape: it originally asserted only which cells were cut
  (coverage), not their depth, and a `Math.max → depths[0]` mutation passed silently
  until the test was corrected to pin depth too.
- **Rotated leader columns for the vertical axis.** A cut positioned along the
  horizontal axis keeps the existing leader rows below the drawing; a cut positioned
  along the vertical axis now gets a leader **column** at the left, its text rotated
  `-90°`. `packRow` is reused verbatim for both — it's axis-agnostic 1-D arithmetic, so
  feeding it y-coordinates works unchanged. This needed one new measured constant
  (`labelHeight`, alongside `CHAR_W`) because a rotated label's extent along the page's
  x-axis is the glyph box's **height**, not its character-count advance — nothing in
  `diagramLabels.ts` modelled that before. See that file's own doc comment on
  `LABEL_ASCENT`/`LABEL_DESCENT` for how it was measured (23.68 units, identical across
  every string tested, because `getBBox()` on `<text>` returns the font's EM box rather
  than the tight ink box) and follow-ups 74-75 for a harness trap and a harness bug this
  measurement work ran into.
- **Two fills, and a legend line only where crossing cuts actually disagree.** A
  crossing region is cross-hatched, and gets one legend line (*overlap: 1/4" deep
  governs*), only when the depth field's cover step assigns a cell a depth that differs
  from at least one of the covering cuts' own depths — which falls out of the depth
  field's own maximum rule rather than needing a separate check. Two crossing cuts at
  the same depth produce uniform-depth cells and correctly show nothing extra: there is
  no distinction to report. `diagram.ts` still de-duplicates by depth before printing a
  legend line, which is what keeps two *separate* crossings at the same governing depth
  to one line, not two — there is no merge step upstream doing that collapsing for it.
  See follow-up 76 for a negative browser finding on how well the two fills read at
  screen size on their own, independent of the legend line.
- **No schema change.** `CURRENT_VERSION` is still 4; the depth field derives entirely
  from `cuts`, which was already stored.
- **Known, deferred, and verified in a real browser** — see `docs/follow-ups.md`'s "From
  the per-face diagrams round" section (72-80) for the fragmentation defect and how it
  was found, the `getBBox()` transform trap and the harness bug in its own fix, the
  negative hatch-legibility finding, the measured sheet-length numbers, a benign
  float-dedup gap next to invariant 18, and the round's own (fifth) instance of a
  plan-supplied constant shipping with a justification that didn't reproduce.

**What the board-feet round did**, design in
`docs/superpowers/specs/2026-08-01-sloyd-board-feet-design.md`. Chosen 2026-08-01,
closing the first half of the cut list's §7 non-goal — board-feet and sheet totals had
been deferred with a reason, not omitted, and that reason (*"a purchasing number, not a
bench number, and this release is about the bench"*) had expired once the bench release
shipped. Adds one purchasing number beside the bench numbers already on the sheet: board
feet per row and per group for solid stock, square feet for sheet goods (keyed off the
existing `isSheetGood`), with no document-wide grand total — pine and walnut board feet
sum to a real number but not a useful one, and board feet cannot be added to square feet
at all.

- **Stock, not remainder.** The volume comes from a board's stock dimensions;
  `cuts` are ignored entirely. A dado does not reduce the board you buy — the stock
  leaves the yard whole and the joinery happens afterward, out of material already paid
  for. This is the inverse of what every other consumer of `cuts` does (`boardSolids`
  removes stock, `buildDepthField` reports how much, `buildDiagrams` draws it), which is
  exactly why the rule is stated as a comment in `cutlist.ts`, not left to be inferred
  from the pattern everything else follows.
- **Exact, not representative — the third instance of the 55/55a shape, resolved the
  *other* way.** A cut-list row is representative: two boards belong on one row when
  they *print* identically, not when they are equal (follow-up 55, invariant 18). For a
  printed dimension that's invisible by construction, but board feet is a sum, so the
  error would multiply by `qty` and then accumulate again across the group. The
  accumulator sums each board's *exact* volume as the existing grouping loop visits it —
  no second pass, and a row and its group subtotal come from the same numbers in the
  same pass, so they cannot disagree. The visible consequence is stated rather than
  hidden: a row's board feet may not exactly equal `qty ×` the dimensions printed beside
  it, because the printed dimensions are rounded and the total is not. Rounding the
  total to match was considered and rejected — it would make the sheet self-consistent
  by making the purchasing number wrong, which is the wrong direction for a number whose
  whole job is telling you how much lumber to buy.
- **A new leaf, not a widened one.** `src/units/quantity.ts` exports
  `formatBoardFeet`/`formatSquareFeet`, fixed at two decimal places and not
  user-configurable — the document's `units.precision` is a fractional-inch denominator,
  meaningless applied to a decimal volume. `cutlist.ts` already imported from `units`
  (for `formatLength`), so this widens an existing layer edge rather than opening a new
  one; see the Architecture section.
- **The panel formats nothing**, the same rule the row text and the diagram labels
  already follow — `row.stock`/`group.stock` arrive ready to print from `buildCutList`.
- **A print-block gap that survived one task review and one implementer self-review,
  caught only by rendering the fix.** Follow-up 58's exact defect shape recurred:
  `.cutlist-subtotal .cutlist-stock`'s two-class screen rule (brass) outranked the print
  block's enumerated single-class `.cutlist-stock` override, so the group subtotal —
  the number most likely to be read at the bench — kept printing brass on white while
  every row total printed correctly black. The enumeration itself was done correctly;
  it just wasn't the most specific rule in the cascade. Fixed by adding a matching
  two-class override, verified both by `getComputedStyle` (`rgb(0, 0, 0)`) and by eye on
  a rendered screenshot. See follow-up 81 for why this is a new wrinkle on 58, not a
  restatement of it.
- **No schema change.** `CURRENT_VERSION` is still 4; board feet derives entirely from
  dimensions already stored.
- **Known, deferred, and verified in a real browser** — see `docs/follow-ups.md`'s
  "From the board-feet round" section for the print-block finding above, what
  `formatBoardFeet` deliberately does not do (no rounding up, no waste factor, no
  user-configurable precision), and confirmation this pass used media emulation, not a
  real PDF render (follow-ups 70 and 79 still apply — this host's Playwright exposes no
  `pdf()`).

**Deferred behind it**, from the cut list's §7, recorded as decisions rather than
omissions: board-feet and sheet totals are no longer deferred — see the board-feet round
above — and sheet-goods nesting is no longer deferred either — see the sheet-nesting
round above. That closes the cut list's §7 list entirely, leaving only the two items
looked at and declined on purpose: CSV/clipboard export and name run-collapsing
(`Leg 1..4`), for reasons worth reading before proposing either again. In the older
ledger, **48 and 49** were the only two entries with a user-visible consequence —
unaffected by the cut list or the diagrams, and closed separately by the empty-solids
placeholder.

**What joinery did**, design in
`docs/superpowers/specs/2026-07-31-sloyd-joinery-design.md`, plan in
`docs/superpowers/plans/2026-07-31-sloyd-joinery.md`:

- **One primitive.** A `Cut` is a rectangular removal that runs fully across one of
  the board's dimensions. A dado is that cut in the middle of a face; a rabbet is the
  same cut at an edge — so the difference is *derived* (`cutLabel`), never stored.
  Fields are part-local (`face`, `from`, `across`, `offset`, `width`, `depth`), named
  in length/width/thickness, so a cut survives posture and rotation the way `grain`
  does. `face` and `across` name two dimensions; the third — the **position axis**
  that `offset` and `width` are measured along — is implied via `positionAxisOf`,
  never stored, so a cut cannot name the same dimension twice.
- **Schema 4.** `addCutsToV4` defaults `cuts` to `[]` on raw data before
  `validateBoard`, extending the chain to 1→2→3→4.
- **Sub-box decomposition, not CSG.** `src/document/cuts.ts` splits the board at
  every cut boundary into a grid of cells, drops each cell whose centre is inside any
  cut, and merges the survivors. Splitting first is what makes the centre test sound;
  dropping against the **union** is the whole of overlap handling, so two overlapping
  dados remove the overlapped stock once with no pairwise intersection case. CSG was
  rejected for a concrete reason: `boardUVs` returns a `Float32Array(48)` keyed to
  `BoxGeometry`'s 24 vertices, so arbitrary triangle counts would have invalidated
  invariants 12, 14 and 15 together. A board with no cuts still yields exactly one
  solid matching `boardExtents`, which is what makes joinery free for boards that
  don't use it.
- **Edges come from the grid**, not from the solids — see invariant 16.
- **UVs stay parent-relative**, so the figure runs continuously across a dado rather
  than restarting at it — see invariant 17.
- **Clamp on load, refuse in the panel.** `validateCuts` clamps a cut back inside a
  board that was later shrunk (a saved document must always open), dropping only what
  has no nearest legal value. The panel refuses out-of-range entry outright, because
  silently correcting a number the user just typed loses a measurement.

**What v2 did:** collapsed the four-value rotation select to a two-state **Grain**
select ("Along X" / "Along Z") — a rectangular box has 2-fold symmetry about the
vertical axis, so 0°/180° and 90°/270° were always literally indistinguishable — and
fixed the reorient-pivot bug (`boardExtents` swapped extents with the min-corner
pinned, so a 24×5½ board jumped sideways when it turned; `reorientedPosition` fixes
that by preserving the footprint's X/Z centre and the Y-min). `CURRENT_VERSION` went
to 2, with a migration folding 180→0 and 270→90. Plus wood grain textures: face, edge
and end grain distinguished per face, with plywood showing veneer on its faces and
visible plies on its edges.

**What v3 actually did**, design in
`docs/superpowers/specs/2026-07-31-sloyd-v3-design.md`, plan in
`docs/superpowers/plans/2026-07-31-sloyd-v3.md`:

- **Posture.** `standing` (boolean) became `posture`
  (`'flat' | 'on-edge' | 'upright'`), naming which dimension points up. One rule
  generates all six orientations — at 0° the earlier of `[length, width, thickness]`
  goes on X, at 90° they swap — and it reproduces all four of v2's rows exactly (that
  agreement is pinned by explicit tests). The two orientations it adds are the
  upright ones: a leg, a post or a stile could not be modelled before.
  `axisDimensions` — the single source for this mapping — moved into
  `src/document/geometry.ts`, with `boardExtents` now a direct expression of it in
  the same file. The viewport's separate copy is gone.
- **Part-local grain.** `grain` is its own field
  (`'length' | 'width' | 'thickness'`), independent of posture. The face whose
  normal runs along the grain shows end grain; face grain goes to the first of
  `[thickness, width, length]` that is not the grain; edge grain to the one left.
  Grain along length reduces to the old fixed map exactly. Grain changes which faces
  show which cut — it never moves a board, and is deliberately absent from the
  store's reorient predicate.
- **Schema 3.** The v2→v3 step maps `standing` to `posture` and defaults `grain`,
  running on raw board data before `validateBoard` — see invariant 11. Migration is
  now a real chain: a v1 file walks 1→2→3, folding 270→90 before it gains a posture.
- **Log-derived grain textures.** Wood is now three cuts through one log: face far
  from the pith (cathedral arches), edge through it (quartersawn lines), end the
  cross-section. The ring maths lives in `src/viewport/grainLog.ts`, pure and
  unit-tested, with `seededRandom`/`hash` moved there from `grainTexture.ts` — this
  closes follow-up 32. See invariant 14 for why `bandRadius` is `hypot(d, k·delta)`.
- **`boardUVSignature`**, added after the browser gate caught a real bug:
  `BoardMesh`'s geometry memo was keyed on a hand-written field list that did not
  include `grain`, so grain changes never reached the screen while the document was
  correct. See invariant 15.

**Post-v3 fixes**, found in use rather than in review: `DimensionField` and `NameField`
both share a display-staleness defect shape, closed in the same session — see
invariant 5 for the full mechanism, and follow-ups 36 and 45 for what each field's
specific consequence was. Separately, `fe4deed` (in the v3 branch above) fixed a real
bug by having sheet goods ignore `grain` entirely in the tiling rank, which also
silently removed the veneer rotation on plywood's face — the rule now promotes grain
among the two non-thickness dimensions for sheet goods, so the ply stack still spans
the true thickness *and* the veneer still turns; see follow-up 46 for the traced case.


## Follow-ups recap, as it stood on 2026-08-14

The authoritative list is `docs/follow-ups.md`. This is the prose recap that used
to live in CLAUDE.md's `## Open follow-ups` section.

`docs/follow-ups.md` lists everything found during v1 review, the two polish passes,
v2, v3, the post-v3 fixes, joinery, the cut list and its diagrams rounds, the
board-feet round, the sheet-nesting round, the snap-move round, the selected-board grabs
round, the cut-aware snap points round, the guide-points round, the type-anywhere round
the cardinal guides round and the project library round, consciously deferred
rather than missed, numbered 1-30 plus the per-release additions. Read it before starting new work
in the same area — several items are "correct but untested", which is exactly what a
refactor breaks silently.

**29 and 30 are closed** — the gizmo now has a size ceiling tied to the selected board
(with a floor that keeps it grabbable when zoomed far out), and the origin lines have
their own toolbar checkbox. **5 is closed** — the version gate now rejects versions
below 1 and non-integer versions. **32 is closed** — `hash` and `seededRandom` moved
to `src/viewport/grainLog.ts` and are unit-tested there. **36, 45 (the `NameField`
stale-write), and 46 (the plywood-grain regression) are closed** — see invariant 5
(display staleness, both fields), invariant 9 (`NameField`'s additional stale-write
mode), and the "Post-v3 fixes" paragraph above (plywood grain). All closures are
written up in place. **47 is open**: the toolbar's project-name field was checked
against the same display-staleness shape and does **not** have it — see
`docs/follow-ups.md` for why.

Joinery added **48-53**. **48 and 49 are now CLOSED**, together, by the single fix 48
itself predicted would cover both: a placeholder render whenever `boardSolids` is empty.
Both routes into the state are still reachable and still worth knowing before touching
the panel — 48's is a *Dimensions* write, which goes through `updateBoard` and never
meets the Cuts section's guard, so shrinking a board can leave a cut that removes all of
it; 49's is two individually-legal cuts that jointly do the same. What changed is the
consequence: the part now draws as a ghost, stays selectable, and can be recovered by
removing the offending cut, instead of vanishing until a reload silently repaired it.
**50-53 remain open**, all hygiene. See `docs/follow-ups.md` for the closure write-up,
including why a wireframe would have closed only half of 48 and why no guard was added
to dimension writes.

The joinery section also ends with a lesson rather than a defect, worth reading before
executing another plan: **seven of joinery's defects were in code the plan supplied
verbatim.** They were caught because implementers were told to fix the code rather than
the expectation, and to stop and escalate when they believed an expectation was itself
wrong — which happened once, correctly, and changed the plan.

The cut list added **54-58**. **56 and 58 are closed** by the branch's final review pass
— the modal is now contained (`inert` shell, focus on mount, focus restored on close)
and the print block no longer leaves `body` or `.cutlist-empty` dark; 54 and 55 were
also *corrected* rather than closed, 54 having overstated its risk and 55 having gained
55a, the one place the representative rule reaches a printed word. **48 and
49 were unaffected by it** (they were closed separately, in the viewport): the cut list
reports *stock* dimensions, and a board whose cuts happen to remove all of it still has
the stock it was cut from, so it appeared on the sheet correctly even back when it
rendered as nothing in the viewport.

The cut list diagrams added **59-64**. **59 is now closed** by the label layout round
below — depth labels no longer collide, because every number a cut owns lives in that
cut's own stacked leader row (cross-cut collisions close by construction) and the
up-to-three labels sharing a row are settled by `packRow` (collisions within a row
close by arithmetic on a measured monospace advance). **60** records
`MAX_ASPECT`/`MAX_HEIGHT`/`MIN_WIDTH` as browser-settled rather than test-settled — the
label layout round re-checked all three extremes with the new layout in place and
changed no constant. **61** confirms the §2 non-goal (one view per `(face, across)`
pair, cuts that name the same dimension twice) survived verification — the panel's own
`setFace` already prevents the degenerate case, so `diagram.ts`'s guard is
belt-and-suspenders, not load-bearing, in the UI path. **62 is now closed** — an
ordering guard on `band()`'s `Span` argument, added opportunistically while that
function was already open for another fix. **63** is latent-not-live still:
`DiagramCut.v`/`.kind`/`DiagramFit.sy` are unused by `PartDiagram` today. **64** is a
lesson, not a defect — Task 4's plan-supplied spacing constants overlapped a label with
the outline before review caught it, the same failure shape as joinery's "seven defects
in code the plan supplied verbatim," now with a second instance from a different
feature.

The label layout round closed **59 and 62**, amended **60, 63 and 65**, and added
**66-70** — see `docs/follow-ups.md`'s "From the label layout round" section. **68** is
a second lesson entry worth reading beside 64: this round produced a *third and
fourth* instance of plan-supplied code being wrong, both shaped the same way — a guard
written for one direction, and a test written to the guard rather than to the
requirement. **69** records what the sweep's green does and does not mean: it collects
only `<text>`, so a defect made of two fused `<line>`s (found by a human, not any
guard or test) was invisible to it. **70** records what was *not* verified — an actual
print-to-PDF render, which the Playwright MCP on this host cannot produce.

The per-face diagrams round **supersedes follow-up 61** (the `(face, across)` key's
non-goal no longer applies, because a face can no longer produce two figures at all —
see follow-up 72) and added **72-80** — see `docs/follow-ups.md`'s "From the per-face
diagrams round" section. **72** is the fragmentation defect itself, found by driving a
real browser with a twelve-cut board rather than by reading code. **73** records what
the re-key retired (`hasFar`, `DiagramCut.side`, the far-side dash) and why that isn't
a regression. **74** and **75** are harness entries: `getBBox()` ignoring an element's
own transform, and the harness's own first fix for that being written backwards
(`elCTM.multiply(svgInv)` instead of `svgInv.multiply(elCTM)`) — an identity for
unrotated text, so it produced false failures on rotated labels only, caught by
sanity-checking an absurd coordinate rather than by a failing assertion. **76** is a
negative browser finding: hatch versus cross-hatch alone isn't reliably
distinguishable at screen size — the legend line carries the distinction. **77**
confirms design §10's view-count risk as real but mild with measured sheet-length
numbers. **78** is a benign float-dedup gap in `boundaries()`, recorded next to
invariant 18's reasoning. **79** carries forward the still-unverified print-to-PDF
render. **80** is a fifth instance of the plan-supplied-constant lesson (64, 68): a
task report's justification for a replacement layout constant didn't reproduce under
review, closed by adding a real guard rather than trusting the arithmetic on its own.

The board-feet round added **81-84** — see `docs/follow-ups.md`'s "From the board-feet
round" section. **81** is a new wrinkle on follow-up 58, not a restatement: the print
block's `.cutlist-stock` was correctly enumerated into the `@media print` black-text
list, but a more specific two-class screen rule (`.cutlist-subtotal .cutlist-stock`,
brass) still outranked it, so the group subtotal printed brass on white through one task
review and one implementer self-review — caught only when task 4's browser pass actually
rendered the page, and closed by adding a matching two-class print override (`a54a086`).
**82** is the third instance of the 55/55a representative-row shape, resolved the
*other* way on purpose: board feet accumulates each board's exact volume rather than
`qty ×` the row's representative dimensions, so a row's total may not exactly equal what
a reader would compute from the rounded dimensions printed beside it — correct, because
rounding the total would make the purchasing number wrong. **83** records what
`formatBoardFeet`/`formatSquareFeet` deliberately don't do: no rounding up, no waste
factor, no user-configurable precision. **84** carries forward the still-unverified
print-to-PDF render (70, 79) — this round's browser pass used `emulateMedia`, not a real
PDF.

The sheet-nesting round added **85-98** — see `docs/follow-ups.md`'s "From the
sheet-nesting round" section. **85** records shelf FFD's density cost against a
maxrects packer as the design's deliberate choice, not a shortfall — guillotine
cuttability is a domain fact, not a quality tier. **86** carries follow-up 83's rule
forward from board feet to sheets: no offcut tracking, no waste factor, no rounding
up, plus this round's own non-goals (no solid-stock nesting, no hand-rearranging, no
mixed sheet sizes per material). **87** and **88** are the sixth and (a second,
related) instance of the plan-supplied-justification lesson (64, 68, 80) — an epsilon
test whose fixture never touched `EPS` at all, and a guillotine-cuttability test that
could not fail because its bound was derived from the parts it was checking; see
invariants 22 and 23 above for the mechanism of each. **89** is a pure-derivation
lesson: a first review-fix pass added a `throw` to `buildNesting`, which is called on
every cut-list render with no error boundary, and the actual fix collapsed two
predicates into one path instead. **90** is the round's own instance of the
cut-list-must-agree-with-itself defect the diagrams and board-feet rounds already hit
in different shapes — a placed part's dims printed as an unformatted, possibly
transposed float — closed by moving formatting into `nesting.ts`. **91** upgrades a
label-centring finding filed MINOR to load-bearing: the old baseline placed ink 3
units past the box `fitLabel` had just measured it against. **92** records two
deferred minors: a formatted-dims expression duplicated verbatim in two places in
`nesting.ts` with nothing pinning agreement, and no rendered sheet ever says "turned"
in words, so a near-square part's rotation is ambiguous on the page. **93** and **94**
are the Task 8 browser pass: no defect found, the exact `.cutlist-subtotal
.cutlist-stock` selector that broke in follow-up 81 re-checked and held, and the
still-open gaps (print-to-PDF, carrying 70/79/84; a 3+-shelf sheet's rendering, not
just its packing, unexercised). **95-98** came *after* that list was first written —
they are the final-review and post-merge additions (`316204d`, `7594473`), which is why
the snap-move round starts at 99 rather than at the 95 its own brief expected: an
unplaceable part counted in square feet but not in sheets, `fitLabel`'s terminal
`index` tier having no height check, board `id` uniqueness being newly load-bearing
(via `buildNesting`'s sort tiebreak and `SheetLayout`'s React key) but never enforced
the way `dedupeNames` enforces names, and the missing kerf-editing UI with its
asymmetric default — the `0.125` default under-counts for a wider kerf, which is the
direction that costs a trip back to the yard.

The snap-move round added **99-108** — see `docs/follow-ups.md`'s "From the snap-move
round" section. **99-105** are the design's §8 non-goals, recorded as decisions rather
than omissions and worth reading before re-proposing any of them: cut shoulders as snap
points (deferred at the user's direction, and cheap when it lands because it is a second
*provider*, not a change to `pickSnapPoint`), no free movement, no axis inference or
locking (downstream of the free-movement deferral, not an independent gap), no ghost
preview (rejected with the user — with snap-targets-only the result is fully determined
by the marker already on screen), single-board moves only (a selection-model change, not
a tool change), occluded candidates being pickable **on purpose**, and the tape measure,
guide points and guide lines the user named as the intended successors. **106** is a
harness entry in the shape of 74/75: every interaction Task 9 drove was a synthetic
`PointerEvent` at a screenshot-located pixel, because board corners have no DOM presence
— so real pointer-capture, touch and OS input timing were never exercised, and the one
artifact that produced (a confused `OrbitControls` drag state after
`releasePointerCapture` threw) was root-caused to the harness and worked around, not
absorbed into a finding. **107** and **108** are the round's own two lessons: the
**seventh** instance of the plan-supplied-code chain (64, 68 twice, 80, 87, 88) — a Task
3 test whose *fixture* left two boards at one default position, so the delta was
legitimately zero and `commitSnapMove` correctly took its no-op path, found by an
implementer who stopped and escalated rather than editing the assertion to match — and a
verification report that stated marker coverage more broadly than it had checked, closed
by taking the four missing screenshots rather than by narrowing the prose, because
narrowing would have been cheaper and worse.

The selected-board grabs round added **109-118**. **109-113** are the design's §9
non-goals and its §5 composition note, recorded as decisions: no click-to-select in Move
mode, no restriction on the target set, no multi-board moves, no gizmo or gate change,
and — the one that will matter soonest — the guide-points design's §3.1 board-owned
filter is *subsumed* by this round's selected-board rule, so whichever ships second must
merge the two into one expression rather than stacking them. **114** records that the
browser pass found no defect, stated plainly so the section is not read as having
findings it did not have. **115** half-closes follow-up 106: real `page.mouse` input and
a projector taken from the app's own `project()` replaced synthetic `PointerEvent`s and a
failed re-derivation; touch and pen remain unexercised. **116** is a verification-design
note — a marker's colour encodes snap *kind*, not owner, so the fixture was built with a
shared point that is a corner of one board and an edge midpoint of the other, which is
what let a screenshot say anything about ownership at all. **117** records the toolbar
hint's missing unit test as a decision — `panels/` *is* RTL-tested here, so the reason is
that the hint's real claim (nothing is markable or grabbable) cannot be made in jsdom at
all, not that panels are exempt. **118** is the newest link in the
plan-supplied-justification chain (64, 68 twice, 80, 87, 88, 107) and the first sourced
from a **reviewer** rather than a plan: a requested test whose premise — that a mutation
of `edit()`'s grab-clearing condition survives the suite — did not reproduce, both halves
of that condition already being pinned by a different existing test each. Closed by
running the two mutations and recording the output, not by adding a duplicate test.

The cut-aware snap points round **closed 99** and added **119-129** — 129 landed after
that round's own final review, which is why the guide-points round starts at 130 rather
than at the 129 its plan expected. **119-121** are the
design's §9 non-goals as decisions: no points on the shoulder walls (declined on clutter
grounds, *not* by the governing constraint — a wall is real drawn material, which makes
this the one exclusion that needed a different argument), no de-duplication against the
box lattice, and no fourth `SnapKind`. **120** carries the subtlety in the second of
those: two coincident candidates produce the identical delta, so the move is unaffected,
but they can differ in *kind* and therefore in marker hue, which means the colour is
decided by `pickSnapPoint`'s depth tie-break — and if that ever reads as flicker the fix
is a deterministic ordering rule, not a de-duplication step. **122** is the round's most
interesting entry: a browser pass found the round's own governing constraint failing on
the oldest code in the feature, and it was fixed in-branch (`999ca29`) rather than filed.
**123** is the accepted pick-radius finding with its measured numbers — 3.6 px separation
at the default camera, ±1.8 px aim tolerance, ±4.2 px at 43.25 px/inch, parity with
`PICK_RADIUS_PX = 12` at roughly 45-50 px/inch — and the reason no radius can fix it.
**124** collects what neither browser pass checked, from both reports. **125** is
follow-up 113 with a third contributor to the same branch — **closed by the guide-points
round, and by a document rather than by code; see 132**. **126** is the newest link in the
plan-supplied-justification chain (64, 68 twice, 80, 87, 88, 107, 118) and the first
sourced from a test *title*: "(fast path, no grid built)" pins neither half of itself.
**127** and **128** are deferred minors — two grab-clearing cases the store tests do not
reach, and three hygiene items including two type assertions resting on facts the
assertion cannot enforce. **129** is a post-round entry from that branch's final review:
three documents illustrated `dropGrabIfGone`'s rule with a claim a later task in the same
round had made false, visible only from outside both tasks.

The guide-points round **closed 105** (for two of the three things it named — guide lines
were dropped, with a reason) **and 125** (by a document rather than by code: there was no
filter to merge, so none was written) and added **130-141**. **130** and **131** are the
design's §9 non-goals and the guide-id exposure, both decisions rather than omissions —
semi-infinite construction lines are the one item there still genuinely open. **132**
records 125's discharge in the form a future reader needs, since an absent filter is
indistinguishable from a forgotten one. **133** is follow-up 120 gaining a *reachable*
instance at zero separation (a guide on a board corner), found stable 6/6 and 8/8 with the
mechanism confirmed in code — concat order plus first-found-at-equal-depth — and scoped to
one `boards` ordering. **134** is the `grabbed`/`tapeAnchor` asymmetry at `updateBoard`,
deferred with a condition and written into invariant 24 because it is a tidying trap in
both directions. **135** is what `BoardSnapPoint` bought and what it does not cover.
**136** records that neither browser-settled constant was retuned and what evidence
settled each. **137** and **138** are Task 10's three self-flagged concerns and its named
gaps. **139** is two store tests that cannot fail, honest rather than false — do not
"strengthen" them with an ESM spy. **140** is a **pre-existing** ~1-in-4 test flake, newly
diagnosed with evidence: `depthField.agreement.test.ts`'s heaviest case times out at
5000 ms, reproduces identically on master, and this branch touches none of that code;
remedy is a per-file `testTimeout` or splitting the case. **141** is the round's biggest
lesson and the largest single-round addition the plan-supplied-code chain has taken.

The type-anywhere round added **142-144**, all three about the same small surface. **142**
narrows the round's legibility deferral rather than adding to it: a guide hovered as the
tape's *target* draws the same size and hue as the typed preview beside it, and the
browser pass hovered a board corner, which is the case that cannot show it. **143** is a
coupling rather than a defect — `tapeTyped`'s anchor-loss clear is owned by a
`TapeReadout` effect, which is the right home and which rests on that component being
**unconditionally mounted**; the append fix in the same round is what turned the
consequence of breaking it from a cosmetic flicker into a silently wrong placement, so do
not "tidy" the mount behind `tool === 'tape'`. **144** is a knowingly-made trade: widening
the error-clearing effect to `[text, hovered]` cures two of `commit()`'s three refusal
causes and clears the third without curing it, because a boolean cannot express the
distinction at all — its named remedy is to make `error` carry its cause. **144 is now
CLOSED** by the cardinal guides round, with the cause names shifted from the ones it
proposed (`no-target` -> `no-direction`, `zero-length` -> `degenerate`) because the
question stopped being *is there a target*; the original entry is kept unedited beneath
its closure note, because what it records about the limits of one bit is what produced
the union.

**145 is SHIPPED** — cardinal-direction guide placement, named by the user on 2026-08-04
and executed the same day; the entry now carries an answer to each of the open questions
it recorded, including that its own "central question" collapsed rather than being decided.
It **narrows and does not close** 130's semi-infinite construction lines bullet, which
remains the one genuinely open item there — and the browser pass is what makes that
narrowing evidence rather than assertion: typed offsets are enough as a *mechanism*, and
what is still wanted is the line as a *visual*.

The cardinal guides round added **146-150**. **146** is the round's one finding and it is
against a claim rather than against code: design §5.2 illustrated its own mechanism with a
gesture (*click, type, Enter, click, type, Enter*, one axis press) that its own §3.1 makes
false, because `commit()` ends with `clearTapeAnchor()` — found by driving the sentence end
to end in a browser, since every individual task's code was correct, and it is follow-up
129's shape recurring with the claim present in the design *before* any code existed. The
three code comments that had copied it are corrected; the design and plan text are left as
the record.
**147** is the behaviour question 146 leaves open — should the axis outlive a commit? — a
§3.1 amendment and a human decision, with the trade and a cheap middle option written out
so it is not re-derived. **The user was asked and ruled SHIP AS-IS**, so it is open by
decision rather than by default: the single-sentence rule (the axis lives exactly as long
as the anchor) is worth one keystroke per guide, and it is worth revisiting only with real
use behind it — which now exists, the round being live and confirmed working. **148** is the most portable entry here and has nothing to do with
this round's feature: `store.ts` holds `gesturing` and `gestureSnapshotTaken` as
module-level closure variables that `replaceDocument` does not reset, so a component
unmounting mid-gesture leaks them into every later test in the file and silently breaks
undo bookkeeping; reproduced, worked around in-file with a `.blur()`, and independently
confirmed by a reviewer, with the real store-level remedy named and not attempted.
**149** records §8's non-goals as decisions. **150** carries the browser pass: no defect in
this round's code, no constant retuned, the disappearing-line observation recorded with the
framing §9.1's stub would rest on, `no-direction` found unreachable live and why, the named
coverage gaps, and two harness traps (autosave lagging the store by ~200 ms, and a DOM read
racing a React effect).

**The tape line of work is complete for now, and the project library was its successor.**
Three tape rounds landed on that surface in one day and all three are live; the user's original
critique of the first — *"I can effectively only duplicate existing grab-points, which adds
nothing"* — is fully answered, since a guide can now go 3" straight up from a corner with
nothing in that direction. The roadmap paragraph that used to sit in the status section was
that round; the project library (08-14) replaced it, and `docs/follow-ups.md`'s open
entries — 130's semi-infinite construction lines and 147 among them — are where the next
conversation should start.

**From the project library round: 151-156.** Full narrative in the round's own section
above and in `docs/browser-verification-project-library.md`. **151** and **152** are the two
cosmetic findings the browser pass recorded rather than fixed — the row's controls reveal
independently on keyboard focus, so a keyboard user never sees that a second one follows,
and Escape leaves focus on `<body>` rather than returning it to the caret. **153** and
**154** are what the pass could not reach: a genuinely quota-full `localStorage` (only the
unrecognised-layout route to `available === false` was driven live), and two tabs sharing one
origin — a materially new situation this round creates, since each tab now holds its own
`activeId` and its own autosave timer and nothing listens for the `storage` event. **155** is
the round's most portable entry and the one to read before executing any plan: **six**
plan-supplied tests were shown by mutation to be incapable of failing, enumerated one by one,
with the pattern named — a test whose subject is an ordering, a refusal, or a "cannot exceed"
property must be mutated before it is believed. **156** records the App fake's remaining
`activeId` divergence, left knowingly because the contract is pinned at the adapter layer
instead, which is the layer the bug lived in.

One entry is a lesson rather than a defect and is worth reading before touching anything
in the viewport: **26a**. Browser verification on this host runs on software GL
(llvmpipe, no GPU), which returns 1.0 for `pow(0.0, 0.0)` where real hardware returns
NaN. That difference hid a grid bug completely — it looked correct in every screenshot
and shipped as a camera-following disc. Anything resting on undefined or
precision-sensitive shader behaviour needs a human looking at real hardware.

Host-level open items (proxy auth, Cloudflare, monitoring) are in
`DEPLOYMENT.local.md`, not in the public repo.


---

## Removed from CLAUDE.md, 2026-10-07

> CLAUDE.md was condensed from 190KB on 2026-10-07. The sections below are the text it
> carried before that, verbatim: Status (with the rounds table and the deployment rule),
> the annotated module tree, the full Invariants and the Open follow-ups digest. CLAUDE.md
> keeps the rules in condensed form and wins where the two disagree; this is the record.

### Status

Static SPA, containerized, **2080/2080 tests passing across 75 files** (the ~1-in-4 `depthField.agreement.test.ts` flake is closed — follow-up 140), schema
`CURRENT_VERSION` **11**.

**PRODUCTION MATCHES `master` as of 2026-10-07 with the components round live** — bundle `index-3fpWh8yo.js`, CSS `index-QQ-rJZea.css`, merge `9012e1e`, **schema 11** (rolling back past it strands v11 documents; export first).

**The components round (2026-10-07) is merged (`9012e1e`) AND deployed.** It is round 2 of 2. **Duplicate and Copy in a row of an assembly SHARE its definition**: an edit inside any copy changes them all, in one undo entry, and **Make Unique** splits a copy off one level deep. **Links became shared `Shape`s**: a linked part stores only its own fields plus a `shape` id, so the shared fields are stored once. Shared copies show `×N`, "Shared by N copies", **Select copies** and **Make Unique**. Joinery keeps sharing where results come out identical (closes follow-up 223). Its live check was driven HEADLESS, because the SSH-forwarded display the user watches from had gone; the user did not watch (`docs/browser-verification-components.md`). Invariants 45 (rewritten) and 46 (amended); spec `docs/superpowers/specs/2026-10-06-sloyd-components-design.md` (§8 records the implementation amendments). Residues are follow-ups 229-231.

**Before it, the assemblies round was live (2026-10-06)** — bundle `index-DVAS8FuS.js`, CSS `index-BYFkbcnj.css`, deployed commit `029becf` (merge `699cc45`, then the grey fade and click-empty-to-close-a-level, both at the user's request), **schema 10**; before those two, `index-hmc0odAl.js` (`f8f76e8`) (rolling back past it strands v10 documents; export first).

**The assemblies round (2026-10-06) is merged (`699cc45`) AND deployed (`index-hmc0odAl.js`).** Claude drove its live check on the dev server (`docs/browser-verification-assemblies.md`); the user approved the merge and the deploy without reporting hands-on results, so the fade on real hardware is still unconfirmed. It is round 1 of two, in the user's order: assemblies, then components (shared definitions). Select parts and **Group** (Ctrl/Cmd+G). The parts become an assembly, a real definition/instance tree that nests, duplicates (an INDEPENDENT copy in round 1), moves and turns as one. SketchUp's click model: a click selects the outermost assembly, a double-click opens it (everything outside fades but stays clickable), and Escape closes it. **Ungroup** is Ctrl/Cmd+Shift+G. Names are unique per level, and the cut list and joinery name parts by path (`Cabinet › Drawer › Side`). Invariant 46; invariants 8 and 33 are restated per level (spec `docs/superpowers/specs/2026-10-06-sloyd-assemblies-design.md`). **Schema 10**: `instances` and `definitions`. Residues are follow-ups 224-228; 224 holds round 2's design questions.

**Before it, the linking round was live** — bundle `index-BwdHsyEM.js`, CSS `index-C7v9uwho.css`, merge commit `d3120cf`, **schema 9** (rolling back past it strands v9 documents; export first). Before it: copy in a row `index-B8i7dotN.js` (`7487aca`, 2026-10-06, schema 8), quarter turns `index-bSuJPbkx.js` (`a24287f`, 2026-10-05), hide/unhide `index-BpdcUlXf.js` (`366eb37`, 2026-10-05), multi-select `index-D7ySMvky.js` (`232917f`, 2026-10-05), joinery residues `index-D_wzi7Bx.js` (`2b96eb2`, 2026-10-05), joinery fixes `index-BzWa2ZGT.js` (`c31dd82`, 2026-10-05), fu 197 `index-Ci3NLhVT.js` (`658dfcc`, 2026-10-05), fu 200 `index-DjL6FbOz.js` (`f37734b`, 2026-10-05), 198/199 `index-BvsB1zA6.js` (`fb8a094`, 2026-10-05), cut storage `index-JBiJohQE.js` (`7fa749d`, 2026-10-04), cut lines `index-BPmx9i74.js` (`f602a2d`), cut words `index-Cw_EeWuY.js` (`8c9be52`), joinery `index-Ci7lVCzJ.js` (`d2a14ac`), phantom cut `index-B2Yuq550.js` (`e7bf3bc`), stopped cuts `index-CoHIAVxf.js` (`c054ede`), which bumped the schema to 7 (rolling back past it strands v7 documents; export first). Before it, 2026-10-03: key check `index-BhhW2iNw.js` (`d0ba83b`), held and stable `index-B9DOKF_H.js` (`a0f452f`), batch variety `index-CHx6ZAo-.js` (`b46b28d`). The Generate round's own deploy, earlier the same day, is described next. It served
bundle `index-BAsxEohe.js` with CSS `index-DEQSkZ3q.css`, from merge commit `fa834dc`. A
person stores a Claude API key in Settings, describes a piece, and gets 1–3 prototypes built
from boards, each saved as a **new, unactivated** library project (invariant 36). **It is
the first round with a network dependency**: the browser calls `api.anthropic.com`
directly, and the CSP's `connect-src` names it. **It was deployed before its live test, at
the user's request, and the user then drove real generations on production.** That was safe
only because generation never writes into an existing project. The better route is now
known: the user can **watch** the Playwright browser this session drives, so next time
Claude drives the dev server and the user supervises. Results are in
`docs/browser-verification-generate.md`. 6 of 6 generations completed. It left two
findings: 164, a batch converging on one design, and 165, a support check that passed a
badly supported part; both are now CLOSED (below).

**The joinery residues round (follow-ups 182, 186, 188, 191, 201–203, 2026-10-05) is merged AND deployed.** Verified against the dev server with the user watching, one paid run (`docs/browser-verification-joinery-residues.md`). A rabbeted panel is resolved as one unit from its final box, so its pockets leave no voids and parts in its path are trimmed (182, 201); default tenons shrink to 1/4in, else butt (188); joinery blockers judge solids (203); every `resize` is pre-checked, so an end already cut is a skip, never a throw. No schema change. Residues are 205–206.

**The joinery fixes round (follow-ups 183, 184, 185, 190, 2026-10-05) is merged AND deployed.** Verified against the dev server with the user watching, three paid runs (`docs/browser-verification-joinery-fixes.md`). Default tenons from opposite faces are capped under half the post (190), crossings run bottom-up with a swept-volume blocker (185), a rabbeted panel carries its outer-face chain or refuses before any mutation (183), and the dialog reports the re-ground (184). No schema change. Residues are 201-204.

**The linking round (2026-10-06) is merged AND deployed; its live check passed with the user watching** (`docs/browser-verification-linking.md`). The LAST of the three repeated-parts rounds (quarter turns, copy in a row, linking). Select 2+ parts and **Link**: the FIRST selected part's size, material, grain, posture and cuts (cut ids included) go to the others, and each keeps its own name, position and turn. An edit to a shared field of a linked part, a cut edit included, then reaches every member in the same undo entry, hidden members too. **Unlink** keeps the values; a link left with one member dissolves. Duplicate and Copy in a row copies join the source's link. The group panel shows a "will match" line when Link would change parts; a linked part's single panel shows a block with **Select linked** and **Unlink**; a linked row in the parts list carries a chain icon (invariant 45; spec `docs/superpowers/specs/2026-10-06-sloyd-linking-design.md`). **Schema 9**: `Board.link`, a label. **Rolling back past it strands v9 documents; export first.** Residues are follow-ups 221-223 (223, joinery unlinking the linked parts it cuts, is open by decision).

**The copy-in-a-row round (2026-10-05) is merged AND deployed; its live check passed with the user watching** (`docs/browser-verification-copy-in-a-row.md`). Round 2 of the three repeated-parts rounds, in the user's order: quarter turns, then copy in a row, then **linking** (shipped 2026-10-06; copies made here are ordinary, and a copy of a LINKED part joins its link). Properties' **Copy in a row…** (under the Duplicate row, in both panels) opens an inline form: count (the TOTAL in the row, original included), a direction (±X, ±Y, ±Z) and one of three spacings, gap, centre-to-centre pitch, or fit N across a distance, with a live summary and one Apply that is one undo entry (spec `docs/superpowers/specs/2026-10-05-sloyd-copy-in-a-row-design.md`; invariant 25 extended). No schema change. Residues are follow-ups 218-220; 218 and 219 are closed by the final review, 220 keeps one record-only item.

**The quarter turns round (2026-10-05) is merged AND deployed; its live check passed with the user watching, one paid joinery run** (`docs/browser-verification-quarter-turns.md`). The first of the three repeated-parts rounds, in the user's order: quarter turns, then copy in a row, then linking. `rotation` is now `0 | 90 | 180 | 270`, all TRUE rotations about the vertical, counter-clockwise from above; before it, 90° was a mirror across the X=Z diagonal, so identical parts could never face their cuts toward (−X, +Z). `axisFrame` is the one home of the turn table and every part↔world crossing goes through its helpers (invariant 44; spec `docs/superpowers/specs/2026-10-05-sloyd-quarter-turns-design.md`). Properties' Turn offers all four. **Schema 8**: `trueTurnsToV8` mirrors the cuts of every existing 90° part with cuts so it looks exactly as before. **Rolling back past it strands v8 documents; export first.** The visible cost: a migrated 90° part may measure its cuts from the other end on the sheet, and joinery on Generate's 90° parts now names the opposite end of the part for the same world cut. Generate still produces only 0° and 90°. Residues are follow-ups 215-217 (215 is the open handedness-across-postures question).

**The hide/unhide round (2026-10-05) is merged AND deployed; its live check passed with the user watching** (`docs/browser-verification-hide-unhide.md`), and it fixed a pre-existing projection-swap framing bug. Each part-list row has an eye; H hides the selection, Shift+H (and **Hide others** in Properties) hides the rest, Alt+H (and **Show all (N)**) shows everything (invariant 43; spec `docs/superpowers/specs/2026-10-05-sloyd-hide-unhide-design.md`). A hidden part is not drawn, not a snap point, not framed by Home and never selected; it is still in the cut list, joinery, Generate, the checks and the saved file. Hidden-ness is view state, not saved, so no schema change, but it is undoable. Repeated parts followed (all three rounds live 2026-10-06). Residues are follow-ups 213-214.

**The multi-select round (2026-10-05) is merged AND deployed; its live check passed with the user watching** (`docs/browser-verification-multi-select.md`). Shift/Ctrl-click and Ctrl/Cmd+A build a selection; move together, delete, duplicate and shared Properties fields (length, width, thickness, grain, material) act on all of it (invariant 42; spec `docs/superpowers/specs/2026-10-05-sloyd-multi-select-design.md`). No schema change. A selection change mid-drag ends the gizmo drag. Hide/unhide and repeated parts followed it, in the user's order; all are live. Residues are follow-ups 207-211. From the live check, Enter in a field now commits AND blurs (fu 212, every field).

**The fu 197 round (2026-10-05) is merged AND deployed.** `clippedRegion` is the cut's box clipped to the board, and the drawing's leader spans, the snap points, `cutShape`, `openSides` and `findTenons` all read it (`docs/browser-verification-fu197.md`). No schema change; a cut inside the board shows exactly as before.

**The fu 200 round (2026-10-05) is merged AND deployed.** `runAxis` and the word table compare computed extents within `FLUSH_EPSILON`, so a square typed in millimetres reads exactly like its fractional twin (`docs/browser-verification-fu200.md`). No schema change; fractions provably unchanged.

**The 198/199 round (2026-10-05) is merged AND deployed.** No Match note when only the square tie's default decides a cut's direction (`runByDefault`), and a growing part's cuts follow their shape in `rebaseCuts` (`docs/browser-verification-fu198-199.md`). No schema change. Follow-up 200 followed.

**The cut storage round (follow-ups 195, 196, 2026-10-04) is merged AND deployed.** Joinery stores each cut the way the sheet reads it (`storedAsShape`), Properties offers **Match the cut list** for one stored the other way (guarded: offered only when the sheet would read the same), and a square opening's direction reads only its shape (`docs/browser-verification-cut-storage.md`). No schema change. Its open questions, 198 and 199, are closed by the 198/199 round.

**The cut lines round (follow-ups 192–194, 2026-10-04) is merged AND deployed.** `cutShape` is the one description of a cut; the setup line and the drawing both format from it, and a with-grain channel says `groove` (`docs/browser-verification-cut-lines.md`). No schema change. Its open questions, 195–197, are closed by later rounds.

**The cut words round (follow-ups 180, 181, 189, 2026-10-04) is merged AND deployed.** Words only: a cut is named from the stock actually left around its opening, a tenon prints as one line (`docs/browser-verification-cut-words.md`). No schema change.

**The joinery round (phase 2, follow-up 171, 2026-10-04) is merged AND deployed.** "Add joinery…" returns the open design joined, as a new unactivated project
(`docs/browser-verification-joinery.md`). No schema change. Read invariants 38 and 41 before
touching `generate/joints/` or `checkDesign`.

**The phantom-cut round (follow-up 178, 2026-10-04) is merged AND deployed.** A cut a board edit has left removing nothing is hidden from the cut list, its
drawings and the snap points, and flagged on its Properties row; it is kept, so growing the
board back restores it (`docs/browser-verification-phantom-cut.md`). No schema change.

**The stopped cuts round (2026-10-04) is merged AND deployed.**
A `Cut` can stop short of either end (`stopMin`/`stopMax`), schema **7**, so mortises exist
for phase 2 (171) to write its overlap rule against. Verified against the dev server with the
user watching (`docs/browser-verification-stopped-cuts.md`). Rolling it back strands v7 files;
export first.

**The key check round (follow-up 174, 2026-10-03) is merged AND deployed.** Settings refuses a key with whitespace or non-ASCII inside it,
verifies a newly typed key with one free `GET /v1/models` before storing it, and an auth
error now carries the API's own reason. There is **no prefix rule**, on purpose
(`docs/browser-verification-key-check.md`).

**The held and stable round (follow-up 165, 2026-10-03) is merged AND deployed.** `checkDesign` now reports a part that is not *held* (`hangs`) and a
piece that would *tip* (`tips`), and the model is told both rules up front (invariant 39).
Verified against the dev server with the user watching
(`docs/browser-verification-held-and-stable.md`). There is no schema change.

**The batch variety round (follow-up 164, 2026-10-03) is merged AND deployed**, confirmed by
page load, bundle hash and the CSP header at the edge and in-network. A batch of 2–3 now makes one planning call
(`generate/concepts.ts`) for N structurally contrasting concepts, and each run designs its
own; a batch of 1 is unchanged. It was the first live pass **driven by Claude with the
user watching**. The user judged both batches (a side table on Sonnet, a bench on Opus)
structurally different, which closed 164. Results are in
`docs/browser-verification-batch-variety.md`. There is no schema change, so rolling it
back costs nothing but the round.

**The previous production build, 2026-08-31.** It served bundle
`index-CZu96cak.js` with CSS `index-CtYur9k3.css`, which is `eb6a632` — the ply-sign round
(follow-up 163), the day's **fifth** deploy and the only one of the ten rounds that came from
a user bug report rather than the ledger. It fixes a real rendering defect that had been live
since v3: `FACE_AXES` discarded the *direction* of each of `BoxGeometry`'s UV axes, so on a
board with a **cut** each solid's sub-range landed on the wrong side of its face and the two
solids meeting at a split plane disagreed about the coordinate there. Visible only on
**plywood with a cut** — invariant 35 says why that combination and no other. **Note the
mirror of the CSS/JS-hash note below: this round moved the JS hash and left the CSS hash
alone**, being TypeScript-only. **163 was not exercised against production either**, and its
reason is the strongest of the series: seeing it needs a plywood board *with a cut*, so
exercising it would write a document. Its correct appearance on a healthy empty load is no
appearance, and that was checked; the change itself was measured against the dev server with
`gl.readPixels` (`docs/browser-verification-ply-cut-uv.md`).

The day's fourth deploy served `index-DU8uasNy.js` with CSS `index-CtYur9k3.css`, which was
`c50a138` — the key-list round (follow-up 162), the smallest round yet shipped: one CSS rule,
dropping the default disc the sheet's key list drew in front of a line that already numbers
itself. **Note that a CSS-only change still moves the JS hash** — the entry chunk
references the CSS asset by name — so a moved JS hash is not by itself evidence that
behaviour changed.

The day's third deploy served `index-CePWNaxg.js`, which was `5985ee2` — the turned-index
round (follow-up 161), a rendering change to the printable cut list: a turned part whose
rectangle fits its name but not its dimension line now demotes to a numbered box whose key
entry carries name, dimensions and the word, instead of printing a bare name that says
nothing. Neither 161 nor 162 was exercised against production — both need parts nested on a
sheet, so exercising either would write a document — and both were verified against the dev
server instead (`docs/browser-verification-turned-index.md`), which is the deployment rule
working rather than a gap. Both confirmed live by page load and asset hashes at the edge and
in-network, with `localStorage` cleared in the verifying browser afterward.

The day's second deploy served `index-8v7-ukbU.js`, which was `59d531b` — the
duplicate-error round (follow-up 159). Its one shipped change could **not** be exercised
live either: reaching it means manufacturing a corrupt library state in a production browser,
so it was driven against the dev server on that seeded state
(`docs/browser-verification-duplicate-error.md`). Its correct appearance on a healthy
production load is no appearance, and that was checked. The first deploy that day served
`index-Bt74Y3lR.js`, which was `4484f92`. That build shipped three rounds at once: the
id-uniqueness round (follow-ups 97 and 131), which had been unreleased by decision; the
gesture-flags round (follow-up 148); and the turned-label round (follow-up 92), **the only
user-facing change of the three** and the one that prompted the deploy. Confirmed live by
page load and bundle hash at both the edge and in-network, with `localStorage` cleared in the
verifying browser afterward. The turned label itself was **not** exercised against
production — it needs boards, so exercising it would write a document — and was verified
against the dev server instead (`docs/browser-verification-turned-label.md`), which is the
deployment rule working rather than a gap.

**Check what a later commit touches before reading `git log` as a pending release.** Two
different things make `git log` look ahead when it is not, and both are normal here:

- **The deployed commit ALWAYS trails `HEAD`, by construction.** A deploy's own record — this
  Status block, the runbook entry, the history note — is written *after* the deploy it
  describes, so the commit naming a bundle can never be the last commit. Expect at least one
  docs-only commit past whatever hash Status names, and do not read it as unreleased work.
- **Some rounds ship nothing at all.** Three inside the current build are edit-tests-only and
  built a byte-identical bundle: the agreement-test round (follow-up 140), 159's focus test,
  and the whole delete-token round (follow-up 160).

**Nothing is pending** (the components round is live, above). `DEPLOYMENT.local.md` carries every runbook entry and bundle hash.

**The 2026-08-15 project-library deploy was the first that ACTS on a user's stored data at
page load**, which
changes what "verified by loading the page" buys — see the deployment rule below. Every
earlier round's feature was inert until exercised; adoption is not. Read
`DEPLOYMENT.local.md`'s entry for the safety argument and the asymmetric rollback cost
before assuming a future round can be reverted as cheaply.

**The project library changed the storage layout, and NOT the schema.** There are now two
things carrying a version: the document's `version` (still **6**) and the library index's
`layout` (**1**), and they change for unrelated reasons. The consequence to hold on to:
**rolling back past this round costs nothing at the document level** — a `.sloyd` file this
build writes is byte-identical to one written before the library existed, and a pre-round
build finds `sloyd.autosave.v1` exactly as it left it. The one thing a rollback loses is any
project created *after* adoption, which lives in `sloyd.project.<id>` keys the old build
cannot see. Export first. This is not true of the two rounds before it — see the rollback
paragraph below.

**The tape line of work is complete for now** — three rounds landed on that surface on 08-04
and all three are live. **The project library (08-14) was the successor**, chosen from the
user's own critique that there was no clear way to store, switch or create projects; it is
merged and live as of 2026-08-15. Its two loose ends were closed on 2026-08-31 by the
switch-token round (follow-ups 157 and 158), which is live, and the same day's id-uniqueness
round (97 and 131) closed a pre-existing gap that the sheet-nesting round had made
load-bearing.

**The Generate round (2026-10-03) was the successor**, chosen by the user from a blank
slate. **Batch variety (164) and held and stable (165) followed it and are done.** The
planned follow-on is **phase 2, refine and joinery (follow-up 171)**; read invariants 38
and 39 first, because joinery is exactly where "overlap" and "held" both change meaning.
174 (the key check) is done too. Phase 2's joinery half (171) shipped on 2026-10-04.

**As of 2026-10-07: the components round is merged AND deployed; nothing is pending. NO SUCCESSOR IS CHOSEN: ask what to work on.**

**Earlier on 2026-10-06, before the assemblies round: NOTHING WAS PENDING and NO SUCCESSOR WAS CHOSEN.**
The user asked on 2026-10-05 for three features, in order, and all three are live: multi-select,
hide/unhide, and repeated parts (split by the user into quarter turns, copy in a row and linking).
Production matches `master` (`index-BwdHsyEM.js`, schema 9). The docs-only commits past the merge
`d3120cf` are its own record. **Ask what to work on; do not pick.** Open near the recent code:
223 (joinery unlinks the linked parts it cuts, open by decision), 221 (a hand-edited linked file
without cut ids unlinks on load, fails safe), 215 (posture handedness, a question), 205/206
(joinery's safe refusals) and **179, refine by instruction**. The paragraphs below are earlier
states, kept for their reasoning.

**As of 2026-10-05: the cut-list line of work that followed joinery (follow-ups 180–200) is
COMPLETE and live**, across seven rounds: cut words, cut lines, cut storage, 198/199, 200 and
197. Every follow-up it raised is closed. **No successor is chosen.** What remains open on the
ledger near this code is joinery's own residue (205, 206; 182–191 and 201–203 are closed, the
residues round on its branch) and
**179, refine by instruction**, phase 2's other half. Ask before starting anything.
The paragraphs below are the 2026-08-31 state, kept for its reasoning.

**As of 2026-08-31: NO SUCCESSOR FEATURE ROUND HAD BEEN CHOSEN, and 130 is no longer the presumed one** — it
was picked on 2026-08-31 and set aside a moment later without a stated reason, so treat it
as available rather than as either chosen or rejected.

**The 08-31 session ran TEN rounds instead, across FIVE deploys, and every one of them is now
live** — 157/158, 97/131, 148, 92, 140, 159, 160, 161, 162 and 163, all listed in the table
below. Three ship nothing on their own (140, 159's focus test, and all of 160: test files
only, byte-identical bundles).

**NINE of the ten were small already-diagnosed items off the ledger. 163 is the exception and
is a different kind of thing, which is the part worth carrying forward:** it started from a
user bug report, it was a live rendering defect dating to v3 rather than a known residue, and
the first investigation measured the wrong layer clean and said so before the user's second
message ("only when I add a cut") narrowed it. Read its follow-up entry before writing any UV
assertion — a 48-case sweep written *during* that diagnosis passed with the bug live.

**NO CANDIDATE IS STANDING and nothing is pending.** The standing-candidate list is empty for
the first time since the tape rounds: 160, 161, 162 and 163 all closed on 08-31, and 161's own
residue (162) closed the same day. 163 left a residue of its own and it is **open by
decision, not by oversight** — the measured legibility of a plywood edge at 3/4in (sub-pixel
ply rules, a 7% light/dark step, the mesh outline covering the outer plies only). The user was
shown the measurements and ruled that the layers read as even. Do not re-open it without
asking. 130 remains available-but-unasked — read its bullet below
before proposing it, especially 26a's cost. **So the next conversation starts from a blank
slate on feature direction**, and the honest first move is to ask rather than to pick from
`docs/follow-ups.md`, whose remaining open entries are deferred-by-decision or
recorded-negative findings rather than queued work.

**The cut list line of work is CLOSED as of 2026-08-01.** Cut list, diagrams, label
layout, per-face views, board feet and sheet nesting are all shipped and merged. Do not
treat any of them as in-flight, and do not re-propose the two items declined on purpose:
CSV/clipboard export and name run-collapsing (`Leg 1..4`).

### Rounds shipped

Each row's design spec is `docs/superpowers/specs/<date>-sloyd-<slug>-design.md` and, for
the later ones, a browser pass at `docs/browser-verification-<slug>.md`. The full
narrative for every row is in `docs/history.md`. **Screenshots from a browser pass live in
`docs/img/`** — new as of the turned-index round (161), which is the first pass where the
thing under test was a layout decision rather than a value, so a DOM readout alone did not
show it. Prefer a readout where one suffices; add an image when the finding is spatial.

| Round | Date | Schema | What it added |
|---|---|---|---|
| v1 + polish | 07-29/30 | 1 | boards, gizmo, unique names, origin axes, grid |
| v2 | 07-30 | 2 | two-state grain orientation, reorient-pivot fix, wood textures |
| v3 | 07-31 | 3 | posture, part-local grain, log-derived grain textures |
| post-v3 fixes | 07-31 | — | `DimensionField`/`NameField` staleness (invariant 5), plywood grain |
| joinery | 07-31 | 4 | `Cut` — stock removed from a board, by sub-box decomposition |
| cut list | 08-01 | — | the printable bench sheet, derived not stored |
| cut list diagrams | 08-01 | — | each part's joinery drawn on the sheet |
| label layout | 08-01 | — | measured labels; nothing overlaps or bleeds (invariant 19) |
| per-face diagrams | 08-01 | — | re-key on `(face, from)`; perpendicular cuts draw together |
| board feet | 08-01 | — | the purchasing number beside the bench numbers |
| empty-solids placeholder | 08-01 | — | *no spec* — ghost box for a fully-consumed board (invariant 21) |
| sheet nesting | 08-02 | 5 | sheet count + guillotine-cuttable layout; `stock: { kerf }` |
| snap-move | 08-02 | — | the Move tool: point-to-point board placement |
| selected-board grabs | 08-03 | — | grab candidates narrowed to the selected board |
| cut-aware snap points | 08-03 | — | every `Cut` contributes snap points; fixed an older rabbet defect |
| guide points + tape | 08-04 | 6 | the Tape tool, `guides: GuidePoint[]` |
| type-anywhere entry | 08-04 | — | *no spec* — typing a digit anywhere routes into the readout |
| cardinal guides | 08-04 | — | `X`/`Y`/`Z` lock a world axis for a typed distance |
| project library | 08-14 | — | multiple projects in the browser; `sloyd.library.v1` |
| switch-token fixes | 08-31 | — | *no spec* — one in-flight token for the four adopting handlers (invariant 32); the pending write becomes a captured-pair thunk |
| id uniqueness | 08-31 | — | *no spec* — `takeId` closes follow-ups 97 and 131; duplicate board and guide ids are repaired on load (invariant 33) |
| gesture flags | 08-31 | — | *no spec* — follow-up 148: `gesturing`/`gestureSnapshotTaken` move into the store's state, so `replaceDocument` ends a leaked gesture |
| turned label | 08-31 | — | *no spec* — follow-up 92: `formatDims` is the one home of `length × width`, and a turned part's label says so in words |
| agreement-test cost | 08-31 | — | *no spec* — follow-up 140: the agreement test hoists `boardSolids` out of its probe loops; no source change |
| duplicate error | 08-31 | — | *no spec* — follow-up 159: a failed duplicate reports its cause inline on the failing row |
| delete token | 08-31 | — | *no spec* — follow-up 160: `deleteProject`'s index write is pinned synchronous with its read; no source change |
| turned index | 08-31 | — | *no spec* — follow-up 161: `fitLabel`'s `requireDetail` removes the `name` rung, so a turned part demotes to `index` rather than printing a bare name |
| key list | 08-31 | — | *no spec* — follow-up 162: `.cutlist-layout-key` gets the `list-style: none` reset every other list in the app already had. CSS only |
| ply sign | 08-31 | — | *no spec* — follow-up 163: `FACE_AXES` carries each UV axis's SIGN, so a solid's sub-range lands on the right side of its face (invariant 35). The one round of the day that came from a bug report |
| generate | 10-03 | — | prototypes from a description via Claude; each generation is a new, unactivated project (invariant 36) |
| batch variety | 10-03 | — | one planning call gives each run in a batch of 2–3 a contrasting concept (fu 164); a batch of 1 is unchanged |
| held and stable | 10-03 | — | checkDesign reports a part that is not held and a piece that would tip (fu 165, inv 39) |
| key check | 10-03 | — | *no spec* — fu 174: Settings shape-checks a key and verifies it with a free call before storing it; the auth error carries the API's reason. No prefix rule |
| stopped cuts | 10-04 | 7 | a `Cut` stops short of either end (`stopMin`/`stopMax`): mortises, through mortises, stopped dados, notches. One field table, two readers (inv 40) |
| phantom cut | 10-04 | — | *no spec* — fu 178: a cut a board edit has left removing nothing is hidden from the cut list, drawings and snap points, and flagged on its row; kept, not dropped |
| joinery | 10-04 | — | "Add joinery…": sites found by code, one model call chooses, `pocketFor` recipes build mortise and tenon / dado / stopped dado / rabbet / half-lap into a new unactivated project (invs 38 rewritten, 41) |
| cut words | 10-04 | — | fu 180/181/189: a cut is named from its OPENING, open meaning NO STOCK left (`openSides`), so one shape gets one word; `findTenons` prints a tenon as one line; corner notch; mortise by depth:length |
| cut lines | 10-04 | — | fu 192/193 (194 by decision): `cutShape` is the ONE description of a cut (word, run axis, position, stops at closed ends); the setup line AND the drawing format from it, never stored fields; `groove` with the grain, solid wood and plywood |
| cut storage | 10-04 | — | fu 195/196: `storedAsShape` — joinery stores a cut the way the sheet reads it; Properties' **Match the cut list** (one undo, same stock, guarded so the sheet never changes); the square tie reads only the shape |
| 198/199 | 10-05 | — | *no spec* — fu 198: `CutShape.runByDefault`, no Match note when only the tie's default decides; fu 199: `rebaseCuts` re-stores by shape (judged before the growth), so growth never depends on storage |
| fu 200 | 10-05 | — | *no spec* — computed opening extents compare within `FLUSH_EPSILON` in `runAxis` and the word table (invariant 22's rule), so a millimetre square reads like its fractional twin; stored values stay exact |
| fu 197 | 10-05 | — | *no spec* — `clippedRegion`: the cut's box clipped to the board is the one clip read by everything that shows a cut (drawing spans, snap points, cutShape, openSides, findTenons); an in-session overhang draws as what remains |
| multi-select | 10-05 | — | `selectedIds`: Shift/Ctrl-click, Ctrl/Cmd+A, group move/delete/duplicate, shared Properties fields; one writer for user selection changes (inv 42); a selection change mid-drag ends the gizmo drag; Enter commits and blurs a field (fu 212) |
| quarter turns | 10-05 | 8 | `rotation: 0 \| 90 \| 180 \| 270`, true rotations; `axisFrame` is the one turn table and every part↔world crossing goes through its helpers (inv 44); `trueTurnsToV8` mirrors old 90° parts' cuts so they look unchanged |
| copy in a row | 10-05 | — | `rowLayout` (gap / pitch / fit-across, no rounding) and `copyInRow`: N−1 ordinary copies of the selection along ±X/Y/Z, each shifted k·step from the ORIGINAL, one undo entry; Properties' inline **Copy in a row…** form (inv 25) |
| linking | 10-06 | 9 | `Board.link`, a label; `LINK_FIELDS` is the one shared/own table; `linkPlan` decides Link for store and panel; shared edits and cut edits reach every member in one undo entry; Unlink, Select linked, linked copies; `repairLinks` in `migrateDocument` unlinks a differing member (inv 45) |
| assemblies | 10-06 | 10 | `instances` + `definitions`: a definition/instance tree; Group / Ungroup (Ctrl/Cmd+G, +Shift), double-click opens, Escape closes, the rest fades; `worldParts` the one walk, `placeBoard`/`placeInstance` the one composition, every edit written back through `treeEdit.ts` (inv 46); names unique per level, ids unique per container (invs 8, 33 restated); cut list and joinery read `flatDocument` (path names) |
| components | 10-07 | 11 | shared definitions (Duplicate shares; Make Unique one level deep; Select copies; `×N`); links are `Shape`s (`ShapedBoard` = own fields + `shape`; `resolveBoard` the one reader; `Board.link`/`repairLinks` retired); write-back keyed on the storage target, disagreeing edits throw; v10 links migrate to shapes on load; joinery shares where identical (fu 223) (invs 45, 46) |
| hide/unhide | 10-05 | — | `hiddenIds`: an eye per row, H / Shift+H / Alt+H, Show all (N), Hide others; view state, not saved, but undoable (history entries are `{ doc, hiddenIds }`); a hidden part is not drawn, snapped to, framed or selected (inv 43) |
| joinery fixes | 10-05 | — | *no spec* — fu 190/185/183/184: opposite-face tenon cap, bottom-up crossings with a swept-volume blocker, outer-face carry (refuses before any mutation), `lowered` reported |
| joinery residues | 10-05 | — | *no spec* — fu 182/201/188/203/191/186: rabbet unit from the panel's final box (no voids, path parts trimmed), 1/4in default tenons else butt, blockers on solids, `resize` pre-checked |

### The deployment rule, stated once

**Production is verified by loading the page only.** Sloyd has no server-side state, so
`sloyd.autosave.v1` in the user's browser *is* their project; exercising a new feature
against production would overwrite it with a demo document and there is nothing to
restore from. So: **new rendering is verified against the dev server** (that is what
every `docs/browser-verification-*.md` is), and **the deploy itself is confirmed by
bundle hash**. Whether a round's own change is confirmable live depends on whether
exercising it writes a document — arming a tool writes nothing and was confirmed live;
anything needing a board was not. `sloyd.autosave.v1` is confirmed **absent** in the
verifying browser afterward, checked rather than assumed.

**The Generate round is the one exception, and the reason it holds is narrow.** Generation
was exercised against production by the user, because it only ever ADDS library projects
with `activate: false` and never writes into the open one (invariant 36). That makes it a
different kind of thing from every earlier feature, not a precedent for them. Even so, the
preferred route is the dev server with the user watching the Playwright browser Claude
drives. A paid run needs the user's approval each time, and the key never goes into chat
or a committed file. A Generate deploy is verified by page load, bundle hash, **and the
edge's CSP header** (`connect-src 'self' https://api.anthropic.com`), which the dev server
does not send.

**Rollback cost is a schema question.** A document saved by the current build carries
`version: 11`, and any build understanding less **refuses** it rather than silently dropping
what it cannot read. That is the gate working as designed. Each bump's own argument is in
Versioning below. Autosave lives in the browser, so rolling back past a schema bump strands
every project saved since; export first. Rolling back a round that changed no schema costs
nothing but the round itself.


### Where things live (annotated, as of 2026-10-07)


An index. Layer rationale is in Architecture; the rules are in Invariants (`inv N`).
Where a file's own doc comment is the stated single source of truth for something —
`tapeHover`'s clearing enumeration, `tapeAxis`'s structural rule, `TapeAxis`'s
world-vs-board-local argument, `woodCut`'s seam argument — **read it there.**

```
src/
├── units/                  bottom layer, imports nothing
│   ├── length.ts           parseLength / formatLength / canBeginLength (capture set
│   │                       {0-9, ., -} — NOT '/', nothing here starts with a slash)
│   └── quantity.ts         formatBoardFeet / formatSquareFeet — two decimals fixed,
│                           NOT units.precision (meaningless on a decimal volume)
├── document/
│   ├── row.ts              `rowLayout(mode, value, s, count)`: step, gap and row length for gap /
│   │                       pitch / fit-across, `MAX_ROW` = 100. Refusals are CODES (`count`,
│   │                       `value`, `negative-gap`, `pitch-short`, `no-room`), not sentences, and
│   │                       it imports no `units` (the edge rule: it produces no string). Nothing
│   │                       rounds (inv 25). The panel's summary AND Apply both read it
│   ├── types.ts            Board, GuidePoint, SloydDocument, Rotation, Posture,
│   │                       Grain, MATERIALS, SheetStock, isSheetGood, sheetStockOf.
│   │                       `Board.shape?: string` — set ONLY on a RESOLVED part; `Shape`
│   │                       (the shared fields + id), `ShapedBoard` (own fields + `shape`),
│   │                       `StoredBoard` = Board | ShapedBoard, `FlatDocument` (resolved
│   │                       boards), `SloydDocument.shapes` — all derived from LINK_FIELDS
│   │                       (inv 45). `Instance` (`position` is its
│   │                       frame's ORIGIN, not a min corner) and `Definition`
│   │                       `{ id, boards, instances }`; `SloydDocument.instances` is the
│   │                       root's (inv 46)
│   ├── ids.ts              `nextId`, the one id minter
│   ├── shapes.ts           `isShaped` (no `length` key), `shapeMap`, `resolveBoard` (THE
│   │                       place a shape is read into a part; a plain part comes back as the
│   │                       SAME object; shared fields from SHARED_KEYS, cuts copied),
│   │                       `shapeUsers` (STORED users, not placements), `pruneShapes`,
│   │                       `dissolveShapes` (a one-user shape: its user turns plain, cut ids
│   │                       kept), `plainOf` (strips `shape`)
│   ├── linksToShapes.ts    the v10→v11 step: each link label → one Shape from its FIRST member
│   │                       in worldParts order; equal members (`sameShared`, exact, cut ids
│   │                       included) become shaped parts; nothing moves
│   ├── frames.ts           the ONE composition step (inv 46): `rotateVec` (90 maps (x,y,z) to
│   │                       (z,y,−x)), `cornerShift`, `placeBoard(frame, board)` = (origin +
│   │                       R(p)) + shift, `placeInstance`, `inverseTurn`, `addTurns`. Pure
│   ├── tree.ts             occurrence paths (`i1/i2/b3`; `/` reserved), `isCovered` (THE
│   │                       ancestor test: `i3` covers `i3/b1`, not `i30/b1`), lookups,
│   │                       `worldParts` (THE walk to placed parts, cached per document
│   │                       object in a WeakMap; each part keeps its OWN name), `flatDocument`
│   │                       (path names joined by `NAME_SEPARATOR` ` › `, for the cut list and
│   │                       joinery), `childrenOf`, `itemPaths`, `containerTurn`, `treeRows`
│   ├── treeEdit.ts         every write-back (inv 46): `applyWorldEdits` keys on the STORAGE
│   │                       target (`storageKey` = `<definition id or ROOT>:<part id>`, the same
│   │                       for every placement); changed fields only, merged field by field;
│   │                       DISAGREEING edits throw; shared fields of a shaped part go to its
│   │                       Shape. `lowerEdit` is the ONE lowering (a moved position goes down
│   │                       as a delta level by level; `keepWorld` for joinery only). `mapWorld`,
│   │                       `translateItems` (a WORLD delta rotated into each container's
│   │                       frame), `updateContainer`. `writeBackFlat` (joinery) splits
│   │                       definitions shallowest-first and then shapes by IDENTICAL results
│   │                       (cuts by geometry), one edit per storage key
│   ├── treeOps.ts          `groupItems` (identity frame, so bit-exact), `ungroupItem` (exact
│   │                       for direct child parts; shaped parts stay shaped, cuts copied).
│   │                       Both return a `Rekey` built for EVERY placement of the edited
│   │                       container (`containerPlacements`, `rekeyEverywhere`).
│   │                       `shareInstance` (Duplicate: same definition), `instanceRefs`,
│   │                       `makeUniqueItem` (one level deep, ids kept, so paths survive),
│   │                       `removeItems` + `pruneDefinitions` (+ prune/dissolve shapes),
│   │                       `turnInstance` (about the assembly's centre), `insertItems`,
│   │                       `siblingsOf`, `nextAssemblyName`
│   ├── treeRepair.ts       `repairTree(doc, { copyShared })` (duplicate definition ids,
│   │                       missing definitions, cycles, a definition placed twice copied ONLY
│   │                       below v11, unreferenced dropped, ids and names per container) and
│   │                       `dropUnresolved` (a shaped part naming a missing shape); run in
│   │                       `migrateDocument` on every load
│   ├── treeFixtures.ts     TEST-ONLY `assemblyDoc()`: `r1`, `i1/b1`, `i1/b2`, `i1/i2/b3`; i1
│   │                       "Drawer" turned 90, i2 "Peg" turned 270
│   ├── links.ts            `LINK_FIELDS` — the ONE shared/own table, `satisfies
│   │                       Record<keyof Board, …>` (inv 45); `SHARED_KEYS` / `OwnField` /
│   │                       `sharedOf` (cuts copied, ids kept) / `sharedPatch` /
│   │                       `sameShared` (cuts in order, by id and `CUT_GEOMETRY_KEYS`,
│   │                       exact) / `linkPlan` (the ONE decider for Link: source, members,
│   │                       changing, the shape to reuse; null for a no-op). Pure
│   ├── geometry.ts         `axisFrame` — the ONE turn table (inv 44): per world axis an
│   │                       `AxisMap` `{ dim, reversed }`; `horizontalOf(posture)` gives
│   │                       [h0, h1]. `axisDimensions` (inv 13) is `axisFrame` without
│   │                       direction. The ONLY part↔world crossings: `toWorldOffset` /
│   │                       `fromWorldOffset` (a value), `spanToWorldOffset` /
│   │                       `spanFromWorldOffset` (a span, still [min, max]) and
│   │                       `endFacing` (which part end faces a world side). Never
│   │                       `board[dim] - u` at a call site. Also boardExtents /
│   │                       boardCenter / reorientedPosition (inv 2) / `boardsBounds` — the
│                       box around a set of boards; the group gizmo sits at its centre
│                       and `moveGroupTo` rounds its `min`
│   ├── turnFixtures.ts     TEST-ONLY: `chiralPart(posture)` — three cuts with a HAND (all
│   │                       three are off-centre on every axis, so each alone is
│   │                       one-handed; c3 takes a box corner so boardSnapPoints'
│   │                       filter has something to see) — plus `turnedAbout`,
│   │                       `rotateQuarter` and `sameSet`, the equivariance kit (inv 44)
│   ├── names.ts            uniqueName / dedupeNames over `Named` (parts AND assemblies,
│   │                       one container's siblings; inv 8).
│   │                       NAMES ONLY — id uniqueness is `takeId` in
│   │                       document.ts (inv 33), for the reason stated there
│   ├── cuts.ts             cutRegion / boardSolids (split, drop against the UNION,
│   │                       merge) / boardEdges (inv 16) / solidWorldBox and
│   │                       pointToLocalXYZ (centre-relative, through axisFrame's
│   │                       helpers, inv 44) / cutLabel /
│   │                       stockProbe (boardEdges' rule from a segment to a point;
│   │                       CLOSED spans, so a point on a split plane sees both sides).
│   │                       `cutRemovesNothing` / `cutsThatRemoveStock`: a cut whose box,
│   │                       CLIPPED to the board, has no volume (fu 178) — skipped by the
│   │                       cut list, the diagrams and the snap points, kept in the document.
│   │                       cutRegion honours `stopMin`/`stopMax` (crossed stops remove
│   │                       nothing); `cutLabel` names a cut from its OPENING (sides
│   │                       reaching the edge + proportions; cut-words spec §2).
│   │                       One box, one word; a cut removing nothing keeps the
│   │                       old table. `openSides`: open = no stock between a side
│   │                       and the edge; called only inside `cutShape`, which the
│   │                       word, the setup line and the drawing all read.
│   │                       `clippedRegion` = the cut's box ∩ the board, what it removes:
│   │                       the ONE clip, read by everything that SHOWS a cut (drawing
│   │                       spans, snap points, cutShape, openSides, findTenons; fu 197).
│   │                       `cutRegion` stays unclipped for building solids.
│   │                       `cutShape` is the ONE description of a cut (word, run axis,
│   │                       position, stops at closed ends, as numbers); `cutLabel` is
│   │                       its word, and the setup line AND the drawing format from it,
│   │                       never from stored fields (fu 192). `groove` when the run axis
│   │                       is the grain on a material with grain (fu 193).
│   │                       `CutShape.runByDefault` marks a run decided only by the tie's
│   │                       final default; it exists for Properties' note (fu 198).
│   │                       Extents are COMPUTED, so `runAxis` and the word table compare
│   │                       them within FLUSH_EPSILON (inv 22; fu 200) — an mm square is
│   │                       a tie like a fractional one. Stored values stay exact (inv 18).
│   │                       `storedAsShape` re-stores a sideways cut with across = its
│   │                       run (same stock; an already-aligned cut comes back as the
│   │                       same object, so no float noise splits rows). A far end the
│   │                       schema cannot express exactly lands within one ulp, on the
│   │                       side that keeps the run. The run never reads the stored
│   │                       across, square ties included (fu 196).
│   │                       It and `cutLabel` take an optional precomputed `solids`
│   │                       (one `boardSolids` per board) — skip it, cut list ~3.5×
│   │                       slower. Home of
│   │                       `CUT_GEOMETRY_FIELDS` / `CUT_GEOMETRY_KEYS` (inv 40)
│   ├── tenons.ts           findTenons: a tenon from the end cuts leaving one tongue
│   │                       (ℓ ≤ L/2, ≥ 2 cuts, exactly one remaining rectangle).
│   │                       The sheet prints one line per tenon. Section breakpoints
│   │                       merge within FLUSH_EPSILON (fu 191)
│   ├── cutlist.ts          buildCutList (inv 18). STOCK, NOT REMAINDER — `cuts`
│   │                       ignored, because a dado does not reduce the board you buy;
│   │                       accumulates EXACT stock, never qty × rounded dimensions.
│   │                       The setup line is formatted from `cutShape`, never from
│   │                       stored `across`/`offset`/`width`/stops (fu 192).
│   │                       `cutSignature` is derived from `CUT_GEOMETRY_FIELDS`
│   │                       in cuts.ts, checked against `Cut` by `satisfies` (inv 40)
│   ├── depthField.ts       buildDepthField (inv 20). Reads its rectangles
│   │                       from `cutRegion` — it once rebuilt them with the across
│   │                       span hard-coded to full length
│   ├── diagram.ts          buildDiagrams — one view per (face, from), so
│   │                       perpendicular cuts on a face draw together. Its labels
│   │                       are formatted from `cutShape`, never from stored
│   │                       `across`/`offset`/`width`/stops (fu 192)
│   ├── nesting.ts          buildNesting — shelf FFD, because guillotine cuttability
│   │                       is a DOMAIN FACT, not a quality tier. `formatDims` is
│   │                       the ONE home of `length × width` here, shared by the
│   │                       placed part, the unplaceable part and the sheet label
│   │                       (fu 92); a turned part's `dims` carries the WORD
│   │                       `turned`, on the string rather than in the panel so
│   │                       fitLabel measures what SheetLayout draws (inv 19).
│   │                       Takes doc.boards,
│   │                       NEVER CutListRows (rounded row dimensions can overflow a
│   │                       real sheet). Stock, not remainder. Too-big parts go in
│   │                       `unplaceable`, never dropped. Invs 22, 23
│   ├── snapPoints.ts       boardSnapPoints (the 3x3x3 lattice minus the volume
│   │                       centre; axes at `mid` name the kind — 0 corner, 1
│   │                       edge-mid, 2 face-centre; filtered through stockProbe
│   │                       EXCEPT a fully consumed board, a literal
│   │                       `boardSolids(b).length === 0` check, which keeps all 26
│   │                       because the ghost box IS drawn — inv 21) / cutSnapPoints
│   │                       (over the cut's CLIPPED box, `clippedRegion` — fu 197;
│   │                       floor rectangle 9 + the mouth's opening, every point
│   │                       but its centre, 8; stockProbe drops a through-cut's two
│   │                       across-end mouth points, so 15 for a dado, 12 for a
│   │                       rabbet, 17 for a blind mortise) / snapPointsFor (the
│   │                       union, called in BOTH of MoveTool's branches — a cut point
│   │                       must be a TARGET on the unselected board or the headline
│   │                       operation does not work) / guideSnapPoints / sameSnapPoint
│   │                       (HERE, not in viewport, because the store needs it and
│   │                       cannot import viewport — one home, not a re-export) /
│   │                       offsetPoint (null on a zero-length direction or non-finite
│   │                       distance, rather than letting NaN into the document) /
│   │                       towardFor (the tape's ONE direction source, called from
│   │                       BOTH the preview memo and commit(), which is what keeps
│   │                       marker and placement agreeing; THE AXIS WINS OVER A HOVER,
│   │                       never falls back to it) / tapeAxisFromKey. Exports
│   │                       SnapKind / SnapOwner / SnapPoint / BoardSnapPoint (inv 26).
│   │                       LOCAL→WORLD IS `position[axis] + toWorldOffset(board,
│   │                       axis, local[axisFrame(board)[axis].dim])` (inv 44; the
│   │                       filter's world→part step is `fromWorldOffset`) — neither
│   │                       pointToLocalXYZ nor solidWorldBox does this and BOTH look
│   │                       like they do (centre-relative), so either puts every point
│   │                       off by half the board, plausibly, in any screenshot; pin
│   │                       it with a rotated, non-flat pose. Imports ./types,
│   │                       ./geometry, ./cuts — notably NOT ../units
│   ├── generated.ts        the LLM's design shape: DESIGN_SCHEMA ({x,y,z} objects, not
│   │                       tuples — structured outputs cannot enforce an array length),
│   │                       parseDesign (Object.hasOwn on MATERIALS), designToDocument
│   │                       (axisDimensions, SNAP_INCHES, floor + centre, then
│   │                       migrateDocument like any load; finiteness re-checked AFTER
│   │                       the snap)
│   ├── designCheck.ts      checkDesign: overlap between SOLIDS (> TOUCH on all 3
│   │                       axes, inv 38; `faceContacts`; every violation carries
│   │                       `parts`), unsupported (a chain of FACE contacts to the floor —
│   │                       topological, unchanged), too-large, too-many, then `hangs`
│   │                       (every part off the floor HELD, inv 39 — contactsOf /
│   │                       coverage / isHeld; groundedSet is the ONE grounding walk,
│   │                       with an optional skip) and `tips` (grounded parts' volume-
│   │                       weighted centre of mass >= min(1in, s/4) inside the floor
│   │                       hull). Messages are FOR THE MODEL. Pure. The user's real
│   │                       workbench is `fixtures/simple-workbench.sloyd`.
│   │                       `worldSolids` (exported) is the ONE home of the world-solid
│   │                       mapping, spans through `spanToWorldOffset` (inv 44);
│   │                       joinery's blockers import it (fu 203)
│   └── document.ts         create / validate / migrate (inv 11); validateGuides;
│                           createGuide; `takeId`, the ONE home of the
│                           id-uniqueness rule for boards, guides and cuts
│                           (inv 33); `trueTurnsToV8` / `mirrorCutAlong`, the v7→v8
│                           step (inv 44); `validateBoard` keeps a non-blank
│                           `link` from a file below v11 only (the legacy map
│                           `linksToShapes` consumes); `validateShapes`; a
│                           ShapedBoard validated by its own fields; re-exports
│                           the rest
├── store/store.ts          Zustand, snapshot undo/redo (inv 4), gesture coalescing.
│                           `gesturing`/`gestureSnapshotTaken` are STATE, not closure
│                           variables, so `replaceDocument` clears a gesture whose
│                           component went away without closing it (fu 148) — public
│                           by necessity, private by intent: nothing subscribes, and
│                           subscribing would re-render on every gesture boundary.
│                           `tool` and the three HELD POINTS — `grabbed`
│                           (BoardSnapPoint, narrow on purpose — inv 26),
│                           `tapeAnchor`, `tapeHover` (SnapPoint, wide because either
│                           can hold a guide) — plus `tapeAxis`, which is NOT a fourth
│                           held point (it holds an enum, so it cannot go stale and
│                           must not be given clearing rules by analogy). Inv 24
│                           `selectedIds` — insertion order, no duplicates, view state,
│                           NO primary part — written ONLY through `selectionPatch`,
│                           which also carries invariant 24's retargeting rule for a
│                           set. Group actions are each one `edit()`: `deleteBoards`,
│                           `duplicateBoards` (names against the growing list, inv 8)
│                           and `updateBoards` (each part through `patchBoard`, the one
│                           per-board rule set). The singular actions delegate.
│                           `moveGroupTo` takes an ABSOLUTE min corner and rounds the
│                           group's, once (inv 42). `commitSnapMove` translates every
│                           selected part through `translateBoards`.
│                           `hiddenIds` — insertion order, no duplicates, view state,
│                           NOT saved but undone: `past`/`future` hold `HistoryEntry`
│                           = `{ doc, hiddenIds }`. The four user actions
│                           (`hideSelected`, `hideUnselected`, `showAll`, `setHidden`)
│                           all go through `applyHidden`, which never runs `edit()` and
│                           pushes an entry holding the SAME `doc`. `undo`/`redo` share
│                           `restore`, which keeps the held points when the entry's doc
│                           is the current object. `selectionPatch` drops hidden ids
│                           (inv 43)
│                           `copyInRow(ids, count, axis, sign, step)`: N−1 copies, copy k at
│                           `original + k·step·sign` (from the ORIGINAL, never the previous
│                           copy), ONE `edit()`, selects originals then copies; refuses before
│                           `edit()` on a bad count or step. It and `duplicateBoards` share
│                           the `copyBoard` helper (a fresh id, copied cuts, a name unique
│                           against the growing list), so the two cannot drift. A copy
│                           of a SHAPED part is a ShapedBoard on the same shape; a copy
│                           of a plain part is plain with fresh cut ids (inv 45). An
│                           ASSEMBLY's copy shares its definition (`shareInstance`).
│                           Components: `oneEditPerTarget` (ONE edit per storage key —
│                           two placements of one stored part must not both send one,
│                           or `applyWorldEdits` throws), `judgeHeld()` (every held
│                           point judged point-precisely after any part edit, because an
│                           edit inside a definition moves parts in EVERY copy),
│                           `makeUnique`, `selectCopies`, `reconcileHidden`.
│                           Links (inv 45): `shapeMates` exist ONLY so a posture change
│                           re-pivots every other user about its own centre; cut actions
│                           write the shape once. `linkBoards` follows `linkPlan` and
│                           points every member at one shape; `unlinkBoards` turns the
│                           selected users plain and dissolves a one-user shape.
│                           `selectLinked` writes through `selectionPatch`
│   └── assemblyPick.ts     `clickTarget`: which item a viewport click on a part selects
│                           (the outermost item below the open level; inv 46)
│                           `openPath` (the open assembly, null at the root) is view state.
│                           `selectionPatch` keeps only DIRECT CHILDREN of the open level, so
│                           a selection is always one level. Edits go through `worldParts`
│                           and `treeEdit.ts`, never a hand walk. `groupSelected` /
│                           `ungroupSelected` re-key hidden ids and the tape's held points
│                           (`rekeyHeld`), and are refused while `gesturing` (inv 43's
│                           argument). Also `openAssembly`, `closeAssembly`, `selectItem`,
│                           `clickPart`, `openPart`, `turnAssembly`, `renameItem`
│   └── selectionGesture.ts `isToggleModifier` (Shift/Ctrl/Cmd), `selectByClick`,
│                           `clearOnMiss` (no clear on a MODIFIED miss, nor outside the
│                           Select tool; inside an open assembly a plain miss moves up one
│                           level, `closeAssembly`, as Escape does — the user's ruling). In the store layer because the viewport AND
│                           the parts list share it
│   └── visibility.ts       `visibleBoards(boards, hiddenIds)`, the ONE filter for which
│                           parts are drawn and offered as points; the viewport's
│                           readers (Viewport, CameraKeys, TapeTool, moveCandidates) all
│                           use it. Returns the SAME array when nothing is hidden. Call
│                           it in a memo or handler, never a selector (inv 43). Pure
├── storage/                types.ts (StorageAdapter), browser.ts (the singleton).
│                           Inv 7; and invs 29, 30, 31 for the library
│   └── libraryIndex.ts     LAYOUT_VERSION + parseIndex / sortEntries / touchEntry /
│                           removeEntry. Versions the ARRANGEMENT OF KEYS, never a
│                           document — which is why it is separate from
│                           CURRENT_VERSION and why `parseIndex` returning null is a
│                           REFUSAL (inv 30), while a single malformed ENTRY is
│                           dropped (validateGuides' argument verbatim). Pure;
│                           imports only ./types
├── llm/                    imports nothing from the app
│   ├── types.ts            LlmClient / LlmMessage (OPAQUE, inv 37) / LlmUsage / LlmError
│   └── anthropic.ts        the Claude client: beta.messages.stream + finalMessage,
│                           structured output, adaptive thinking, effort medium,
│                           server-side fallback. JSON is parsed from text AFTER the last
│                           fallback block; the turn goes back verbatim. toLlmError
├── generate/               imports only document + llm
│   ├── prompt.ts           SYSTEM_PROMPT, STYLES, DETAIL_CAPS, user/repair messages;
│   │                       `Concept` lives HERE so prompt.ts never imports concepts.ts.
│   │                       The concept rides in the USER turn (one `Design this
│   │                       version:` line), NEVER in SYSTEM_PROMPT, which must stay a
│   │                       fixed prefix
│   ├── concepts.ts         the batch planning call (fu 164): one call sees all N, which
│   │                       is the point — a run designing alone cannot contrast with
│   │                       siblings it cannot see. Reuses userMessage. Parse is
│   │                       ALL-OR-NOTHING over the first N (never mixes planned and
│   │                       built-in). FALLBACK_CONCEPTS: Conventional / Minimal /
│   │                       Different support
│   ├── run.ts              runGeneration: MAX_REPAIRS = 3 (4 calls), append-only
│   │                       history, keeps the fewest-violation attempt (later wins a tie).
│   │                       `runRepairLoop` is the shared loop; `runJoinery` is its second
│   │                       adapter: falls back to defaults only for model-call failures
│   │                       (LlmError not auth/cancelled, RunFailed), keeps spent usage
│   │                       via `spentBefore`; blame by kind + `parts` (inv 41)
│   └── joints/             joinery for a finished design (inv 41). Imports document
│       ├── pocket.ts       pocketFor: the ONE world box -> Cut converter (inv 41);
│       │                   throws on a box removing the whole board; snaps within 1e-9
│       │                   of 0 or a board end; `across` = most boundary contact, not
│       │                   dimension order (a stopped dado read as a "notch"), then
│       │                   stores it the way the sheet reads it (`storedAsShape`, fu 195).
│       │                   Clamps in world-offset space, then `spanFromWorldOffset`
│       │                   per axis (inv 44); its pose test covers all 12 poses
│       ├── sites.ts        findSites / rangesOf. Rule 3 needs a thin panel (<= 1/2in)
│       │                   and the contact reaching the panel's edge along the
│       │                   RECEIVING part's thickness axis (a centre partition otherwise
│       │                   lost half the back)
│       ├── recipes.ts      applyJoints; re-grounds a floored design and reports it
│       │                   (`JoinResult.lowered`, fu 184). Crossings run BOTTOM-UP by
│       │                   the entering part's original min, grouped by axis, so each
│       │                   part moves once (fu 185). A rabbet's sites on one panel
│       │                   face are ONE unit, resolved from the panel's FINAL box
│       │                   (moved, then trimmed to every rabbet line; fu 182): pockets
│       │                   are cut against it, any other part in its path is trimmed
│       │                   by the intrusion (fu 201), and it CARRIES its outer-face
│       │                   chain (never its receivers; fu 183). A half-lap needs only
│       │                   to still cross in plan with R wholly below E, ALIGNS E
│       │                   (never moves it by t) and skips on a SWEPT-VOLUME overlap.
│       │                   Every blocker and trim judges SOLIDS via `worldSolids`
│       │                   (fu 203). Every refusal is decided BEFORE any mutation, and
│       │                   every `resize` is pre-checked by `cutIntoEnd` (rebaseCuts'
│       │                   throw), so an end already cut is a skip, never a throw.
│       │                   A growing part's cuts are re-stored by SHAPE first (fu 199).
│       │                   It runs on `flatDocument`; `writeBackFlat` writes the result into
│       │                   the tree, splitting definitions and shapes whose results differ
│       │                   and keeping the rest shared (inv 45, 46), and `run.ts` then runs
│       │                   `migrateDocument` on it. `runJoinery.test.ts` pins the linked case
│       │                   (identical mortises stay one shape, fu 223)
│       │                   `resize` and `cutIntoEnd` take WORLD ends and map them to the
│       │                   part's own end with `endFacing` (inv 44)
│       └── choose.ts       JOINERY_PROMPT / JOINT_SCHEMA / parseChoices / defaults;
│                           `defaultTenon` caps opposite-face tenons at down(depth/2
│                           − 1/32) (fu 190; fallback only, the prompt is unchanged);
│                           a cap under 1/2in shortens the default to >= 1/4in, else
│                           butt (fu 188). The model's range is unchanged
├── useGenerations.ts       the batch: one at a time, " — A/B/C" names, auth aborts all,
│                           post-run abort guard, writes ONLY via createProject(doc,
│                           { activate: false }) (inv 36). For N ≥ 2 it PLANS FIRST:
│                           auth or cancel during planning start no run, anything else
│                           falls back; a cancel landing AS planning resolves is caught
│                           by a check BEFORE the runs — its test asserts run CALLS,
│                           because the post-run guard would hide started runs from a
│                           nothing-was-written check
├── useJoinery.ts           the joinery run beside useGenerations: writes ONLY via
│                           createProject(doc, { activate: false }) (inv 41, 36)
├── viewport/               NO unit tests by design — driven in a real browser
│   ├── Viewport.tsx        Canvas, lights, grid, camera keys; hides Gizmo outside
│   │                       select mode, gates onPointerMissed. Plain click selects, a
│   │                       modified click toggles (`selectByClick`); a modified miss keeps
│   │                       the selection (`clearOnMiss`); `f` frames the whole selection
│   │                       and stays a no-op with none. Draws only visible parts; Home
│   │                       and the projection swap frame visible parts, and Home with
│   │                       every part hidden does nothing. The swap re-frames only once
│   │                       `controls.object === camera`: drei rebinds OrbitControls a
│   │                       render after the camera changes, and framing earlier aims the
│   │                       new camera at the origin
│   ├── BoardMesh.tsx       one board per render; ghost box when boardSolids is empty
│   │                       (inv 21). Required `selectable` prop, so the Move tool's
│   │                       commit click cannot select the board it drops onto.
│   │                       `onSelect(id, modifiers)`. Its `stopPropagation` is load-bearing:
│   │                       a toggle delivered to two solids of one board is a no-op
│   ├── MoveTool.tsx        raw pointer events on gl.domElement. Candidates are
│   │                       `moveCandidates` (pure, tested): pre-grab every SELECTED part's
│   │                       points, post-grab every UNSELECTED part's. A selected part moves
│   │                       with the grab and is never a target. Guides are POST-GRAB only — targets,
│   │                       never grab sources. Dep list is inv 15's failure mode
│   ├── moveCandidates.ts   the Move tool's two candidate sets. Pure. Takes `hiddenIds`
│   │                       (4th parameter): a hidden part offers no points in EITHER
│   │                       branch (inv 16's rule: a marker sits on something drawn)
│   ├── TapeTool.tsx        MoveTool's sibling; withholds nothing either way EXCEPT
│   │                       hidden parts, which are not drawn. LATCHES
│   │                       the hover while anchored (why inv 24 covers it).
│   │                       SUBSCRIBES to tapeAxis — a dep entry over a value nothing
│   │                       subscribes to is inv 15 in disguise. Locked with nothing
│   │                       typed draws NO line (a decision; the honest alternative is
│   │                       fu 130). A click while locked RE-ANCHORS and keeps the lock
│   ├── GuideMarkers.tsx    every guide whenever guides are shown, independent of any
│   │                       tool — a guide is document data
│   ├── SnapMarker.tsx      screen-constant, always-on-top (depthTest off). Owns the
│   │                       four off-palette colours and MARKER_PX / RING_PX /
│   │                       RESTING_PX, all browser-settled (fu 60). RESTING_PX is the
│   │                       guide-only ringless variant: guides are the only points
│   │                       drawn when nothing hovers them, so GROWTH replaces "the
│   │                       marker appeared" as the pick confirmation
│   ├── snapPick.ts         pickSnapPoint — nearest in SCREEN space, ties by depth,
│   │                       exact tie keeps first-found. Screen space rather than
│   │                       raycast-first ON PURPOSE: a corner silhouetted against
│   │                       empty space has no board under the cursor, so
│   │                       raycast-first would make the easiest corners to see the
│   │                       hardest to hit. `project` is a CALLBACK, not a camera —
│   │                       what keeps THREE out and makes it unit-testable. Pure
│   ├── pointer.ts          CLICK_DRAG_SLOP_PX, shared not copied (the fu 64 shape)
│   ├── OriginAxes.tsx      R=X G=Y(up) B=Z; dashed = negative
│   ├── gridDensity.ts      grid tier ladder (1in → 1ft → 12ft). Pure
│   ├── screenScale.ts      px-per-inch + screen-stable dash scale. Pure
│   ├── Gizmo.tsx           TransformControls, 1/16" snapping. Invs 3, 10, 25
│   │                       With 2+ selected: one proxy at the selection box's centre,
│   │                       committing through `moveGroupTo`. The single-part commit is
│   │                       untouched ON PURPOSE (inv 42). A selection change mid-drag ENDS
│   │                       the gesture and commits nothing
│   ├── gizmoScale.ts       size ceiling + grabbable floor. Pure
│   ├── extent.ts           SCENE_EXTENT, shared by Viewport and OriginAxes
│   ├── grainFaces.ts       faceGrainKinds + grainFamily; re-exports axisDimensions
│   ├── grainTiling.ts      per-face UVs, boardUVSignature. FACE_AXES carries each UV
│   │                      axis's world axis AND ITS SIGN, and boardUVs applies the
│   │                      sign BEFORE the swap (inv 35) — a whole board hides a
│   │                      reversed axis, a SOLID does not. Each span is first put in
│   │                      world-offset space by `spanToWorldOffset` per GEOMETRY axis,
│   │                      before the sign and the swap (inv 44). Invs 12, 15, 17, 35. Pure
│   ├── grainLog.ts         bandRadius (inv 14), wobble, seededRandom / hash. Pure
│   └── grainTexture.ts     seeded canvas textures, cached, never disposed
├── panels/
│   ├── DimensionField.tsx  min/max REFUSE out-of-range entry rather than clamping,
│   │                       because silently correcting a number the user just typed
│   │                       loses a measurement. Inv 5. `value: null` is MIXED: an empty
│   │                       box with a `mixed` placeholder. Every resync path formats
│   │                       through `display`. Enter commits and BLURS (fu 212); a
│   │                       refused entry keeps focus. `blurHandled` stops the blur
│   │                       re-settling an edit Escape or Enter already settled.
│   │                       Two OPTIONAL props (copy in a row): `onErrorChange`, from ONE
│   │                       effect keyed on the error, so every path that sets or clears
│   │                       it reports; `commitUnchanged`, a dirty commit calls onCommit
│   │                       even when it parses to `value` (for a value that is a default)
│   ├── NameField.tsx       commits on blur/Enter only, empty reverts; Enter blurs
│   │                       too (fu 212). Invs 5, 9
│   ├── Toolbar.tsx         project name, Add board, Cut list, undo/redo, the Select /
│   │                       Move / Tape trio, view toggles, and the "Select a part to
│   │                       move" hint. The Move button stays ENABLED — the hint
│   │                       explains the state instead of removing the control
│   ├── TapeReadout.tsx     the tape's DOM overlay. A real <input> outside the Canvas
│   │                       (not drei Html), inside `.app-shell` so the cut list's
│   │                       `inert` covers it. Owns the axis chip (the app's existing
│   │                       brass-on-graphite idiom, NOT a fifth off-palette hue) and
│   │                       the cause-carrying TapeError ('no-direction' |
│   │                       'unparseable' | 'degenerate' | null) with TWO clearing
│   │                       effects rather than one over-wide one. Invs 27, 28
│   ├── GuidesList.tsx      one row per guide, an x per row, Clear all. NO selection
│   │                       model, deliberately: a guide's marker is a known-bad hit
│   │                       target, so there is no click-the-guide path to get wrong
│   ├── ProjectMenu.tsx     the caret-triggered project list: switch, duplicate, the
│   │                       inline duplicate error (fu 159) — cause-carrying like
│   │                       TapeError, per-ROW so two rows cannot be confused, and
│   │                       cleared by ONE effect keyed on `open` rather than beside
│   │                       each of six close paths (inv 34's argument),
│   │                       two-step inline delete, + New project, Import. NOT an ARIA
│   │                       menu, decided rather than omitted — a row is a name plus
│   │                       two independent actions, which is grid-shaped, so plain
│   │                       buttons in DOM (Tab) order are the interaction and
│   │                       `aria-current` marks the open project. Its Escape and
│   │                       outside-click are bound to the menu's OWN subtree and are
│   │                       NOT inv 27's business (see design §4.1). The arm/disarm
│   │                       swap renders a <button> at the same sibling index in both
│   │                       branches, which is the only reason focus survives it —
│   │                       giving either branch a `key` silently breaks that. Rendered
│   │                       ONLY when libraryAvailable (inv 30)
│   ├── SettingsDialog.tsx  key (password field, Forget key) + model. Cut-list overlay
│   │                       pattern, not <dialog> (spec §6.2 as-built note). A NEWLY
│   │                       TYPED key is shape-checked (one run of printable ASCII, NO
│   │                       prefix rule) and then verified via the `checkKey` prop
│   │                       (App passes `checkAnthropicKey`, one free GET /v1/models):
│   │                       401/403 refuses with the API's reason; anything else saves
│   │                       with a note (fu 174)
│   ├── GenerateDialog.tsx  the form, the per-run rows, Cancel. Same overlay pattern
│   ├── JoineryDialog.tsx   Add joinery…: the sites, the run, the result. Overlay pattern
│   ├── PartsList.tsx  FileMenu.tsx   PartsList: plain click selects, a modified click
│   │                       toggles; `aria-pressed` per row. Each row is [eye][name]: the
│   │                       eye's label is "Hide <name>" / "Show <name>" (`setHidden`); a
│   │                       hidden row's name button is `disabled`. **Show all (N)**
│   │                       renders inside PartsList, under the Parts heading, only
│   │                       while something is hidden. A linked row (a shaped part) adds
│   │                       a chain icon AFTER the name button (so the button's name stays
│   │                       the part's), `role="img"`, `aria-label="Linked, N parts"`; an
│   │                       assembly row whose definition has 2+ placements adds `×N`
│   │                       (`aria-label="Shared, N copies"`, from `TreeRow.copies`). The list
│   │                       is a tree (`treeRows`); an eye is disabled under a hidden
│   │                       ancestor and on the open assembly
│   ├── CopyInRow.tsx       Copy in a row…: the inline form, local state only until Apply.
│   │                       Rendered INSIDE each Properties panel's selection-keyed root, so a
│   │                       selection change remounts it closed and reset. `rowLayout` is the one
│   │                       source of the summary, so the line shows what Apply will do; the
│   │                       measurement field is keyed on the mode. Apply is disabled while
│   │                       the field shows a refusal (`onErrorChange`, fu 218), and a typed
│   │                       Pitch/Across equal to the default sticks (`commitUnchanged`)
│   ├── Properties.tsx      2+ selected: `GroupProperties` — Length/Width/Thickness/Grain/
│   │                       Material + Duplicate/Hide others/Delete, each edit one `updateBoards`;
│   │                       `shared` compares EXACT stored values; the root is keyed on the
│   │                       selection so a change resyncs. Otherwise board fields + Cuts,
│   │                       and **Hide others** (`hideUnselected`) beside Duplicate in
│   │                       both panels; CutRow is its own component so a
│   │                       cut's error dies with the cut. Stop short of near/far
│   │                       end; a stop pair leaving no cut is refused (only on a transition INTO
│   │                       it, so a board shrink cannot lock the row), and changing
│   │                       `across` RESETS the stops. A cut stored sideways to how the
│   │                       sheet reads it shows a note + **Match the cut list** (one
│   │                       undo, `storedAsShape`; not for a tenon shoulder, a cut
│   │                       removing nothing, a default tie, or a refused re-store —
│   │                       fu 195, 198). The word comes from `cutShape`. Turn offers
│   │                       0/90/180/270 through `updateBoard` (single-part panel only).
│   │                       Links (inv 45): the group panel shows **Link** whenever
│   │                       `linkPlan` is non-null, the "will match" line when its
│   │                       `changing` is non-empty, and **Unlink** when any selected
│   │                       part is linked. A linked part's single panel shows a block
│   │                       under the name: the count, **Select linked**, **Unlink**;
│   │                       the count is a selector returning a NUMBER, not a memo
│   │                       over the boards (inv 43's selector rule)
│   │                       One assembly selected: `InstanceProperties` — name, Turn,
│   │                       Duplicate / Ungroup / Group / Hide others / Delete, Copy in a row;
│   │                       when its definition has 2+ placements, "Shared by N copies", **Select
│   │                       copies** (another copy at the open level) and **Make Unique** (by
│   │                       instance REFERENCES, inv 46). A mixed selection shows no size fields
│   ├── diagramScale.ts     fitView / bandOn (ordering-guarded). MAX_ASPECT /
│   │                       MAX_HEIGHT / MIN_WIDTH are browser-settled. Pure
│   ├── diagramLabels.ts    LABEL_SIZE / CHAR_W / labelHeight / labelWidth / packRow
│   │                       (axis-agnostic, reused verbatim for rotated columns) /
│   │                       fitLabel, whose `requireDetail` option REMOVES THE
│   │                       MIDDLE RUNG — full or index, never a bare name — for
│   │                       a caller whose detail lines carry a FACT rather than
│   │                       only numbers (fu 161). An ARGUMENT, never a search of
│   │                       the strings for the word. The arithmetic substitute
│   │                       for getComputedTextLength(), 0 under jsdom. Inv 19.
│   │                       Pure
│   ├── PartDiagram.tsx     one view as SVG. Formats NOTHING. The hatch is an SVG
│   │                       <pattern> fill — foreground content, so it survives print
│   │                       with background graphics off
│   ├── SheetLayout.tsx     one SVG per sheet; labels via fitLabel, never packRow
│   │                       (rects are already disjoint). Formats nothing. THE
│   │                       ONLY CALLER passing fitLabel's `requireDetail`, as
│   │                       `p.turned` (fu 161) — the tier decision stays in
│   │                       fitLabel, NOT as an override here, or the ladder has
│   │                       two deciders. Exports PAD so its tests size parts
│   │                       from labelWidth rather than keeping a second copy
│   └── CutList.tsx         the printable sheet, derived every render — no cached
│                           copy, so nothing can go stale. Owns Escape-to-close, takes
│                           focus on mount, owns both toggles as local view state
└── App.tsx                 layout, autosave/restore, the `.app-shell` that goes
                            `inert` behind ANY modal (`modalOpen = cutListOpen ||
                            dialog !== null`, inv 27), the `newIds` badge set, the `.viewport-stack`
                            TapeReadout positions against, `showGuides` as local
                            prop-drilled view state (it joins `shortcutsSuspended`,
                            NOT the store's `tool`). M, T, X/Y/Z, Ctrl/Cmd+A, H / Shift+H / Alt+H,
                            Escape, Delete and undo/redo all live in the ONE existing
                            keydown effect — inv 27. Plain and Shift+H match by `e.key`
                            (a code match would make Dvorak's `d` hide); only Alt+H
                            matches `e.code === 'KeyH'` (Option+H types `˙`). Ctrl/Cmd+H
                            is unbound (Cmd+H hides the browser on a Mac).
                            Delete removes every selected part.
                            Escape's ladder: grabbed → tapeAxis → tapeAnchor → tool.
                            Also owns `pending` (the autosave write, held as a
                            CAPTURED-PAIR THUNK — inv 29) and `switchToken`, the
                            one in-flight token every adopting handler bumps
                            (inv 32)
```

Deployment scaffolding: `Dockerfile`, `docker-compose.yml`, `nginx.conf`,
`security-headers.conf`.



### Invariants (full text, as of 2026-10-07)


Each cost real debugging. They are load-bearing, not style. **Do not renumber them** —
these numbers are cited from code comments, the specs and `docs/follow-ups.md`. The
worked examples behind several of them are in `docs/history.md`.

1. **The document is the source of truth.** No component may hold geometry state not
   derived from it, and nothing may write to a Three.js object's transform as a way of
   recording a change.
2. **`position` is the min-corner**, not the centre; `boardCenter` exists because
   Three.js meshes are centre-origin and the document is not. `reorientedPosition` is the
   only home for the reorient pivot and takes the whole patch (`Partial<Board>`), because
   a patch that also changes a dimension needs the pivot computed from *post-patch*
   extents. `grain` and `cuts` are deliberately absent from the reorient predicate —
   neither changes a board's extents, which is also why cut edits get their own store
   actions instead of going through `updateBoard`. **A snap move reaches the predicate and
   correctly fails it**: `commitSnapMove` patches `position` only, and a snap move
   translates, never turns. A future tool that both moves *and* turns in one gesture must
   carry its own `position` in the same patch, or it will be pivoted on top of its own
   translation.
3. **The `dragging` ref guard in `Gizmo.tsx`.** `TransformControls` computes motion from
   state captured at drag start; syncing the document into the proxy mid-drag makes it
   fight itself. The symptom is jitter or drift, not a crash.
4. **Gesture snapshots are lazy** — taken on the first `edit()` inside a gesture, not in
   `beginGesture()`. Eager snapshotting leaves no-op undo entries, so `Ctrl+Z` appears to
   do nothing.
5. **A field holding a local draft — `DimensionField` and `NameField` both — skips its
   adopt-external-changes effect while focused, and that effect never re-fires afterward,
   so blur must resync the display from the stored value and must not commit when the
   field was untouched.** Two failure modes if either half is missing. Commit an untouched
   field and it rewrites exact stored values with display-rounded ones (0.7" → 11/16").
   Skip the resync and the field shows a stale number *indefinitely* once an external
   change (a reorient, an undo, a gizmo drag) lands while it has focus: the effect is keyed
   on the value, so nothing re-runs it just because focus later leaves — only a remount.
   **Stored values are exact; display rounds.**

   **A MIXED field is the sharpest case (multi-select).** `DimensionField`'s `value: null`
   shows an empty box; an untouched blur there must write nothing, because a commit would set
   every selected part to one value with no sign on screen. The test for it asserts the ERROR
   state as well as the absence of a write: with the dirty guard deleted, blur commits `''`,
   which `parseLength` refuses, so "nothing written" alone survives the mutation.
6. **`add_header` does not merge across nginx levels.** A `location` block containing any
   `add_header` discards everything inherited — which is why `security-headers.conf` is
   `include`d in every block rather than set once on the server.
7. **`autoSave` must never throw.** It reports failure via `storage.available`, which
   drives the warning banner.
8. **Board names are unique, enforced in four places** — `addBoard`, `duplicateBoard`, the
   name-field commit, and `migrateDocument`. Creation-only enforcement is not enough: an
   imported or hand-edited file would violate it. `createBoard` cannot dedupe (no view of
   the document), so any new call site that adds a board must pass its name through
   `uniqueName` itself. `validateBoard` trims before the blank check, so `dedupeNames`
   never receives something that trims to `''`.

   **Restated for assemblies (inv 46): a name is unique among its SIBLINGS**, the parts AND
   assemblies of one container (a definition, or the root), checked together. Two drawers may
   each have a "Front". The enforcement points gain Group and Ungroup, and a new assembly is
   `Assembly N`, unique among its siblings. Paths are therefore unique too. That is what makes
   `flatDocument`'s display names (`Cabinet › Drawer › Front`) unique.
9. **`NameField` commits once, on blur or Enter — never per keystroke.** An emptied name
   reverts, which is only possible with a single commit: writing per keystroke and
   correcting on blur takes the gesture's undo snapshot before the correction lands,
   leaving an entry that undoes to nothing. Its `onCommit` returns the *stored* name,
   because dedup can store something other than what was typed. Without invariant 5's
   `dirty` guard, an untouched field blurring after an external rename writes stale local
   text back over it — a silent write, worse for being invisible until something reads it.
10. **The gizmo size clamp writes `size` *before* the library's `updateMatrixWorld`, never
    `handle.scale` after it.** `size` is an input to three-stdlib's scale computation, so
    the library bakes the correction itself; correcting the output lands in the re-bake
    trap invariant 3's neighbouring comment documents. The clamp is two-sided *and* has a
    floor on the cap itself (`GIZMO_MIN_CAP_INCHES`) — a board-relative ceiling alone
    shrinks the gizmo for small parts the moment they are selected.
11. **Migration steps run on raw data, before `validateBoard`, in version order.**
    `validateBoard` falls back to `0` for an unknown rotation, so a fold running after it
    turns every saved 270° board a quarter turn the wrong way — a different shape on
    screen, not a redundant one. `addPostureToV3` has the same failure mode: the posture
    fallback is `'flat'`, a perfectly legal value, so a `standing: true` board reaching the
    validator first comes out lying down — silently, and only for files that already exist.
    **Upgrade first, validate second, one version at a time.**
12. **Grain textures are cached at module level and never disposed; per-board variation
    lives in the `uv` attribute, never on the texture.** `texture.repeat`/`offset`/
    `rotation` are per-texture state on an object every board shares — writing them per
    board makes every board on screen fight over one mapping. The per-board offset is
    zeroed on any axis a `FacePlan` marks `fit`: the whole tile shows either way there, so
    an offset only shifts the seam into the middle of the face.
13. **~~`axisDimensions` had a second copy in the viewport.~~ RETIRED in v3** — now
    single-sourced in `document/geometry.ts`; the drift test was deleted, not forgotten,
    because the two things it compared are one thing. *(Number kept deliberately.)*
    Since v8 `axisDimensions` is derived from `axisFrame`, which adds direction: invariant 44.
14. **`bandRadius` is `hypot(d, k·delta)`, and the tile is seamless by two different
    mechanisms.** Because `r = hypot(d, k·delta)`, the in-plane offset `sqrt(r² − d²)` is
    exactly `k·delta` — evenly spaced whatever the cut distance `d`; a "simpler" radius
    reintroduces a seam that only shows on a wide board. That covers *u* only. *v* is
    seamless because `bandRadius` is even in `k` and the seed bucket is
    `Math.abs(k) % half`, so the pattern **folds about the pith line** rather than
    repeating. `grainTexture.ts`'s `woodCut` comment states this precisely — agree with it,
    don't restate a looser version.
15. **Anything memoising on what `boardUVs` reads must key on `boardUVSignature`, not a
    hand-written field list.** v3 added `grain` without updating `BoardMesh`'s dep array,
    so grain silently stopped turning on screen while the document stayed correct — which
    is what made it look like it worked, and no per-task review could see it (added in one
    task, consumed by the stale memo in another). Joinery added `cuts` for the same reason.
    The signature excludes `position`/`name` so dragging doesn't rebuild geometry every
    frame, and it is **identical for every solid of a board** — anything caching per solid
    must not key on it alone (`BoardMesh` builds all geometries in one memo). **A dep entry
    over a value nothing subscribes to is this same failure mode in disguise.**
16. **Edge lines come from the cell grid, not from the solids.** The remainder around a
    dado is L-shaped in section, so the canonical case leaves three abutting solids across
    a *continuous* uncut face and per-solid `EdgesGeometry` draws lines corresponding to no
    real edge. Merging cannot fix this and is not meant to. `boardEdges` tests the up-to-
    four cells around each candidate segment and draws unless the configuration is flat;
    cells outside the board count as empty, which makes the silhouette, the convex corners
    and the concave shoulders fall out of **one rule**. Contiguous drawn cells merge into
    one segment — without that, a cut anywhere fragments lines on faces it never touches.
    **The general rule: a marker or a line must sit on a feature that is actually drawn** —
    also why the volume centre is not a snap point, and why `boardSnapPoints` is filtered
    through `stockProbe`.
17. **UVs are parent-relative, and `FIT` resolves against the board, not the solid.**
    `boardUVs(board, solid)` looks a sub-box up in the *board's* tiling, so the figure runs
    continuously across a dado instead of restarting — which is what makes a cut read as
    stock removed from one board rather than two boards pushed together. `FIT` means "show
    the whole tile on this axis", and the tile belongs to the board; fitting it to the
    solid would squeeze plywood's whole ply stack into the stock a ¼" dado left.
    `FacePlan` carries `tileInches` (size, not count) precisely so `FIT` and fixed tiling
    are one division.
18. **On the cut list, dimensions collapse at display precision and cuts must match
    exactly**, and neither may be relaxed to match the other. A stock dimension rounded to
    1/16" costs nothing — two boards 0.02" apart are one board to anyone cutting them, and
    splitting the row makes the sheet lie about how much stock to buy. A *cut* rounded the
    same way costs the joint: two dados 0.02" apart are two setups, and collapsing them
    tells the user to run one. **Round what is bought, never what is machined.** This is
    not the float-`===` hazard `cutLabel` had — that compared a *subtraction result*
    against a bound, where the arithmetic introduces the error; here both sides are stored
    values, and exact comparison is correct precisely because nothing computes them on the
    way in.
19. **`LABEL_SIZE` has exactly one home, and `--font-num` on diagram text is
    load-bearing.** `LABEL_SIZE` is applied to the `<svg>` as a `fontSize` attribute;
    `styles.css` must **never** set a `font-size` on diagram text. `labelWidth`'s
    arithmetic (character count × `CHAR_W`) is only true of the size the browser actually
    renders, so a second `font-size` in CSS is a value a future edit drifts out of step
    with silently. The font-family matters identically: `--font-num` is a **monospace**
    stack, which is what makes a fixed per-glyph advance true at all. Swap it for a
    proportional face and `labelWidth` returns a number unrelated to what's drawn,
    `packRow` starts stacking labels, and **every unit test still passes** — because the
    tests assert the arithmetic, not the render.

    **The third clause, and the one a panel edit reaches first: THE MEASURED STRING AND
    THE DRAWN STRING MUST BE THE SAME STRING.** A label's full text has to be assembled
    *before* it reaches `fitLabel`/`packRow`, which means in the module that builds it —
    `nesting.ts` for a sheet part, `diagram.ts` for a view — never in the component. This
    is why `PlacedPart.dims` carries the word `turned` itself rather than `SheetLayout`
    writing `{p.turned && ' turned'}` beside it (follow-up 92): a panel-side concatenation
    measures one string and draws a longer one, which is this invariant's stated failure
    mode arriving by a different door, with the same green suite. A panel putting a bare
    literal next to measured text looks like exactly the sort of thing panels do, so the
    prohibition is worth stating rather than inferring — and it is the rule any second
    mark on a sheet label must land against, follow-up **161**'s remedy included.

    The other half of the clause is what makes it checkable: **a glyph outside the
    monospace stack breaks the advance and nothing on screen says so**, so a non-ASCII
    mark must be measured in a browser before it is trusted. Done once, and it is the
    reason a symbol was rejected for 92 — in Chromium at the applied 20px, ASCII letters,
    digits, `"` and the already-present `×` all advance 12.0345 against `CHAR_W`'s 12.4,
    an over-estimate in the safe direction (too wide costs a tier; too narrow overflows
    the box). `docs/browser-verification-turned-label.md` carries the table.
20. **`depthField.ts` shares `cuts.ts`'s split/cover skeleton but not its operation, and
    `boardSolids` is not reusable here.** `boardSolids` **drops** each cell whose centre
    falls inside any cut — a bit, in 3D. `buildDepthField` **assigns** each cell the
    maximum depth among covering cuts — a number, in 2D. It has no merge step, correctly:
    the hatch is a `patternUnits="userSpaceOnUse"` pattern, so equal-depth neighbours
    already render indistinguishably, and the one place a *count* matters is `diagram.ts`'s
    crossing-depth `Set`. Agreement is asserted by `depthField.agreement.test.ts`, not
    assumed — and that test's first version passed with the cover step broken, because it
    asserted only *coverage*. **Any future agreement test between a 2D derivation and its
    3D source must assert the value the derivation claims to compute, not just where it
    claims to differ from zero.**
21. **The empty-solids placeholder must stay a mesh, not a wireframe.** When `boardSolids`
    returns `[]`, `BoardMesh` draws a translucent ghost box at the AABB. Dropping the fill
    for just the outline silently breaks selection: `THREE.Line` raycasting registers a hit
    only within ~1" of a drawn line, leaving the whole interior dead to the pointer — the
    part looks right in every screenshot and is unclickable except near an edge. That is a
    viewport-parity rule: **a part you can see is a part you can click.** The fill is the
    hit target, the outline the legibility; keep both, and test a change here by clicking
    the **middle** of a ghost face, never its edge. `depthWrite` is off so a part with no
    stock never occludes one that has some, and the placeholder rides in the existing
    `geometries` memo — a second memo would need its own hand-written dep list, which is
    invariant 15 exactly.
22. **`nesting.ts`'s fits-test carries an epsilon, the deliberate OPPOSITE of invariant 18,
    not a relaxation.** There, both sides are stored values a user typed. Here one side *is
    computed*: `shelf.used` accumulates by addition, so the test compares a running sum
    against a bound — the shape that made `cutLabel` wrong 2.8% of the time. **Apply the
    tolerance that matches the arithmetic you actually have.** What reaches the tolerance
    is narrower than it looks, and the round's own plan got this wrong: sixteenths and
    sixty-fourths are dyadic rationals and sum exactly in IEEE 754, so a 15,298-case sweep
    came back bit-identical with and without `EPS`. It earns its keep only because
    `parseLength` also accepts decimals and millimetres (÷25.4).
23. **The shelf-height guard (`placeOn`'s `fits(f.h, shelf.h)`) is the SOLE enforcer of
    guillotine cuttability, and a self-derived test bound cannot catch its removal.** The
    whole justification for shelf packing is that every shop cut runs edge to edge, which
    holds only if a shelf never takes a part taller than the one that opened it — nothing
    in the sort order guarantees it. The obvious test (derive each shelf's band from the
    parts inside it) silently **cannot fail**, because a spilling part just grows its own
    recorded band; deleting the guard passed 19/19. The fix bounds each part against the
    **next** shelf's start, a bound the parts under test cannot move. **Any future test of
    a "cannot exceed its container" property must bound against a value the thing under
    test does not itself produce.**
24. **A held point holds a world position, so anything that moves the boards under it must
    drop it.** `grabbed.at` is a captured `[x, y, z]`, not a live reference — it is what
    `commitSnapMove` subtracts. `tapeAnchor` is the second instance (the distance and the
    typed-offset direction both derive from it) and `tapeHover` the third, which it earned
    the hard way: a hover would normally be too transient, except `TapeTool` **latches** it
    while anchored, so it can sit unreplaced across arbitrarily many edits. All three clear
    through one helper, `dropHeldIfGone`, which keeps its **guard-first shape** (return
    before any grid arithmetic when no field is relevant) — adding a field is exactly how
    that gets lost.

    Three distinct reasons a field is cleared, not interchangeable:

    - **The world moved.** `undo`, `redo`, `replaceDocument` (open/import/autosave-restore
      all route through it, and the named board may not exist in the new document at all),
      and `deleteBoard`/`updateBoard` — the last two **conditionally**, since an edit to
      another board changes nothing. `updateBoard` is live: nothing disables Properties in
      Move mode and `commitSnapMove` even selects the board it moved, so a Length edit
      typed right after a grab can relocate it out from under its own point. Committing
      after any of these applies a delta derived from a position that describes nothing —
      undoable, but not obviously wrong. **A future action that rewrites `doc.boards`
      wholesale joins this list** — that is the test, not "does it touch positions",
      because a wholesale rewrite invalidates a grab by removing its owner as easily as by
      moving it. **`undo` and `redo` clear only when the restored document is a DIFFERENT
      object** (`restore` in `store.ts`): the undo of a hide or show restores the same
      object, nothing moved, and clearing there would drop a measurement the hide itself was
      forbidden to drop. See invariant 43.
    - **The feature underneath was destroyed.** `addCut`/`updateCut`/`removeCut` — routed
      *around* `updateBoard` by invariant 2, which is why they needed their own clear and
      could be given a better one. It is **point-precise, not board-precise**:
      `dropHeldIfGone(boardId)` runs **after** the `edit()` and keeps the point iff it is
      still among that board's `snapPointsFor` output. Holding a box corner while editing a
      mid-face dado usually keeps the grab; a rabbet pulled flush with the board's end
      makes that corner stop being offered and the grab drops, by the same rule. Two things
      are easy to undo by "tidying": the comparison is exact `===` (invariant 18's reason),
      and the call must sit **after** `edit()`.
    - **The user retargeted the tool.** Only `grabbed`, because Move's grab candidates are the
      SELECTED parts' points. Every selection write — `selectBoard`, `toggleSelected`,
      `selectAll`, and `edit()`'s `selection` callback (so `addBoard`/`duplicateBoards` inherit
      it) — goes through `selectionPatch`, which drops the grab exactly when its owner leaves
      `selectedIds`. Toggling out a selected part that is NOT the owner keeps the grab, and
      that part becomes a target. `commitSnapMove` also refuses outright when
      `grabbed.owner.id` is not in `selectedIds`, before any `edit()`, deliberately leaving
      `grabbed` in hand.

    Four further rules, each load-bearing:

    - **A PROHIBITION: no selection write — `selectionPatch`, and so `selectBoard`,
      `toggleSelected`, `selectAll` and `edit()`'s selection callback — may clear
      `tapeAnchor` or `tapeHover`.** No part of the retargeting reason reaches the tape,
      which has no selected-board restriction — measuring from one board to another is most
      of what it exists for, and "measure from this board to the one I am about to add" is
      a live path through `addBoard`. Stated as a prohibition because *"add
      `tapeAnchor: null` beside every `grabbed: null`"* is exactly what a tidying pass would
      do and would look like consistency. Store tests exist to catch it.
    - **`clearGuides` clears both tape fields unconditionally**, which is right: every guide
      is going, so a guide-owned anchor is invalid and a board-owned one is cheap to drop.
      The *hover* going unconditionally is defensible **only** because the anchor is nulled
      in the same statement — no anchor, no latch. That is a property of the statements
      that do it (`setTool`, `clearGuides`, `replaceDocument`, and `undo`/`redo` through
      `restore` when the document changes), not a licence to add another.
    - **THE ASYMMETRY, a trap in both directions.** At `updateBoard` the tape fields are
      point-precise while **`grabbed` keeps a board-precise clause**, so renaming the
      grabbed board cancels the grab — deferred because it is shipped Move-tool behaviour,
      not because the argument fails to reach it. The board-precise clause fires **first**
      and pre-empts the survival test below it, so **deleting it silently converts
      `grabbed` to point-precise**, and **adding one for either tape field silently
      re-breaks the rename case** — caught only by the "keeps" tests, never the "drops"
      ones.
    - **The enumeration lives in ONE place** — `tapeHover`'s declaration in `store.ts`.
      Point at it; do not restate a count anywhere else, which is how a comment went stale
      once already.
25. **The snap move is deliberately NOT rounded to `SNAP_INCHES`, the exact opposite of
    what `Gizmo.tsx` does — both correct.** The gizmo snaps because a free drag lands on
    arbitrary numbers. A snap move's entire purpose is the *exact* coincidence of two
    points: if both boards already sit on 1/16" boundaries the delta is exact and a snap is
    a no-op, so the only case where rounding does anything is the case where it silently
    breaks the result the user just asked for — by a sixteenth, with the display rounding
    to the same string either way (invariant 5) so nothing on screen shows it. **The rule:
    round what a free drag produced; touch nothing that is already an exact position or a
    difference of two of them.** Compare invariant 22, the same argument in the other
    direction. This covers three more operations: a click-placed guide (`hit.at`), a
    ray-typed guide (`offsetPoint`), and — the one easiest to think you've already
    satisfied — an **axis-placed** guide, which *looks* like it should land on the grid
    because a person typing `3` along Y from an on-grid corner does. Verified rather than
    argued: `0.01` along X from `x = 5` reads back out of `localStorage` as exactly `5.01`.
    **A row of copies is a fifth** (`copyInRow`): the step comes from typed values (gap,
    pitch, or span) and is never rounded, and copy k is computed from the ORIGINAL as
    `position + k·step·sign`, never from the previous copy, because a running sum drifts by an
    ulp per copy.
26. **`grabbed` is a `BoardSnapPoint`, and that is what makes eight reads correct.** The
    guide-points round widened `SnapOwner` with a `{ type: 'guide' }` member, and that edit
    is silent by construction: both members carry an `id: string`, so every `owner.id` read
    keeps typechecking while quietly meaning something else. Eight reads in `store.ts`
    assume it names a **board** (enumerated in the guide-points design §3 and pointed at
    from `grabbed`'s declaration — do not restate the list). Seven are correct only *by
    accident*, because a guide can never reach `grabbed` — an accident holding solely via a
    filter two modules away in `MoveTool`. **A comment cannot enforce that; a type can.**
    So the three providers are annotated `BoardSnapPoint[]`, `pickSnapPoint` is generic in
    the candidate type, and `grabbed`/`grabSnapPoint` take the narrow type.

    The consequence that reads as a gap and is the win: **the "a guide-owned grab must be
    declined" store test was deleted, because that state cannot be constructed in
    TypeScript at all.** Do **not** add a runtime `if (grabbed.owner.type !== 'board')`
    guard to `commitSnapMove` to make it writable again. One runtime narrowing on that path
    *does* survive and is not vestigial: the self-snap guard tests
    `target.owner.type === 'board'` before comparing ids, because the *target* genuinely
    can be a guide, and without it a guide whose id collided with the grabbed board's would
    read as a self-snap.

    The price of the wide type, before adding a fourth held field: `tapeAnchor`/`tapeHover`
    are `SnapPoint` on purpose — **the difference between them and `grabbed` IS the
    documentation of which can hold a guide** — and they pay in five runtime `owner.type`
    tests. `pickSnapPoint`'s generic is currently **unrealized** (both call sites pass a
    union), and `MoveTool` still narrows at entry via `isBoardOwned`, a written-out type
    predicate — narrowing the *property* inline does not narrow the *value*.
27. **Every window-level shortcut goes into `App`'s ONE existing keydown effect, and any
    new `window` listener must take the modal-open flag explicitly.** *(Since the Generate
    round the flag is `modalOpen = cutListOpen || dialog !== null`. Read every
    `cutListOpen` below as `modalOpen`; the reasoning is unchanged. A dialog's real
    exposure is focus on the sheet or a button, not typing, which `isTextEntry` already
    covers. That is spec §6.4 as corrected.)* While the cut list
    is open the rest of the app carries `inert`, removing the subtree from the tab order,
    hit-testing and the a11y tree in one attribute — the failure mode being *silently
    editing the document while reading a sheet that shows no selection*, since `NameField`,
    the project-name field and every `DimensionField` commit on change or blur. But `inert`
    **cannot touch a `window` listener**, which never sees which subtree an event came
    from. So `App`'s effect early-returns on `cutListOpen`, and `Viewport` takes it as the
    `shortcutsSuspended` prop for `f`/`Home` — without which `f` re-frames the camera
    invisibly and hands back a moved view.

    The effect's guards are the reason to join it rather than mere tidiness. `cutListOpen`
    means nothing arms a tool or seeds a distance box behind a sheet, and Escape closes the
    sheet while leaving a grab behind it untouched — behaviour a second listener would have
    to re-derive and could drift from. `isTextEntry` at the top is *why only the first
    character of a typed length needs capturing*: once the input has focus, every later
    keystroke matches that guard and reaches the field directly. **That same guard is why
    `TapeReadout` needs its own X/Y/Z branch beside Escape's — forced, not redundant, since
    `App`'s listener never sees another key once the box has focus.** One spelling detail
    is load-bearing there: the modifier test is part of the *condition*, not an early
    `return` like `M`'s and `T`'s, because `Ctrl+Z` is `e.key === 'z'` and a returning
    guard would swallow undo.

    `shortcutsSuspended` and `showGuides` are prop-drilled local view state while
    `tool`/`grabbed` are in the store — one rule applied to three fan-outs, not a
    contradiction. `tool` has four consumers at three depths; a single flag with one
    consumer does not earn shared state.
28. **`TapeReadout` must stay unconditionally mounted.** `tapeTyped`'s anchor-loss clear is
    owned by an effect inside it — the right home, and a coupling. It renders nothing
    without an anchor, so hiding it behind `tool === 'tape'` looks free; it is not. Since
    the typed capture **appends** rather than replaces, breaking the mount turns the
    consequence from a cosmetic flicker into a silently wrong placement. The append is
    load-bearing too: a pointerdown on the canvas blurs the input while the anchor lives,
    so the tool's central gesture is *type `1`, orbit to see the face, type `2`* — and
    replacing would answer `2` while the box read `1` the whole way round. **The displayed
    text and the next keystroke's effect must not disagree.**
29. **The active project id is an EXPLICIT ARGUMENT to `autoSave(id, doc)`, never adapter
    state — and the mechanism is not the one the plan claimed.** If the id lived inside the
    adapter, a debounce armed while project A was open would fire after a switch and write
    **A's document into B's slot**: no error, no visual difference, B's work gone on the next
    read. The signature is what stops it, because a future edit that drops the id has to
    delete an argument rather than merely forget an ordering.

    **State the protection precisely; the plan got this wrong and mutation testing corrected
    it.** What makes the race unreachable is the id being **captured in the same effect
    closure as `doc`**, plus **`doc` changing on every switch** — so the effect's existing
    cleanup clears the pending timer before the new one arms. With `[doc]` alone the race
    test still passes; the dep entry is belt-and-braces *for the race*.

    **But `activeId`'s dep-array entry is genuinely load-bearing for a different reason, and
    a reader who deletes it because "the race doesn't need it" will break autosave
    silently.** There is exactly one path where `activeId` changes and `doc` does **not** —
    the restore effect's edit-wins branch, which adopts `activeId` while keeping the user's
    in-progress document. Drop the entry and that adoption never re-runs the effect: the
    `!activeId` guard then kills **every save for the rest of the session**, while
    `SaveIndicator` goes on reading *Saved locally*. **Do not remove it, and do not
    re-justify it with the race.**

    **A third thing, and the one a tidying pass reaches for: the cleanup CANCELS the
    outgoing write, so every switch must FLUSH it first.** Cancelling closed the race and
    nobody asked whether the write ever happened — it did not, and the outgoing project's
    last ≤600 ms of edits were discarded on every switch, the central gesture of the
    library. So `App` holds the pending write as **ONE record** and every switch handler
    awaits `flushAutoSave()` before `setActiveId`/`replaceDocument`.
    **A PROHIBITION: do not split that record into separate refs, and do not read `activeId`
    back off state inside the flush** — holding the pair together is what makes the crossing
    race *structural* rather than timed, since every flush path then writes a matched pair
    whatever it reads. Two refs can be updated a render apart, and the failure is A's
    document in B's slot, silently. The detail lives in `App.tsx`'s comment on `pending`;
    point at it rather than restating it.

    **The record is `{ write, timer }`, NOT `{ id, doc, timer }`, and that is the prohibition
    being enforced rather than restated (follow-up 158).** `write` is a thunk built inside the
    autosave effect — the one scope where `activeId` and `doc` are each other's counterpart,
    because the effect reran for exactly those two values, so there is no argument to pass and
    none to swap. The flush holds no id and no document, so the forbidden line
    `storage.autoSave(activeId, p.doc)` does not compile. Before this it did, and passed all 51
    `App.test.tsx` tests. **Do not "restore inspectability" by putting the id or the document
    back on the record** — reading either one back is exactly how the mismatch becomes writable
    again.
30. **`sloyd.autosave.v1` is never deleted and never written after adoption, and adoption
    fires on exactly ONE condition: the index key is ABSENT.** That key *is* the user's
    project on a pre-library build, Sloyd has no server-side state, and there is nothing to
    restore from — so it costs a few kilobytes and it is this round's entire rollback story.
    Deleting it to be tidy converts a free rollback into an unrecoverable one, which is why
    `browser.ts` carries a comment saying so at the point where deleting it would be natural.

    **Absence is tested on the RAW `getItem` result, before any `JSON.parse`.** A
    present-but-unusable index — corrupt JSON, an empty string, or an unrecognised `layout`,
    in particular a **newer** one — must never be treated as an absent one. Treating it as
    absent silently clobbers real project data with a fresh single-entry index built from the
    now-stale legacy document. So it **refuses and writes nothing**, degrading to a genuinely
    read-only legacy session with `available === false` and the storage banner showing (not a
    session that claims to save and doesn't, and not one that resumes writing to the stale
    legacy key). **The reasoning, which is the part to carry forward: the document layer
    already refuses a `version` it does not understand rather than guessing at it — that is
    what the v6 bump bought — and the storage layer owes exactly the same refusal to a
    `layout` it does not understand.** Adoption is retried on the next boot for free, since
    the absent index is the only thing that triggers it.

    Two neighbouring branches are **not** adoption and must not become it: an index that
    parses but whose `activeId` names a missing project falls back to another loadable
    project, and one with `projects: []` creates a fresh `Untitled`. Both refuse to re-adopt,
    for one reason — an index exists, so adoption already happened, and the legacy document
    is stale **by definition**.
31. **Write the project key, verify it reads back, THEN commit the index — and that ordering
    lives in exactly ONE private primitive (`writeVerifiedProject`) that every writer which
    commits a NEW index row calls.** An index row pointing at a key that never landed is a
    project the list offers and cannot open. The narrowing is exact, not hedging: `autoSave`
    is a writer and does **not** call it, because it overwrites a key an existing row already
    names and adds no row at all. What it owes instead is the mirror rule — **`autoSave`
    REFUSES an id with no index row**, since `touchEntry` only ever updates a row that already
    exists, so writing would leave a project key nothing lists while the succeeding index
    write flipped `available` back to `true` and the indicator went on reading *Saved locally*.
    That is the same gap as this invariant's, seen from the other side: a row without a key
    versus a key without a row. Refusing is not throwing, so invariant 7 is intact. The ordering had grown **two** homes (`adopt`, `addUntitledProject`) and was on its
    way to a third (`createProject`) before it was collapsed: a safety rule written out three
    times is a rule that holds in two places after the next edit.

    **A passing test cannot prove this one, and the round has the receipt:** a reviewer
    rewrote `adopt` to commit the index *first* and deleted the round-trip check, and 22/22
    still passed. What covers it is a storage double that **accepts writes but drops
    `sloyd.project.*` on read**, asserting the index key stays null — the bound comes from
    outside the code under test, invariant 23's rule applied to an ordering instead of a
    container.

    The same seam carries the other half: **every mutating operation reads the index through
    `readIndexForWrite` and refuses when it is unusable**, writing nothing and reporting
    `available = false`. Reads may keep degrading gracefully (`listProjects` returns `[]`);
    mutations may not. This is enforced **at the seam**, not by a convention that every caller
    checks `libraryAvailable` first — a convention that has to hold in `App.tsx` to protect
    `localStorage` is not a seam. `deleteProject` refuses **before touching the project key
    itself**: a partial delete (key gone, corrupt index left alone) is worse than no delete.
32. **Every handler that adopts a new active project bumps ONE shared in-flight token, and
    the rule is: THE LAST HANDLER TO START OWNS THE OUTCOME.** All four — `openProject`,
    `onNewProject`, `onDeleteProject`, `importIntoLibrary` — are async before they mutate, so
    two can be out at once (click a row, reopen the caret, pick another; or pick New while the
    first load is still in flight). No wrong-slot write is possible, because every write is a
    matched pair by invariant 29; the casualty is quieter, which is why it shipped — the
    **persisted** `activeId` ends on the project the user did not finish on, and the next boot
    opens it.

    Three parts, none of them optional:

    - **One token, not four guards.** Each handler bumps `switchToken` on entry and re-reads it
      after its awaits; one that finds it moved abandons its adoption. Four separate guards
      would each have to re-derive the sentence above, and the one that shipped got it wrong —
      `openProject`'s boolean re-entry guard **declined** the second click, which ends the
      session on the row the user did *not* click last. Do not reintroduce a decline.
    - **The token check must sit on the same side as the write that moves the persisted id.**
      This is why `onNewProject` and `importIntoLibrary` pass
      `createProject(doc, { activate: false })` and call `setActiveProject` themselves *after*
      the check. Letting the adapter activate what it writes puts the persisted move **before**
      the check, so a superseded handler leaves the persisted id on a document nobody is
      looking at — this invariant's own casualty, surviving its own fix. `browser.ts` had
      already ruled this way for `duplicateProject`; these are the next callers it warned about.
    - **`onDeleteProject` is the documented exception, not an oversight.** Its index write is
      intrinsic — the project is gone and the adapter must name a replacement in the same write
      — so its token check covers adoption only. Bounded by the replacement always being
      loadable and by `autoSave` refusing an id the index does not name. Follow-up 160 filed
      that residue and **closed it without a source change**: the id-argument it named cannot
      work (the handler captures `activeId` before its awaits, so it names the project being
      deleted), and the residue is unreachable here anyway because **every index write in
      `deleteProject` lands in the same synchronous run as its index read** — now a stated
      prohibition on the method plus two tests that call it WITHOUT awaiting it. The general
      form: an adapter with real async I/O owes atomic read-modify-write on the index, which
      every index writer needs, not just this one.

    The bump sits **before** `openProject`'s `id === activeId` early return, so last-click-wins
    holds uniformly: clicking the open row while a switch is out means "stay here". **Mutate
    any test of this** — a supersede guard is a refusal, the shape invariants 23 and 31 and
    follow-up 155 all say admits a test that observes the end state and cannot see the skipped
    step.

33. **A duplicate id is repaired on LOAD, by one helper, and the FIRST occurrence keeps its
    id.** `takeId(raw, seen)` in `document.ts` is the only place that decides what id a
    board, guide or cut gets. Before it, `validateBoard` minted an id only when one was
    **missing**, so two boards both arriving as `id: 'a'` both kept it — and that is not
    cosmetic: `buildNesting`'s tiebreak (`a.id.localeCompare(b.id)`) needs a total order or
    the sheet layout can reorder between renders, `SheetLayout` keys its groups by board id,
    and a duplicate guide id makes `removeGuide` delete two rows at once. Reachable through
    Import, which is the only door a hand-edited or badly-merged file comes through.

    Four things about it, each of which a reasonable edit gets wrong:

    - **Re-mint the LATER one, never all of them.** Re-minting every id satisfies every
      distinctness assertion equally well and quietly rewrites the ids in every file that was
      already correct. The tests pin the survivor by its literal fixture value for this
      reason, not just the set's size.
    - **`seen.add` lives inside `takeId`.** A call site that forgets it turns the rule into a
      no-op — every id looks unseen — and no test of that call site's own behaviour notices.
    - **Cut ids are scoped PER BOARD, board and guide ids per document.** `Properties.tsx`
      keys `CutRow` by cut id within one board and the store looks a cut up by
      `(boardId, cutId)`, so two boards may each carry a cut called `c1` and neither is wrong.
      Widening cut ids to one document-wide set is a silent behaviour change. **Since v11 a
      Shape's cut ids are scoped to the shape** (its users read one set), and the v10→v11
      migration compares link members' cuts BY ID: a document-wide set would have re-minted
      later members' cut ids and left them unlinked.
    - **A guide with NO id is still dropped, not minted.** `validateGuides`' existing rule is
      untouched: missing is malformed data, a duplicate is a good guide wearing a taken label.

    **What makes re-minting safe is a property of the schema, not a coincidence:** nothing
    inside a document references a board or guide id. `Board.cuts` is inline, `GuidePoint` is
    `{ id, at }`, and every id lookup in the app reads runtime state set after a load
    (`selectedId`, `grabbed.owner.id`, the `find` calls in the store and viewport). **A future
    field that points at a board BY ID breaks this**, and would make the repair a two-pass
    rewrite rather than a single expression. `Instance.definition` and `ShapedBoard.shape` do
    point at ids, but at DEFINITION and SHAPE ids, which are resolved by dropping, never
    re-minting (the assemblies and v11 bullets below), so no reference is ever rewritten.

    Threaded as one `seen` set through `rawBoards.map`, **not** a `dedupeIds` pass beside
    `dedupeNames` — a name needs a replacement computed *from* its siblings and so cannot be
    decided one at a time, while an id needs nothing from them but "is this taken". A second
    pass would leave two deciders for one field. And unlike invariant 8's four-place
    enforcement, this needs no creation-time half: `nextId` is a monotonic counter and Import
    replaces a document rather than merging into one, so load is the only place ids collide.

    **Restated for assemblies (inv 46).**
    - **Part and instance ids are unique WITHIN their container** (a definition, or the root),
      checked together in one `seen` set.
    - **Definition ids are unique across the document.**
    - **Cut ids stay per board.**
    - So every occurrence path (`i1/i2/b3`) is unique.
    - **`/` is reserved:** `takeId` re-mints a part or instance id containing it.
    - **The one thing in a document that points at an id is `Instance.definition`.** A
      duplicate DEFINITION id is resolved by DROPPING the later definition, never by re-minting
      it, so no reference ever needs rewriting. The single-pass repair above still holds.
      Round 2 (shared definitions) needs exactly this scope.
    - **Since v11: shape ids are unique document-wide**, and the first keeps its id. A malformed
      shape claims no id. A shaped part's `shape` is the second thing in a document that points
      at an id, and it too is resolved by DROPPING: a duplicate shape is dropped, and a part
      naming a missing shape is dropped (`dropUnresolved`). Nothing is ever re-minted, so no
      reference is rewritten. A shape's cut ids are scoped to the shape, which is why its users
      share them. A definition id of literally `ROOT` is dropped, because that is the
      write-back's root storage id.


34. **The gesture flags are STATE so that `replaceDocument` can reach them, and that is the
    ONLY place they are reset — and NOTHING may subscribe to them.** `gesturing` and
    `gestureSnapshotTaken` were `let` bindings in the store factory's closure, which meant a
    component unmounting **while a gesture was open** (ordinary in RTL, where `cleanup()`
    tears the tree down and jsdom fires no blur; reachable in the browser wherever a focused
    field is removed rather than blurred) left `gesturing` true for the rest of the session.
    Invariant 4's lazy snapshot then skips every undo snapshot from that point on — no error,
    just missing undo entries in code that never opened a gesture, which reads as a defect in
    whatever runs next. They are fields now, so the one action that already rewrites
    everything which must not outlive a document clears them too.

    Three parts, and the last two are prohibitions:

    - **In the state is what makes a clearing rule enumerable.** A flag reset by convention
      at every call site is the shape invariant 24 had to write out; the reason those rules
      can be enumerated at all is that they are in the state. `Gizmo.tsx`'s two mid-drag
      `endGesture` effects stay the primary guard regardless — nothing about a mid-drag
      unmount implies a document is about to be replaced.
    - **A PROHIBITION: they must NOT join the `grabbed: null` list in `undo`/`redo`** (one
      list now, in `restore`, which both share).
      Invariant 24's own trap, one field over: it is exactly what a tidying pass does and it
      looks like consistency. A gesture belongs to the component that opened it and an undo
      does not end it, so clearing them there splits one focused field's gesture in half
      after a Ctrl+Z — a behaviour change with no defect behind it. A pointer sits on
      `restore`.
    - **A PROHIBITION: no component may read either field.** They are public by necessity
      and private by intent. The whole cost argument for the move is that every `useStore`
      call site passes a selector returning a bare field or a single element reference — no
      object or array literals, which re-render on every `set()` regardless — so the one
      `set()` per gesture boundary (focus, blur, gizmo mousedown and mouseup, never per
      frame) re-renders nothing. A single `useStore((s) => s.gesturing)` for an "editing…"
      indicator puts a re-render on every gesture boundary and quietly costs what the check
      bought.

    **The test for any of this asserts an UNDO ENTRY, never a flag value.**
    `expect(gesturing).toBe(false)` after `replaceDocument` cannot fail — the field
    initialises false, so it passes with the reset deleted (follow-up 155's shape). Leave a
    gesture open, replace the document, edit, assert `past` grew. Two related mutations
    survive and are recorded rather than chased: `gestureSnapshotTaken: false` in
    `replaceDocument` is symmetry with `endGesture`, not coverage, and `takeSnapshot =
    gesturing` could be `= true` — both unobservable because `!gesturing` short-circuits the
    snapshot test and `beginGesture` clears the flag anyway.


35. **`FACE_AXES` carries each UV axis's SIGN, and the flip is applied BEFORE the swap.** The
    table records which world axis each of `BoxGeometry`'s default UV axes runs along; it used
    to discard which *way*, on a stated argument — *"signs are irrelevant, grain is
    mirror-symmetric"* — that is true of a whole board and false of a solid. `boardUVs` looks
    a **solid** up in the **board's** tiling (invariant 17), so a solid's span is a sub-range,
    and reversing the axis puts that sub-range on the wrong side of the face. Two solids
    meeting at a split plane then disagree about the coordinate there: a 3/4" plywood panel
    with a 1/4" dado handed **v = 0 from one side and v = 1 from the other**, butting the
    outermost ply against the innermost — one double-width light band mid-stack and a part-ply
    at each edge.

    Four parts, each of which a reasonable edit gets wrong:

    - **THE FLIP MUST HAPPEN BEFORE THE SWAP.** A sign belongs to the pair (face, *geometry*
      axis), which is the same thing as the drawn u/v **only when `swap` is false**. Flipping
      after the swap applies `+X`'s u sign to the drawn v — precisely the upright faces the
      defect showed on. It is the plausible wrong version, it is what a tidying pass reaches
      for, and no uv-range assertion notices it (mutated: it reds four tests, all of them
      new).
    - **The sign lives IN `FACE_AXES`, not in a parallel table.** A second thing indexed by
      face that has to agree with the first is invariant 13's shape, promoted before it can
      drift.
    - **THREE OF TWELVE AXES RUN BACKWARDS** — `+X`'s u, `+Y`'s v, `-Z`'s u — and that table
      belongs to three.js, not to us. It is read back off a real `BoxGeometry` by a test, so a
      library bump fails there rather than silently un-fixing this. Do not hardcode it from
      memory.
    - **Why it hid for so long, which is the test lesson:** an uncut board shows the whole tile
      either way, solid wood's figure is near-random so a mirror reads as a different board,
      MDF has no structure, and plywood's edge is the ONE texture where position within the
      tile means something. **Every uv assertion in `grainTiling.test.ts` was blind to it, and
      so was a 48-case sweep written during the diagnosis**, because all of them assert a
      *scale* (`tileInches`, min, max) and the defect was a *direction* — `[0,1]` reversed has
      the same span. **A test that reads only the extremes of a mapping cannot see the
      mapping.** What catches it is one interior number: `uv - position / tileInches` is
      `boardUVs`' additive constant, so it must be identical for every vertex of every solid of
      a board. Varying *within* a face means a reversed axis; differing *between* solids means
      a misplaced sub-range.


36. **Generation never adopts a project.** `useGenerations` writes through
    `createProject(doc, { activate: false })` and NOTHING else: no `switchToken` bump, no
    `replaceDocument`, no store action. Opening a generated design goes through
    `openProject` like any other row. Two things depend on it. The user is never pulled out
    of the project they are editing by a run that finishes in the background. And
    invariant 32's race stays closed, because a handler that does not adopt cannot be
    superseded. It is also **the whole reason Generate could be exercised against
    production**: it adds rows and writes into nothing that exists. A future "open it when
    done" convenience must call `openProject`, not adopt inline.

37. **The generation history is append-only, and `LlmMessage` is `unknown` so it stays
    that way.** A repair round sends every earlier turn back **verbatim**, including the
    assistant turn exactly as the API returned it: thinking blocks, fallback blocks and
    all. Editing a past turn breaks thinking-block validation and any prompt-cache prefix.
    The client parses the design from text after the last fallback block but **returns
    the untouched turn** for the history. Do not "clean up" the stored turn to just the
    JSON. The type is opaque so that the code outside `llm/` cannot read into a turn and
    therefore cannot rewrite one. A test pins the appended turn **by identity**.

38. **`overlap` is measured between SOLIDS, and so are the contacts `hangs` reads.**
    `worldSolids` (designCheck.ts, exported, the ONE home of this mapping) maps each part's
    `boardSolids` to world space with invariant 2's mapping, never `solidWorldBox`
    (centre-relative). Two parts overlap when
    any of their solids share more than `TOUCH` = 1/32 on all three axes, so a cut explains
    an overlap by removing the stock, and a tenon seated in its mortise is not one. A design
    with no cuts has one solid per part, equal to its box, so Generate is unchanged.
    **The contacts `hangs` reads are ALSO computed between solids** (`solidContactsOf`,
    aggregated per part): a seated tenon's box interpenetrates the leg's box, so box contacts
    would report every mortise-and-tenon rail as hanging. **So do joinery's blockers, trims
    and pass-through test** (`recipes.ts`, via `worldSolids`; fu 203): a pre-cut design is
    never refused for stock a cut removed. Only `checkDesign`'s grounding (`connected`),
    `tips` and `faceContacts` (sites) stay box-based. Do not raise `TOUCH` to make joints
    pass, and do not drop the check.

39. **Support means HELD, not touching: every part off the floor must be held, and the piece
    must not tip.** `unsupported` (the old rule) only asks whether a part connects to the
    floor through face contacts, in any direction, so a shelf hanging by four corner patches
    under its rails passed it. That is the user's real workbench, now a test fixture.
    `hangs` asks whether each part is held, in one of three ways:

    - **(a) Resting:** a face contact on its bottom.
    - **(b) Between:** both faces of the X or the Z pair covered **≥ 50%**.
    - **(c) Lapped:** a face contact on a broad face (normal to its smallest extent; ties
      all count). A contact on its **top** counts only when the part above is on the floor,
      or **still reaches the floor with this part removed** AND is held by its other
      contacts (one level; inside that test a top contact never counts).

    `tips` requires the **grounded** parts' volume-weighted centre of mass to sit at least
    min(1in, s/4) inside the convex hull of what touches the floor.

    Five things a reasonable edit gets wrong, each from a measured case:

    - **COVERAGE, not two-sidedness, is what catches the workbench shelf.** Legs touch BOTH
      of its ends, so "held between two parts" passes it; it fails because each end is only
      19% covered.
    - **(c) exists so face-mounted parts pass.** A backrest or an apron screwed to a post's
      face has nothing under it and nothing opposite it. Without (c), ordinary designs fail
      and spend the user's money on repair rounds for nothing.
    - **The top-face clause is three user rulings deep, and each closed a hole a reviewer
      PROVED by probe:**
      1. A crate set on the hanging shelf "held" it, so the top face was excluded.
      2. That failed cleats under a seat, so it counts again when the part above is held
         without this part.
      3. A box, or two lapped uprights, standing on the shelf then held each other, so the
         part above must also still reach the floor without this part.

      **A PROHIBITION: do not drop (c), the coverage threshold, or either half of the
      top-face clause to "simplify".** Each one exists because removing it was shown, by
      construction, to pass a hanging part or fail a sound one.
    - **One fault, one report.** A part on the floor, already `unsupported`, or named in an
      `overlap` is never also `hangs`; a floating part adds no weight to `tips`. Contact and
      overlap are disjoint **by definition** (coincident face planes mean a shared span ≤
      TOUCH on that axis), so overlap can never hold anything.
    - **`groundedSet` is the ONE grounding walk**, shared by `unsupported` and the top-face
      clause, with an optional skip. A second walk is two deciders for one question.

    **Known limits are follow-up 176.** The main one is mutual lapping: two parts glued face
    to face each "hold" the other. Read it before tightening anything.

40. **Anything that decides "same cut" from a list of `Cut`'s fields must be checked against
    the type by the compiler.** Two readers did when this was written: `cutSignature`, which
    groups cut-list rows, and `boardUVSignature`, which is BoardMesh's memo key. The linking
    round added a third, `sameShared` (`links.ts`, invariant 45), which compares cuts through
    `CUT_GEOMETRY_KEYS` plus the id. Both were hand-written field lists.
    Adding `stopMin`/`stopMax` to `Cut` without adding them to the first would have grouped a
    mortised leg with a through-dadoed one: one row, one setup, half the legs cut wrong, and
    every existing test green. So `CUT_GEOMETRY_FIELDS` (in `cuts.ts`) is a table that
    `satisfies Record<Exclude<keyof Cut, 'id'>, true>`, every reader derives from it, and a new
    `Cut` field fails `tsc` until it is listed. This is invariant 15 one layer over: a
    hand-written list of what a computation reads goes stale silently. The second reader was
    missed when the table was first written, and the 3D view kept drawing a through-dado after
    a stop edit — found by the whole-branch review, which is why the table now lives in
    `cuts.ts` beside `Cut`'s geometry rather than in the cut list. **Do not replace the table
    with a list in a function body**, and do not add a field to the table's exclusions without
    a written reason.

    **Since the components round**, `sameShared` decides which v10 link members become one shape
    (cut ids included), and joinery's write-back compares cuts by geometry through
    `CUT_GEOMETRY_KEYS` (ids excluded). Both derive from the table.

    **The table decides which FIELDS make two cuts the same; `cutsThatRemoveStock` decides
    which CUTS are compared at all** (follow-up 178). A cut a board edit has left removing
    nothing is left out of `cutSignature`, so it cannot split a row. The consequence that
    reads like a bug and is not: the row key now depends on each board's EXACT dimensions
    through that test, not only the display-rounded ones. A 10" board and a 10.02" board each
    carrying a dado at offset 10.01 split into two rows that print the same size — correctly,
    because one of them really has a sliver cut and the other has none. That is invariant
    18's rule (round what is bought, never what is machined). Do not "fix" it by rounding.

41. **Joinery has one converter, never adopts, and is blamed only for what it caused.**
    `pocketFor` (`generate/joints/pocket.ts`) is the ONLY place a world box becomes a `Cut`; it
    is tested by probing every pose against the box itself, never against hand-written cuts,
    because a pose mistake there is a plausible cut in the wrong place. It throws on a box
    that removes the whole board, snaps within 1e-9 of 0 or a board end, and takes `across`
    as the dimension with the most boundary contact (order alone mislabelled a stopped dado
    a "notch"). That choice is then re-stored through `storedAsShape`, against the board WITH
    its existing cuts, so a joined cut's stored `across` is the direction the cut sheet prints
    (fu 195). The re-stored cut removes the same stock: its boundaries are reproduced to the
    bit wherever the schema can express them, and otherwise (millimetre values: a far stop under
    half the board's dimension, or rarely a width's far end) land within one ulp, on the side
    that keeps the run.
    A re-store the sheet would read differently (word, run, position axis, which ends are
    stopped) is refused: `storedAsShape` returns the original, and Properties offers nothing.
    A later growth through `rebaseCuts` now follows the shape, not the stored form
    (follow-up 199, closed). `useJoinery` writes only through `createProject(doc, { activate: false })` —
    invariant 36 extended. And only problems the joinery INTRODUCED drive repairs:
    `runJoinery` checks the original and the joined design and compares problems by `kind`
    plus their `parts` names (the field exists for this), NEVER by message text, which
    carries coordinates that the joinery itself changes. A hand-made design's existing
    faults are reported once as "already in the original", not repaired at the user's
    expense. **A recipe's refusal is decided before ANY mutation** (trim, move, carry, cut):
    a site skipped after it had started leaves a half-joined part that the sheet and the
    checks then misreport (fu 183, 185). A throw is not a refusal either: every `resize`
    asks `cutIntoEnd` (rebaseCuts' throwing condition) first (fu 203).

42. **A group move rounds the GROUP's min corner once and adds ONE delta to every part; the
    single-part gizmo path stays separate.** `moveGroupTo` takes the ABSOLUTE wanted min
    corner (TransformControls fires every frame, so a delta would accumulate), rounds it to
    `SNAP_INCHES`, subtracts the group's current min, and hands that one delta to
    `translateBoards` — the same helper `commitSnapMove` uses, unrounded there. Rounding each
    part's corner instead pulls an off-grid part onto the grid and breaks the layout by up to
    a sixteenth, with the display rounding to the same string (invariant 25's argument, one
    level up). And one selected part does NOT go through `moveGroupTo`: `old + (snap(t) - old)`
    is not bit-identical to `snap(t)` for a non-dyadic `old`, so routing it there would change
    shipped single-part behaviour invisibly. **Do not "unify" the two paths**, and do not
    round inside `translateBoards`.

    The selection has ONE writer for a user's selection change, `selectionPatch`; a second
    place that assigns `selectedIds` there is a second decider for invariant 24's grab rule.
    (`replaceDocument`, `undo` and `redo` only reconcile it with a document that replaced the
    boards; `undo`/`redo` and the hide actions still write it THROUGH `selectionPatch`, with
    the new hidden set, so a hidden part never stays selected — invariant 43.) A selection change
    mid-drag ends the gizmo's gesture and abandons the rest of that drag (`Gizmo.tsx`).

43. **Hidden-ness is view state with one gate, and a hide moves nothing.** `hiddenIds` is not in
    the document and not saved (no schema change), but it is undone: a history entry is
    `{ doc, hiddenIds }`.

    - **The writer rule.** The four user actions — `hideSelected`, `hideUnselected`, `showAll`,
      `setHidden` — all go through `applyHidden`, which never runs `edit()` and never replaces
      `doc`. Everything else only RECONCILES the set with a document: `restore` (undo/redo,
      filtered to the restored parts), `replaceDocument` (clears it) and `deleteBoards`
      (drops the deleted ids, fu 213; since components, `reconcileHidden` filters against
      `itemPaths` after Delete, Group and Ungroup, so other copies' ids are reconciled too). A fifth user action that writes `hiddenIds` directly
      is a second decider.
    - **One entry, the SAME document.** A hide that changes the set pushes exactly one entry
      holding the current `doc` object, no copy, and clears `future`; autosave does not fire.
      A hide that changes nothing pushes nothing (invariant 4).
    - **Hidden parts are never selected, structurally.** `selectionPatch` drops hidden ids from
      every selection it writes, so `selectBoard`, `toggleSelected` and `selectAll` cannot
      select one, every hide re-runs it, and a grab owned by a part being hidden drops
      (invariant 24's retargeting rule). Do not move this filter out to the callers.
    - **A hide is refused while `gesturing`.** It pushes its own entry, so inside a gesture it
      would land between the lazy snapshot (invariant 4) and the drag's later frames, and one
      Ctrl+Z would undo part of the drag with the hide. `applyHidden` reads the flag; no
      component may (invariant 34). In practice only a gizmo drag can be open: the keys are
      blocked in text fields, and the eye or Hide others blurs a field first.
    - **Undo and redo keep the held points when the restored document is the same object.**
      Only then; a different object still clears all four (invariant 24).
    - **A PROHIBITION: no hide or show may clear `tapeAnchor` or `tapeHover`.** Each holds a
      real position on a real part, and hiding moves nothing. Measuring from a part and then
      hiding it is legitimate. Tests assert both survive each action.
    - **The selector rule.** `visibleBoards` returns a new array whenever anything is hidden, so
      inside a `useStore` selector it would re-render on every `set()` (invariant 34's cost
      argument). Select `boards` and `hiddenIds` as bare fields and filter in a `useMemo` or a
      handler. Every viewport reader goes through `visibleBoards`; a hand-written filter is a
      second decider.

    A hidden part is still entirely part of the design: the cut list, nesting, diagrams,
    joinery, Generate, `checkDesign`, export and autosave read `doc.boards` unchanged.

44. **`axisFrame` is the ONE home of the turn table, and every crossing between a part's frame
    and the world goes through its helpers.** `rotation` is `0 | 90 | 180 | 270`, each a TRUE
    rotation about the vertical, counter-clockwise seen from above; `axisFrame(board)` gives,
    per world axis, the dimension it carries and whether it is `reversed` (the part's 0 on the
    world MAX side). The crossings are `toWorldOffset` / `fromWorldOffset`,
    `spanToWorldOffset` / `spanFromWorldOffset` and `endFacing`, all in `geometry.ts`. Before
    v8 there was no direction: `axisDimensions` only said WHICH dimension, so 90° was a mirror
    across the X=Z diagonal and identical parts could never face their cuts toward (−X, +Z).
    Invariant 13 is this rule's ancestor: one mapping, one file.

    - **Never `board[dim] - u` at a call site.** That is a second copy of the table, and it is
      invariant 13's failure mode with a sign in it. No file branches on `rotation`'s value
      except `axisFrame` itself, the migration (`foldRotationToV2`, `trueTurnsToV8`),
      `generated.ts`'s `orient` and Properties' Turn select. **The one legitimate hand-written
      reflection is `mirrorCutAlong`**: it maps a part's frame to the same part's frame
      inside the migration, not a part to the world. Do not "tidy" it onto the helpers. **It
      CLIPS BEFORE IT REFLECTS** on the position axis: `validateCuts`' clamp, in its order
      (offset into `[0, size]`, then width into `[0, size − offset]`), then
      `offset = size − (lo + width)` as ONE sum; a cut the clamp would drop goes back raw for
      `validateCuts` to drop. Reflecting the raw interval first migrated an overhang wider,
      resurrected a cut the loader had dropped, and left a ~7e-16 sliver solid on a decimal cut
      flush with the far end (`size − offset − width`). **Nothing is snapped**: a v7 cut 1e-10
      short of an end left a real sliver, and §4 keeps it. A cut flush with the NEAR end
      stores `width = size − offset`, exact by Sterbenz, so it lands exactly flush with the far
      end (on a millimetre board `(size − w) + w` can fall an ulp short: a ~1e-15 sliver).
      Each of the four (clip, one sum, no snap, near-end exact width) is pinned by its own
      test; the last by a millimetre board and a near/far millimetre sweep that assert solid
      COUNTS, because `sameSet` rounds at 1e-9 and cannot see a sliver.
    - **Turn 0 is the pre-v8 mapping for every posture**, so a 0° part means exactly what it
      always did. Within a posture the four turns are proper rotations of turn 0: no turn
      changes handedness. Postures still differ in handedness among themselves (follow-up
      215); this round did not touch that.
    - **The proof is equivariance: turn r+90 is turn r rotated a quarter about the part's
      centre**, for `worldSolids`, `solidWorldBox`, `pointToLocalXYZ` (edges),
      `boardSnapPoints` and `cutSnapPoints` (`turns.test.ts`), `pocketFor` (all 12 poses),
      joinery (180°), and `boardUVs`' interior constant (invariant 35's number). **The fixture
      is `chiralPart` because a symmetric fixture passes a mirror** — the bug this round
      removed is exactly one a symmetric part cannot see. All three cuts are off-centre on every
      axis, so each alone is one-handed. And
      the plan-supplied `boardSnapPoints` equivariance test could not fail until `c3` took a
      box corner, because no lattice point sat in removed stock: invariant 23's shape (a
      test whose fixture cannot reach the guarded branch). Mutate any new equivariance test.
    - **In `boardUVs` the reflection is per GEOMETRY axis, before invariant 35's sign and
      swap.** Reflecting the swapped axis is the plausible wrong version; Task 4's mutation
      reds 9 tests (flat at 180° alone is blind to it, since both horizontals reverse).
    - **`trueTurnsToV8` is NOT idempotent.** It mirrors the cuts of a 90° part along h0, so
      running it twice undoes it. The `d.version < 8` guard in `migrateDocument` is the only
      thing that stops a v8 file being re-mirrored on every load.
    - **Generate stays at 0° and 90°.** `orient` loops `[0, 90]` on purpose: its parts start
      uncut, so a true 90° and the old one look identical, and joinery then cuts through the
      new mapping. A turn is not a group field (multi-select spec §1).

45. **A link is a SHAPE its users point to: the shared fields are stored once, so its users cannot
    differ** (components round, schema 11; before it a link was a label on self-contained parts,
    kept equal by propagation and a load repair). A linked part is a `ShapedBoard`, storing only
    `id`, `name`, `position`, `rotation` and `shape`. The `Shape` holds `length`, `width`,
    `thickness`, `material`, `grain`, `posture` and `cuts`. Every reader of placed parts reads
    resolved `Board`s and knows nothing about shapes.

    - **`LINK_FIELDS` (`links.ts`) is still the ONE shared-versus-own table**, `satisfies
      Record<keyof Board, …>`.
      - `Shape` and `ShapedBoard` are derived from it, so a new REQUIRED `Board` field fails
        `tsc` until it is classified (invariant 40's argument).
      - An OPTIONAL own field would be dropped silently by `copyBoard`'s shaped literal
        (follow-up 231): classify it with care.
    - **`resolveBoard` (`shapes.ts`) is the ONE place a shape is read into a part.**
      - It returns a plain part as the same object.
      - It builds the shared part from `SHARED_KEYS` and copies cuts per cut, so no two parts
        hold one Cut object.
      - `worldParts` resolves before it places.
      - A resolved part carries `shape` (the id) for the UI; a STORED plain part never does.
    - **Write-back sends shared fields of a shaped part to its Shape** (`applyWorldEdits`,
      invariant 46). So an edit, a cut added, changed or removed, or a posture change reaches
      every user in ONE `edit()`, with no propagation code.
      - The one surviving propagation is `shapeMates` in `updateBoards`: posture is shared,
        a min corner is not, so every other user is re-pivoted about its OWN centre
        (invariant 2).
      - The board-precise `grabbed` clause still covers the targets only; every held point is
        judged after the edit (`judgeHeld`).
    - **`linkPlan` is still the ONE decider for Link**, read by the store and the group panel.
      - The FIRST selected part is the source.
      - A selected linked part brings every user of its shape.
      - A no-op Link or Unlink pushes no entry (invariant 4).
      - Link points every member at one shape: the source's own shape if it has one, else a
        new one.
    - **A shape with one stored user dissolves**: that user becomes a plain part carrying the
      fields, cut ids kept (`dissolveShapes`). This runs on load, after Unlink, and after
      Delete. Users are counted as STORED parts: one part placed by three copies of a drawer
      is one user.
    - **Copies:**
      - a copy of a SHAPED part is a ShapedBoard on the same shape;
      - a copy of a plain part is plain, with fresh cut ids and no `shape` key;
      - cut ids are scoped to the shape (invariant 33).
    - **Joinery keeps sharing where identical** (follow-up 223 closed). `writeBackFlat` groups a
      shape's users by their new shared fields, comparing cuts by GEOMETRY (`CUT_GEOMETRY_KEYS`,
      not ids, since `pocketFor` mints ids per board). The first user's group keeps the shape,
      and each group takes its first member's cut ids. Comparison is exact: a last-bit
      difference splits, which is the safe direction.
    - **Retired, and must not come back as a second mechanism:** `Board.link` (read only from a
      file below v11 by `linksToShapes`), `repairLinks`, `dissolveSingletons` and `mates`
      propagation.

46. **The tree has ONE composition step and ONE walk, and every edit is written back through
    `treeEdit.ts`.** A document is a definition/instance tree (v10): the root's `boards` and
    `instances`, plus `definitions`. A part's stored `position`, `rotation` and min-corner rule
    (invariant 2) are in its CONTAINER's frame. An instance's `position` is its frame's ORIGIN.

    - **`placeBoard` / `placeInstance` (`frames.ts`) are the only places a frame is applied**:
      (origin + R(p)) + `cornerShift`, with R a quarter turn about the vertical (90 maps (x,y,z)
      to (z,y,−x)). A second hand-written composition is invariant 44's failure mode, one level
      up.
    - **`worldParts` (`tree.ts`) is the only walk that produces placed parts.** The viewport,
      the gizmo, the Move and Tape tools, the store and the panels read it. A reader that walks
      `definitions` itself is a second decider. It is cached per document object (a WeakMap),
      and each part keeps its OWN name. Path names come only from `flatDocument`, which the cut
      list, nesting, joinery and joinery's `checkDesign` read, so Properties never stores a path as a name.
    - **Every edit is written back through `treeEdit.ts`, changed fields only.** `position` is
      compared element by element, and a changed one goes down as a DELTA, level by level.
      Every move is a world delta rotated into the container's frame (`translateItems`), never
      an absolute position through world space.
    - **TWO write-back rules, on purpose.**
      - **A Properties edit keeps the STORED local position** on a dimension change: it is an
        edit of the part in its own frame (spec §5.2).
      - **Joinery keeps WORLD geometry.** `applyWorldEdits(..., { keepWorld: true })` is passed
        only by `writeBackFlat`, because joinery's output IS world geometry and the checks ran
        on it.
      - Without `keepWorld`, a rail lengthened inside an assembly turned 90° or 180° grows the
        wrong way and pulls its tenons out (the Task 11 critical, tested at all four turns).
      - **Do not unify them, and a new caller must pick one.**
    - **A new frame starts at origin `[0, 0, 0]`, turn 0, so Group moves nothing, bit for bit.**
      Ungroup is exact for direct child parts only, because folding a nested frame reorders the
      additions.
    - **Joinery runs on `flatDocument` and maps back by index.** It throws on a part-count
      mismatch. The tree is what `useJoinery` saves. Anything that reads sites or joints off
      the document must use the flat one: `App.tsx`'s joinery dialog read the tree, found 0
      sites on a grouped design, and no per-task review could see it.
    - **A selection is one level.** `selectionPatch` keeps only direct children of `openPath`,
      and `isCovered` is the one ancestor test (`i3` covers `i3/b1`, not `i30/b1`). Hidden ids
      and the tape's held points are re-keyed on Group and Ungroup, which are refused while
      `gesturing` (invariant 43's argument).
    - **Load repair** (`repairTree`, `dropUnresolved`, `pruneShapes`, `dissolveShapes`) runs in
      `migrateDocument` on every load. Its order is in the components spec §2.3. The copy of a
      definition placed twice runs ONLY below v11 (`copyShared`).
    - **A definition may be placed many times** (components round). So:
      - **Write-back keys on the STORAGE target, not the path.** `storageKey` is
        `<definition id or ROOT>:<part id>`, the same for every placement of one stored part.
        Edits to one target merge field by field, and DISAGREEING edits THROW.
      - **The store sends at most ONE edit per storage target** (`oneEditPerTarget`). That is
        why no user action reaches the throw. A new store caller of `mapWorld` that can reach
        two placements of one part must dedupe the same way.
      - **An edit inside a definition moves parts in EVERY copy,** so every held point is judged
        after it (`judgeHeld`). Group, Ungroup and Delete inside a shared definition re-key
        hidden ids and tape points under EVERY placement of the edited container
        (`rekeyEverywhere`), then reconcile `hiddenIds` against `itemPaths`.
      - **Make Unique** (`makeUniqueItem`) copies ONE level and KEEPS ids, so occurrence paths,
        hidden ids and held points survive it unchanged. It is offered by instance REFERENCES,
        not placements.
      - **A twin placement of a selected stored part is never a Move target**
        (`moveCandidates`).
      - **Joinery's `writeBackFlat` splits definitions whose placements' results differ,**
        shallowest-first by deepest placement (root-first BFS breaks on a drawer placed both at
        the root and in shared cabinets). Then it sends one edit per storage key.


### Open follow-ups digest (as of 2026-10-07)


**`docs/follow-ups.md` is the authoritative list** — 1-231, consciously deferred rather
than missed, each written up in place with its closure where it has one. Read the entries
for the area you are about to touch before starting; several are "correct but untested",
which is exactly what a refactor breaks silently.

The handful worth knowing without opening that file:

- **130** — semi-infinite construction lines, the one genuinely open item on the tape
  surface. Narrowed but not closed by cardinal guides: typed offsets are enough as a
  *mechanism*; what is still wanted is the line as a *visual*. **It was chosen and then
  immediately set aside on 2026-08-31, with no reason given** — so it is neither fresh
  ground nor argued against, and this bullet no longer calls it "the most likely next
  round". Ask before assuming it is wanted. Note the cost 26a puts on it: axis lines bounded
  to `SCENE_EXTENT` with dash scaling are exactly the extent- and precision-sensitive class
  that software GL hid a shipped grid bug inside, so it needs a human on real hardware.
- **147** — should a locked axis outlive a commit? A §3.1 amendment and a human decision,
  not a bug fix. **The user was asked and ruled SHIP AS-IS**, so it is open by decision:
  one keystroke per guide is worth the single-sentence rule, revisit only with real use.
- **148** — CLOSED 2026-08-31. `store.ts` held `gesturing` and `gestureSnapshotTaken` as
  module-level closure variables `replaceDocument` could not reach, so a component
  unmounting mid-gesture leaked them into every later test in the file and silently broke
  undo bookkeeping. Both are store state now. Read its closure before writing a test whose
  subject is a reset: the obvious assertion (`gesturing === false`) cannot fail, and the
  one that works asserts an undo entry.
- **140** — CLOSED 2026-08-31, and worth reading for how rather than what: it was closed by
  neither remedy it named. The heavy case was not expensive geometry, it was a test calling
  a pure function 4,650 times for one unchanging board. 1,549 ms → 11 ms inside a full-suite
  run, no `testTimeout`, no source change.
- **159** — CLOSED 2026-08-31. A failed duplicate now names its cause inline on the failing
  row. Read its closure before touching that handler: the cause is read off
  `storage.available` (the ADAPTER flag, never the React `available`, which is a render
  behind), and the read's position relative to `setAvailable` is deliberately documented as
  NOT mattering — a surviving mutation, recorded so nobody preserves an ordering that means
  nothing.
- **92** — CLOSED 2026-08-31. Both halves: `formatDims` is now the single home of
  `length × width` in `nesting.ts`, and a turned part's label says `turned` in words. Read
  its closure before adding anything to a sheet label — the word rides on
  `PlacedPart.dims` rather than the panel because `fitLabel` must measure the string it
  draws, and a non-ASCII symbol was rejected for invariant 19's reason, measured in a
  browser rather than argued.
- **160** — CLOSED 2026-08-31, and the second entry in two rounds closed by rejecting the
  remedy it named. `deleteProject` taking the caller's intended active id cannot work — the
  handler captures `activeId` before its awaits — and the residue is unreachable on this
  adapter because every index write in `deleteProject` is synchronous with its index read.
  Read its closure before making any storage method genuinely async: the reachability of both
  160 and 157 rests on `BrowserStorageAdapter` being synchronous-bodied throughout, which is
  why those races can only be built by hanging a mock.
- **161** — CLOSED 2026-08-31 by the remedy it named, after the design question was put to
  the user with the affected band measured (~12" to ~20" of part width on a 96" sheet). The
  rule lives in `fitLabel` as `requireDetail`, NOT as a panel-side override of the tier —
  read the closure before adding a fourth tier or a second caller. `SheetLayout` got its
  first tests in the same round, and the wiring mutation is caught only by them.
- **162** — CLOSED 2026-08-31. The bullet is gone, but read the closure before touching
  that list: the `<ol>`-with-no-prefix version is REJECTED at the rule itself, because the
  number in the part's rectangle comes from `nextIndex` and a list marker would come from DOM
  position — one value, two deciders. Also records what it really was: the one list in the
  app that never got the `list-style: none; padding: 0` reset the other four all have.
- **163** — CLOSED 2026-08-31, and the one entry of the day that came from a bug report. Read
  its closure before adding a UV assertion of any kind: the sweep written while diagnosing it
  passed with the bug live, because it asserted a scale and the defect was a direction. Also
  read it before touching a plywood edge for a *different* reason — it carries a measured,
  deliberately-unfixed finding about ply legibility at 3/4" that the user was shown and ruled
  on.
- **164** — CLOSED 2026-10-03 by the batch variety round. Read its closure before touching
  the planner: it records why per-run hints were rejected, and the one residue seen live
  (two benches distinct in structure but alike from above).
- **165** — CLOSED 2026-10-03 by the held and stable round; invariant 39 is the rule. Read
  its closure for the workbench evidence and the three rulings on (c).
- **176 / 177** — the held rules' known limits (mutual lapping, edge-attached trim hangs by
  design, corner-region `tips` distance) and the one thing not seen live: the model
  REPAIRING a `hangs` or `tips` violation, since nothing triggered one.
- **167** — prompt caching DOES work (1,271 cached tokens per run, measured); the entry's
  original premise was wrong. The real gap is a batch's cold parallel start. Still low value.
- **174** — CLOSED 2026-10-03 by the key check round. Read its closure before touching
  Settings' Save: the free verification call saves anyway on anything but a 401/403, and
  **there is deliberately no prefix rule** (a working key does not start with `sk-ant-api`).
- **215** — OPEN, a question rather than a bug: postures differ in handedness (flat and
  upright one way, on-edge the other), so a posture change mirrors a one-handed part's cuts,
  and which hand the cut sheet's drawings assume is not established. The quarter turns round
  kept turn 0 equal to each posture's old frame so nothing got worse. Read it before touching
  posture or linking parts across postures.
- **221** — a hand-edited linked file whose cuts have no ids unlinks on load, failing safe
  (since v11: those members stay plain parts instead of joining the shape). **223** is CLOSED by
  the components round: joinery keeps linked parts with identical cuts on one shape.
- **224-231** — the assemblies and components rounds' residues. 224 is CLOSED by the
  components round. 225 is out of scope by decision (mirrored instances, a cut list by assembly).
  The rest are low:
  - 226: an emptied assembly lingers;
  - 227: a covered row's eye label, and ` › ` inside a part name;
  - 229: ungrouping in one copy can un-hide another copy's lifted parts;
  - 230: no store-side twin-target guard;
  - 231: record-only.
- **171** — joinery is BUILT (2026-10-04, "Add joinery…"); refine by instruction is now **179**.
  Read invariants 38 and 41 and follow-ups 180–206 before touching `generate/joints/`. 180–204
  are CLOSED (182, 186, 188, 191 and 201–203 by the joinery residues round; 202
  and 204 by decision). Open: 205 (an end-cut refusal reads the cut's STORED form) and 206 (the
  half-lap coplanar check ignores axis), both safe refusals.
- **178** — CLOSED 2026-10-04. A cut a board edit has left removing nothing is hidden from
  the cut list, its drawings and the snap points, and flagged on its Properties row; it is
  KEPT, so growing the board back restores it. Read the closure before adding a reader of
  `board.cuts` that prints or counts cuts: it should probably read `cutsThatRemoveStock`.
- **26a** — **read this before touching anything in the viewport.** Browser verification on
  this host runs on software GL (llvmpipe, no GPU), which returns 1.0 for `pow(0.0, 0.0)`
  where real hardware returns NaN. That difference hid a grid bug completely — it looked
  correct in every screenshot and shipped as a camera-following disc. Anything resting on
  undefined or precision-sensitive shader behaviour needs a human looking at real hardware.
- **70 / 79 / 84** — an actual print-to-PDF render is still unverified; this host's
  Playwright exposes no `pdf()`. Every print check to date used `emulateMedia`.
- **76** — a recorded *negative* finding: hatch versus cross-hatch is not reliably
  distinguishable at screen size on its own. The legend line carries the distinction.

**One chain runs through the whole ledger and is the single most useful thing to know
before executing a plan: code and justifications supplied verbatim by a plan, spec, brief
or reviewer have been wrong at least ten times** (64, 68 ×2, 80, 87, 88, 107, 118, 126,
141 ×4-5, and 155 for the project-library round's own six). The recurring shapes: a fixture
that passes for the wrong reason, a test bound derived from the thing under test, a constant
whose stated justification doesn't reproduce, and a claim copied into several documents
before any code existed. They were caught because implementers were told to fix the *code*
rather than the *expectation*, and to stop and escalate when they believed an expectation was
itself wrong.

**A FIFTH SHAPE — and note it is NOT a fifth instance: 140 does not join the count or the
list above, because the wrong text was this ledger's own rather than a plan's, and the count
is taken from 155's derivation.** The shape: **a remedy an entry NAMES is a hypothesis
recorded at diagnosis time, not a prescription.** Follow-up **140** is the worked example. It
called its heavy test case irreducible geometry and named two fixes — raise `testTimeout`, or
split the case — and both would have turned the suite green while leaving the actual cause in
place: the test was calling a pure function **4,650 times** for one unchanging board.
**Measure before adopting the remedy an entry names**, on any entry whose diagnosis rests on
something being inherently expensive, inherently racy, or otherwise not worth looking at
again. Done once and worth repeating cheaply: after 140 was closed, every other test file was
checked for the same shape and none had it — the slowest remaining test in the suite is 831 ms
and is jsdom-bound, not a probe loop.

**Follow-up 160 is the second worked example, and it extends the shape in two directions —
read it before acting on any entry's named remedy.** 140's named remedies were merely
wasteful; 160's was **impossible**, and the entry could not have known: `onDeleteProject`
captures `activeId` before its awaits, so the "intended active id" it proposed passing would
have named the project being deleted. Adopting it on the entry's authority would have written
a dangling id and made things worse. Second, and the part 140 does not teach: **check
REACHABILITY, not only cost.** 160 described a race that cannot occur on this adapter at all,
because every `BrowserStorageAdapter` method is synchronous-bodied and no two of `App`'s four
adopting handlers can overlap in production. The round that closed it changed no source and
shipped a prohibition plus two tests instead. **So the question to ask of a named remedy is
three-part: is it possible, is the problem reachable, and does the remedy address the actual
cause** — and the entry's own text is evidence for none of the three.

**The project library round is the sharpest single data point in that chain and is worth
knowing as a number: SIX DISTINCT plan-supplied tests were shown, by mutation, to be
incapable of failing** — and one of them was hiding a real shipped bug rather than merely
being weak. Follow-up **155** enumerates all six and derives the count (the round's own ledger
reaches six one entry earlier, having logged the same observation twice); take the number from
there rather than restating it. **Mutate the test, don't just run it**, on anything
whose whole justification is an ordering, a refusal, or a "cannot exceed" property.

Host-level open items (proxy auth, Cloudflare, monitoring) are in `DEPLOYMENT.local.md`.


### Architecture, layer order and versioning (as of 2026-10-07)


Static single-page app. No server, no database, no backend API, no env vars. **One
outbound call exists**: Generate calls `api.anthropic.com` straight from the browser with
the user's own key (`dangerouslyAllowBrowser`). The key lives only in `sloyd.llm.v1` and the
CSP's `connect-src` allows only that origin. There is still no server-side state.

**Governing rule: the plain-JSON document is the source of truth; the Three.js scene is
derived from it and is never authoritative.** A document is
`{ version, name, units, stock, guides, boards, instances, definitions, shapes }`: the root's
parts and assemblies, the assembly definitions they place, and the shared part shapes
(invariants 45, 46). Dragging a board in the
viewport computes a number, writes it to the document, and the scene re-renders from the
updated document — never the reverse. This is what keeps undo, save/load and export
simple: they only ever serialize or restore the document.

**A board's `position` is the min-corner** of its world bounding box, not its centre.
This matters anywhere geometry or the gizmo touches position math (invariant 2).

#### Layer order

Each layer depends only on the ones before it:

1. **`units`** — the bottom layer, imports nothing. `length.ts` (fractional inches),
   `quantity.ts` (decimal board/square feet).
2. **`document`** — schema, geometry, validation, versioned migration.
3. **`store`** (Zustand + snapshot undo/redo) and **`storage`** (the `StorageAdapter`
   seam).
4. **`llm`** — the provider seam (`LlmClient`, `LlmMessage` opaque). Imports NOTHING from
   the app, so a second provider is a second implementation and nothing else.
5. **`generate`** — the prompt and the run loop. Imports only `document` and `llm`.
   `useGenerations.ts` sits beside `App.tsx`, not in here, because it owns React state and
   the storage writes.
6. **`viewport`** (react-three-fiber) and **`panels`** (React forms) — both read/write
   through the store and both import `document` directly for types and constants.
   `panels` also imports the `storage` singleton. These are legitimate downward imports.

**The `→ units` edges are settled, and the rule is one sentence: a module takes the edge
when it produces a string a person reads off the page, and not otherwise.** Four do —
`document/cutlist.ts` (a row's grouping key *is* formatted strings, because part identity
is defined as "prints identically"), `document/diagram.ts`, `document/nesting.ts` (all
three importing `formatLength`, so one dimension cannot read differently in two places on
one sheet) and `viewport/TapeTool.tsx` (`parseLength`, because the live preview must know
what the typed text *means* before it can place a marker). One deliberately does **not**:
`document/snapPoints.ts` — a snap point is three numbers, a kind and an owner, and nothing
about it is ever printed. Do not generalise to "everything under `document` imports
`formatLength` now." The per-file arguments are in `docs/history.md`.

**Storage seam:** all persistence — autosave, export, import — goes through
`StorageAdapter`. Nothing else touches `localStorage` or the filesystem directly. A
future desktop build would be a second implementation of that interface, not a parallel
code path.

#### Versioning

Every document carries a `version`, and every load path (open, import, autosave-restore)
runs through `migrateDocument` before the document is trusted. `CURRENT_VERSION` is **11**
and migration is a real chain: each step runs on raw data, in version order, one version
at a time, before any board reaches `validateBoard` (invariant 11).

**Two shapes of step, and picking the wrong one is the trap.**

- **Per-board** (v1→v2 `foldRotationToV2`, v2→v3 `addPostureToV3`, v3→v4 `addCutsToV4`,
  v7→v8 `trueTurnsToV8`) — a `rawBoards.map` running *before* `validateBoard`, because that
  validator's fallback for a missing field is a legal-but-wrong value rather than an absence.
  v8 is per-board for its own reason, not that one: it rewrites existing cuts as a function
  of the RAW `rotation`, `posture` and the size of the part's h0 dimension, so it must see
  them before anything defaults them. It touches only a board with `rotation === 90` and at
  least one cut, and leaves a malformed cut field for `validateCuts` to judge rather than
  throwing.
- **Document-level** (v4→v5 `stock`, v5→v6 `guides`, v6→v7 `Cut.stopMin`/`stopMax`,
  v8→v9 `Board.link`) — **no `rawBoards.map` step at
  all**. Read defensively off the raw document and defaulted, the way `units.precision`
  already was. `stock.kerf` defaults to `0.125` when absent, non-numeric or outside
  `[0, 1)` — *defaulted, not clamped to the nearest boundary*. v9→v10 (`instances`,
  `definitions`) is document-level too: both default to `[]`. `guides` defaults to `[]`,
  and `validateGuides` drops a malformed guide rather than refusing the file, because a
  saved document must always open and a guide has no nearest-legal-value to clamp toward.
  `stopMin`/`stopMax` default to `0` in `validateCuts`. An absent `link` was an unlinked
  part; since v11 `link` is read ONLY from a file below v11, into the migration's legacy map, and
  a v11 file's stray `link` is ignored. v10→v11 adds `shapes` (default `[]`): `validateShapes`
  drops a malformed shape (claiming no id) and a duplicate id (the first wins), and a definition
  whose id is literally `ROOT` is dropped (the write-back's root storage id).

**A version bump is for the refusal gate at the far end, not for upgrading old files** —
an absent field defaults cleanly regardless of `CURRENT_VERSION`. But the two bumps were
argued differently and copying the wrong argument would be a mistake. v5's harm is a
**wrong number**: a v4 build drops a user-set kerf and prints a different sheet count.
v6's is plainer and weaker and is still what the gate is for: **silent data loss on
round-trip** — a v5 build opens a v6 file, drops every guide, autosaves, and they are gone
with nothing indicating it. Guides produce no number; nothing on the cut list reads them.
Read which argument applies to *your* field rather than inheriting one.

v7's argument is the strongest of the three: **wrong geometry**. A v6 build opening a v7
file ignores the stops, shows a blind mortise as a through-dado with nothing saying so, and
autosaves that shape back.

v8's argument is the same as v7's, **wrong geometry**, twice over. A v7 build opening a v8
file reads 180 and 270 as invalid and falls back to 0, and it reads a v8 90° part with cuts
through the old mirror, so those cuts land mirrored along the part's h0. Either way it shows
a different part and autosaves it. **v8's step is NOT idempotent**: it
mirrors, so running it twice undoes it. The `d.version < 8` guard is the only thing keeping a
v8 file from being re-mirrored on every load.

v9's argument is v6's, **silent data loss on round-trip**: a v8 build opens a v9 file, drops
every `link`, autosaves, and the links are gone. It is silent precisely because every linked
part is self-contained (its own size and cuts), so the v8 build shows exactly the same
parts. v10's argument is v9's, made stronger: a v9 build opening a v10 file drops `instances` and
`definitions`, so EVERY PART INSIDE AN ASSEMBLY VANISHES, and it autosaves. `repairTree` runs
after validation on every load (invariant 46).

v11's argument is the strongest yet, **silent data loss**: a v10 build would see shaped parts
with no size, and its load repair would copy every shared definition, un-sharing every component,
then autosave. **The v10→v11 step (`linksToShapes`) runs AFTER validation**, guarded by
`d.version < 11`, before `repairTree`. It is the one step not run on raw data, because it needs
validated values and world order to judge which members are equal (spec §8.3). Each link becomes
one `Shape` built from its first member; equal members become shaped parts with nothing moved; a
differing member stays plain. `repairTree(doc, { copyShared: version < 11 })` copies a definition
placed twice only for an older file, and a v11 file's stray `link` is ignored. `repairLinks` is
retired: users of one shape cannot differ, by construction.

Full detail: `docs/superpowers/specs/` (design), `docs/superpowers/plans/`
(implementation), `docs/history.md` (what shipped and why).



## Counterbores and countersinks (2026-10-29, merge `4f73858`, schema 30; deployed as `index-D9SIz2nX.js`)

Follow-up 330 asked for counterbores, countersinks and cam-and-bolt; the user skipped the design questions ("just write the spec from the
code") and the spec split cam-and-bolt out as a different problem (fu 568). A hole row gained four optional scalars (`head`, `headDiameter`,
`headDepth`, `headAngle`), stored flat so `copyHoleRow`'s spread and `unjoin`'s `===` keep working. The bump to 30 exists for the refusal gate:
a 29 build rebuilds each row field by field, would drop the head silently and drill the plain bore, then autosave it.

The geometry is the union of two coaxial convex pieces (`holePieces`), so the clip maths (`clipPlan`, `minusPrism`, `clipPolygon`) were reused
and only the mesh normals and the ring radii are new; a countersink's frustum is still one convex polytope. Faults are judged per piece over
`holeEnvelope`, exact for a counterbore and conservative for a countersink. Building it showed a cone's far ring and the bore's mouth ring
must be the same points to the ulp, so `radiusAt` is exact at both ends (the plain lerp was one ulp off for 5/32" under 5/8" at 82 degrees).

Refine's route was the user's call ("Keep assembly whole"): a headed part and its assembly are kept verbatim, the box-joint/dovetail route
rather than the tilt route, with `keptWhole` read only at Refine's keep sites so joinery and Repair keep their meaning. The joined-Refine
risk (a recorded tenon on a headed rail) was run first and held. Tilt and head are refused together (a pocket screw is fu 569). The build's
unapproved rulings (the exploded iso keeps only the mouth rim, the Head select's place, the `headJoinChanged` sentence, metric text `9 mm`)
are in the spec's *Amended (build)* block.

## Construction lines (2026-10-29/30, merge `fb1e133`, schema 31; deployed as `index-zJyvpYf3.js`)

The last open gap in `docs/feature-gaps.md` was fu 130's line "as a visual — something to sight along and to snap other things to". The user
skipped the design questions. A construction line is a guide with an `axis`, stored in the same `guides` array as points, with the coordinate
along its axis canonically 0 so sameness is exact equality. `GuidePoint.axis?: undefined` made every point reader stop compiling until it
filtered, which is how the two readers that assumed points were found. Enter with nothing typed under an axis lock places one, from either
Enter site through one decider (`tapeLineFor`, inv 27). Snapping slides along a line (the along coordinate on the drag grid) and lands exactly
where two lines cross, which needed `SnapOwner` to carry a second guide (`cross`) and inv 24's removal clauses to test both through
`ownedByGuide`. The build moved the duplicate-line hint from an error state to a derived one (a cleared anchor could never show it) and hid
lines while exploded. Browser check 19/19; the user kept the look as built.

## Construction lines, round 2 (2026-10-30, merge `9c3b57b`, schema 32; deployed as `index-ByMH6Ibb.js`)

The user asked for all five of round 1's residue at once (fu 578–582) and skipped the questions. Oblique lines (`GuideRay`, `{ at, to }`) took
the bump: a 31 build would read one as a guide point and autosave the loss. Enter on a hover with no lock places one; a pair that is exactly
axis-parallel becomes an axis line, so `lineThrough` is the one two-point decider for the loader, the tape and the store (the final review
caught the store storing an oblique line raw). Line-meets-face (`lineFaces.ts`) clips each line against `worldBodies` and keeps a clip end only
where air and wood meet, so cell seams and bore mouths offer nothing; an axis line's hit on a square face is the plane's own constant. Face hits
and Shift+Enter's stepped anchor each depend on something besides their own position, so inv 24 now judges every held point through
`heldRoot`/`heldBoard` rather than site by site. Typed line edits share `removeGuide`'s held-point clauses through `dropHeldOwnedBy`, and the
Plans sheet draws lines only when asked, byte for byte unchanged otherwise. Two hue picks failed fu 249's colour-blind floor and were redone with
measured values; measuring showed round 1's two line hues fail it too (fu 590). Built in ten reviewed tasks plus a whole-branch review; browser
check 21/21. The user then asked for selectable guides (fu 591), which reverses the "no selection model" decision both rounds kept.

## Selectable guides (2026-10-30, merge `978c48e`, no schema change; deployed with cam-and-bolt as `382d825b`)

The user asked for it at the end of construction lines round 2 and skipped the design questions, so every open call was Claude's, marked
in the spec. It reverses two decisions both line rounds kept: the Guides list had no selection model, and a line was never a click target
because `THREE.Line`'s raycast threshold makes a bad one. Lines still are not raycast: a click picks in SCREEN space (`pickGuide`, the
closest-approach math factored out of `pickOnLine` as `closestOnLine`), and a capture-phase listener on the canvas decides guide, part or miss
before R3F sees the click. Board and guide ids can collide in an imported file, and `selectionPatch` filters by assembly level, so the guide
state is two new fields beside the part ones (`selectedGuideIds`, `hiddenGuideIds`) written through the existing ONE writers: a guide form
beside `selectionPatch` (the kinds exclude each other) and `applyHidden` (one hide run across parts and guides, the tape prohibition kept).
One `visibleGuides` filter feeds every drawing and snapping reader, so a hidden line's crossings and face hits go too. The final review added
a clear when guides are turned off. The browser check found a guide point on a line nearly unclickable (the line sits at distance ~0 all
along it); a point in reach now beats any line, the snapping rule. Seven reviewed tasks, a whole-branch review, browser 18/19 plus check 9
fixed. Residue fu 592–596.

## Cam-and-bolt chunk 1 (2026-10-30, merge `17a434f8`, no schema change; deployed `382d825b`, `index-CLtY_ePc.js`)

Follow-up 568, split out of the counterbores round. The user skipped the design questions ("skip the questions"), so the spec was written
from fu 568 and a read-only survey of every hole reader, then given a builder check (three questions, all settled as my calls) and approved.
The choice that shaped the round: a cam and its bolt are recognised by SHAPE (`camBolt.ts` `camPartners`, seven clauses, conservative at
every boundary) rather than stored, so nothing changed in the schema and an older build merely shows a kept `meets-hole` fault. The
exemption lives at one site, the `hit` search in `holeFaults`; the stretcher and leg-socket planners opt out of it, and `seatedIn`/`usedRow`
never take a paired bore. The real cost was geometry: `holeInStock` already ignored meets-hole, so an exempted pair would have drawn the bolt
through the cam's air. The bolt's wall now ends on an intersection loop computed in closed form, and the cam's wall gets a window
triangulated in its unrolled plane around the same loop, the numbers bit-identical from both sides, so the mesh is watertight with no
tolerance (a 949-configuration size sweep found two cracks during the build, both fixed; a faulted pair is not watertight, as no faulted
hole is: fu 597). Drawings, part diagrams and rims follow the same rule; the cut list prints one `Cam-and-bolt ×N` line per whole pair; a
Cam lock preset adds both rows (Minifix-style 15 mm cam, 8 mm bolt, the cam depth half the stock plus 4.5 mm, rounded up to 0.5 mm, so the
bolt clears the cam's floor); editing a pair's station, count or pitch moves both rows. Eleven tasks, each reviewed (fix rounds on the
recogniser's memo key, the pair line's faults, the preset's both-rows probe and the move tests' exactness), a whole-branch review (nothing
Critical or Important; posture × turn watertight cases added), and a browser check in the user's Chrome: 12 pass, the Plans lines owed on a
print, one copy fix (the presets named metric hardware in rounded inches). Twelve build rulings (R1–R12) await approval; R11 (an edit that
separates the bores is accepted silently) and R12 (the Cam lock on 1/2" stock) are questions for the user. Chunk 2, the joint across two
parts, stays fu 568.

## Snap-marker hues to the colour-blind floors (fu 590, 2026-10-30; deployed with the cam-and-bolt joint, `640d64c0`)

The user had approved a retune "in principle". A checker written for it (`docs/snap-hues/`, which reproduces fu 249's and round 2's
published figures to within 0.2) showed the shortfall was wider than recorded: round 1's line blues sat 10.7–12.7 from the guide under NORMAL
vision as well as under simulated colour blindness. There was no small retune. With the other six hues fixed, only near-black navies and
teals cleared the floors. With fu 249's four fixed, the newer four became three near-black dots and a crimson. Retuning all eight within
their hue families cleared every floor only at a chroma near 85. Three sets went to the user as a simulated swatch page. They chose C, the
vivid set: the guide, and so the tape, turned violet, and the stepped anchor dark maroon. They then confirmed it live on pine, walnut and
plywood in the joint round's browser check. `snapColors.test.ts` now holds `SNAP_COLORS` to every floor (mutation-tested). fu 249's floors had
never been guarded before.

## Cam-and-bolt joint (fu 568 chunk 2, 2026-10-31, merge `64d30ea2`, no schema change; deployed `640d64c0`, `index-CWjTlx_U.js`)

The user skipped the questions again, so the spec followed chunk 1's §11 outline and the Add stretcher pattern. Every call was marked as
mine. The advisor caught two things before the plan:
- B-bore reuse had to be judged by WORLD geometry, never `sameHoleRow`. A bore at a mirrored Shape user's exact middle stores its
  `alongFrom` flag flipped.
- The cam face needed a deliberate default, the underside of a flat shelf, or every housing would show on top.

Six tasks ran subagent-driven with a review after each. Five fix rounds were needed:
- Refusal 6 was narrowed so that a long-edge roundover no longer blocks a shelf (R4).
- Several candidate joints now refuse as "none" instead of throwing (R8).
- The planner's caller-bug throws are caught in the store and the panel (R14).
- Two records tasks were fixed.

The final whole-branch review found the two real defects:
- A typed count on a narrow shelf gave a negative pitch, which the loader drops on reload. It now refuses (R17), and a round-trip guard
  test covers every plan.
- Sides linked by `linkByRole` as plain copies got their link-mate's bores on the OUTSIDE face. That now refuses (R18). This was the
  carcass's most common setup, and the hand-built mirrored fixture (R12) had hidden it.

The browser check in the user's Chrome passed 12/12, including fu 590's hues by eye. All eighteen rulings were approved 2026-10-31.
Residue: fu 602–607 (Fit again, dowels, a B-bore recogniser, support in the checks, world end words, the minors).

## Fit the cam-and-bolt joint again (fu 602, 2026-10-31, merge `26103915`, no schema change; deployed `4635ae34`, `index-SdbOfA5n.js`)

After Add joint, moving the shelf (or the side) left the side's bores where they were. Nothing said so, and Add joint again bored a second
set beside the first. The user picked this from the residue and skipped the questions, so every call in the spec was marked as mine and
approved afterwards (Amended R1–R10).

The design stays inside the ONE planner. Nothing about the joint is stored, so the old bores are recognised by shape:
- **Loose bores** are single, square, headless 5 × 12 mm bores on the side's face toward the shelf that line up with no cam bolt on ANY
  part, judged on every carrier of the side's holes (its link and definition co-users).
- **The fit** adopts the loose bores that are the missing ones shifted by one common offset, the NEAREST such set. A tie refuses
  (`CAM_JOINT_TWO_FITS`). The rows are replaced in place, so ids and order are kept.
- **What shows:** the section's button reads `Fit the joint again`, and the shelf's own panel notes a joint that no longer lines up
  (`camJointStaleFits`, `CamJointReadout`).

The advisor's review before the spec changed two things:
- "Only when unique" became "nearest, ties refused". A side carrying three identically jointed shelves, then moved, would otherwise
  refuse every fit, because each shelf's pair is a shift of every other's.
- The trial list REPLACES a moved row and never appends it. Otherwise a move under 5 mm faults (`meets-hole`) against the bore being
  moved.

The store needed no change: `newRows` already compares by value, and `judgeHeld` already runs after the write.

Five tasks ran subagent-driven with a review after each. Two fix rounds were needed:
- On a tie the section now hides Cam face and Fittings, as on a fit (R6).
- The shelf's readout memos on the document reference, not a whole-document JSON string serialised on every store update (R7).
- Two follow-up numbers were mis-bucketed in CLAUDE.md.

One plan-supplied test could not fail as written. `boreAlongAxis` tests against an infinite line, and a mirror across X keeps y and z, so
the co-user case passed even with the carrier rule removed. The fixture's right side was raised 1/4" so the mutation goes red (R2).

The final whole-branch review found no defects. It raised two behaviours the spec left open, which the user approved as built (R9, R10;
remedies fu 613, 614, ask first):
- A fit refused for another reason loses its stale signal.
- With one fitting, any stray bore on that face can be adopted.

The browser check in the user's Chrome passed 11/11. It used mirrored-linked sides, a move by the Y field, the fit through the link, a
front section through a bore, one-step undo and redo, and the tie refusal. Residue: fu 608–614.

## Placed dimensions (fu 253, 2026-10-31, merge `1a8526bd`, SCHEMA 33; deployed `3cbdb5dd`, `index-dagGyDyx.js`; ruling 17 deployed `3e1d59de`, `index-qqRSerpk.js`)

Every gap in `docs/feature-gaps.md` had shipped, so the user picked from the feature-sized residue: fu 253, the dimension you place
yourself. They skipped the design questions, so every call in the spec was marked as Claude's and approved afterwards (§13 calls 1–10,
Amended (build) rulings 1–17).

The design stores WHAT a dimension measures, never its value: two anchors and a world axis.
- **Anchors follow their part three ways.** A box-lattice point is a fraction of the part's size, so it follows a resize. Any other part
  point is local to the part, keeping its station as the part's features do. A guide or offset point is a fixed world point.
- **D in the Tape tool keeps the measurement.** No new tool: the Tape already picks two snap points and locks an axis.
- **The Plans sheet lays them out itself**, in rows beyond the automatic dimensions: X and Y in Front, Z in Side, the piece trio only.
- **Deleting a part detaches** its dimensions (listed `(part deleted)`, drawn nowhere, the sheet says how many); undo re-attaches them.

Seven tasks ran subagent-driven with a review after each. What the reviews changed:
- **Task 2:** the round trip only ever met box points; it now covers every point the Tape offers (cut corners included), and a board
  point whose part is missing refuses instead of silently becoming a world point.
- **Task 3:** the D refusal line stayed on screen after its points went. Clearing it at every site that drops a held point missed four
  sites, so the notice was made SELF-INVALIDATING: it records the anchor, hover and axis it was raised for (later the typed text too,
  ruling 16) and one reader, `shownTapeNotice`, hides it once any changes.
- **Task 5:** inline `points` arrays made drei rebuild every line's geometry and recompile its material on each hover.
- **Task 6, three rounds:** about 19 dimensions from one baseline (shelf heights from the floor) drove the scale negative, so rows are
  capped at 6 per band with the rest named in a note; a label past its span could run off the paper, so a label now sits on whichever
  side has room and the figure grows when neither has; and a dimension to a guide point off the piece drew off the page, so it is
  named in a note instead.
- **Final review, Critical:** Ungroup keeps a definition child's board id, and every copy of a definition shares its ids, so a
  detached dimension could re-attach to a DIFFERENT part and print its number (30 became 80 in the probe). Ungroup's `fresh()` now
  re-mints any id whose landing path a dimension names; the "ids are never reused" argument alone was false for flat paths.
- **Final review, inv 28:** D in the focused empty box typed a `d` while the hint offered D, and D with a distance typed kept the raw
  hover while the preview showed the offset point. One action, `keepTapeDimension`, now serves both keys, and D refuses while a
  distance is typed.

The browser check (the user's Chrome, 20 PASS, 1 partial) found one bug no test could: drei `Html`'s default z-index range put the
viewport's dimension labels over the Plans sheet and any dialog. They now sit at `[1, 0]`. It also showed a turned shelf's length
dimension reading `X 0"`, true but useless; after the deploy the user asked for dimensions to turn with their part, and
`turnDimensions` (ruling 17), run in the store's one `edit()`, remaps a same-part dimension's world axis when its part's frame changes.
A dimension between two parts keeps its axis (fu 629, ask first).

Two process notes for the next browser check. The page's store must be imported from the URL the app actually loaded (with Vite's
`?t=` HMR stamp, from `performance.getEntriesByType('resource')`); a bare `/src/store/store.ts` import is a second, unwired instance.
And restoring a mutation with `git checkout -- <file>` reverted the whole uncommitted feature in that file; commit first, or undo
the mutation by hand.

## Live sizes in the viewport (fu 258, 2026-10-31, no schema change; deployed `534eb37c`, `index-DwAX22kc.js`)

The user picked fu 258 and said "just start, use your best judgement". It was built natively (Claude inline), with a builder check
and one final review. Selecting parts or an assembly draws its overall WORLD width, height and depth as three lines on its box,
live through a drag (`viewport/liveDims.ts`, pure and tested; `LiveDims.tsx`). The **Sizes** toggle is on by default, and the
dimension drawing contract moved to `dimDraw.ts`. The browser check found two placement bugs no unit test saw. A square-on view
pushed the lines into the piece (fixed: outward). The final review then found the view-axis push (A4: width and depth drop
below, height goes out along Z, never along the view axis). A1–A4, world sizes and the colour were approved by the user by eye.
(Written at the AI-curves close-out; the live-sizes session closed without a history entry.)

## AI curves (fu 363, 2026-10-31, merge `63354e04`, no schema change; deployed `63354e04`, `index-u1WGoxcq.js`)

Every `feature-gaps.md` row had shipped, so the user picked fu 363 from the residue and skipped the questions ("go with your
calls"). Two halves shipped in one deploy. **The design checks read curved parts on their real bodies:** overlap, weight,
contact (each curve's waste bounding box is cut out of the contact regions), the floor test, and a leaning part that never rests
on an arc chord. **Generate and Refine author arches, half-round notches, bows and rounded corners in world words.** The three
new kinds sit on the existing `angles` item rather than a new shape, because of fu 322's grammar budget, and convert through
`curveWorld.ts`. The spec was builder-checked before it was handed over. The fresh reviewer found the round's most important
design point: the old rule "a part with curves carries its profiles and bands" would have silently dropped the edging when a
user asked Claude to round an edged top's corners. B1 decides what is carried from what the model was SHOWN (the ORIGINAL part),
and B10 lists every reader that sees only the result.

Built subagent-driven, 13 tasks, every task reviewed. Things only the build found:
- **Task 3:** `worldBodyFaces` dropped the `curve` face tag, so no reader of it could ever skip an arc face; it now carries the
  tag. The check's skip stays local to the checks (`levelFaces`, which Bore leg sockets reads, is unchanged; A1, fu 633).
- **Task 6:** the loader moves any profile-shaped curve into `profiles` on every load, so a model-written corner through a part's
  length would have silently become a roundover; `curvesFor` refuses one through the loader's own `profileOf`. A notch's stored
  rise differs by an ulp between its from-min and from-max encodings, so world matching compares rises within 1e-9 (89
  reproductions). The half-circle slack was shared with the loader (`halfCircleSlack`), not copied.
- **Task 9:** the brief's `known` ("start and length − start") drifted the far end of short arches on a reversed axis; the arc's
  `to` joined it.
- **Final review I1:** the attempt-side carried set was keyed by the ORIGINAL's flat names, so a new placement of an assembly
  ("Side 2 › Apron") fed carried faults back for up to three wasted calls (probed). This regressed shipped edging behaviour. It is
  now read off each converted part by stored id (`carriedInResult`), and kept parts are judged on their own records (A17).

The live compile waited half a session on the user's MobaXterm tunnel, then on the API key, which this Chrome profile did not
have. Both probes compiled on the first try (2,822 and 2,963 chars). Six live runs passed. Run 3 showed B1 working as intended:
rounding the front corners of a shelf with ¼" solid walnut edging made the edging `needs-straight`; the fault went back to the
model, which dropped the edging, and the change list said so. A1–A17 were approved by the user.

Process notes for the next live session:
- **A frozen first tab is a cold load.** The first app tab froze on a cold dev-server load over the tunnel. A fresh tab worked.
  Running the probes from a plain module URL on the same origin (`/src/document/curveWorld.ts`) avoids booting the app at all.
- **The store import pitfall bites again.** A bare `/src/store/store.ts` import is again a second, unwired store (see placed
  dimensions); read the stored project from `sloyd.project.<id>` instead.
- **One unexplained loader throw.** A read-only `migrateDocument` sweep threw a `TypeError` on 3 of 15 stored projects on its first
  run only. Three later sweeps (one after the live runs) loaded all 15, and nothing was writing. It was never reproduced; watch
  for it.

## Joint callouts on the Plans sheet (fu 457, 502, 2026-10-31, merge `c96a1985`, no schema change; deployed `c96a1985`, `index-DzHegPcG.js`)

Chosen from the residue once every feature gap had shipped. The user skipped the brainstorm questions, so the spec's seven calls
were Claude's: role-free key lines so a corner shares one letter, a box joint keyed by `dim-end`, true directions (tails and box
joints face-on, pins end-on, tenons side-on), no shoulder distance in the tenon line, the socket keyed separately, faulted joints in
the Not-shown note, and the end face's outline counted in a box joint's zone. Built inline (executing-plans), four tasks.

- **The spec's dovetail mechanism could not work.** It assumed a dovetail's edges carry their view curve's id; `curveDrawEdges`
  gives ids only to ARC chords, and a dovetail is all straight lines. Dovetails are tagged by zone instead, like box joints
  (Amended A1).
- **The reason given for that ruling was wrong, and the final review caught it.** The ledger said nothing else can sit in a
  dovetail's zone; `cutRunsThrough` allows exactly the drawer-bottom groove, and a finger zone refuses no cut. A groove's edges
  took the joint's tag until `zoneTag` declined edges on another cut's region (a finger set's own notches being its `cutIds`).
  The hole-row test the plan supplied could not fail (hole lines never pass through `zoneTag`); groove tests replaced it.
- **Two plan-supplied tests were too broad or too weak.** The "shoulder ring" test caught the leg's own square shoulder edge
  (A2), and the upright buried tenon could not catch a dropped true direction, because the fallback's tie order also lands on
  Front. A rung along Z, true in Side, does.
- **Live**, in the user's Chrome over four projects made through the storage seam (`activate: false`): every check passed. Each
  drawer corner shows two same-letter tags close together (fu 638, the user's eye).
- **Closed out:** the user approved Amended (build) A1–A3 the same day; deployed `c96a1985`, `index-DzHegPcG.js`.

## Lipped drawer fronts (fu 516, 2026-10-31/11-01, branch `lipped`, SCHEMA 34; DEPLOYED 2026-11-01)

Chosen from the residue ("Lipped/overlay fronts (516)"); the user skipped the questions, so the spec's calls were Claude's, and
the user approved all five of its §9 items as proposed. The shop references settled the geometry before any number was written: the
tails are as long as the rabbet is deep, so **a lipped corner is a half-blind corner whose lap is the lip's thickness**, the front
running out past the sides by the lip. Overlay fronts needed no code at all; a throwaway test on `c96a1985` showed a separate false
front already checks clean, and a committed test now pins it. Built with subagents in two chunks (ends; then top and bottom), 10 tasks
and 13 commits, one deploy planned after chunk 2.

- **The risk went first and held.** Task 1 built the end rabbet abutting the sockets at the shoulder plane; chunk 2's end and J rabbets
  overlap at the corner. Both built convex and watertight on the first attempt, so neither the disjoint-rabbet fallback nor the STOP
  rule was needed. The reader digests captured before chunk 2 (every reader's output over eight fixture sets) proved the J span's
  `+ 0` byte for byte.
- **Agreement needed a hook the plan did not have.** A per-corner hook cannot see whether a part's other end is re-planned in the same
  action, so a typed lip on both front corners would have been refused against the stored one. `JointKind.agree` runs once over every
  corner, keeping the refusal before any end moves (LF-SD2).
- **Hand-edited files kept finding seams, and each was closed rather than deferred.** Task 8's review found the drawing's callout
  tagging blind to the J strips (a §3.4 zone reader no task owned), then a J-lipped part beside an alien dovetail: the J-lipped entry
  now faults, and the alien keeps its whole J rather than inheriting a shrunk span (LF-SD4, SD5).
- **The planner moved a face along J for the first time,** and two problems surfaced. Two sides' heights an ulp apart threw "one part
  given two J moves"; the moves now compare at 1e-9. And `resizeEnd`'s rebase would extend a groove running out at the top into the new
  lip, under its rabbet, silently; step 4b now judges every J strip like a corner region (LF-SD6).
- **A Global Constraints default was overruled by the spec.** An absent `lipEdges` as `'ends-top'` in the planner would have edited
  eight existing tests and changed chunk 1. The spec makes `Ends and top` the select's default, so the store carries it and the
  planner reads absent as `'ends'` (LF-SD7).
- **Closed out 2026-11-01.** The final review's one Important (the J move's height change went unannounced) was fixed in one
  wave; merged as `b3a555fb` and DEPLOYED as `index-RbEDnbfC.js` (schema 34; rolling back to `c96a1985` refuses). The user approved
  the *Amended (build)* block (LF-SD1–SD9, LF-R1–R18). At the user's request Claude then reviewed the copy (fu 643): four refusals
  reworded so each says what to do (disagree, Swap, top, mixing — the last read backwards to someone taking a lip off), the `lip`
  fault reason, and the J-move note's `wider`/`narrower` on a level joint line; DEPLOYED as `babc4b36` (`index-D9VnyaJE.js`, no
  schema change). Full suite 11641 tests (2 todo) across 327 files. Still owed: the by-eye items (fu 644).

## Uneven corners (fu 485, 2026-11-01, SCHEMA 35; merged `1a8d4e83`, DEPLOYED 2026-11-01 as `74269856` (`index-Bw7x_dp3.js`); Amended (build) approved 2026-11-01)

The user picked fu 485 ("fu 485 uneven corners") and skipped the questions, so the spec's calls were Claude's; the builder check found
one contradiction, brought back as §9 item 1 and ruled by the user ("Require odd count"), and the spec was approved as proposed. The case
is the commonest drawer there is: a flush front taller than its sides. The shop rule settled the geometry: lay the joint out over the
SHARED span (the shorter part's whole height) and leave the taller part's wood past it plain. Lipped fronts had already built the one J
span every dovetail reader offsets by, so most of the round was teaching each kind its rule for the plain wood. Built with subagents in two
chunks (dovetails, schema 35; then box joints, no schema change), 11 tasks planned (nine of code, the records, the browser check), 15 commits of code and tests after the plan (`0e0dd9f6..1d7815e1`), one deploy planned
after chunk 2.

- **The dovetail risk went first and held.** Task 1 added the margins as `dovetailSpan`'s second source and proved the 1e-9 partition,
  convex watertight bodies, section caps and edges over 72 cases before any planner code. The one structural worry, a through corner with
  the TAILS part taller (its k = 0 half-pin socket wall becomes interior), built convex and watertight with no body code.
- **Margins compared exactly false-refused linked fronts.** The margins are world subtractions, so two identical linked fronts at y = 1.03
  and y = 20 disagreed by an ulp and refused (88 of 1999 heights). The comparison moved into the generic planner's toleranced tail at 1e-9,
  which also covered box joints later at no cost (UC-SD4).
- **One refusal order would have been a dead end.** An All-round drawer with a taller side was told "make it Through first, then Swap",
  and Through then refused for its stored J lips. The stored-J-lips refusal now runs first and says what actually fixes it (UC-SD2); its
  wording when the side, not the front, changed is left to the copy review (fu 653).
- **The spec gave a wrong reason, and the code proved it.** §3.7 said a front dropping below its sides is the drawer's only floor contact.
  The wood behind the baseline keeps the whole height, so the drawer stood without the plain boxes. The boxes stayed (they are real wood),
  and the test that bites is a footed drawer standing only on its end plain bands (UC-SD1).
- **Box joints were where the spec had found its contradiction.** With an even count, the recogniser cannot tell the taller part's flush
  edge finger from its plain wood, so a front 1/2" above its sides read back with the plain wood at the wrong edge. The ruling makes the
  taller part notched at BOTH ends of the joint, so the count is odd and every wood end on it is plain. The recogniser's second pass peels
  every wood end. Task 7 proved it from the inputs over 128 cases before the planner changed, and the oracle had to be stricter than the
  spec's predicate: an odd segment at the flush board edge also reads by pass 1 (UC-SD5).
- **Pass 2 reclassifies hand-notched shapes.** Two existing "recognise nothing" fixtures became sets: two differing wood ends hiding a
  five-set, and an edge notch shifted 1e-6 off the edge. The implementer stopped rather than edit them. The ruling re-pointed both to
  the spec's reading, each asserting its exact `span`, so an even corner's shifted notch is still caught. A part notched by hand in a
  peelable pattern now reads as box-jointed, and Refine keeps it. That is the right reading of the shape, and no part that reads today is
  touched.
- **Accepted, not fixed: the finger-shaped plain end.** A front 1/2" above 5 1/4" sides at 3/4" fingers reads by pass 1 as eight fingers
  over its whole height. The cuts are the same and nothing is misplaced; only the printed count and the plain-wood words differ (§9 item 2,
  inv 61's restated inverse).
- **The suggested width followed the spec over the plan.** The plan's `w − n·g` suggested off-grid widths, and at 3 1/2" it suggested a
  width that was itself an even count. It now steps down the grid from the nearest grid width below the typed one (UC-SD6).
- **Records (Task 10).** Invs 38, 61 and 62 in full and condensed; fu 485 closed; residue fu 646–655 (seven from §11, the copy review
  owed, the by-eye items owed, the deferred minors); the spec's *Amended (build)* (UC-SD1–SD10, UC-R1–R17) awaits the user's approval.
  Still to come: the browser check (Task 11), the merge and the deploy. Rolling back past this round to `babc4b36` (schema 34) will refuse
  every project saved at 35.
- **Close-out (2026-11-01).** The whole-branch review found one real defect: identical uneven drawers at different heights stored
  ulp-different margins (world subtractions), so a metric chest of four printed four one-off Front rows. One fix wave made the margins
  position-independent at the source (UC-SD4 corrected: the earlier "cosmetic" ruling was wrong) and the dovetail Auto count read Lo's
  stored size. The browser check in the user's Chrome found no defects (`docs/browser-verification-uneven-corners.md`). Merged
  `1a8d4e83`; the user approved the *Amended (build)* block; Claude's copy review (fu 653) reworded six sentences; DEPLOYED `74269856`
  (`index-Bw7x_dp3.js`, schema 35). The user passed the viewport by eye and deferred the Plans tags to a Plans refining session (fu 654).

## Joints on featured parts (fu 486, 498 narrowed; 2026-11-01, branch `featured-joints`, no schema change; merged `1fd271ac` and deployed 2026-11-01, `index-CpLvMCxk.js`)

The user picked this round from the feature-sized residue and skipped the questions, so the spec's calls were Claude's, and the spec was
approved as written. The wall it takes down is real: a dovetailed or box-jointed part could carry nothing else, so a lipped drawer front
with a thumbnail on its face, or a chest side with arched feet, could not be drawn at all. The rule: a feature may sit on a corner-jointed
part when its wood is CLEAR of the joint, with one exemption, the show-face slab a half-blind or lipped front keeps in front of its
sockets. Built with subagents, 7 code tasks and the records (`614fb5ec..d5998780`), every task reviewed.

- **The bug the spec set out to fix was not there.** §3.4 read the code as sweeping a profile on a dovetailed part along the TAILS'
  outline, and made "no feature follows a joint's outline" the round's anti-goal. Measured before the plan: the outline does carry the
  tail curves, but the sweep builds its kept wood from that outline, so it carves the tails itself, and the result is exactly the
  intersection. Task 1 wrote the oracle (kept wood = the joint's AND the feature's, by volume, points, a watertight mesh and edges) over
  eight admitted pairings and found them all green on unchanged code. No geometry code was written; the invariant states the definition
  instead (JF-SD1).
- **One predicate, three callers.** `jointClear.ts` `notClear` judges angle cuts, curves, profiles and bands for the planner (after each end
  moves, with the slab from the PLAN), the store (zone by zone, an edit refused only for an ADDED hit) and the kept-overlap note. The
  open/closed boundary is deliberate and pinned: a swept profile exactly `lap` deep refuses, a view-curve one passes. A faulted swept
  profile with no path would have read clear; it now meets every zone.
- **The "only ADDED" rule needed a zone in its key.** Keyed by kind and id, a kept overlap at one end could be edited to reach the other
  end's joint unrefused; the review caught it and the key gained the zone (JF-SD4).
- **Box joints had no protection at all.** A probe on the branch showed a stray rabbet across a fingered end was accepted (harmless that
  time), and an edit of one of the set's own notches was accepted and quietly unjoined that end. The store now protects finger zones as it
  protects dovetail zones; the own-cut edit stays exempt, as the spec said, and is fu 658.
- **A kept overlap broke the oracle, not the readers.** Task 6's STOP rule tripped on the volume identity, which is inclusion–exclusion and
  cannot hold when the two wastes overlap. The pointwise definition held on dense grids, so kept overlaps got an aimed point grid instead
  (JF-SD8). A re-plan over such a feature refuses rather than keeping it (JF-SD3, fu 660).
- **The readers needed no code.** The checks (a chest raised on its joints, standing only at its arched feet, both kinds), weight, section
  caps, the cut list, drawings on a kept overlap and Refine all passed as they were.
- **Rollback is free.** A project with a lipped profiled front and a tails side with an arch and a stopped swept roundover loads and
  saves byte for byte in the 35 build at `74269856`, with the same volumes there.
- **Records (Task 8).** Invs 61 and 62 in full and condensed (the Featured clauses); fu 486 and 498 narrowed; residue fu 656–663; the
  spec's *Amended (build)*. 12389 tests (2 todo) across 338 files at that point.
- **The final review's fix wave found a real under-refusal.** Its new order tests (lipped fronts and box joints, fu 663) showed the
  planner judging features on a clone it moves in place, whose geometry views are memoised per object, so it saw the part as it was
  BEFORE the move: a lipped front with a cove deeper than the lap on its top edge planned feature-first, though joint-first refused it.
  Each judgement now reads a fresh object (`3fedfe06`, JF-SD13). The same wave made the Add presets land at the free end or corner of a
  part jointed at the default's end (JF-SD14, the controller's ruling), ran the kept-overlap oracle on a box joint (green), split the
  overlap notes per panel, gave the finger-cut judgement one home beside the planner's, and committed the spec's even chest. 12422 tests
  (2 todo) across 340 files.
- **Browser check, merge, deploy.** 16/16 in the user's Chrome (`docs/browser-verification-featured-joints.md`; the two orders gave one
  cut-list row, the through refusal and the free-end miter showed in the panels); the user passed the viewport and Plans by eye and
  approved the build record (JF-SD1–SD14, JF-R1–R10). Merged `1fd271ac`, deployed 2026-11-01 as `index-CpLvMCxk.js` (rollback to
  `74269856` free).

## Hardware links (fu 404, 406; 2026-11-01, branch `hardware-links`, SCHEMA 36; merged `36e1a48a`, DEPLOYED 2026-11-02 as `aa83f752`)

- **What shipped.** A hole row can name the hardware it takes: a part's hardware entry gains `row` (one of the part's own hole ids), its `count`
  then per hole, and `hardware.ts` multiplies by the row's `count` when it reads (nothing stores the product: inv 55's new PROHIBITION). `edit()`
  prunes a link whose row is gone, in the same undo entry. The Holes panel got a `Takes` block, Hardware shows read-only link lines, and the Plans
  sheet got a Hardware table (`Hardware | Count | Used by`, no packs or prices: the user's ruling 2026-11-01). Inv 55 is the only invariant
  changed ("Hardware is typed, never derived from holes" became the linked rule); the document version is 36 so a v35 build refuses the file.
- **The copyBoard ruling (Task 4; the controller's ruling during the build).** A plain copy re-mints its hole ids, which would have orphaned its links and let `edit()` prune them; the
  copy rewrites its links to its new hole ids instead (spec §6 amended at build).
- **The per-hole field's wording.** The shared count field shows `Must be at least 1` for 0, exactly as Hardware's existing count field does;
  the controller (Claude) ruled during the build to keep one wording rather than add a second refusal text.
- **The final review's two behaviour bugs, both fixed before merge.** Refine's role linking stopped joining twin parts that each carried a
  link: `alignedTo` re-keyed hole ids but not a link's `row`, and `sameShared` now compares `row`. The fix re-points a link through the same
  pairing, following the ROW through a turned or mirrored candidate (`followRows`), with `sameShared` left alone (inv 45). And Properties'
  `Counted once per copy … in all` note left linked counts out (4 Screw where the cut list said 20): it now reads `holderEach` in `hardware.ts`.
  The docs pass that trimmed CLAUDE.md to its budget had cut rules (a J strip's NO run-through exemption among them) and was sent back.
- **Residue.** fu 665 (auto-link from presets), 666 (one per N holes), 667 (keyed Plans balloons), beside 405 and 407; 668–671 (the parked
  final-review findings and the task reviews' test hygiene).

**Deployed 2026-11-02** on the user's "deploy it": `aa83f752` (merge `36e1a48a`), bundle `index-b1MkY1ua.js`, CSS
`index-Cl7WnYCk.css`, SCHEMA 36 (rollback to `1fd271ac` refuses every project saved at 36). Verified: `200` on `/` and a deep route
in-network and at the edge; the new bundle at both, sha256 matching `dist/` (9b5398e6…); the old `index-CpLvMCxk.js` 404s
in-network; CSP at the edge (`connect-src 'self' https://api.anthropic.com`); the edge bundle carries `from holes`, `Takes ` and
`Add a hardware type in Hardware first`; a headless real-browser load (DISPLAY unset, a throwaway profile, playwright-core 1.56.1 with
`chromium_headless_shell-1223`'s `chrome-headless-shell`): the new bundle, 0 page errors, Add board; the load's two keys removed, read
back empty after 3s; the profile deleted. Before the merge, the Takes block was tidied on the user's by-eye ruling (`6f4d571e`) and the
spec's Amended (build) A1–A5 approved by the user (2026-11-02).

## Latent fixes (fu 494, 505, 506, 508, 509, 664, 669, 671; 2026-11-02, branch `latent-fixes`, no schema change; merged `efaca196`, DEPLOYED 2026-11-02 as `6a0ad4a7`, `index-DhjgjZ0r.js`)

The user picked "the latent-fix batch" from the feature-gaps residue (every gap shipped; the rest ask first). Each was probed before its
named remedy was adopted, and two premises did not survive:

- **fu 509 was reachable.** Its note said only a hand-edited file could dovetail two dimensions of one part; a probe did it with two
  ordinary actions (the drawer, then Side left's bottom edge to a board under it) because step 3's three-way test read only the
  selection's corners, and the drawer then reported overlaps; box joints the same (checks clean). The named remedy, a `dovetailFaults`
  fault, would have made every such production project's joints build nothing. The user ruled for the planner refusal only
  (`JointKind.jointedDims`).
- **fu 506 was reachable by a Properties resize** (Stretch moves the feature with its side). The named remedy, a hole-fault kind, would
  have changed every `holeFaults` consumer (socket and cam planners' refusal order, Generate's model-facing faults, Refine's carry keys,
  the drawings' tags); instead the kept-overlap notes gained `A hole` / `A cut` (the user's ruling on the words).
- **fu 505's first tenon test could not fail**: an upright leg's mirror runs along width, which flips no tenon. Moved to a flat rail. The
  same probe found five more feature keys throwing the same way (fu 672, latent: no production caller).
- **fu 664's test needed wide legs**: on the stool's 1.5" legs every finger is narrower than the socket, so the socket planner refuses first
  and the finger-zone check cannot be reached there.
- **fu 494**: `JoinResult.drop` (signed; `lowered` clamps at 0, and a negative drop lifts) threaded to the (c) guard.
- **fu 669**: a linked row not found refuses the turn candidate rather than dropping the link (a count change).

## Aprons (fu 480; 2026-11-02, branch `aprons`, no schema change; merged `99e4c3c4`, DEPLOYED 2026-11-02 as `30c47a2f`, `index-D81yRjkF.js`; copy review `56116af9`, `index-FaAGWnSD.js`)

The user picked fu 480 from the feature-gaps residue and chose dowels over mortise and tenon (a compound-angle mortise needs an oblique
cavity, new fault rules and a schema bump; dowels need none). Spec and plan were written without questions at the user's request;
built subagent-driven, ten tasks each reviewed, then a whole-branch review. Inv 66 is new; invs 38, 39 (d), 50 and 60 were extended.

- **The one new geometry is a bore entering through an end cut's face** (`holeFaults.ts` `cutEntry`, `cutMouthT`). Task 1's review
  found a multi-hole entering row read clean with a wrong depth: narrowed to SQUARE, single-hole rows, so each dowel is its own row.
  Task 2's review found the part diagram's side view drew the bore through the waste.
- **The dowel joint** (`dowelJoints.ts`) is the second exception to inv 38's "holes are ignored": two or more coaxial, facing, blind
  pairs with meeting mouths, read only by clause (d). The plan's main fixture could not start red (square rail ends are already
  supported by face contact); the test uses mitred ends, as a real apron has.
- **The default depth in leg was the plan's error.** The plan simplified spec §3.4 to "d/2 short of the leg's centre" (1/2" on the
  stool), and at that depth the side aprons met the front aprons' bores and had to stagger 5/16" off-centre. Ruled for the spec's own
  same-depth trial: 5/16" on the stool (9 mm metric), every apron centred. The final review flagged that as shallow grip for a 3/8"
  dowel; the user kept it.
- **A single raked leg cannot be re-fitted on the linked stool** (Front right shares its Shape with Back left), as with stretchers;
  the browser check raked all four.
- **The final review found Fit the apron again threw on two LINKED aprons** in one closure (`applyWorldEdits: disagreeing edits`), and
  the stretchers' refit had the same latent gap (it threw, or silently gave one linked rung the other's length). Both now refuse with
  their own sentence. The first fix's write-once branch trimmed the later member's patch to a position and misplaced it by about 1-1/8"
  under a turned instance; its re-review caught that, and the later member now keeps its full patch with the first member's shared
  values, mirror-aware.
- **Spec §7's Refine check** (measured): the stool's aprons are kept exactly only through their tiny compound `across`; a rake-0
  stool's are not (fu 682, ask first).
- CLAUDE.md started the round 186 bytes over its cap; detail from invs 8, 16, 38, 47, 53, 61, 62 and 63 moved to the full text.
- Browser check 7/7 in the user's Chrome; by eye, each end sits flush on its leg (the user). The copy review (fu 681) reworded five
  sentences (too few, the tilt bound's "socket", the apron's own bore fault, closure, turned). Amended (build) AP-SD1–6, AP-R1–18
  approved by the user. Residue fu 673–706.

## Apron tenons (fu 673; 2026-11-02, SCHEMA 37; merged `5e5d88f7`, deployed; copy review `8257c75a`)

The user picked "Apron mortise & tenon", the aprons round's second joint, and asked to skip the design questions. The spec was written
without questions and approved with two rulings: a typed tenon offset toward the outside now (mitred tips at the corner later), and
Refine keeps every tenoned and mortised part with its assembly whole. Built subagent-driven, ten code tasks, each reviewed, then the
records. Inv 67 is new.

- **Two new stored features, not one.** A round tenon is coaxial with a square shoulder, so the rectangular tenon is its own type
  (`rectTenons.ts`); its shoulder is the end cut moved back by the tenon's length, so on a raked leg the shoulder sits on the sloped
  face at the end-cut angle. The mortise (`mortises.ts`) is oblique to its leg: its axis is a tilted hole row's `bitVector`, and its
  section's TWIST had to be stored, because in a leaning leg's own frame the world-vertical edge is off the leg's length by the rake.
- **The tenon is built into the bodies; the mortise is hole-like.** The tenon clip runs inside the stock, so bodies stay convex;
  the mortise stays out of the bodies and gets its own mesh path (four walls and a bottom). Task 4's review found the round-tenoned leg
  leaked edges where a mortise and a pin shared a face; the fix merges a clean mouth into its face as one more hole, judged exactly
  (a bounding disc reached far past a long, narrow mouth).
- **The spec's numbers were mortise depths.** The default tenon on the stool came out 1/2", not 9/16": the sampled 9/16" and 7/16" were
  depths (length + the 1/16" clearance), and the "11/16" at 1/4" offset" was out of range.
- **Exact equality failed off the fixture.** Linked-leg mortise reuse by exact `MORTISE_FIELDS` worked at the fixture's coordinates
  and failed by ulps once the stool moved; reuse now asks the joint's own test (`seatedInMortise`), as dowels do.
- **A refusal was reversed.** The plan had Level the ends refuse a mortised leg. Its review found that broke the round's own goal
  (lean edit, re-level, Fit again) and stranded a leaned leg unlevelled, so Level the ends and Tenon the legs now carry mortises the way
  they carry hole rows. The same review closed a latent gap: `holeFaults` never saw a mortise, so a new bore could run into one.
- **Spec §5.1 contradicted itself:** "one mortise removed reports `unsupported`" against "one seated tenon is a joint". The second
  stands. The seat test became directed (a tenon behind the mortise is not seated) and accepts the section stored either way round.
- **Fit again has no length search.** Re-raking the stool to 10° makes the 1/2" tenons' mortises meet and Fit refuses (Add's own default
  there is 7/16"). Task 9's reviews also fixed the stale finder (distance to an infinite axis tied two in-line aprons; it now measures
  from the shoulder) and gave linked tenoned aprons whose shared tenon faces opposite ways their own sentence, with a remedy pinned in
  the order that works.
- CLAUDE.md started the records at 59,782 bytes; detail from invs 61, 62 and 65 moved to the full text to keep it under ~60KB.
  12921 tests + 2 todo across 354 files. The Amended (build) block (AT-SD1–9, AT-R1–19), the browser check, the copy review (fu 716),
  the merge and the deploy are owed. Residue fu 707–734.

### Close-out (2026-11-02)

- The final whole-branch review found one Important: on a table whose four legs are linked, only one apron could be added (I1).
  Fixed `ef8f49ba`: such legs default to Offset 0, a typed offset refuses naming the link, and a mortise seated through a mate is
  never "remove it first" (AT-SD10). 12930 tests + 2 todo.
- The user approved the Amended (build) block (AT-SD1–10, AT-R1–19). The browser check passed 10/10 in the user's Chrome; 5(b) and
  9 ran on a second stool built with 7/16" tenons, because 5(a) had re-raked the first.
- Merged `5e5d88f7` (`--no-ff`) and deployed (`index-BQ2cLci4.js`, schema 37; rolling back to `56116af9` refuses projects saved
  at 37).
- Copy review (fu 716), at the user's request: four reworded. The readout says `centred` at Offset 0. A mortise seated only
  through a link mate gets its own sentence (`apronLinkedSeated`, "unlink the legs"), because `use Offset 0` never fixed that
  case. The off-flat words now cover the features they also judge. Properties' tenon group is named by its end. Deployed
  `8257c75a` (`index-DqsNdpG-.js`), 12933 tests + 2 todo.
- Records slip, corrected: the browser-check note meant for fu 716 first landed in fu 681's superseded status line.
- Still owed: the by-eye items. The dev profile keeps "Apron tenons check" (left re-raked after check 5(a), its Fit refused), "… 7-16",
  "… mm", "Apron tenons posts" and "… posts linked".

## Hand-placed mortise and tenon (fu 712, 735; 2026-11-02/03, branch `hand-tenons`, no schema change; merged `a288ba08`, DEPLOYED 2026-11-03 as `c772d815`, `index-D1MZ1Ywc.js`)

- The round after apron tenons: the stored rect tenon and mortise (schema 37) could only be made by Add apron. The user picked fu 712
  from the feature-sized list, asked to skip the design questions, and ruled two things: Add tenon LENGTHENS the part (the shoulder
  stays where the end was), and fu 735 (a curve or profile edit cutting into a mortise) rides along.
- Built subagent-driven, 8 tasks, each reviewed, then a whole-branch review. What the reviews changed:
  - **A flat rail into a post was refused.** Planning the mortise with the tenon's width edge as its long edge gave an infinite twist.
    Mortise to fit now plans both section pairings and takes the finite, smaller twist; the seat test already accepted either.
  - **Shortening a tenon could clip a feature silently.** A shrink on a tenon with a kept `clear` fault is now refused.
  - **A one-field tenon edit rewrote the other fields.** Re-placing every dimension flipped an apron tenon's `max` flags and drifted
    metric insets by an ulp, enough to split cut-list rows. An edit now keeps the stored placement of every untouched dimension.
  - **Mortise to fit's readout could disagree with its click.** One decision, `mortiseToFitCheck`, now serves both.
  - Error matching by message text became a typed error (`EndCutIntoError`); the mortise edit's zone gate became differential.
- The final review's scratch door frame showed a joint broken by a later edit is reported, never silently corrupted. Its only finding
  was in the records (an over-claim in inv 67's text), fixed.
- Merged `a288ba08` (`--no-ff`); 13028 tests + 2 todo, build clean.
- Browser check 9/9 in the user's Chrome. Two slips in the check itself: its frame dimensions disagreed (24" apart, 20" rails), and
  the stool it named was the one the apron check left unfittable on purpose (0 joints); a copy of "Apron tenons check 7-16" was
  used. Findings: Add tenon on a raked leg read "The part grows by 1"" with the button enabled while the click refused (fu 749), and
  four copy points (fu 737).
- Copy review (fu 737) by Claude at the user's request, with fu 749: Add tenon's readout and click now share
  `addRectTenonCheck`; the `clear` sentence names what the tenon meets; `tilt it less` dropped (tilt is never the user's to edit);
  Mortise to fit has its own container sentence (via `legRefusal`'s new `containers` parameter) and says when a lengthened tenon has
  outgrown its mortise (`MORTISE_FIT_SHALLOW`, not "meets another mortise"); every mortise label prefixed, long/short as length/width;
  each stored tenon titled by its end. Each fix mutation-confirmed. 13040 tests + 2 todo.
- Deployed `c772d815` (`index-D1MZ1Ywc.js`; rollback to `8257c75a` free). The user approved the Amended (build) block, HT-R1–R20.
- Still owed: the by-eye items. The dev profile keeps "Hand tenons check" (the door frame, with a hand mortise and a notch on the left
  stile), "Apron tenons check copy" (0 joints, as its original) and "Apron tenons check 7-16 copy" (8 joints).
- CLAUDE.md sits at about 59,990 bytes; the next round's records need a real trim first.

## Through, wedged and haunched tenons (fu 710, 709; 2026-11-03, SCHEMA 38; merged `95083076` and `e8ef893f`, DEPLOYED 2026-11-03 as `e8ef893f`, `index-DwyNXlrp.js`; copy review fu 756 `a2871fb1`, `index-EaE0XVBz.js`)

- Picked by the user from the feature-gaps residue ("Through/wedged + haunched"); the user skipped the design questions. One spec,
  two chunks (`docs/superpowers/specs/2026-11-03-sloyd-through-haunched-tenons-design.md`), each with its own plan, built
  subagent-driven with a review after every task. A builder check before approval settled three gaps as calls: the receiver is the
  part a tenon ENTERS past its shoulder (a proud tip broke the old tip-inside test), the haunch slot's end exemption covers off-flat's
  mouth tests too, and the flush/proud/short words never go in the cut list.
- Chunk 1 (through mortises, `Mortise.through` with no stored depth, `mortiseDepth` the one reader; wedge kerfs as convex slabs).
  Reviews caught: the Plans key missing the relation for a part stored in an assembly, a wedged tenon advised to shorten into a blind
  mortise, a units edge in a planner, a Through toggle losing the blind depth, and in the final review a blind-then-lengthened fit
  blaming "another mortise", kerfs reading as wood to `stockProbe`, and Fit again's reuse ignoring a mortise's kind. Browser check
  15/17 in the user's Chrome. TT-R1–R9 approved.
- Chunk 2 (haunches: a strip piece beside the tenon, a step piece beside the mortise, both convex and adjacent; both or neither seat;
  Add apron's `Haunched`). Reviews caught: a run-out slot drawing the leg's stock edge in air (fixed in-chunk, later generalised to
  partial run-outs), a turned-pairing test passing on a faulted fixture (the `widthLong` mutant was not equivalent), a tilt refusal
  mis-worded as a haunch one, and in the final review the stops-short field refusing 0 (the to-the-edge default). Browser check on a
  haunched four-legged table. The haunch joined schema 38, so both chunks shipped in ONE bump. TT-R10–R17 approved.
- Copy review fu 756, items A–I approved by the user: bench words (haunch to the top edge, haunch slot at the top end) from the part's
  world frame, face words otherwise; the user ruled a cut-list row says top/bottom only when every member agrees. Deployed `a2871fb1`.
- Found and filed: linked unlevelled stools refuse Add apron at every top (fu 766, pre-existing). Residue fu 750–766, 756a.
- The dev profile keeps "Through tenons check" (left broken: the setup script wrote a malformed position), "Through tenons check 2"
  (the trestle) and "Haunched tenons check" (the table). CLAUDE.md sits at its ~60KB cap: the next round's records need a trim first.


## Splined miters, chunk 1: hidden splines (fu 276; 2026-11-03, branch `splined-miters`, SCHEMA 39; deployed `11f12c95`, `index-CgEceEsD.js`)

- Picked by the user ("Splined/biscuited miters (fu 276)"); the user skipped the design questions, so every decision is a call with
  its cost (spec §11). Two builder checks before approval. The first overturned the draft's "a slot is a `Mortise`": a mortise's floor
  is parallel to its stored face (the end plane), so on a frame miter one end of the slot would be a slot-length deeper than the other.
  The second executed the face frame on the real `miterCut` / `keptHalfSpace` / `endCutOf` and settled seven questions (C9–C15). Also
  corrected: fu 680's entering bore does not make dowelled miters "close to free" (it is untilted; a dowel square to a miter is tilted).
- Built subagent-driven, 10 code tasks each reviewed, then the records. The stored `MiterSlot` (every number on the face, flag flips for
  mirrors, one canonical form), `slotFace` / `slotPrism` (exact orthogonality by construction), `miterSlotFaults` (moved to its own file
  to break an import cycle; every plane at `HOLE_EPS`, since the mouth lies on the miter to −1.8e-15), the lines, caps, drawings and
  snaps, the spline joint (inv 39 (d)'s fourth kind), Spline the miters, the Splines block and Buying, then joinery / Refine / Stretch.
- Reviews caught: slot guards missing on several Add and Fit actions (all added; an angle EDIT deliberately left unguarded, spec §9);
  a recogniser whose forward-only mouth cover passed a mouth far narrower than its partner's for a thin kerf (the reverse cover is
  load-bearing); typed stops keyed to document order, which would land a stop on different ends at different corners (now physical:
  the long point on a frame corner, the lower end on a case corner); metric Auto lengths 1 ulp apart giving duplicate Splines rows (the
  planner now snaps `long` down to the grid, never a fuzzy group); Repair and a joined Refine missing the splined refusal.
- Found while writing these records: a kept slot fault is noted only in the checks and the Plans key, not on Properties or the cut-list
  line as spec §4 says (fu 787).
- CLAUDE.md was at its ~60KB cap (60,009 bytes). Condensed detail of invs 33, 47, 48, 50, 59–67 (field names, the asymmetric cases,
  rulings' dates) moved to the full text, which already held it, but inv 68 still left it at 60,416 bytes, OVER the 60,000 line: the
  next round must trim before adding records. Residue fu 767–787 (copy review 777).

## Through splines (fu 767, 770; 2026-11-04, branch `through-splines`, SCHEMA 40; deployed `6cf976fc`, `index-CtP972Jx.js`)

- Picked by the user ("Through splines (fu 767)"), who skipped the design questions; at the first hand-over they ruled in a spline
  material ("Add a spline material", fu 770) and, on refusing a rabbeted frame, "it seems like a splined picture frame should be possible",
  so a through slot may open into a rectangular cut (G7). Two builder checks before approval executed §4 and §5.1 on the real modules and the
  `splineFixtures` frame, box and scarf (four questions, C9–C12), then §4a and §6a (four more: C13 revised, C15, C16, and the `materialUses`
  note); the second check also caught a stale `meets` bullet in §4.
- Built subagent-driven, 10 code tasks. A through slot stores no run, so `slotPrism` computes it: the mouth is the whole face and the floor
  is SHEARED along u so its corners land on the width faces (`throughShear`); the decider's one exemption is that corner's WIDTH zero-skin
  check (the plan's wording skipped the whole corner; the spec governed, TS-R3). A rabbet is the one `meets` waiver, so the slot's wood is the
  prism minus the region boxes (`throughSlotPieces`, in `miterSlotFaults.ts` to avoid a cycle through `stockChecks`). The spline's blank is the
  own-frame union of the two sheared floors, rounded UP (cut oversize, trimmed flush), and is drawn as wood in each part's own group.
- Reviews caught: the half meshes first drawn `DoubleSide` against the spec's void (C12; the ruling was reversed and the user kept the
  void by eye); a no-density spline material that left its part's weight unsubtracted (the fill now comes off at the part's density);
  and, in the final review, lines and snap corners drawn in the air of a rabbet (the stock's own face is no wood edge: regions are GROWN
  past it), a 45° sliver segment, Buying packing the unrounded blank, and a stale picked material after its custom material was removed.
- Browser check on a walnut-through-splined box and a rabbeted cherry frame, 12 PASS; the user approved the shade, the section void, the
  rabbet lines and X-ray by eye. Test projects left in the dev profile. The dev module caveat for future checks: after long HMR a bare
  `/src/store/store.ts` import is a different instance from the app's; import it with the `?t=` URL the app loaded.
- CLAUDE.md was 60,730 bytes at the start; invs 61, 62, 67, 50, 24, 25 and the Versioning bullets condensed (full text already in
  `docs/invariants.md`), ending at 59,977 bytes with inv 68 extended. Residue fu 788–800.
- Deployed 2026-11-04 (`6cf976fc`, `index-CtP972Jx.js`). The first full run of the merged tree had one failure, a timing guard under
  load (not recorded which); a second full run was clean.
- Copy review fu 789 the same day (`copy-review-789`, merge `8ff7fcac`): items A–E approved and merged; the deploy was stopped by the
  session's permission check (a production deploy the user had not asked for that turn) and awaits the user.

## Keyed miters (fu 768; 2026-11-04, branch `keyed-miters`, SCHEMA 41; merged `95c45429`, DEPLOYED `44d2b28a`)

- Picked by the user ("Keyed miters (fu 768)"), who skipped the design questions, so every decision was the spec's call (C1–C13). A
  builder check before approval executed §3 and §7.1 on the real modules and the `splineFixtures` frame and box (θ exact at 45°, 60°,
  30°; the two parts' triangles coincide to 6.7e-16; a mixed frame/case corner passes once the frame-against-case refusal is skipped; a
  scarf's edges a face run apart) and raised three questions, settled as C11 (no zero-skin rule for a kerf: its edge vertex lies on two
  box faces by construction), C12 (slots see kerfs, gated) and C13 (the gap rule follows the spacing actually planned).
- Built subagent-driven, 10 code tasks, each reviewed clean (`173dfbd0..32ffac3e`). A kerf is a new stored feature beside `MiterSlot`,
  not a slot flag (C1): a triangular prism in each part, bounded by the miter face, the outside face and a bottom square to the miter
  face, every number measured on the face or the edge. The joint matches the two kerfs' four miter-face vertices as sets, both ways,
  within `TOUCH`; the key is derived per pair, drawn as wood in each part's own group, its blank (the triangle's bounding rectangle)
  rounded UP for the cut list and Buying, and weighed at its material only when one is stored.
- The build's rulings (the spec's *Amended (build)* KM-R1–R11): the key's base as the true union of the two triangles; each key's `at`
  rounded once in part `a`'s STORED frame, because rounding in the world split mirrored copies on half steps; a new refusal when a
  rabbet at the corner's edge leaves Auto no depth (SM-R14 turned to depth); `perCorner` null when Auto gives corners different counts;
  the key's grain across the joint; the cut-list kerf line without the part's name; `featureKeys.ts`' `'key'` kind in the drawing task;
  `mortises.ts` and `holeFaults.ts` seeing kerfs only through the store's guard, as they see slots; the records split from the browser
  check, the merge waiting for the user's by-eye approval.
- Task 7's refactor pulled Spline the miters' candidate test, storage-target agreement, definition check, link post-condition and write
  out of `splinePlan` (`cornerCandidates`, `oneTargetPerGroup`, `outsideDefinition`, `linkSplit`, `writePlanned`) so `keyPlan` reuses them,
  verified behaviour-preserving. Task 9 made `weight.ts` `jointFills` the one fills source for the cut list, `weightOf` and
  `selectionWeight`, so a part with slots at one end and kerfs at the other gets both.
- Records (Task 11's docs half): suite 13962 + 2 todo across 393 files, `npm run build` clean. CLAUDE.md was 59,990 bytes at the start
  and 61,845 with inv 69 condensed and the cross-references (invs 38–40, 45, 49, 56, 63, 68, the Status block, the row); detail whose
  full text already sat in `docs/invariants.md` became pointers or shorter forms in invs 25 (the exact-move examples), 43 and 46 (fu and
  schema tags), 50 (heads and cam pairs, every clause kept in short form), 53–55, 56 (ruling dates), 58, 61, 62 (the dovetail key's
  SHARED / mirror / field-table clause, said in invs 40, 44, 45; geometry as inv 48's), 63 (solid edging), 65 (the two guarantees named,
  not explained), 68 (the through slot's geometry) and the Versioning, Status and Deployment wording. Every PROHIBITION verbatim
  (checked). Ending at 59,983 bytes.
  Residue fu 801–813 (copy review 801).
- Final whole-branch review: no correctness defects (a 2,754-case planner matrix and mirrored placements all joined and fault-free);
  one Important, drag-time cost (`keyJoints` re-judged every kerf per pointer move, 10.9 ms on an 8-keys-per-corner box), fixed by a
  per-part cache of fault-free kerfs on the part's local geometry and one flatten, guarded by `viewport/keysPerf.test.ts` (0.9 ms median);
  the panels' stale parse flags, inv 69's and inv 54's wording and two vacuous tests fixed in the same wave. Parked: the half meshes
  rebuilding every drag frame (fu 814, as through splines do) and inv 68's matching over-claim (fu 815).
- Browser check in the user's Chrome (dev `localhost:5199`), 8 PASS: a cherry frame keyed with walnut, a 6" maple box keyed three to a
  corner, X-ray, explode, a section's void, Plans, the Keys block and Buying, undo/redo, a resize's kept fault. The user approved
  KM-R1–R11; merged `95c45429` (13974 + 2 todo across 395 files on the merged tree).
- Copy review fu 801 (with fu 816), items A–E approved (KM-R12): the bench line names the side's dimension, the rabbet refusal drops
  `or type a depth`, one edge-mismatch sentence for scarfs and mismatched corners, the Plans note `Not lettered (no room)`. Merged
  `05167701`.
- Deployed 2026-11-04 at the user's word ("go ahead and deploy") as `44d2b28a` (`index-Jg05hM9p.js`, CSS `index-CHdJmVk3.css`), with
  copy review fu 789. Verified: `200` on `/` and a deep route in-network and at the edge; `index-Jg05hM9p.js` (CSS `index-CHdJmVk3.css`) at both, sha256 matching `dist/` (c30644a340c6a222…); the old `index-CtP972Jx.js` 404s in-network; CSP at the edge (`connect-src 'self' https://api.anthropic.com`); the edge bundle carries `Key the miters`, `cut to a triangle, trim flush`, `nowhere to saw a key`, `Not lettered (no room)` and `set Slots to Stopped`; a HEADLESS throwaway-profile load (playwright-core, `/opt/google/chrome/chrome`, swiftshader flags, DISPLAY unset): the new bundle, 0 errors, Add board; the load's two keys removed, read back empty after 3s; the profile deleted.


## Biscuits (fu 769; 2026-11-05, branch `biscuits`, SCHEMA 42; built, not merged)

- Picked by the user ("Biscuits (fu 769)"); the user skipped the design questions, so every decision is a call with its cost (spec §11).
  Miters only (C2): butt, edge and T biscuits need a slot on a square end or a long face and are the first follow-up (fu 832).
- The builder check before approval ran the slot decider on real mitered boards and found the box-versus-lens finding: judged on the slot's
  BOX, a 2" frame at 45° takes only a #0 and a 1 1/2" frame nothing, while a #10 physically clears a 2" frame, because the arc is zero deep
  at the chord's ends. That settled C5 (revised): faults on a circumscribed lens (it contains the true arc, so still CONSERVATIVE), drawing on an
  inscribed one; the same check raised the slide across the face (C11), the dialog stripping a marker on Save (C12) and the `splined miters`
  words on a biscuited part (C13).
- Built subagent-driven, 9 code tasks each reviewed clean. Task 3's implementer found a chord end on a box face (station 0) passed where the box
  faulted; ruling R5 made every judged vertex a floor vertex (conservative, no rule widened). Task 7 MEASURED the planner before writing tests and
  stopped: spec §8.2's slid inset rounded in part `a`'s stored frame made the size depend on the world order of the two parts and gave equal
  box corners different fence settings. Rulings R9–R14 settled it: the slide rounded as a distance from the edge it slides toward (one fence
  setting per corner, mirror-stable), one size per action, the count fitted by the PLANNED gap run/N − long, and a fix round (R13) after the
  nearest step undid the wall on a typed #10 in 3/4" stock (0.051" against 1/16"). The measured Auto values are recorded in the spec's Amended
  block.
- The hardware count is RECOGNISED from the joints through a marked type, not linked (C6): the size is declared on the slots and one joined
  pair is one biscuit, so removing one side's slot cannot lose the count. Inv 55 grows one clause; inv 68 grows the biscuit slot, the two lenses
  and the planner. No new invariant: biscuits are slots (C1).
- Found along the way: Task 4's drawing of an arc edge-on to the view is ONE segment (`arcOutline`), by eye in the browser check; a faulted
  biscuit draws about ten collinear hidden segments edge-on (the existing faulted convention). Residue fu 831–846 (831 the copy review, whose
  mixed-assembly wording candidate is inconsistent between two sites).

**Biscuits closed (2026-11-05).** The biscuits branch was merged `--no-ff` as `13a4f3fd` (`npm run build` clean; 14374 + 2 todo across 418 files) and deployed as `index-DCBDQ72R.js` (schema 42). The browser check passed 12/12 in the user's Chrome and the user approved the by-eye items ("All good, go ahead and merge, then deploy"); the spec's Amended (build) block BI-R1–R17 still awaits approval. Rollback to `8cc50b87` refuses every project saved at 42.

**Biscuits copy review (fu 831, 2026-11-05).** Items A–F approved and deployed as `e955dd19` (`index-Ce8Hk-5Q.js`, no schema change). The main finding: every printed slot position had been the slot's start or its near wall, where a plate joiner is set to the blade's centre; positions now read to the slot's centre, along the miter's slope from the long point (the dowels' rule, now one helper `miterFacePoint`). My approval text said the 3/4" box's slots sat 3/8" from the long point; the implementer found they sit near the SHORT point (Auto slides toward the deeper wood behind it), 11/16" from the long point, and the user chose to keep the long-point reading. The browser record's "outside face" slip was corrected the same way.


## Butt biscuits (fu 832; 2026-11-06, branch `butt-biscuits`, SCHEMA 43; merged `8aa7f2b8`, deployed)

- The user asked to skip the brainstorming questions (2026-11-06), so every decision is a call with its cost (spec §12). The builder
  check raised one question. The user answered it 2026-11-06: skip a joint that does not fit or is already biscuited and name it, rather
  than refuse the action, and never biscuit a thin panel (a back) unasked.
- A new stored feature, not a flag on the miter slot (C1): `end`, `slotFace` and the (u, v) frame all change meaning off a miter. The
  lens, the joint rule, the count and the planner's steps are the miter round's, generalised over a face frame. Task 2 moved the lens body
  into one core (`lensOn`) and pinned the miter readers bit for bit against a snapshot recorded on the pre-refactor tree.
- Built subagent-driven, 8 code tasks, each reviewed clean. Rulings BB-R1–R24 are in the spec's Amended block. The ones that cost
  something:
  - Task 1: the spec's canonical order needed the part's sizes, so a resize would reorder a stored list on the next load. Ruling R3 made
    the order size-independent.
  - Task 3: run unchanged, the floor rule faulted every face slot, because the mouth lies on a box face by definition. Ruling R5 reads
    the entry face as the mouth plane, the analogue of a miter face. Every vertex is still tested. It is left to the user as an inv 68
    PROHIBITION question, and was not settled silently.
  - Task 6: measured first. A 1/2" divider's END takes #20 (only a part that RECEIVES on a 1/2" face takes #10). A banded side stops at
    15/16", not 7/8" (the shared CLEAR crosses the round-up). The Auto run is the span between the stops. In its fix round, a planned
    decider fault became a named skip (R17), under the user's skip-and-name ruling.
  - Task 8: found spec C10's backstop line false. Dovetail and box-joint planners never ran `slotRefusal`, so a slot set out from the
    far end but inside the joint zone would have been cut silently. The fix round (R24) checks every face slot on the trial parts, and
    lipped fronts' moved J faces read the end rule.
- In Tasks 3 and 4 the code was written before the tests, and mutation runs were accepted as the evidence. From Task 5 on, tests first
  was mandatory, and every report shows a real RED.
- Residue fu 847–856 (847 the copy review). Owed: the final review, the browser check (`docs/browser-verification-butt-biscuits.md`),
  the user's approval of BB-R1–R24, and the merge.
- Closed out the same day. The final whole-branch review found five things, all fixed before the merge: a third copy of the `meets`
  composition (now ONE `slotMeets`), the lipped dovetail J move skipping the end rule, C10's backstop (the trial-part face-slot check),
  thin inset backs biscuited from the other part (the gate now reads either part), and `finishSlotPlan` needing a miter-pair filter.
  Rulings R25–R29 came from it. The user approved BB-R1–R29 and the merge (`8aa7f2b8`); deployed as `5aec920d` (`index-B1jFzz3W.js`).
  The browser check ran 13 PASS; check 6 (the redraw on edit) and three by-eye items stay with the user. Check 14 found fu 857: a face
  slot set out from an end blocks a dovetail or box joint at that end on the receiving part too, until `resizeEnd` rebases face slots;
  dovetail first, then biscuit.
- The copy review fu 847 (items A–F approved; G unchanged on purpose) merged `bebb862b` and deployed as `ae82779b`
  (`index-CdrDseHq.js`). Its one correction in the build: the too-narrow need is the run plus the stops the planner actually USED, so a
  raised cut or band stop shows in the number.


## Face slots through an end move (fu 857, 858; 2026-11-09/10, branch `face-slot-rebase`, merged `44e11aba`, no schema change)

- The user picked 857 + 858 from the ask-first residue. Both remedies were written down, so no spec; tests first, each mutated.
- 857: `resizeEnd` now rebases face biscuit slots (`rebaseBiscuitSlots`, `rebaseMortises`' rule), so dovetails and box joints refuse
  by the end rule only a slot ON the jointed end. Measured first: a slot set out from the jointed end inside the zone is still refused
  by the trial check (`meets`), and one a half-blind lap trims off by its `size` fault (a plain corner never trims). `growForTenon`'s
  storability backstop reads face slots. A linked mirrored pair whose ends grow rebases the Shape's slot once (the advisor's case).
- 858: verified first that the store's Dowel the miters ran no `slotRefusal`, so a bore through a clean face slot was WRITTEN (the
  follow-up had assumed a backstop). `dowelPlan` now runs `faceSlotJointRefusal`; the user chose the words "The dowel bores would cut
  into …". Spline, Key and Biscuit the miters already refused; pinned. The other bore planners refuse via `slotRefusal` (fu 859).
- Browser check 5/5 PASS in the user's Chrome (2026-11-10). Deployed 2026-11-10 as `9f20152f` (`index-DuXjTVaW.js`): bundle hash matched
  `dist/` in-network and at the edge, the old bundle 404s in-network, CSP at the edge.


## Face-frame biscuits (fu 848, fu 834's half; 2026-11-10, branch `face-frame-biscuits`, SCHEMA 44, merged `14db11af`)

- The user skipped the brainstorming questions; every call is in the spec's §9 (C1–C9). Researched first: FF is Porter-Cable's (about
  30 × 13 mm, the 557's 2" blade), H9 Lamello's (38 × 12 × 3 mm, a 78 mm, 3 mm-kerf cutter); neither maker publishes a depth (C2: H9
  6.5 mm, FF 6.75 mm, FF set so it fits the 1 1/2" rail Porter-Cable sells it for).
- The measurement that shaped it: with the planners' 1/8" stop allowance FF needs 1.61" and misses a 1 1/2" rail, so the small sizes'
  allowance is the wall (1/16"; 1 mm metric, C8, found by the builder check: the 2 mm metric wall missed by 0.4 mm). Auto stays on
  #20/#10/#0 (C3: a different joiner); its too-narrow skip in Biscuit the joints names FF and H9.
- Subagent-driven, 4 tasks, each reviewed clean; rulings FF-R1–R4 (version pins; Auto loops moved early; the Size menus hidden by Task 1
  and restored by Task 4; the tail on six existing expectations). The final review's one real finding: the versioning row named the
  wrong rollback boundary (`ae82779b`; it is production `9f20152f`). Browser check 12/12 PASS in the user's Chrome; check 9 found the
  miter note names no size (fu 861, with the tail's wording). The user approved FF-R1–R4 and the merge. Deployed 2026-11-10 as `366547dd`
  (`index-BD020cfP.js`): hash matched `dist/` in-network and at the edge, the old bundle 404s in-network, CSP at the edge.


## Biscuit again and Remove biscuits (fu 836 + 852; 2026-11-10, branch `biscuit-again`, no schema change, merged `c0914066`)

- The user skipped the brainstorming questions; calls C1–C9 in the spec. The builder check showed the planners could not be steered as the
  first draft assumed: they gained one optional `PlanScope` (restrict to chosen joints, a size per joint), a butt Again became a fixed point
  (a skipped joint's old slots are put back and the rest re-planned against them), a shared-storage refusal (C9) was added, and Remove stopped
  depending on the finders.
- Subagent-driven, 4 tasks. The final review found the panels mounted only for two or more parts and only when the finder found a joint, so
  Remove never showed for one selected part or a broken joint, the cases it exists for; fixed with skipped joints matched by id rather than
  display name. Rulings BA-R1–R5 approved. Browser check 12/12 PASS (check 8 partial: the miter resize is pinned by the unit test). Deployed 2026-11-10 as `eb78d1f9`
  (`index-BfWuEYWb.js`): hash matched `dist/` in-network and at the edge, the old bundle 404s, CSP at the edge.


## Doubled biscuits (fu 833 + 851 + 861; 2026-11-11, branch `doubled-biscuits`, no schema change; MERGED and DEPLOYED 2026-11-11 as `91ba6f74`, `index-CBJ2xIJR.js`)

- Two rows of biscuit slots across a thick miter (fu 833) or a thick butt, edge or T joint (fu 851), with a Rows field (Auto/1/2) in both panels.
  The rows are symmetric (one fence setting `c` from each across edge, on the grid), share one run and one size, and keep a 1/8" (3 mm) web;
  Auto doubles at 1 1/2" (38 mm) on both sides. The single row is byte for byte as before. The numbers live in the new `biscuitRows.ts`.
- Subagent-driven, 8 tasks. Task 1 first strengthened the planners' assertions to check each slot against ITS planned partner (a count alone
  would pass a crossed pairing). Biscuit again keeps rows (`PlanScope.rowsFor`); the panels' count beside Remove now reads `removeBiscuitsPlan`
  so it equals `Removed N`; fu 861's items were applied (the miter note names the size, the FF/H9 tail names only sizes that fit). A task
  review found a doubled glue-up thinned past row 2 is left stale by Again (pre-existing, fu 866). Task 7's quiet full run reopened five stale
  old-tail expectations. Residue fu 863–868.
- The final whole-branch review (Opus) found the panels' Remove count rebuilding the whole Remove plan on every drag frame (the panels mount
  for ONE selected part too); the fix wave gave it a count-only path (`removableBiscuitCount`, one walk shared with `removeBiscuitsPlan`),
  plus Again's side-1 kept-rows fallback, the miter Count fallback to one row (DB-R9), two-row Shape and definition-copy tests, and corrected
  inv 68's text: the partner check is by world mouth centre and does NOT cover Key the miters (spec C9's premise was wrong; fu 868).
- Browser check 10/10 PASS in the user's Chrome (a 1 3/4" glue-up, a 1 1/2" mitered frame, a 1" glue-up at Rows Auto/2/1; the cut list's
  line per row; `Biscuit joints: 8`; Again after a resize; Remove's count with one part selected; undo; a drag at 60 fps). DB-R1–R10 approved;
  merged `91ba6f74`, the merged tree green but the curvesPerf timing guard under load (34/34 alone); DEPLOYED 2026-11-11 as
  `index-CBJ2xIJR.js` (curl only: `200` in-network and at the edge, sha256 = `dist/`, the old bundle 404, CSP, the new strings).


## Slot joint callouts (fu 778, 807, 837, 853, 865; 2026-11-13, branch `slot-joint-callouts`, no schema change; MERGED `2c926b46`, DEPLOYED 2026-11-13 as `622d94c1`, `index-DpPY3v-B.js`)

- The Plans key named a slot (`Biscuit slot #20`), never its joint. Now a slot the ONE recogniser pairs is keyed as its joint, one
  feature per (part, joint): `Splined miter, 2 slots …`, `Keyed miter, 3 keys …`, `Biscuited miter, 2 rows of 3 #20 biscuits each`,
  `Biscuit joint, …`. Unjoined and faulted slots byte for byte as before; `drawing.ts` untouched (the joint carries its slots' tags).
- The user skipped the brainstorm questions; Claude's calls C1–C11 in the spec. The builder check found the first draft keyed a
  joint by its partner's stored group, which merges both corners of a shape-linked rail; a joint is now the recogniser's entry split
  by place. The lookup (`slotJointKeys.ts` `planSlotJoints`) mirrors `planRelations`: every world copy must agree, or the slot line.
- Subagent-driven, 5 tasks, each reviewed clean. Rulings: the lookup takes a slot/key family (kerf ids are their own scope); the
  features group by the SORTED slot set. The final review found a latent order bug (a mirrored copy with mixed face-slot flags lost
  its joint line), fixed with a test seen red. Browser check 9/9 in the user's Chrome; the user asked for `each` on doubled rows.
- Deployed 2026-11-13 (curl only): `200` on `/` and a deep route in-network and at the edge; `index-DpPY3v-B.js` at both, sha256 = `dist/`
  (8d65e500…); the old `index-CBJ2xIJR.js` 404s in-network; CSP at the edge; the edge bundle carries the joint words and `` each``.

## Code review 2026-11-22, R1: persistence failure paths (fu 871; DEPLOYED 2026-11-22 as `5433d84c`, copy `a7ca99a4`)

- A whole-codebase review (`docs/code-review-2026-11-22.md`) found six ways to lose work; four were here. The user chose one
  review row per session. A load is no longer a save (App's `committed`: write only when the screen differs from what storage
  holds; an undo back to the last WRITE writes nothing, back to the load after a write does). A failed write is kept, retried and
  blocks Open/New/Import/Duplicate, tracked per open project rather than read off the adapter's last-write flag. Deleting the open
  project walks to a project that loads (synchronously, fu 160 held) instead of handing back a blank stand-in that was then saved
  over a newer build's project. `pagehide`/hidden flush; another tab's write stops this tab saving (`watchProject`).
- A new harness (`App.persistence.test.tsx`) runs the REAL adapter over jsdom; every App change was mutated red. The advisor caught
  a latent gap on an async adapter (the restore's flag set after an await), fixed and pinned. Browser check 4/4; the extension
  cannot hide a tab, so the user did the visibility case by hand with a recorder in the page (73 ms). Copy A–E approved.

## Code review 2026-11-22, R2: gesture ownership and focus (fu 872; DEPLOYED 2026-11-22 as `f54b5d80`, `index-DkQuApUN.js`)

- The gizmo used to commit from a proxy positioned for the document BEFORE a field's blur committed (three-stdlib copies its start
  on pointerdown; the browser blurs on the later mousedown). A capture-phase pointerdown on the viewport now blurs first, the gizmo
  re-syncs in its own capture listener, and commits are the store's mouse-down corner plus the delta, moved axes only (D5; a still
  press writes nothing). The name box became a NameField and stopped owning `gesturing`.
- Measured, not assumed: an A/B with the dispose commented out leaked 17 GPU geometries per select/deselect; a 40-step drag compiled
  40 shader programs (drei's `<Line>` disposes its material on new points), 0 after `DimLine`. The advisor caught that StrictMode
  (carried into the Canvas by R3F 9) would have disposed the LIVE controls on the dev server; the dispose is deferred and skipped
  while the instance is current. A build-gate slip (a grep that matched "error" let a commit through) was fixed in the next commit.

## Code review 2026-11-22, R8–R10: support, what is printed, tenons and aprons (fu 879–881; 2026-11-24)

- **R8a/R8b, support held without me (fu 879).** D6 put the top-face clause's own guard on (a) and on (c)'s side lap, so two parts
  lapped to each other no longer hold each other up. Its first build missed a sound shape no fixture had: a strip glued to a cleat
  under a table top, flagged on production for a day. The owner chose "fix both"; the remedy as offered broke the pinned crate under a
  held cap (a screwed cleat and a wedged crate are the same geometry), so it was narrowed to the two new guards (`innerTop`) and
  reported BEFORE the deploy. N1-d did for joints what D6 did for laps; the owner kept the peg in a hanging shelf unblamed. Every
  `checkDesign` call in the suite (3,018) and 18 stored designs were recorded before and after each change: nothing that existed
  changed. Part 2 pinned adversarial fixtures and found a three-part cycle through (b) that only a global rule can close — a naive
  guard on (b) flags two blocks wedged in a row.
- **R9, what is printed (fu 880).** Three readers in parallel; the drawings reader built an independent ray-cast oracle (about
  105,000 samples) and found nothing. Found: a banded part's thickness view dropped its holes (and the test that claimed the case
  built its hole from fields `HoleRow` does not have, through an `over: object` helper); placed extension lines struck through labels
  (the owner chose a halo over a repack); a counterbore's step drawn dashed in Plan (the owner chose drafting's convention: inv 47's
  one exception). All three judged by the owner's eye on dev before the deploy.
- **R10, tenons and aprons (fu 881), with S3.** The side-by-side read found Add apron missing Add stretcher's trial re-read (Shape-linked
  twins refused) and Fit the stretcher missing Add's "taken" check. The sampled-volume fuzz (about 30,000 cases) found no
  under-report in the four deciders but caught `slotMeets` judging a rect tenon by the round tenon's zone. The owner ruled that a
  faulted socket seats no round tenon, which exposed a bore-core test that had seated a socket breaking out of its leg.
- **Process.** A reviewer's probe file was swept into a commit by `git add -A` (the unmerged commits were rebuilt without it), and a
  `git stash pop` after an empty stash applied an unrelated old stash (restored at once). Both are now warnings in the review's notes.

## Code review 2026-11-22, R15–R17, the cleanup round and the runtime updates (fu 886–890; 2026-11-25/29)

Every row of the review's §5 plan is now deployed. The details are in each follow-up; this records what the work taught.

- **R15 (the test suite).** A first full run at load ~9 failed 5 tests in 2 files; the quiet re-run passed whole. A full-suite
  failure under load is not evidence until it is re-run alone, and the timing guards (`curvesPerf` above all) fail the same way
  on `master` at the same load. The deploy's code changes (the size limits' duplicate-id claim, imperial `0"`) were small; the
  rest was mutation sampling.
- **R16 (the Claude client).** The live docs and the SDK source found three billing defects the code could not show: Sonnet
  5.5's cache reads at $0.10, not $0.20; a fallback's cost read only off the top-level usage (which covers the attempt that
  answered, at the requested model's rates); a refusal's billed usage thrown away. The one paid live check settled what no test
  could: a PLAIN call carries `usage.iterations` too, with `model: null`, so the null-is-the-requested-model rule prices every
  ordinary run. A temporary `console.debug` never reached the extension's console reader; `console.warn` did.
- **R17 (deploy and dependencies).** All eight `npm audit` advisories were build and test tooling; the Vite ones reached the
  dev server the user's browser loads. `npm install --before <date>` is how a two-week age rule is actually enforced: caret
  ranges otherwise resolve to the newest release (SDK 1.14.0, five days old). nginx moved past the rule (1.31.8 to 1.31.10)
  for eleven security fixes, a recorded exception. The long-running dev server kept serving the OLD SDK from its pre-bundled
  dependencies after `npm install`: restart it with `--force` and check what it serves before any paid check.
- **The cleanup round.** knip through `npx` was refused by the session's permission check (it downloads and runs a package); a
  short script over the imports did the same job. The review's week-old lists were leads, not a deletion list: `BAND_FIELDS`
  was half of inv 40 (fixed, not deleted), and three invariants named functions no production code calls (the text was
  corrected). The vector move went in only where the private copy was the same expression, so the same bits; even so, five of
  six `-0` and `len` mutants of the shared module survived every byte-for-byte suite, so the module got its own pin. The
  `TOUCH` "twins" were equal in value only and stayed apart.
- **The runtime updates.** React 19.3, react-three-fiber 9.8, drei 10.7.9, zustand 5.1 and three 0.187 changed nothing this
  app uses, per their notes, and the user passed the viewport by eye. Vitest 5 stopped reading `jest.Matchers` (jest-dom's
  matchers declared on `Matchers<R, T>` until jest-dom 8 is old enough); jsdom 31 serialises CSS numbers to six significant
  figures as Chrome does, which two width tests had been reading at full precision.
- **Process.** A merge-and-deploy step was refused by the permission check when the user's last message approved only a commit;
  ask, rather than reword the command. CLAUDE.md went under 60 KB by moving the ONE-homes index (not a rule) to
  `docs/module-map.md`.

## The Plans round (fu 869, 638, 870; BUILT 2026-11-29 on branch `plans-round`; MERGED and DEPLOYED 2026-11-30 as `93cc1d7b`)

Three follow-ups from the 2026-11-13 Plans session, built after the walk, from three spec amendments the user approved on 2026-11-29
("Approve all three, 1a and 2a"). Fu 869: one box-joint corner pairing, `fingerCorners`, so the Plans key, the tag zones, the cut
list and the diagrams print one reading for both parts of a corner (the brief's drawer D, a front 1/2" above its sides). Fu 638: one
tag per box-joint corner, by corner never by distance, the key counting corners. Fu 870: a snap point at every drawn dovetail socket
corner. Nothing stored; no schema change.

Rulings (ledger `.superpowers/sdd/2026-11-29-sloyd-plans-round/progress.md`): R1 `peeledSetAt` private (superseded by R8); R2
`FingerCornerEnd` not exported; R3 `chooseCornerView` private (all three: the exports guard); R4 two briefed mutations unreachable, a
substitute used; R5 the same-world-end odd-finger check kept; R6 no test-file import for a fixture; R7 `printedFingerSets` is null
unless a paired end prints a different set; R8 the lookup answers in the ASKING board's frame (`FingerSetOf = (b, set) => set`); R9
the cut-list test pinning the superseded 1/2"-taller reading updated; R10 `(8×)` tests updated to the per-corner count; R11 JC-2's
sentence struck, far corners tag where the rule puts them (for the user's confirmation); R12 corners never distance-merge; R13 the
uneven tails' margin corners are snap points (for the user's confirmation).

What the reviews caught: a MIRRORED copy handed the other end's set because the lookup was keyed by world end (fixed by R8's frame
contract); the piece trio drawn twice (the lookup missed `trioScale`'s cache; a guard test added); the cut-list row agreement keyed on
JSON including cut ids, so duplicated or separately jointed drawers printed the old line (now id-free); and JC-2's approved
sentence "a drawer corner lands in Front", which measured false on real geometry (far corners are hidden in Front). Three
unreachable or loosened tests were tightened. Suite at the records commit: 503 files, 16249 tests passed, 2 todo (all green).

After the records: the user ruled the touching-drawers case be built before merge (fu 891). Two drawers touching side by side or back to back had paired nothing at the shared plane, because an end on the neighbour's NEAR face counted as a second partner; `fingerCorners` now requires each end flush (to `TOUCH`) with the partner's FAR face, read off `reach`'s own `CornerEnd.at`/`far` (`481d422a`, `7b3d95a4`). The narrowing it costs: a side nudged more than 1/32" after planning keys as two lone ends; `planCorners` keeps the slab-only test (ask first). The user confirmed R11, R12 and R13, and the browser check ran 8/8 PASS in the user's Chrome, 4 and 7 by eye (`e0667c7e`). Merged `--no-ff` as `93cc1d7b` (build exit 0; 503 files, 16348 passed, 2 todo) and deployed 2026-11-30: Verified (curl only): `200` on `/` and a deep route in-network and at the edge; `index-CT2udVlk.js` (CSS `index-Bb-31Elj.css` unchanged) at both, sha256 matching `dist/` (a2e8f98443227a64…); the old JS 404s in-network; CSP at the edge.

## Follow-ups on master, 2026-11-30 (fu 891's planner half, the copy review, fu 872 (d), 877 F3, 886 G9; five deploys, no schema change)

A run of small rounds straight on `master`, each reproduced before it was fixed, browser-checked in the user's Chrome on the dev
server, and deployed on its own "merge and deploy".

**Touching neighbours in the corner planner (fu 891, `396f812b`, deployed `8288971d`).** Reproduced: two butt drawers set flush back
to back refused box joints (`Back meets two parts at one end.`), and side by side the re-plan refused; dovetails share the planner and
the bug. The pairing's far-face rule could not simply be reused, as first proposed: before planning a butt end sits on its partner's
NEAR face by design. `touchingNeighbours` breaks the tie instead (an end in two or more candidates keeps the ONE it is flush in; an end
left in none refuses rather than silently losing a corner), placed before the containers test so two drawers in two assemblies plan.
`flushWithFar` moved to `cornerPlan.ts`. Browser 5/5 (box joints, re-plan, dovetails, re-plan, reload).

**The owed copy review (fu 887, 882, 879, 874, 875, 659; `c5f459b7`, deployed `852e5327`).** The user's "use your suggestions": the
support check's hangs clauses name the part instead of `it`; the kept-cut note says `part`; the lipped-corners refusal reads `one corner
laps its front face and the other its back`; the kept-overlap notes print one count line per kind per end (`Two curves reach …`,
`Edge banding on two edges reaches …`); 887 and 875 approved as written. Browser 3/3; the hangs sentence reaches only Generate's
feedback, so its tests are its check.

**A still click on a gizmo handle (fu 872 (d), deployed `dd16373d`).** Reproduced two ways, not one: over the floor the click
deselected the part, and over another part it selected that part (R3F's ray passed through the handles, which are not R3F targets).
Older than R2. The gizmo now marks a press the controls took as a handle press and a capture-phase click/dblclick listener on R3F's
connected element stops it, the GuidePicker pattern. Browser 9/9, the guard's removal red after a reload; touch owed with fu 106.

**A mirrored whole-edge Bow (fu 877 F3, deployed `e734bb8b`).** Option A by the user's choice: `bowFields(c, part)` reads a MAX-end Bow
(what a mirror leaves) as a Bow only at the part's whole edge exactly, where it is the same wood, and keeps `from: 'max'` so an edit
keeps the stored flag; no schema, control or design-form change. Browser 4/4 (Properties, an edit, a short mirrored Bow stays a curve,
the Plans key).

**The batch planner may propose curves (fu 886 G9, deployed `db134200`).** `CONCEPTS_SYSTEM` still said `no curves`; it now names curves
and edge profiles and proposes curves on the designer's own condition. Paid check, 6 calls: a hall table asked for an arch and rounded
corners got both in two designs; a Shaker bookcase got none.

Suite at the end: 503 files, 16367 tests passed, 2 todo (the `curvesPerf` bead guard fails under the full run's load and passes alone).

## Follow-ups on master, 2026-11-30, the afternoon (fu 877 F1, F2; fu 878's limits, G-b/c/d and copy; fu 882 B-1; fu 879 S1 + C1; eight deploys, no schema change)

**Turned twins an ulp apart (fu 877 F1, `4959e247`).** A Refine echo re-stores an off-grid hole station `L − u` in each part's own
frame, an ulp apart; `linkByRole` now settles a candidate onto the representative's rows (station and inset within EPS, all else
equal, paired by nearness) only when nothing matches exactly. One paid Refine proved it in the browser.

**Untouched angle cuts to the bit (fu 877 F2, `85451160`).** The exact-angle map kept one slope per degree value; a second cut at that
angle over another run came back an ulp off. It now also keeps each cut's own depth by degree and run. The record's remedy (carry the
cuts like holes) was not taken: it would have widened the carry for a numbers problem.

**Cut-grid and chord limits (fu 878, `39990ab4`; copy `3005b9b5`).** Measured, not counted: a part's cuts cost by the grid they carve
(32 stopped dados at their own depths, 139k cells, 3.1 s), so the limits are cells, cells × cuts and cuts per part, and curve chords;
the planners needed no guard of their own. The edit banner was reworded so "Sloyd" appears once.

**G-b, G-c, G-d (fu 878, `fd659083`).** The loader judges a curve's crossing on the outline as drawn (a touch stays legal: a Bow's
crown touches its edge); `touchesPrism` is exact (a clip confirms when no plane separates), which closed the open edges beside a bore
near a miter and, through the same test, around a faulted mortise.

**Box joints at two neighbouring ends (fu 882 B-1, `5f35608c`).** Inv 61's recogniser sets aside a corner cut that belongs to the
neighbouring end, by both ends' shared depths; older files with such a part read both sets again.

**The sliver rest and the loops (fu 879, `1b416cfc`; copy `403e7ee3`).** Brainstormed, specified, planned and built natively with a
fresh final review. The sliver rule was amended three times by the user's rulings as the measurements came in: the centre of the part
and what it carries must lie past its support (a balanced pedestal top is sound), no report when the piece tips, and a vertical glue
lap is never a sliver (a face-frame stile). The loop pass is a fixed point of "held" from the floor; loops another loop explains are
its loads. Citing the overhang on the centre's side was tried in the copy pass and reverted: it changed which parts are flagged.

Suite at the end: 504 files, 16432 tests passed, 2 todo (the `curvesPerf` guards fail under the full run's load and pass alone).

## The evening, 2026-11-30 (fu 887's effort per model; stopped chamfers, fu 275, and its copy review; three deploys, no schema change)

**Effort per model (fu 887, `f256f906`).** An 8-run paid sweep said keep `medium` on both models; the user's eye found Sonnet 5.5's
`medium` table bad and its `high` good, so `EFFORT_BY_MODEL` is Opus 5.5 `medium`, Sonnet 5.5 `high`. The numbers alone would have
shipped the worse design (memory: design quality needs the user's eye).

**Stopped chamfers (fu 275, `454c5667`).** The user picked fu 275 from the feature-sized set, then said "just dive in", so the spec's
rulings are Claude's calls, listed at handoff. The angle-cuts round made a chamfer one unbounded plane; teaching every angle-cut
reader about stops (convex bodies, inv 48) would have touched far more than the profile machinery, which already had stops, the
router run-out, following, All round, faults, Plans and AI authoring. So a chamfer became an edge-PROFILE kind (45°, one `size`, no
fillet or depth), with no schema bump: every build back to the rollback floor REFUSES an unknown profile kind (which also means
rolling back past `454c5667` refuses a chamfer project; recorded). One form per wood: `chamfer-full` refuses a chamfer End to end on
a straight side (the Angles chamfer's wood) as an AUTHORING fault decided on the side's shape, never on the straight/swept
judgement, so it can never change what builds. Three things the plan got wrong were caught by the build: the chunk-1 recogniser has
to know the chamfer (straight profiles reach drawings and words as view curves), the Add menu would hide a kind whose End to end
preset faults (the preset is stopped), and the Generate converter dropped a model's chamfer by writing `fillet: 0`. The two-stage
taper half needed no code: two tapers on one face already build gentle-then-steep; steep-then-gentle is concave (fu 896).
Five subagent tasks, each reviewed, one whole-branch review (no code defects), one doc fix wave; browser check 9/9 in the user's
Chrome with one paid Refine ($0.05) that also proved the schema with `chamfer` compiles (fu 322); by eye PASSED.

**The copy review (fu 897, `007fadf7`).** The refusal gained a dash so the greyed option's reason is short; deleting an arch under
a following chamfer now names the chamfer's own remedy instead of "add it under Angles"; Generate and Refine no longer show the
model's `"angles"` field name to the person; the menu's preset says `stopped`.

Suite at the end: 506 files, 16479 tests passed, 2 todo (the `curvesPerf` and `keysPerf` guards fail under load and pass alone).

## 2026-12-01 (loose tenons, fu 674, and its copy review, fu 906; two deploys, no schema change)

**Choosing it.** NEXT named nothing; the user picked loose tenons from four feature-sized candidates, then answered "use your best
judgement" to every design question, so the spec's calls (C1–C11) and the build's rulings (LT-R1–R16) are Claude's, listed at each
handoff. fu 674 asked for loose tenons on aprons; the biscuit rounds had shown one layout serves every square butt joint, so this
round reused `buttJoints` and built **Loose tenon the joints** beside Biscuit the joints. Plumb PLAIN aprons came free (an end against
a leg's face is a butt); Add apron's own aprons are never offered, so fu 674 stays open for the Apron section's joint and raked legs.

**The shape of it.** Nothing new is stored: each half is an inv 67 mortise, and `looseTenonJoints` recognises two facing blind ones
(after `mortiseJoints`, one joint per mortise), so an older build sees two plain mortises and loses only what is derived — no bump.
The tenon is derived: a cut-list block grouped by the rounded blank, Buying pieces, and an equal-volume weight swap (a same-material
project weighs exactly as before). The planner measured first: Auto T a third of the across, h ≤ 1", W ≤ 2", and the corner rule
that shortens two mortises meeting inside one leg (centred aprons: 11/16" on the leg side). A mortise into end grain had never been
tested; Task 1 pinned it before anything relied on it.

**How it was built.** Subagent-driven, nine tasks, each reviewed. What the reviews caught: a turned-stored half swapping thickness
and width (min/max), an import from `aprons.ts` that would have looped `designCheck` through the planner graph (the clearance moved
to `mortises.ts`, the planner to its own module), cut-list rows split on exact lengths that print the same line, a leaning part
refused in biscuit words, added feature faults all worded "meets", and a per-row recogniser scan on every drag frame. The final
whole-branch review found the one real defect: the paired-mortise lock read only the part being edited, but mortises are SHARED
(inv 45), so editing an unpaired linked copy silently broke the other copy's joint (reproduced); the lock now covers the whole
storage group. The browser checklist itself needed two fix rounds (it claimed behaviour the code does not have).

**Verification.** 24 checks PASS in the user's Chrome (projects built in the page from the fixtures, the real button pressed); 18,
a mirrored instance, unit-tested only. Two checklist expectations were wrong, not the code: Buying packs the tenon blanks onto the
parts' board (no separate line), and Plans carries no Loose tenons block (as Splines and Keys). By eye 3, 13 and 24 (print) PASSED by the user the same day.

**The copy review (fu 906, `5c32002e`).** The user's "use your suggestions": skips state the need and name the part (as the biscuit
copy review did), a linked copy's mortise row says whose tenon it is (`via`), Buying got its own planing note, and the parse and
lock sentences match their reviewed siblings.

Suite at the end: 517 files, 16599 tests passed, 2 todo.

## 2026-12-01, afternoon (loose tenons named on Plans and drawn as wood, fu 904 + 909; Again and Remove, fu 901; their copy reviews, fu 912 and 913; four deploys, no schema change)

**Choosing them.** NEXT named nothing twice; the user picked from the loose-tenon residue each time (callouts + drawn as wood, then
Again + Remove) and answered "use your best judgement" to the design questions, so every call is Claude's, listed at each handoff.

**Named and drawn (fu 904 + 909).** The Plans key reads a loose pair through the slot-callouts lookup (`slotJointKeys.ts`, kind
`loose-tenon`, family `mortise`): `Loose tenon, 1 mortise 1/4" × 2", 1-1/16" deep`, this part's own depth, as `Splined miter, 3 slots …`
names slots. The viewport draws each joined mortise's engaged wood (`looseTenonHalves`) inside its part, as keys are drawn, so explode,
X-ray and the section follow; each half fills its own mortise flush (a one-wood joint then reads as plain end grain in explode, which
the user approved by eye), and a section shows a void (the through-splines C12 ruling). Measuring found the real cost: a tenoned-apron
stool with no loose tenon paid about 2 ms a drag frame, nearly all `mortiseJoints`; an EXACT geometric pre-check in `looseTenonJoints`
(`someLoosePair`) took it to 0.27 ms, guarded. The copy review put the sizes thickness first, as every other mortise line.

**Again and Remove (fu 901).** Biscuit again's twin: joints found by CONTACT (a resize may have broken the pairing), Thickness Auto
kept, Width, Count and Depth re-derived (keeping the depth would re-shorten a corner on every press), a skipped joint keeps its old
mortises (the fixed point), and Remove walks the recognised pairs as well as the contacts so a lean cannot block it. A cut mortise and
tenon is never touched (C6); the claim check turned out unreachable, since Add tenon grows a rail INTO its stile and that joint is never
a contact. The builder check settled five questions before planning; the final review found the corner test ran on a carcase with no
corners, so it moved to a table whose legs the corner rule shortens, and fails under the "keep depth" mutation. The copy review
shortened the button to `Loose tenon again` and put the two refusals in biscuits' reviewed words.

**Verification.** Browser checks in the user's Chrome: callouts 7 PASS; Again and Remove 4 PASS (the hand mortise-and-tenon check
covered by tests). Each final review: no Critical or Important; minors recorded (fu 910, 914).

Suite at the end: 523 files, 16649 tests passed, 2 todo (`curvesPerf` fails under load and passes alone).

## 2026-12-01, evening (Dominos as bought hardware, fu 899, and its copy review, fu 915; the DF 700 sizes, fu 916; the two Domino skips, fu 919, 920; six deploys, schemas 45 and 46)

**Choosing it.** NEXT named nothing; the user picked fu 899 from the loose-tenon residue, said they own no Domino joiner but wanted it
in place, and left every choice to Claude ("go ahead with whatever makes sense"). The Domino widths were checked against Festool's and
retailers' listings before anything was written.

**Dominos (fu 899, schema 45).** A Domino is a loose tenon you BUY, so it is DECLARED, never recognised from shape (inv 55's biscuit
rule): `Mortise.domino` on both halves, one table (`dominos.ts`), one decision (`dominoOf`: both marked alike, the section matches the
table, each depth at least half the length). Its pairs leave the cut list and Buying and are counted on the Hardware list through a
marked type made in the same edit; Plans and Properties name it; its mortises are read-only. The builder check found four real gaps
before planning: the corner rule SHORTENED a mortise (a Domino cannot be shortened: the later joint is now skipped), a units switch
moved the clearance under a stored depth (the length is now the table's, never the depths'), the too-shallow check could not fire for a
Domino (its own check), and the Plans key could not see the partner (a `'domino'` kind chosen where the recogniser runs). Built
subagent-driven in six tasks; the task reviews caught Again keeping a size from a lone half (Claude had first ruled it acceptable and
withdrew the ruling: the spec governs) and a parse error surviving a Domino round trip in the panel. The final review promoted a
hand-kept size list to Important (a future size would have been dropped on load) and asked for the drawn halves and the fill to read
the table's length too. Browser check 6 PASS. The copy review named a Domino mortise by its size on every mortise line instead of a
fraction that only approximates a metric part.

**DF 700 (fu 916, schema 46).** Eight rows; the deployed 45 build's gate would have dropped their mortises, so a bump, argued on its
own harm. The Tenon select is grouped DF 500 / DF 700. Executed inline with one final review (clean, four minors recorded). The browser
check found the too-thin-across skip printing the Domino's 14 mm as `9/16"`; fu 919 and fu 920 named the Domino in that skip and in the
two too-short skips.

**Verification.** Browser checks in the user's Chrome: Dominos 6 PASS, DF 700 4 PASS, the copy rounds checked live. Every deploy
verified by curl only (bundle sha256 at the edge and in-network, the old bundle 404, CSP).

Suite at the end: 530 files, 16769 tests passed, 2 todo (`curvesPerf` and other timing guards fail under load and pass alone).

## 2026-12-02 — fu 903 and 850 closed by measurement (a reveal already works)

The user picked fu 903 (an off-centre row of loose tenons for a reveal), then "use your best judgement". Reading `sharedOn` showed
the across centre is the CONTACT's shared span, not the receiving face's; three tests then measured it (a 3/4" rail set back 1/4"
on a leg, one and two rows of loose tenons, and the same for butt biscuits, fu 850's identical premise), and mutating each planner to
centre the leg on its own face turned them red. Claude's call: close both for the reveal; keep a general across offset open by
decision until a real project needs one (no case asked for, and its direction rule is unresolved). No product code changed; nothing
to deploy. Suite: 536 files, 16869 tests, 2 todo.

## 2026-12-02, afternoon and evening (round-ended mortises, fu 898; round-edged cut tenons, fu 926; the Apron section's Loose tenon joint, fu 674's residue; loose aprons on linked legs, fu 931; the dowel Fit fix, fu 934; their copy reviews; seven deploys, schemas 48 and 49)

Two earlier rounds shipped first: round-ended mortises and tenons (fu 898 + copy review 924, schema 48, `af5cca2a`) and round-edged
cut tenons (fu 926 + copy review 928, schema 49, `918f45a9`); their records are in `docs/rounds.md`.

Then the user asked for "the next feature" and picked, from four offered, the Apron section's `Loose tenon` joint (fu 674's residue),
with "use your best judgement" on the design. Spec, a builder check (four findings folded in: the wrong exclusion helper, `mortiseFor`'s
nearer-end flags rewriting a fitted apron, the store's write path, linked legs), plan, native execution, a fresh final review. Two
findings mid-build changed the shape: a second apron at a corner leg was SKIPPED by the planner (its mortise met the first's inside the
1-1/2" leg), so the planner's fixed-existing-mortise rule (fu 922, head-on only) was widened to SQUARE meetings (Ruling T1-a; Loose
tenon the joints gets it too); and linked legs refused even when turned (the planner's step 9 needs every link-mate's mortises alike),
which became fu 931. Fit keeps the apron's mortises exactly and moves the leg's in place (flags kept); the review's one Important was a
React state write during render in the extracted `LooseTenonPicks`. Deployed `d74275f2`; the copy review fu 930 `142b8c1a`.

The user then picked fu 931 (approach 1: union and reuse in the apron path only). The builder check found the real problem: a union puts
the other leg's mortise on this one, and full-depth loose mortises from two faces meet inside a 1-1/2" leg, so the design gained a search
over the planner's typed half-depth (1/2" a side on quarter-turned legs). The final review found a mirrored link-mate's identical
mortise not reused (flags compared literally; "exact" ruled to mean the same box) and a "remove it first" refusal pointing at a mortise
the store locks (now `apronLooseInUse`, naming the apron). Deployed `73fa454d`; copy review fu 933 `41282373`. Last, fu 934's latent
dowel bug (one stored row serving both ends of a dowelled apron, Fit writing one end only) was fixed the same way as the mortise case and
deployed `4f4f9bf9`. Suite at the close: 545 files, 17054 tests, 2 todo. Owed to the user: the by-eye rows of fu 674 and 931.

## 2026-12-04 (extra joints reported, fu 942 M3; Add apron then Loose tenon the joints on linked legs, fu 940; the copy review fu 943, 944; three deploys, no schema change)

Between this section and the last, three rounds shipped without a narrative here: the Domino corner stagger (fu 932 M3), the face rule
on linked legs (fu 936) and Loose tenon the joints over linked legs (fu 938). Their records are in `docs/rounds.md` and
`docs/follow-ups.md`.

The session opened on the branch `loose-linked-extra` (fu 942 M3): a Shape's union mortise landing on an unselected part's unpaired
mortise completes a joint nobody planned, and the user's option A was to keep it and say so. The review found a definition placed twice
reporting its other copy's joint as extra (a copy shares storage, so the joint IS the planned one); fixed by comparing storage keys.
Merged and deployed `1632a444`.

The user then picked fu 940: on linked legs, Add apron the front and then Loose tenon the joints on the rest reached only 2 to 6 of 8.
Two causes, measured before designing: the union's spare mortise blocked the contact (`already joined`), and on turn-0 legs a side rail's
mortise met TWO stored mortises where fu 922 cleared only one. The measurement also showed an exact re-use rarely happens for shop-made
joints (Add apron's linked search goes shallower than Auto), so the user refined option A to "depth from the existing mortise": a spare
is re-used on a one-to-one box match, its stored depth adopted when the joint is on Auto and the stored one is no deeper, a typed depth
matched exactly. fu 922 now clears several mortises. That changed Add apron itself (its linked side aprons now plan at Auto, deeper end
mortises); the final review flagged it (I1) and the user accepted it, pinned. I2 found a re-using Domino joint could be staggered off the
stored mortise it re-uses, with a skip naming the wrong cause; fixed with its own sentence. Order A now matches order B, 8/8, leg
mortises identical. Browser check 3 PASS in the user's Chrome; deployed `94356b81`.

Last, the copy review: `through linked parts` for the extra tail, with a selected part, then an unlinked one, first (a test case where
the rail was neither selected showed "selected first" alone could not give the user's "rail first"); the different-mortise skip names
its link and the two fixes; the re-used Domino skips tightened. Deployed `8746c3a1`. Suite at the close: 548 files, 17138 tests, 2 todo.
Owed to the user: the by-eye rows listed in CLAUDE.md's NEXT line.

## 2026-12-04, afternoon (Loose tenon again over linked parts, fu 941, and its copy review, fu 945; one deploy, no schema change)

Nothing was queued, so the session opened on the ask-first list; the user picked fu 941 (Again refused on every table joined over
linked legs). A spike before the design showed the follow-up's stated worry did not occur (a Shape's mortise ids strip from every
user) and found the real one: on linked legs ONE stored mortise can serve two joints, so a partial or typed Again silently broke or
re-marked another joint (quarter-turned, 8 joints became 6; a picked material changed two mortises with all 8 still recognised). The
user picked "keep and name" over a whole-action refusal, then "use your best judgement". The advisor's push to judge by EXACT twins
(the recogniser cannot see a material, depth or ends change) and to measure Add apron tables before pinning shaped the rule.

The build found a second silent bug: Again stripped only the parts at its joints' contacts, and `writeBackParts` regroups a Shape's
users by their lists, so a partial strip SPLIT the link (turn 0, typed: 1 Shape became 2); spike 2's "nothing broken on turn 0" had
been an artefact of that split. Again now strips every user of a touched Shape, keeps a joint whose stored mortise is a kept joint's
(the closure: the mixed-ends and mixed-material linked rails needed it), keeps one whose re-plan would leave a guarded mortise (an
outside loose half, a cut tenon's) without an exact twin, checks the link on the original, and judges `extra` against the pairs
before. `noUnion` went. Every guard but the unreachable link post-condition was mutation-tested.

The final review (1583 matrix runs, 2422 unlinked parity runs: no difference from master) found one Important: my claim that Auto
keeps nothing was false on turn-0/180-turned tables, where a rail re-planned alone comes out deeper than the evenly shortened shared
mortise and is kept; pinned and documented. The copy review (Claude's calls): `it shares a mortise with A – B through linked parts;
select that joint too, or unlink <part>`. Browser check 4 PASS in the user's Chrome. Merged `56916e03`, deployed `index-BIZ_MasI.js`.
Suite at the close: 548 files, 17164 tests, 2 todo. Nothing owed for this round.

## 2026-12-04, evening (jest-dom 8, fu 890; typed double rows on linked legs, fu 942 I2; one merge without a deploy, one deploy, no schema change)

Nothing was queued; the user picked jest-dom 8 from the ask-first list, now two weeks old (D18). Its own Vitest 5 entry
(`@testing-library/jest-dom/vitest`) replaced the local `src/vitest-jest-dom.d.ts`; dropping the new entry without the shim broke the
typecheck with 1156 errors, so the entry carries the matchers. The bundle did not change, so it was merged (`87f337dd`) without a
deploy. `npm audit` was no longer 0: a new Windows-only advisory on the already-locked `cross-spawn` 7.0.6 (eslint, drei's
`cross-env`), fix 7.1.2 eligible 2026-12-13, recorded as fu 946.

The user then picked fu 942 I2 (Rows typed 2 on linked legs joined fewer than unlinked). A probe matrix narrowed it: only turn-0 linked
legs, shop-made, lost joints (2 vs 4), and it showed something broader, that typed double shop-made rows lose every side rail at a
corner leg even UNLINKED (fu 947). The first idea, pre-skipping what the unlinked plan skips, came from the spec's own "standing alone"
principle; the advisor predicted, and a measurement confirmed, that it breaks quarter-turned legs (4 → 2: the survivors land on adjacent
local faces). The real cause was in step 7: `short` is a minimum over every pair, but the check blamed the first failing pair, so a
side rail's corner made the head-on FRONT pair fail and the front joint was skipped. Blaming the pair that SET the depth fixed turn 0
but, on a 1280-case matrix, lost 4 cases (quarter-turned, mixed per-joint rows, reachable only through Again). The user picked "best of
both": with a Shape user selected and anything skipped, plan again with the new blame and keep whichever joins more (a tie the first):
100 cases up, none down, unlinked byte for byte. Three mutations survive (the C9 link, the tie, the Shape gate), each a guard no
measured case separates; the fresh final review agreed and found nothing Critical or Important. Browser check 1 PASS in the user's
Chrome (after a tunnel drop); merged `e0b24e46` and deployed `index-BoIboB9H.js`. Suite at the close: 548 files, 17169 tests, 2 todo.
Owed to the user: fu 942 I2 row 2 by eye, with the rest of CLAUDE.md's NEXT line.

## 2026-12-05 (typed double shop-made rows at corner legs, fu 947; its copy review, fu 948; two deploys, no schema change)

The user picked fu 947 (Rows typed 2, shop-made: a four-rail table joined 4 of 8 even unlinked) and option 1, "stagger shop-made rows
as Dominos are, and narrow Auto-width tenons when needed", and decided fu 929 M2 ("keep it"). Spec and plan, then subagent-driven
execution. `shopStagger` tries three tiers at a square corner whose later joint is typed 2: stagger at full width (judged at the
UNSHORTENED depths: at shortened ones nothing meets and the first scratch attempt found no shift), then narrow the later joint, or both
joints to one width, by even grid steps, the larger smaller width winning. Task reviews caught mouths off the grid when two widths sat
an odd number of steps apart (tier 3 gated `evenApart`) and a stored Domino slipping past the shop-made rule. The final whole-branch
review found the one Critical: narrowing a LINKED rail's joint left its mouth off its Shape-mate's, and the union kept both (joints
master made skipped, unpaired mortises). Narrowing is now never applied on a part whose storage is shared; tier 1 stays on linked rails,
measured orphan-free in 132 cases, and the user confirmed it ("keep linked rails moving without narrowing"). Unlinked tables join 8 of
8 from 3" to 12" rails; Auto, Rows 1, Dominos, head-on and linked legs are byte for byte as master (snapshots taken before the change).
Two fu 942 I2 pins that recorded the unlinked 4 of 8 were changed by ruling. Browser check 3 PASS in the user's Chrome (after a tunnel
drop); merged `2aa5fa0b`, deployed `index-nS1m9yVk.js`.

The user then picked the copy review, fu 948, and a CLAUDE.md trim. They chose "split by cause": the skip now says whether narrowing
was tried, the Width was typed, or a shared part blocked narrowing; a tilted blocker or nothing to clear keeps the pre-947 words (a
defensive branch: 0 hits in a 792-case matrix, untested). And "rail-first everywhere": a stored joint is named end part first, as a
planned one is, in the Domino words too (pinned, mutation-checked). CLAUDE.md went from 60.5KB to 59.8KB by pointing at the owed index
and condensing one linked-legs sentence of inv 71 (its full text unchanged). Merged `50a368e5`, deployed `index-BKya8SbR.js`. Both
deploys' suites had one failure, the curvesPerf timing guard, 34/34 alone. Suite at the close: 549 files, 17202 tests, 2 todo.
Owed to the user: fu 947 rows 4–5 by eye (the dev projects `Shop corner stagger 8in/4in (fu 947)`), with the rest of the owed index.
Ask first next: 949 (Rows 1 and Auto), 950 (head-on), 951 (linked legs).

## 2026-12-05, later (linked parts at a typed-2 shop-made corner, fu 951; BUILT on `linked-corner-stagger`, not merged, no schema change)

The user picked fu 951 (a linked framed table with Rows typed 2 and shop-made loose tenons joined 4 of 8 where the same table
unlinked joined 8) and approach 1: fu 936's face rule for shop-made typed-2 joints on Shape users, and one narrowed width per linked
set where the offset does not fit. A reverted spike (`docs/superpowers/plans/951-spike/`) first measured the cause at 9"–12" rails
(Auto's two tenons per row fill the run, so the unlinked plan joins only by narrowing, which a shared part refused) and then searched
widths over plan outcomes: every linked arrangement 8 of 8, fault-free, no stray mortise, at the unlinked plan's widths. The product
rule is closed form; the spike was a measurement only. At the builder check the user ruled "always offset": the thickness-face joints
move whether or not anything meets them, so every link-mate agrees whatever the order of actions.

Five tasks, subagent-driven. Task 1 snapshotted master's linked Rows-Auto, Rows-1, Domino and definition plans (the definition-copies
table turned out to be master's refusal). Task 2 added a gate, Q6, against a tier-1 shift into a definition's copy. Task 3 widened
the face rule (linked 8" × 1-1/2" rails: 4 → 8). Task 4 built the set width, and took five fix rounds, each found by a reviewer's
layout scans against master: (1) a 2-5/16" front with 7"–8" sides put the side joints into the front mortises, because the two Auto
widths sat an odd number of grid steps apart and no single width kept every start on the grid: one nominal width, each member on its
own parity; (2) a front and back of different widths gave a set no width passes, and offsetting it anyway skipped more than master
(2 against 6): such a set stays centred, fu 936 I1's fallback extended; (3) a second action was judged against planned entries only
and offset into the first action's stored mortises (2 + 0 against 2 + 4; Again 0 against 4): stored square mortises block, and a
joint whose centred entries already match fu 940's spares (`keepsSpare`) is planned as before; (4) a tilted stored mortise slipped
past the square filter, now fails the set; and the sides joined FIRST were offset UP into a narrower front rail's place, 320 layouts
fewer than master, with no lever inside the spec; (5) the controller ruled the shop-made offset DOWN a vertical run (`faceDir`; the
user's ruling was "always offset", the direction was the spec's detail), and every scan went to 0 fewer than master. Task 4 also
carried an accepted deviation (sets not yet decided are coupled at their own width, and test (iii) checks the Shape-mate clearance).

Task 5 reversed Q6. Pinning a cross-boundary layout (side rails one definition placed twice, 8") showed the gate cost joints (4
against master's 8): master either kept a definition's copies consistent or refused the whole action, so the "latent gap" premise was
false. The controller removed the gate; definition copies planned master's plan on the 84 layouts measured then, which did not cover the linked-leg layouts the final review found (below). The same task found the
known gap: the sides joined first, then a 9" front with a narrow back, joins 4 + 0 against master's 4 + 2 on 10 layouts (6 against 2 in
one action), the mirror of round 4's case. Any fixed direction loses some order (up lost 320, down loses 10); it is pinned as a KNOWN
GAP and recorded as fu 953. Recorded too: definition copies (952), tenons narrower than master at equal counts because test (ii)
judges at full depth (954), the centred fallback kept although dropping it joins more (955), odd-sixteenth widths off the grid on
master too (956). Docs: inv 71 gains the fu 951 clause; the spec gains *Amendments during execution*. The browser check is written,
not run; the merge, the browser check and the deploy each wait for the user's yes.

The final whole-branch review found one Critical and one Important. Critical: the same definition (side rails placed twice, turn 0
and 180) on LINKED legs planned fewer than master: on linked or 180-turned legs the 8" turn-180 table refused the whole action where
master plans 4, and on quarter-turned legs 3"–9" turn 180 planned 2 against 4. "Exactly master's plan" had not been measured on
these layouts. Two causes: the face rule's predicate had no definition-copy exclusion (the set step and test (iii) did), and test (ii)
saw only the set's own unshifted entries, not planned joints left centred outside every set. The fix wave applied both of the
reviewer's fixes; the six scans and the reviewer's probe then showed 0 fewer than master (except fu 953's known gap, unchanged),
with one layout past master (quarter-turned 8" turn 180: 6 against 4, accepted), and definition copies are documented as AT LEAST
master's plan. Important: after a Rows Auto plan, Loose tenon again re-lays the linked-leg mortises (stored rows read as typed 2);
accepted, pinned and recorded as fu 957, because the stored document cannot tell Auto-doubled rows from typed ones.

**fu 957, Again keeps each joint's face placement (2026-12-05, branch `again-face-placement`, no schema).** Loose tenon again with Rows Auto
re-laid linked-leg mortises because the stored rows read as typed 2 and fu 951's face rule fired. The planner now asks `faceRuleFor`, only of
shop-made joints entering a Shape user's `thickness` face; Again answers with `faceOffset`, which compares the mean stored station along the
run with the mean centred station. A joint stored centred is re-planned centred and joins no linked set. The plan's any-side station measure
broke the reverse flow (width-face joints sit centred but are narrowed by their set), hence the asking scope; the per-station measure read a
typed-Count plan as offset, hence the mean. The Auto-then-Again scan (5,184 layouts per flow): 3,040 (Auto flow) and 4,032 (reverse flow) left as stored by Again (Auto flow: the same set as master), 0 fewer, 0 faults, 0 strays.
The final review found a second Again moving mortises with no user change (another corner's union mortise inside a contact skewed the
mean); `faceOffset` is now handed the joint's own recognised halves (all of the contact's when none is recognised), and Again run twice is a no-op.

## 2026-12-06 (fu 957 merged and deployed, no schema change)

fu 951 had been merged and deployed on 2026-12-05 (`ef0931af`, `index-CYxD3O61.js`), with browser rows 1–5 PASS and rows 6–7 (X-ray) owed by eye. The section above was written before that merge. fu 957's browser check ran in the user's Chrome on duplicates of `fu 951 check 8in rails` and `fu 951 check 4in rails`: 2 PASS, plus an extra row (the typed-2 4" table, Again on Auto: unchanged). On the user's "merge and deploy", master merged `again-face-placement` as `cc8f1208` and deployed it as `index-DU6wH24Z.js`, CSS unchanged. It was verified by loading only: `200` on `/` and a deep route in-network and at the edge, the bundle hash at both, and the edge CSP.

## 2026-12-06 (fu 952 and 953, branch `corner-skip-readmit`, no schema change)

The user picked 953 + 952 from the ask-first set and left the method to Claude ("use your best judgement").

**fu 953.** A trace of the sides-first gap showed that step 7 skipped the back rail's joints for meeting the front's PLANNED mortises in the leg union. Step 8 then skipped the front's joints for meeting the sides' STORED, offset-down mortises, so the back joints were lost for a joint that did not survive.
- **The rule.** A joint skipped at step 7 only for meeting a planned joint now records that joint, and is re-admitted when that joint is skipped. A blamer is always earlier, so the loop still ends.
- **Rejected.** The other remedy fu 953 named (choosing the face rule's direction per face) cannot see a front rail that has not been joined yet.
- **Spike, before the spec.** About ten lines, reverted: the 24 gap rows became master's 4 + 2.

**The scans.** fu 951's probe was extended with a Rows option and a definition-copy mode, then run on master `50a368e5`, production `cc8f1208` and the branch.
- **Against production:** 43,904 layouts, 0 fewer, 0 faults, 0 strays, 176 more where the gap was, 6 more under Again.
- **The narrow restriction is unobservable.** Re-admitting also after too-shallow or tilted skips gave identical results everywhere. It is kept on the spec's reasoning.
- **The retry key is kept.** 944 Rows Auto layouts re-admit an Auto-doubled joint whose retry key stays. Withdrawing it changed nothing measured.

**fu 952.** Dropping test (iii)'s definition clause planned 4 → 8 on translated copies, but turned 16 turned-copy layouts from production's 4 into a refusal of the whole action. By the spec's rule the clause stays, and a guard test pins it.

**fu 958 (new).** The definition-copy mode found that production already refuses 272 layouts master planned. They are mostly the front and back rails as one definition with a turned copy, on linked or turned legs. fu 951's probes had only made the SIDE rails a definition. A bisect places the cause in fu 951 B (`ffe441ab` onward, with the sample layout flipping at `ab491f67`). It is recorded as fu 958, ask first. The branch leaves it exactly as production.

**The final review** (a fresh reviewer, 2026-12-06) found no Critical issues and two Important ones.

- **I1, Domino corners.** A Domino pair could carry the re-admit flag. Dominos are now excluded: a Domino probe of 40,320 layouts never reaches the case.
- **I2, the Rows Auto Again flows were never scanned.** Scanning them turned up a real regression in the reverse flow (a typed-2 plan, then Loose tenon again on Auto): 24 quarter-turned layouts ended with 2 joints where production has 4.
  - **The cause.** The first plan joined the same count but a different pair. A re-admitted earlier joint won a corner that production gave to a later one. Running production's Again on the branch's table, and the branch's Again on production's, showed Again was not at fault.
  - **The fix** (the user chose to diagnose and fix it) reuses fu 942 I2's rule. Plan without re-admission first; try it only when it would fire; keep it only when it joins more. A tie keeps the first plan.
  - **The result.** The final scans (57,344 layouts) are equal to production everywhere except the 176 sides-first rows that now plan more.

## 2026-12-06 — a turned definition copy's mortises agree in any order (fu 958; fu 952 closed)

fu 958 began as a regression fu 953's scans found: since fu 951, production refused 272 layouts master had planned. In those layouts the front and back rails are one definition, and the back copy is turned.

**Tracing it** across the bisect commits and master showed two things.
- **Master's "plan" at Rows 2 was partial.** It skipped every definition joint before step 9 and joined the other rails alone.
- **The refusal itself was older than fu 951.** Master refused the same layouts at Rows 1. Dumping step 9's lists found the cause: both copies planned the SAME mortises, listed in opposite order. `oneTargetPerGroup` compared them position by position, and mortises are stored unsorted. A turned copy meets its joints end-reversed, so its list came out reversed.

fu 951's down offset only made the Rows 2 joints reach that check. The other four planners write sorted lists, so the bug was loose tenons' alone.

**The fix** matches copies as a multiset. With it in place, fu 952's clause turned out to have been kept only for the same false refusal. Re-measured, dropping it planned more and never fewer, so it was dropped by fu 952's own spec rule.

**Results.** Against production, 1,748 layouts go from refused to planned and 80 gain joints. Everything else in 56,852 scanned planned layouts is equal, with no faults or strays.

**What's left.** Quarter-turned legs with a turn-0 copy still refuse, correctly: the corner rule leaves each copy a different end. That is recorded as fu 959.

## 2026-12-06 — corner tiers for single-row joints and head-on pairs (fu 949, 950; merged `e702b135`, deployed `7e92982b`)

The user picked fu 949 and 950 together and ruled **A**: the tiers run only where a joint would be skipped today, so every plan that joins today is byte for byte unchanged.

**What changed.** fu 947's tiers (stagger the later joint at its width; narrow the later joint at Auto width, then stagger; narrow both to one width, then stagger) now also run for Rows 1 and Auto corners and for head-on pairs. A table on 1" legs with 3/4" × 4" aprons goes from 4 joints to 8 (1-1/8" tenons at full depth); a 3/4" divider with shelves both sides goes from 1 joint to 2 (1-3/4" tenons offset 1-13/16").

**The gates that keep rule A.** Never an Auto-doubled attempt (gate 1), never a single row C10 would retry (gate 1b, reading `c10RetryJoints`, the one home of that set), and `squareOrHeadOn` as the one corner test in `shopStagger` and clause (b). A single-row joint skipped for no room keeps its readmit flag (fu 953's carry). New skip words for single rows and shared parts (`looseTenonText.ts`).

**Evidence.** Scans against production: the 953 harness (13 runs), the matrix (1,260 layouts), the table diff (4,008) and the widened head-on scan (4,500): 0 fewer, 0 planned→refused, 0 faults, 0 strays. The final review found no Critical; its fix wave recorded the head-on scan and pinned Fit's refusal. Browser check rows 1–3 PASS in the user's Chrome.

**What's left.** Again on one side of a staggered head-on pair in a thin post keeps the old joint: the other mortise's floor sits inside `faceBlocked`'s 1/8" probe, which is never widened (fu 962, record-only). Copy review 960, test (iii) 961 (ask first), untestable guards 963. X-rays by eye owed.

## 2026-12-06 — linked-set width (fu 954, 955, 961; merged and deployed `ba550313`)

**Approach.** The three were ask-first follow-ups about fu 951's linked-set width step (`setWidth`) being too conservative. The user picked "measure each named remedy, keep only what never does worse", then "use your best judgement". A spike ran each remedy in its own `git archive` tree against production on the 953 harness (43,904 layouts) and a new mixed-rows Again probe (7,840 layouts: two actions at different Rows, then Again on Auto, the only way one action mixes typed 2 and single-row joints), with hit counters proving each change was reached and a comparer that flags width changes and, later, per-rail joint changes.

**What the measurement found.** fu 954's named remedy (judge test (ii) at step 7's shortened depths) changed nothing anywhere. Tracing its own example showed no test failing at all: the search STARTED at the set's smallest Auto `W`, and `at`'s parity put the wider members a step under it. Starting at the largest `W` widened 1,568 layouts at the same joints on the same rails (the user approved the rule A call: it changes 280+ layouts that join everything today, only wider). fu 955's plain drop was already known to break rounds 2 and 4; the conditional form (a set failing only (iii) takes the widest width passing (i) and (ii)) gained 31 layouts and lost none, at narrower tenons ("keep 955"). fu 961's gate, opened, was reached hundreds of times and changed nothing: every set it reached then failed (iii)'s Shape-mate clearance.

**Evidence.** Branch tip byte-identical to the spike's combination on all 15 runs; against production 0 fewer, 0 narrower at equal joints, 0 rail swaps, 0 faults or strays. Mutations on both changes turn tests red (the (ii) guard by the rounds-2/4 pin). Browser rows 1–2 PASS on the dev server. The final review found no Critical or Important; its three minors are fu 964.

## 2026-12-07 — a skip on one definition copy skips every copy (fu 959; merged and deployed `e96c8701`)

**Approach.** The user picked fu 959, then "use your best judgement". On quarter-turned linked legs with the front/back rails one definition placed twice at turn 0, the corner rule skipped a different END on each copy, and step 9 refused the whole action because the copies share one stored board. The named remedy was measured first: an EAGER class skip (every skip also skips its twins) cleared the layout but re-ordered and re-worded plans that work today (fu 951's byte-for-byte snapshots), so it was rejected. The LAZY form was kept: the step 7–8 loop runs as before, and only once it settles is the first live joint with a skipped twin skipped too, through `skipTaken` (so fu 953's re-admission and termination argument hold unchanged).

**What the review found.** The first key compared twins in WORLD face coordinates, so a mirrored copy's contacts read reflected: on the reviewer's carcase placed mirrored and plain, the plan fell from 6 joints to 4 (C1). Twins are now keyed in the STORED frame with a tolerance (which also closed M3's rounding ties), pinned together with a mirrored, turned positive case. M1 corrected the byte-for-byte claim to "per pass".

**Evidence.** Against production every scan equal except refused → planned (`defs` 204, `defsr1` 288, Rows Auto 344, Dominos 176, Again 204); against master 0 fewer, 0 planned → refused; 0 faults, 0 strays. Browser check 3 PASS through the store's action (latent: the selection UI cannot reach the case). Residue fu 965 (copy) and 966 (record-only).

## 2026-12-07 — the copies' skip words (fu 965; merged and deployed `53d5ab54`)

The draft `skipped with <joint>: …` stuttered after the note's own `Skipped A:`. Of three wordings the user picked `the matching joint on another copy, <joint>, was skipped, and a part's copies share their mortises (make this copy unique to join it)`: "matching" because the two copies name the joint differently, and fu 933's Make unique remedy. The full note sentence is pinned.

## 2026-12-07 — loose aprons in an assembly placed more than once (fu 931, definition copies; merged and deployed `f81a405e`)

**Approach.** The user picked fu 931's last open case, approved the short design, then "use your best judgement". Recon showed the copy refusal's only reachable case: `legRefusal` already refuses legs in two containers or through a mirror for every apron kind, so what remained was both legs inside one placement of a copied assembly, where dowel aprons already put the apron INTO the assembly. A spike with the refusal lifted planned every layout through the first placement (16 joints, fault-free, no stray) but refused through the second, at x 60, even unturned.

**What the measurement found.** The cause was a pre-existing production bug, wider than copies: `loosePlan` inserted the apron, built at its WORLD position, into its container with `insertItems`, which reads it as LOCAL, so a loose apron in any assembly placed off the origin refused (`wouldn't sit flat`). Now inserted through `insertAtWorld` (insert, then set through `mapWorld`, as the store writes it). The planner's world also held the other placements' new apron, which the note builder dereferenced; new parts are skipped there and in the union's fault loop. The final review found no Critical; its Important (I1) was that Dominos on unlinked copies refused the second pair of aprons (8 of 16), since a part whose storage another shares is never staggered; copied legs now take the Shape users' face rule (fu 936), 16 joints in either add order.

**Evidence.** Pins for every turn, mirror and link of the other placement, the second placement, the off-origin assembly and the Domino orders, each red under its mutation; suite 17305 + 3 todo; browser check 3 PASS through the store's `addApron` and `fitApron`, plus the I1 re-run. Residue fu 967 (record-only). The ask-first list is now 905 alone.

## 2026-12-07 — the single-row no-room words and Again's false kept tail (fu 960, 964 (a); merged and deployed `f8845666`)

The user asked for the next follow-ups and picked the copy review. Before drafting, each named remedy was treated as a hypothesis and measured: a typed 3/16" Thickness joins all 8 on the 1" legs' 3/4" × 2" plumb table (Auto stops at the table's 1/4"); from a typed 2" Width only 1-1/8" or narrower joins, and Width Auto finds 1-1/8" itself; unlinking shared aprons joins at 3" and 4". The words now name the panel's fields and say what must be typed; the shared clause takes a semicolon in both variants.

**Evidence.** fu 964 (a) was listed as a copy question; a probe found it FALSE. Rail 3 – Back right, skipped by the plan, has no loose tenons; Again reached it through Rail 2 – Back left's half in the side rails' Shape and said `its old loose tenons are kept`. The tail is now gated on a recognised pair of the joint's own (`ownPairs`); the closure names the part shared through. Excluding such contacts from Again was measured too: it re-makes 7 of 7 on fu 955's layout but breaks fu 951's, 953's and 957's pinned rulings (one table 4 → 2 joints), so it is fu 968, ask first. Three mutants (tail always, the old closure words, the wrong through part) each fail.

## 2026-12-07 — Again never keeps a joint through a borrowed or lone mortise (fu 968; merged and deployed `7f874c76`)

The user picked fu 968, approach 1 of three, and ruled on fu 957's reverse flow ("join the extra one"). Loose tenon again made a job of a contact the plan SKIPPED whenever a mortise showed there, which on a Shape user is often another joint's half (borrowed); its skip then kept the real joint. The throwaway that left such contacts out broke fu 953's gain (4 → 2), so the picked rule keeps the contact but lets it hold nothing.

**Evidence.** A 13-run scan (23,460 layouts, `docs/superpowers/plans/968-scan/`) against production: 0 fewer, 0 refused, 0 faults, 0 strays; 678 tables Again over a fresh plan used to re-lay are kept exactly; 355 join more; 438 re-lay a kept table at the same count (Auto re-derived, approved with the spec); a second Again moves only 25, which climb then settle. The spec kept a lone half holding; its mutation survived, and a lone-half search (7,168 layouts) found that clause only ever re-made less (24 layouts: 0 → 2 joints, 4 strays → 0 without it), so it was dropped (B1), byte-identical on the main scan. Final review (opus): no Critical or Important; six minors (comments, the inv 71 wording, the plan's pointer, the scan README) fixed at the user's ask. Residue fu 969 (record-only).


## 2026-12-07 — joinery tolerates tenons and mortises (fu 905 round 1, fu 722; built on branch `joinery-tolerates-mortises`, not merged)

The user picked fu 905 and split it in two rounds (option 1), then handed the how to Claude ("use your best judgement"). A single stored mortise or cut rect tenon anywhere closed Add joinery, Repair and a joined Refine to the whole project (`rectJointRefusal`), so anyone who loose-tenoned an apron, added an apron with tenons or used Loose tenon the joints could no longer ask the AI to join the rest. Round 1 removes that refusal and leaves such parts ALONE; round 2 (joinery choosing a loose tenon) depends on it and stays ask first.

**What.** recipes' local `jointed` takes `hasRectTenons || hasMortises` beside `cornerJointed` (never widened itself, inv 56), so every existing grow, rabbet, trim and half-lap site skips or refuses such a part in a new sentence; featureZones' mortise rule, written in the apron tenons round and unreachable until now, keeps pockets and trims off mortises; `narrowSites` fixes a contact already joined by a recognised loose pair as butt, never sent or priced, with its own note, for `runJoinery`, the estimate and the dialog alike.

**Rulings during the build.** Task 1 found that a trial D2 skips rules nothing out, so a grow site on a left-alone part would have been sent and only skipped after the paid call (the spec's anti-goal); ruled: a PRE-CALL rule in `featureAllowed` for an ENTERING part with a tenon or mortise (a new word, `tenons`), and in Task 3 a `GROWS_OR_MOVES_E` table checked over every kind at compile time, so a future pocket-only kind is decided there rather than ruled out silently. Box-jointed and dovetailed entering parts keep their post-call skip (recorded, fu 970). Task 2 found a loose site the finder itself offered only butt (a receiver under 1/4") would still be sent; closed with run.ts' `sent`. The dialog's site list keeps loose sites (only the estimate and the call drop them).

**Evidence.** Task 4 pinned Refine's `GATE_REFUSAL` and Repair's `REPAIR_REFUSAL` for a part joinery grew and a mortise was later added to, and measured them with D2's widening reverted: Refine's gate then passed with the mortise 1" off. The spec's premise ("`resizeEnd` does not rebase mortises") was stale since fu 721; the real gap was the read-back's own `resizeAt`, documented as `resize`'s exact inverse but re-anchoring neither mortises nor face biscuit slots, and `sameJoined` compares neither. Fixed and pinned at the `readJoints` level; re-measured, the round trip is exact, so both refusals are now conservative rather than protective. Every plan-supplied fixture was mutated: the brief's tapers fixtures made no site at all (rewritten with plain parts so the run could fail), and its old Refine fixture was refused by the gate for its lone hand-cut dado, not by D2 (a real joined Refine was added). A property case adds a mortised receiver to the `table` family. Browser check owed (one paid run); copy review fu 972; residue fu 970, 971.

**Shipped.** Merged `19076c3b` (`--no-ff`) and deployed 2026-12-07 on the user's "merge and deploy", before the copy review (fu 972) and the browser check, both still owed. Merged tree 17355 + 3 todo across 555 files, build clean; `index-DjIEcNqp.js` (CSS `index-BhmzVexx.css` unchanged) served in-network and at the edge, sha256 matching `dist/`, the old `index-DmWi5_i5.js` 404s in-network, edge CSP `connect-src 'self' https://api.anthropic.com`, the edge bundle carries `already joined with a loose tenon`. Curl only. No schema change: rollback to `7f874c76` free.

**Copy review (fu 972).** The user picked the three recommended wordings: one left-alone sentence by kind before and after the call (closing fu 971 (a)), `already loose-tenoned.`, and the unjoined Refine note naming the kind. Merged `b93e5fba`, DEPLOYED 2026-12-07 as `index-B6hM40Vu.js`; curl-verified (edge sha256 matching `dist/`, the old draft string gone from the edge bundle).

## 2026-12-07 — joinery chooses loose tenons (fu 905 round 2; built on branch `joinery-chooses-loose-tenons`, not merged)

Round 1 let Add joinery run around tenoned and mortised parts but could only leave them butt: the one joint that joins a part that must keep its length is a loose tenon, and only the Loose tenon panel made one. Round 2 lets the chooser pick it. The user handed both the why and the how to Claude ("use your best judgement", twice); every decision is Claude's call, recorded in the spec and its *Amended (implementation)* block.

**What.** `loose-tenon` is a seventh joint kind, offered at end-into-face sites. A pre-call trial of THE Loose tenon planner over the sites that offer it, on the original document, keeps it only where the planner would join (definition copies and sites without one contact are excluded first; a whole-action refusal falls back to each site alone, then the survivors together). The prompt gains one joint line and one rule of thumb, and the message says `The design already uses loose tenons.` when it does. The build runs after the box recipes: the chosen contacts are planned together through `looseTenonPlan` + `applyLooseTenons`, Auto fields, `only` those contacts; linked legs stay one Shape when the union lands only on chosen parts and are unlinked (`treeEdit.ts` `unlinkParts`, extracted from the store's Unlink) where it would land at a contact nobody chose. A skip is a note and a repair line, never a problem. A run that chooses no loose tenon writes the same document as before.

**Rulings during the build.** Task 1 offered the kind with no static threshold, and the controller ruled the trial the gate (the planner's skips are exactly its minimums). Task 1's interim test changes (calls made, notes reworded) were settled by what the trial actually decides at each fixture, not restored wholesale: where the planner withholds the kind for its own reason the 57e2dd13 expectations came back, and where it joins (a mortised left-alone rail) the new "ruled out" lines stay. Task 2 found no real whole-action refusal at a trial (four linked layouts probed), so the fallback is proved against a mocked string; the trial plans links as they stand (a link-only refusal withholds the kind; record-only). Task 3 ruled that a skip alone earns no retry (the shared repair loop stops at 0 violations), that a linked leg's union mortise away from any contact is accepted (the panel's fu 938 behaviour), that `extra` forces the unlink, and that skipped sites count in `applied` as butt.

**Evidence.** The Task 3 review found a crash: the stray guard flagged a chosen mortise whose floor merely came within a wall of an unchosen contact's face (a thin middle post, loose on one side, butt on the other), and the escalation then threw mid-run. Fixed: clause (b) is a mouth test, and an uncured linked stray is a per-site skip (`a linked part would get a mortise where no loose tenon was chosen`); a throw is kept only for a planner that provably broke `only`. Each build rule was mutated (no unlink, no `only`, either stray clause, no assertion, skips counted as violations, no trial guard, no feedback, no fallback, checks without the loose doc), and each mutation failed its test. Timing: the trial 10–25 ms per narrowing, `buildLoose` 23–101 ms on 32 parts, at most four times per run. Copy review fu 973; residue fu 974; browser check owed (two paid runs at most).

**Shipped (fu 905 round 2).** Merged `51738cff` (`--no-ff`) on the user's "merge and deploy". The merged tree's `npm run build` FAILED (`tsc -b`: a `vi.fn` mock in `RefineDialog.test.tsx` typed with no parameter, read at index 0) although the fix wave reported a clean build; fixed in `79da35c6` before deploying. 17411 + 3 todo + one timing flake (re-run green). Deployed `index-BTpYliVg.js` (CSS unchanged): 200 in-network and at the edge on `/` and a deep route, sha256 matching `dist/`, the old `index-B6hM40Vu.js` 404 in-network, edge CSP unchanged, the edge bundle carries `The design already uses loose tenons`. Curl only.

**Copy review (fu 973).** The user's picks: the unlink note `Unlinked <names>, so each keeps its own joints.` (true when every leg is unlinked); (j) left; the rest kept as Claude's call. Merged `161c8962`, DEPLOYED 2026-12-07 as `index-B8HVx-S2.js`; curl-verified (edge sha256 matching `dist/`, the draft note gone from the edge bundle).

**Browser check (fu 905 round 2).** Run 2026-12-07 on the dev server in the user's Chrome, two paid runs (about $0.02 together), PASS on all three rows (`docs/browser-verification-joinery-chooses-loose-tenons.md`). On round 1's loose-tenoned table the model chose loose tenons at all four stretcher sites (12 recognised pairs, 0 faults, nothing moved, no stray mortise). On a plain frame it chose cut mortise and tenon at all four. fu 905 closed.

**Docs audit (session close, 2026-12-07).** Two fu 973 Status lines appended to the file's end had landed under fu 974, making fu 974 read CLOSED; moved back. fu 971's last Status still said `not merged`; superseded. fu 974 (i), the final review's "inv 33 full-text gap", withdrawn: the full text already states the rule. Lesson: append a Status line by locating the entry, never at the file's end.

## 2026-12-07 — follow-ups worked autonomously (merged and deployed `61030d85`)

The user asked for follow-ups "using your best judgement, until I interrupt you"; every decision below is Claude's call, recorded in its entry. Branch `followups-2026-12-07`, no schema change.

**Code.** Refine's part-cap line now subtracts what the kept parts already use (fu 442, `keptUse`). Lean's shared-slope test compares magnitudes, so a mirrored pair reads as one (445, narrowed). BoardMesh now keys a mortised part's meshes, and any slotted part's lines, on `bandReadSignature`: a faulted band's type edit had left the clean/faulted reading stale, wider than the entry said (724). The key and spline halves are keyed on `halvesSignature` rather than the halves map's identity; measured at 3.5–5.5 ms a frame on the keyed box before the change (814). On a Plans sheet, an edge-on mortise's lines are drawn once (723).

**Tests and docs only.** 691, 697, 702, 703, 706, 728, 729, 815. **Closed without code:** 688, 692, 725, 727 (measured), 694 (found done), 726 (pinned by later tests), 734 (working as ruled). fu 728's first closing by reading was wrong: its mutation passed 763 tests. A hand-checked world test now pins it. A test-arity error passed vitest and was caught only by `tsc -b`.

**Browser check.** The first attempt found the tunnel down; the checks were recorded as owed, not moved to headless. Run later in the user's Chrome, 3/3 PASS (`docs/browser-verification-followups-2026-12-07.md`). The live scene was read through `@react-three/fiber`'s exported `_roots` map, imported from the page's own pre-bundled dep URL. For fu 724 the dep was reverted in the browser to prove the check could fail. The Plans parse found the Side view's coincident duplicates, which predate the branch (fu 975).

**Deploy.** On the user's "merge and deploy". Merged tree: build clean; 17443 + 3 todo pass; one `curvesPerf` timing guard was red under load and green alone, and the branch touches nothing it measures. Deployed `index-C7n6BwJs.js`: 200 in-network and at the edge, sha256 matching `dist/`, old bundle 404, edge CSP unchanged. Curl only.

**Docs audit (session close).** The per-round index still read "BUILT … not merged" for 703, 706, 723, 724, 729, 814 and 815, and fu 728 had no merged mark. Inv 15 (full and condensed) and the module map lacked the two new memo keys, `onceOnSheet` and `keptUse`. All fixed.

## 2026-12-08 — follow-ups sweep (merged and deployed `54b44527`)

The user picked the small-fix sweep from four options (the others: joinery tolerating more features, fu 970; X-ray holes as holes, fu 830; a ruling on fu 970 (d)). Branch `followups-2026-12-08`, no schema change.

**Code.** fu 910, measured first: the loose recogniser ran up to three times per drag frame on one document (the Viewport's halves, Properties' locked mortises, the selection weight). `looseJointsOf` caches it per STORED document object; planners stay uncached. A tree document flattens in 0.03 ms, so the stored-document key serves linked legs too. fu 443, by the user's ruling: a model placement named like a kept root part is dropped and listed as replaced (it was renamed, unreported). fu 744: no negative shoulders line beside a size refusal or a kept fault.

**Tests and docs.** fu 911 (c), (d), (f): a loose-tenoned block under a screwed cleat reaches N1-d's inner-top path (mutated: red, with the dowelled twin); the store's skip notes pinned whole; the gesturing gate. fu 975 closed by measurement: the coincident hidden lines are distinct edges projecting onto one line, as in every drawing (an assembled stool has 81 doubled pairs in Side view); the evidence it does not show on paper is the user's real print (fu 345), not an argument about dash phase. The first closing wording was corrected after the advisor's review (it claimed the hidden-over-hidden case was unseen; it is common).

**Browser check.** The first attempt found the tunnel down; recorded as owed. Run later in the user's Chrome, 3/3 PASS. Lesson: an `import('/src/store/store.ts')` from the console gets a SEPARATE store instance under Vite's HMR (`?t=` query); import the exact URL the page loaded (`performance.getEntriesByType('resource')`). The selection weight sentence rounds too coarsely to show the fills, so it was compared as raw `selectionWeight` numbers.

**Deploy.** On the user's "merge and deploy". Merged tree: build clean; 17450 + 3 todo pass, the one red the `curvesPerf` timing guard under load (34/34 alone, twice; the branch touches nothing it measures). Deployed `index-DWaH02V5.js`: 200 in-network and at the edge (`/` and a deep route), sha256 matching `dist/` (2d6aee987d2e68d8…), the old `index-C7n6BwJs.js` 404 in-network, edge CSP unchanged. Curl only.

## 2026-12-08 — X-ray hole voids, fu 830 (merged and deployed `52e13a86`)

The user chose fu 830 next. Asked what a hole the camera cannot see should look like: "the holes as faint voids I can see through the wood". Three approaches were offered; the user picked A (ghost bores drawn only where the part's own wood is in front) and holes only. Spec and plan by Claude; executed inline at the user's pick, one opus review at the end.

**Planning corrections, before code.** The spec's first call, a ghost shrunk a hair inside the bore, would have z-fought: at 100" with the near plane at 0.1, a 24-bit depth buffer resolves about 0.006". The ghost instead reuses the real walls' rings with a -1/-4 polygon offset (the spline halves' precedent). The spec's claim that a breakout hole's void in air is "invisible by construction" was wrong (air behind the part shows wherever the part's wood is in front), so such a hole gets no void.

**Build.** `holeVoid` (beside `cutHoleRims`) gives a hole's void as convex pieces from the rims' own ring arrays; `holeVoidGeometry` triangulates them. The tests use bounds from outside the code: watertight edge counts, and the n-gon prism's and frustum's own volumes. An entering bore is `holeInStock` false by design, so the first build skipped the very case the user had named (dowelled miters); `drawsVoid` admits one with no fault of its own. The first build cost 36 ms on a 42-hole side: per-triangle frame maps, then three's `computeVertexNormals` and growing number arrays. Typed arrays sized up front brought it to 3.6–5.5 ms against a 21 ms rebuild, guarded in `holesPerf` (the slow build trips both guards).

**Review and browser.** Opus review: no Critical or Important; it confirmed the ghost lands on the real walls bit for bit. Its minors: the "faulted" wording was too broad (`holeInStock` skips meets-hole), corrected; and a rim buried against a faded partner loses SM-R16's on-top cue, which became browser row 10. Browser check in the user's Chrome, 10/10 with the user's eye on the look and the resize. An incident: a frame-timing script awaited `requestAnimationFrame` from a CDP evaluate; the tab ran at 1 Hz (Chrome throttling the window), the evaluate timed out but the script kept running, resizing a test part for about two minutes. It was restored by one edit, and only the test project was touched. Lesson recorded in the check's record.

**Deploy.** On the user's "Looks good, merge and deploy". Merged tree: build clean, 17477 + 3 todo all pass. `index-DWqntaya.js`: 200 in-network and at the edge (`/` and a deep route), sha256 matching `dist/` (1de1840f96fa6c0a…) at both, the old `index-DWaH02V5.js` 404 in-network, edge CSP unchanged. Curl only.


## 2026-12-08 — Joinery tolerates slots, fu 970 (merged and deployed `f3376465`; copy review `42c56db6`)

The user took fu 970 next while clearing the backlog ("no specific piece … use your judgement"). Of the options laid out they picked **plan A**: lift the spline-slot, key-kerf and face-biscuit-slot refusals on fu 905 round 1's pattern, plus round 1's residue (a) and (c); and **option 2** for residue (d), so a joined Refine may re-cut a kept part's joinery pockets while box-jointed and dovetailed parts stay strict. Lean and compound end cuts stay refused by decision; round tenons moved to fu 460; residue (b) stays record-only. Spec and plan by Claude; executed subagent-driven, 8 tasks, at the user's pick.

**Build.** T1 the read-back compares stored features (`sameStoredFeatures`: ids ignored, numbers within `GATE_TOLERANCE`); T2 slot regions in `featureZones` through each family's ONE reader (judged lenses, a null reader the whole stock box); T3 recipes' local `jointed` and the pre-call `leftAlone` widened, with `slotJointText.ts`; T4 `narrowSites` fixes an already-biscuited contact as butt, unsent and unpriced; T5 the three refusals deleted; T6 residue (a), `cornerJointed` in the early gate and the pre-call; T7 `changedKept` split by part; T8 a property test and the docs.

**Corrections on the way.** A 3/4" bottom makes no rabbet site (`THIN_PANEL` is 1/2"), so the bottom-under fixtures use 1/2". Task 1's mutation record was missing: 11 mutations, 4 survivors, each then given a test. Task 4's planned mutation had nothing to bite on the carcase (Task 3 already narrowed those sites), so a thin-edge fixture carries it. Task 6: widening `leftAlone` alone changed nothing because the early gate was closed; the gate was widened too, and Refine's new left-alone notes for kept corner-jointed parts are pinned. The final review found one mismatch, inv 68's full text against `slotJointWords`, fixed.

**Browser and deploy.** Run in the user's Chrome with the user watching, 6/6, two paid runs (about $0.02 and $0.01): the splined box's walls came back with slots, sizes and places identical and 4 splines still recognised; the biscuited carcase's four corners read `already biscuited.`, its 16 slots unfaulted, its 8 face pairs intact. On the user's "Merge and deploy": 17602 + 3 todo on the merged tree (the `looseHalvesPerf` timing guard red under load, 3/3 alone twice), `index-CDaSRFow.js` verified by curl at the edge and in-network.

**Copy review.** The user picked the three recommended options: the slotted part's left-alone sentence goes by count (`a spline slot`) and names every kind (`a spline slot, biscuit slots and a key kerf`), as fu 972's tenon and mortise sentence; the ruled-out words, `already biscuited.` and the Refine notes kept. Merged and deployed on "Merge and deploy" as `42c56db6`, `index-B34_G1_4.js`, curl only.

## Dovetail misfit notes (fu 514) — 2026-12-08

fu 514 had been escalated since the dovetails round ("which remedy"). Offered with two other candidates, the user said "use your best judgement"; the remedy was decided as notes, not a design-check kind, because `checkDesign` feeds Generate's repair loop and joinery's blame. A probe first measured the gap wider than recorded: thinning EITHER part of a dovetailed corner was silent in every style, and a thinned half-blind front's tails would cut through the lap with the check clean; thickening was reported only as overlap, the shop sheet unflagged.

Built subagent-driven in three tasks (the decider, the Dovetails section note, the cut-list warning). Task reviews caught a test asserting the dovetail id against the code under test, a missing linked-drawer test, and a panel part filter that looked redundant but is load-bearing for linked parts (shared dovetail ids; a one-sided stale linked pair was built to pin it). The final review found a Critical: thinning a MAX-position part (the Back, Side right) was never reported, because Properties keeps the min corner and the planner's `reach` no longer finds the corner; the planner has the same blind spot. Claude's ruling, a restored-thickness retry (`pastPartner`, with a note telling the user to bring the parts back together first), departed from the spec's "the planner's own pairing"; it went into the spec as *Amended (build)* MB2 and the user approved it ("a is fine"). The same wave filtered flush-neighbour candidates through the planner's `touchingNeighbours` and added the spec's thickened-case tests.

Browser check 7/7 PASS in the user's Chrome, including the remedy path (move the Back back out, Dovetail again: the note clears). Merged and deployed on "merge and deploy" as `5a02d120`, `index-Bq6-Cl-u.js`, curl only. Owed: the warning's print and look by eye with its copy review (fu 985); residue fu 979–984.

**Copy review (fu 985).** Claude proposed the wording and the look in one list; the user said "use your suggestions". The note now leads with the dovetail's own depth, the lap form shows the partner's thickness, and the past form names the part to move; the warning lists the parts first and, through a `past` flag per group, tells the user to move a partner a group runs past before dovetailing again (the drafted warning's wrong first step). The warning takes the side panel's amber box. Merged and deployed on "merge and deploy" as `292934bf`, `index-t6dnClq-.js`, curl only; a real print is owed.

## Run-out groove read-back (fu 493) — 2026-12-08

Picked by Claude from the follow-ups on "use your best judgement". Refine refused a drawer whose bottom had been joined before its corners were dovetailed or box-jointed: the corner planner lengthens the Front and Back half an inch into the sides, an unstopped groove runs out with them, and the gate's read-back (a pocket inside the overlap) could not explain it. The follow-up's named remedy (read it) fell short when measured: the re-join must cut the run-out too, or the kept parts change. The approved spec added a fallback reading that records `runOut` on the dado, re-cut by the recipe and judged against features; built in-session (B1: exact on the other axes, after a looser reading let a dovetailed end claim the groove and `pocketFor` threw). A fresh opus review found no Critical.

The browser check (5 paid runs) found a latent bug the new flow reaches: Refine straight after Dovetail came back unjoined, because `changedKept` compared dovetails as JSON strings and the planner and loader order a dovetail's fields differently; every scripted fixture had migrated after cornering, which hid it. Reproduced in the page and a unit test, fixed by comparing by value, re-run PASS. Merged and deployed on "merge and deploy" as `686789ea`, `index-BkQ5DFGn.js`, curl only; no schema change. Residue fu 986.

## Follow-ups sweep: a stopped-dado run-out, a retry perf guard, box joints measured (fu 986, 984, 980) — 2026-12-08

The user picked a small-fix sweep. fu 984 added a perf guard where the dovetail misfit retry actually runs (20 drawers, each Back thinned); measuring it showed the pair loop dominates, so warm-ups and a 3 × median bound catch a 10× retry regression but not 5×, and the entry says so. fu 980 measured box joints the way fu 514 measured dovetails: every single-part resize leaves the two partners' finger sets at the old depth, the cut list keeps printing it, and only thickening a min-position part is reported (as overlap); a short design in fu 514's shape went to the user. fu 986 measured a stopped-dado drawer bottom joined before its corners: Refine refused in every corner style. Built on "use your best judgement" (reversing the fu 493 spec's call 4), it turned out to stack two causes: the run-out fallback took no notch, and, already on master, a corner at the STOPPED end leaves the panel no longer flush, so `findSites` offers no stop there and the kept joint was re-chosen, changing a kept part. The second was fixed on the kept path only (`keptStopSite`), leaving what the model is offered and how fresh choices are judged unchanged. Two mutations survived by construction and are recorded. The browser check (3 paid Refine runs) passed 6/6; a first in-page read of the box-jointed drawer looked like a refusal until it turned out the gate alone refuses box joints by design (finger sets are claimed before it). Merged and deployed on "merge and deploy" as `f8e9b82e`, `index-Boaoz817.js`, curl only; no schema change.

**Box joint misfit notes (fu 980), 2026-12-08.** The user approved fu 980's short design and it was built in fu 514's shape. The design's "note under each set in the Box joints section" could not be built as written: that section exists only for a multi-selection, and for one part a finger set is just cuts, so the note went above the Cuts list and names its end. Box joints have no tails/pins roles, so "both ends carry a set" would have paired any two fingered parts that touch; the decider instead takes the pairing's own reading choice with only the depth clauses dropped (mutation: dropping the phase clause goes red). A probe of the eight measured edits confirmed only the thinned MAX-position part needs the restored-thickness retry. The retry was first written to accept on the full, depth-included confirm (the advisor's suggestion); a mutation that loosened it survived, and working out why showed the strict version silently missed a corner where both parts had been resized, so it now accepts on the same depth-blind test plus the design's cut-for check, and `pastPartner` is decided per side. The cut-for check itself only matters for a partner moved as well as resized (a non-goal), and a test pins that. The design's "exactly one overlap" was really two (the entry had quoted the first). Perf: about 10 ms on 80 box-jointed parts, twice `fingerCorners`, guarded at 37 ms. The browser check (6/6, no paid runs) drove the real Properties path; a panel test's "independent" end check first passed for the wrong reason (both ends carry a 1/2" set) and was rewritten through `endFacing`. Merged and deployed on "merge and deploy" as `a7b2cfec`, `index-Z8ZOHqO5.js`, curl only; no schema change.

**Box joint misfit copy review (fu 987), 2026-12-08.** Reviewing the drafts against what the user would actually do turned up a wrong instruction, not just wording: "select both parts and Box joint them again" lands on the section's default Finger width, the thinnest selected part, so a thinned Front gave that corner 3/8" fingers beside 1/2" ones. The user picked a note naming its end by its partner (the Cuts list shows notches only as cut rows) and giving the set's own width (`BoxJointMisfit.width`, pinned by a re-plan oracle); the warning stayed. Merged and deployed on "merge and deploy" as `7bda82a7`, `index-w7yfIgZB.js`, curl only.

**Follow-ups 2026-12-08c (fu 982, 978), 2026-12-08.** fu 982 (b) turned out wider than recorded: a TURNED copy missed its misfit note as well as a mirrored one, so the retry restores the thinned part from either world face. fu 982 (a): the user chose to MOVE a thinned part back out onto its partners' ends over trimming the ends (the outside size is what a drawer opening holds, and a min-side thinning already keeps it). The corner is recognised only through the kind's misfit retry, never by proximity. The review's first suspicion held: every flush neighbouring drawer (side by side or back to back, 8 layouts) refused as a closure, because its end lies on the thinned part's old outside face; fu 891's flush rule dropped real partners too (both ends flush twice there), so the rule became engagement: the end's slab must lie inside the part's run. A gate that recognised joints per pair cost 110 ms on an 80-part select-all; asked once per board it costs 5. fu 978 (a), (k): the biscuit miter-slot rule cannot be reached by a miter frame (its lens lies inside the miter face), so short boxes do it; the both-kinds contact for loose-first precedence is made by no planner and was merged from two real plans. Browser check 4/4; merged and deployed on "merge and deploy" as `24bed17e`, `index-BAAYeTU2.js`, curl only.

**Orphaned joints and follow-ups (fu 979, 983, 988, 990), 2026-12-09.** fu 983 was wider than recorded: beside a flush neighbouring drawer a restored twin found across the shared plane could outvote the real corner and DROP a real misfit note, not only add a false one; the deciders now keep only corners whose parts engage each other's run. fu 979 asks the same question the other way round (does any part meet this jointed end?) through one test, `meetsEnd`; the review found a twin restored on both faces could grow into a neighbour of other stock and stand in for a missing partner, so every restore keeps only the face toward the other part. The browser check showed the moved part's own note blaming the part it was cut for; the copy review (Claude's call) words the cause for either part and lets the shared form offer Remove, stating what it reaches. Merged and deployed on "merge and deploy" as `e95ed720`, `index-BeGBrgYT.js`, curl only.


## Follow-ups 2026-12-09 (fu 989, 978, 991; deployed `c3352248`, `index-BEGk1HsC.js`)

The user picked fu 989, 978 and 991. fu 989: Box joint and Dovetail's move-out had refused any part carrying a hole or a face biscuit slot; it now refuses a hole only when its bore reaches another part (a pull's bore moves with the Back) and a face biscuit joint only when the written plan no longer recognises it. A fresh review caught a regression in the first version (only the selected Definition copy's holes were judged, while every copy moves) and two smaller points (a bore reaching the part from below; the plain-stock refusal should come first); all three fixed and mutation-pinned. fu 978 (m): one corner-jointed drawer made joinery trial every site of the rest of a project for nothing, ~40 ms on a 16-site bookcase; skipped now, ~0.4 ms, same result. (l), (g), (d): an undefined-key comparison and two test-isolation slips. fu 991 closed by measurement: only a five-plus equal alternating notch pattern reads as a finger set. Browser check 2/2 on the dev server; deployed the same day, verified by curl.


## Follow-ups 2026-12-09b (fu 451, 452, 515, 606; deployed `7a7c389d`, `index-DsRiTfxr.js`)

The user picked all four small open items and the recommended design for each. fu 515 was measured first and was wider than recorded: the bench's span chain rounds each span alone, so the ticks drift from where a woodworker marks them in imperial too (292 of 353 layouts off, up to 1/2"; metric up to 8 mm); a `Marks from the left edge` line under figure A now lists each tick rounded once, the chain kept. fu 451 was reachable (close raked bores took the clip-split fallback, 292 distinct vertices on a flat face and 1187 unmatched edges on an arch): a tilted ring whose disc meets another is now judged on its drawn ring (`convexApart`), at all three triangulation sites. fu 452: Bore leg sockets' partial-bore note moved out of the red alert slot into a status note. fu 606: cam-and-bolt ends read in world words (left/right, bottom/top, back/front), so a half-turned shelf's end reads where it is. The browser check in the user's Chrome passed all five rows and found the stations line wrapping `8-5/8"` at its hyphen; each mark is now unbreakable. Merged and deployed on "merge and deploy", verified by curl. Owed: the stations line by the user's eye and a real print.


## Follow-ups 2026-12-09l, 09m and 09n (fu 550, 436 + 448, 672; deployed `6e4fe938` and `7ea61c3e`)

The user picked fu 550 and fu 436 + 448, then fu 672. fu 550: a curved top may now be stretched when every profile on it runs All
round or End to end (station-free), which is a rounded top's usual roundover; a Stopped profile on a curved part still refuses, in a new
sentence the user approved. The exact collapse (a shrink that removes the straight run between two corners) was measured safe before it
was allowed. fu 436 + 448 (built on "use your best judgement"): a lean or section edit on a leg that was levelled re-levels it in the same
edit and re-bores each socket it had into the same row; a follow that would refuse is skipped, never the edit. Two calls came from
measurement: re-levelling at the old top alone let the axis walk across the floor over a few splay changes, so the follow also keeps
where the axis meets the seat (`meet`); and a fitted top tenon came out 1/64" short of a fresh fit, so a fitted tenon is re-fitted with its
socket (a hand-typed one is left alone). The pre-done review found an empty undo entry when a section was re-picked unchanged; two guards
fixed it. Seven older tests that reached a stale note through a lean edit now reach it by a length edit or a move. The two branches were
merged together and checked as one tree. fu 672: a shape-mate's patch became a positive list (posture and the three sizes), closing a
latent disagreeing-edit throw across a mirror; the same throw on the two-target path is recorded as fu 1002. All three deployed on the
user's "merge and deploy", verified by curl. Owed: the user's review of the leg follow's calls (fu 1001).

## Follow-ups 2026-12-09o (fu 1002, 429, 433, 413, 1001 (a), 596; 507, 510 ruled; deployed `1ff81a0b`)

The user picked the latent set (1002, 429, 433, 413), the Level the ends creep (1001 (a)) and three rulings (596 clear on entering; 507
and 510 leave as is). fu 1002: when one edit reaches both users of a Shape, only the first carries the shared keys and the later one gets
its own keys plus the mate's (`ownPatch`), so a mirrored pair no longer throws a disagreeing write-back. fu 429: Refine's `keptFrame`
keeps a thickness that TIED with another side on its axis (inv 56's prohibition amended in both files). fu 433: a band type whose id
looks like an edging key (`veneer`, `solid …`) is written `type <id>` toward the model and read back exactly, Claude's call over the
entry's two named remedies. fu 413 was measured before it was fixed: only metric tenon lengths the model picks round off in the re-join
gate (231 of 2,886 tapered rails), so the gate compares angle cuts within its tolerance, as it already did holes. fu 1001 (a): Level the
ends read the old top cut along the NEW lean, sinking the top about 0.002" a press after a lean edit; it now reads it along the lean the
cut was level for, which reverses the splayed-legs spec's Ruling 7 anchor (amended; five tests re-pinned to the kept height). The
browser check (3/3) showed the residue is mostly along the leg (the pivot sinks about 0.005" a cycle, the cuts absorb it), recorded as
fu 1003 (a). A browser gotcha: after a reload the page's store was `/src/store/store.ts?t=…`, so a bare import read a second, empty store.
Deployed on the user's "merge and deploy", verified by curl.

## Follow-ups 2026-12-09p (fu 633, 812, 704, 421, 705, 1003 (a); merge `5424a64e`, DEPLOYED 2026-12-10)

The user picked the four small defects (633, 812, 421, 1003 (a)) and ruled on two apron questions (704: note an overlap, never
refuse; 705: judge the end cuts). fu 633: `levelFaces` now skips arc chords, as the checks' own reader already did, so Bore leg
sockets and Level the ends never find or level a leg by a rounded corner's facet. fu 812 was measured before it was fixed: kerfs
under one grid step collide only when two rounded near faces land on one step, so Key the miters says that in its own words
instead of blaming another cut; no layout moves. fu 704: Add apron runs the design check once and notes each part the new apron
overlaps. fu 421 was measured with a fake client: the feature trials judge every kind at its largest size, so a kept stopped
dado, a shallower dado or a shorter tenon was re-chosen when the model drilled a hole only the largest would meet; the kept joint
is now judged at its own size (`keptClear`), which reverses the joinery-features spec's "a dropped end is never kept" for kept
joints. fu 705: a dowelled apron cut off its frame (a linked back apron with the front's end cuts) reads stale, and Fit names the
unlink. fu 1003 (a): a probe of `leanMap` showed a square-set cut fixes its old lean and a turned one does not; the user chose
square-set only, and the button now keeps the joint where it was, as the follow does. The final review then caught three
gaps the round's own tests passed over: fu 705 compared the cuts' stored flags, so a Shape user mirrored back onto its own
wood (and a mirrored definition copy) read stale (now judged on world wood); fu 421 still printed "left as a butt" for the
kept dado (the summary now built after the loop); fu 704 was unpinned inside a definition placed twice. Each was fixed and
mutation-tested before merge. Browser check 4/4; MERGED `5424a64e`, DEPLOYED 2026-12-10. Residue: fu 1004; copy review fu 1005.

**Follow-ups 2026-12-10 (fu 868, 842, 828, 811), 2026-12-10.** The user picked the small-fix set from four options (the others:
apron Offset and shoulder fields, hardware weight, saved-views polish). fu 868: Key the miters now asserts each kerf's partner by
world centre, as the slot planners do; the check is latent, so it was mutated by hand (a module mock cannot reach `keyJoints` in
its own module). fu 842 was measured before it was fixed: a scan found 13 typed biscuit layouts whose written gap fell to
3.6–3.8/16"; both planners now test the stations they write, from one function. fu 828 turned out narrower than recorded: a
chamfer or bevel along the length reaches a square bore's wood wherever it reaches its air run, so the count rule only ever
refused bores that faulted anyway; the case the fix clears is a taper near a mitered end. fu 811's named remedy was measured
and declined: rounding the absolute line coordinate only moves the off-grid number to the partner and refused 19 linked layouts,
so the run-relative rule is recorded. Residue fu 1006. The final review caught a regression in fu 828 (an end with a
second end cut stopped entering), fixed by keeping the count rule there. Browser check 3/3 in the user's Chrome; the three owed
calls were delegated ("use your best judgement") and decided as Claude's (fu 1006 (a)'s wording kept, 811 kept, 828's identity
change accepted). MERGED `4990f26d`, DEPLOYED 2026-12-10 (`index-C7NU70Gk.js`).



## Follow-ups 2026-12-10b (fu 736, 740, 456, 682; 1007)

The user picked four ask-first bugs. fu 736 (Add apron between mirror-linked legs) had already been fixed by R10's reading of each leg as the trial has it; a mirrored-twin test now pins it. fu 740: Remove of a sound rect tenon shortens the part through `growForTenon` (Add's inverse, links included); a faulted tenon comes off with the length kept, so a stuck tenon can always be removed. fu 456: a leg moved past its top leaves its socket off the axis-line test; `orphanSockets` pairs such legs with unclaimed single through tilted rows on their axis, one to one both ways, so spindle holes and ambiguous cases are left alone; the note and Bore leg sockets read it. fu 682: `joinedKeep` keeps the dowel-connected structure of a kept part (a fixed point, transitive) with its Shape co-users; the advisor's review asked for a Refine round trip and a transitivity test, both added. fu 1007: the kept note's header claimed dowel holes had no words; on the user's "use your best judgement" the dowelled parts moved to their own sentence. Browser check 3/3 in the user's Chrome (one paid Refine, ≈ $0.05: the aprons came back as stored, 8 joints whole). MERGED `5106d062`, DEPLOYED 2026-12-10 (`index-BWW_C6I2.js`).


## Follow-ups 2026-12-10c (fu 696, 660, 676, 708, 677, 678; 1008)

The user picked three pairs and ruled four questions: keep searching (696), the re-plan keeps an overlap (660, reversing JF-SD3), mark dowels by diameter (677), set back inward (676). 696: `apronPlan`'s stagger search stops early only on the first try's non-`meets-hole` refusal. 660: `JointKind.storedZones` lets steps 4 and 4b of `planCorners` skip a feature the joint's own stored zones already hold, so Dovetail or Box joint the corners again keeps a kept overlap and still refuses a new one. 676/708: Add apron takes a typed set back (through `addFrame`/`setBackOffset`) and typed tenon shoulders (`shouldersOf`). 678: `dowelPairings` (one or more pairs) feeds the Plans joint lookup as kind `dowel`. 677: `HardwareType.dowel`, a derived `Dowel joints` line one dowel per pair (a single-dowel end counts though it is no joint), the type added by the planners in their own edit; schema 52, because a v51 build would drop the marker and Buying would silently buy no dowels. The browser check in the user's Chrome found a 1" set back refusing with the stretcher's height sentence; it got its own (`APRON_SET_BACK_OFF_LEGS`), and the branch was rebuilt so that fix precedes the schema commit. The advisor's review asked for that reorder, a check of every HardwareType copy site (all carry the marker) and a re-run. fu 1008's single-dowel wording was delegated and kept (`Dowel joint, 1 hole`). MERGED `9dd462b5`, DEPLOYED 2026-12-10 (`index-BcvM-Flm.js`).

## Follow-ups 2026-12-10d (fu 1009, 662, 752, 668; 1010)

(Written in the 10e close-out audit; the round's own entry had been missed.) The user picked four ask-first items. 1009: Add apron's panel defaults judged a CENTRED neighbouring apron while a typed set-back moved the real one, so a default could be one Add then refused (measured: 92 of 126 corner cases refused, none after); `setBackAt` became the one set-back→offset home, read by `setBackOffset` and the three defaults. 662: joinery's `intoCornerJoints` skips a mortise, dado, rabbet or lap that would cut into a box joint's finger zone, as it already did for dovetails. 752: `wedgeGrainRisks` names a wedged through tenon whose wedges spread across the receiver's grain, as a Properties note and never a check kind. 668: a pointer under a part's hardware link lines, and in the Materials dialog's delete refusal, says a hole-row link is changed in that row's Takes. Copy review fu 1010: the user said "use your suggestions", taking Claude's offered variants (a route ending each note). Review: no bugs; residue fu 1011, record-only. Merged `2024d139`, deployed `index-BB9mruQ3.js`, schema 52 unchanged.

## Follow-ups 2026-12-10e (fu 794, 809, 629, 634, 719; 1012)

The user picked four ask-first items and ruled one question. 794 + 809: an EMPTY spline slot or key kerf (fault-free, in no pair, never a biscuit) now comes off its part's weight; `splineFills` and `keyFills` return `material: null` fills, which `fillDelta` and `weightByMaterial` subtract at the part's own density and never key on their own, so Buying's per-material weights still sum to the total. 629: the entry's named remedy (turn a two-part dimension whenever either part turns) was measured and printed a meaningless number when only one part turned; the user ruled "turn when both agree", so `turnDimensions` turns the axis only when both ends' parts remap it alike. 634: linking refused to turn a curved part with profiles or bands; turning it was shown to keep the same wood (volume to 1e-9), drawn edges and band strips on every tested posture, straight and arched, so `turnCandidates` now allows it. 719: Fit the apron again, refused because a re-fitted mortise would meet another (Amended (build) AT-R11), now searches the closure's blind tenons shorter one grid step at a time, never longer, a through tenon never shortened, each moved mortise keeping its found clearance, and the panel says `Fitted with the tenons shortened to 7/16", so the mortises clear.` On the stool re-raked to 10° the front closure fits at 7/16" and the sides at their 1/2". Capping only the aprons on the leg where the mortise met was tried first and abandoned: linked legs share their mortises, so the whole closure is capped. The independent review found no correctness bugs; it measured the search starting below the longest tenon in the whole document (an unrelated 3" tenon cost ~40 wasted tries, ~0.6 s), now below the closure's (~0.1 s). Copy review fu 1012: kept as drafted on the user's "merge and deploy". Merged `809bf7dc`, deployed `index-DAWopQis.js`, schema 52 unchanged; browser check 1/1 PASS on dev.

## Follow-ups 2026-12-10f (fu 614 + 613, 1004 (e), 829, 1011 (a), 786, 522 + 835 + 557; 1013)

The user picked four sets and took every recommended ruling. Cam joints (614, 613): a one-fitting joint with one missing bore fits only when exactly one loose candidate exists, two or more refuse as a tie (R10 of the fit-again spec reversed), and a refused fit still reads stale. 1004 (e): Add stretcher names any part its rung runs into, through `addedOverlaps` shared with Add apron. 829: a tilted single bore entering a compound miter prints where its axis meets the cut (`atTrueMouth`; 1-1/2" became 1-7/16" on the fixture). 1011 (a) closed by measurement (0 of 184 mixed set-back corners refuse). 786: board-foot Buying folds each thickness of splines, keys and loose tenons into the THINNEST group of the material at least as thick; sheet mode keeps its own sheet. Schema 53 (one background implementer, seven commits, reviewed and mutation spot-checked): `HardwareType.weight?` (pounds each; `massEachText`/`parseMassEach`, oz/lb and g/kg, `under 0.1` below a tenth) and a hardware term `hardwareWeight` added to the project line, Plans and Properties' selection weight, Domino and dowel types never weighed; every fault-free biscuit slot comes off its part (1.0–3.1 g a joint; the spec's "≈ −1 g" was #0 in pine only) and an unmarked biscuit size is named; `stock.glueWidth`/`glueLength` typed beside Saw kerf. The spec contradicted itself on Buying (§4 unchanged vs §5's sums); built per §5 and kept as Claude's call under the user's "use your best judgement", with the copy review fu 1013. Merged `b6d23ffd`, deployed `index-BGC4evpT.js`; rollback past it refuses projects saved at 53. Browser check 8/8 PASS on dev.

## Follow-ups 2026-12-10g (fu 605 + 609, 772, 771 + 806 + R3, 665, 600; 1014, 1015)

The user picked all four offered sets and took every recommended ruling (R1 a cam fitting is one set, joined or not; R2 the Hinge cup picks its type at add time; R3 add Remove splines and Remove keys; R4 Across from the inside face). The spec (`2026-12-10-sloyd-cam-support-again-actions-design.md`) was built by two implementers: §1–§6 with no schema change (`98f6a4aa`…`e5e15669`), §7 schema 54 (`e8cb3afe`). 605: `camJoints` (the planner's ALREADY predicate) joins inv 39 (d)'s partners; a stale joint holds nothing. 609: `camJointStaleFrom`, B's note. 772: Across written as `inset`, case corners only. 771/806/R3: `miterAgain.ts`. 665: `addHoleRows`' link. 600: `HardwareType.cam`, a derived `Cam locks` line. The browser check (11/11) found that §7's auto-created type turned off §6's "no types → New Hinge type" default; the user said "Fix both": `isCountedType` keeps counted types out of both hole pickers and the default (fu 1015 (a), (d)), 8 mutants killed. Build deviations are in the spec's *Amended (build)* block (holder `Cam locks`; a blank Count keeps each corner's count). Merged `51a38488`, deployed `index-Dm7BGzRs.js`, schema 54; 18526 + 3 todo; the copy (fu 1014) kept as drafted.


## Follow-ups 2026-12-10h (fu 792, 793, 810, 818, 1015 (b))

The user picked the Again edits and the dowel pair ("Option 1 and the dowel pair, go ahead"), approving the design (`2026-12-10-sloyd-again-edits-and-dowels-design.md`) with its five Claude's calls. Rulings: 792/793 take approach 1, an explicit `As now` option (`miterAgain.ts` `KEEP`) leading the Spline panel's Slots and Material selects and the Key panel's Material while Again is offered; any other choice is applied, so `Same as the part` now takes a picked wood off and `Through`/`Stopped` converts both halves (through → stopped on Count Auto: 1). The rejected approach 2 (apply only a select changed since the selection) was invisible state. 810, option (a): keep fu 806's Auto count rule; a kerf is edited in place by Key again with the Count typed too, closed with a pin and no code. 818: `dowelAgain.ts`, Dowel again through `dowelPlan`'s new scope seam `{ only, kept }` and Remove dowels, with store actions and Dowel panel buttons. The controller ruled that Task 1 keep the panels' old behaviour byte for byte (`through: null`, `material ?? KEEP`) until Task 2 added the option, so no commit changed behaviour silently. Two bugs were caught by the task reviews. First, Dowel again snapped a kept depth onto a 1e-9 lattice to remove read-back noise, which moved whole-mm metric depths off their stored values (inv 40). It now snaps onto the planner's own grid (`dowelDepthGrid`: 1/16", or whole mm), and only within EPS. Second, Remove dowels split linked legs' Shapes, because a Shape's other users were not in the drop. Every storage-group mate is now named with the group's union of row ids, and a `linkSplit` post-condition runs. Found in the build: a headed bore is not an entering bore, so a leftover one refuses Dowel again through the hole decider, not `dowelAlready` (spec flag corrected; fu 1016). 1015 (b), the timing flakes: `keysPerf` ran its first guard cold (3 warm-ups, now 20); `curvesPerf` took a minimum of 9 inside one contended moment (ogee 62.07 against 61, cove 49.67 against 48), and `minOf9` now repeats an over-bound round, at most 3, with bounds unchanged; `store.miterSlots`' `addCamJoint` case (3.2 s alone, 7.3 s loaded) and `linkedCornerStagger` (cases 1.5–3.3 s alone) are legitimate planner work and got stated 30 s timeouts. Two full runs: 18575 + 3 todo across 611 files, no flake. No schema change. The final whole-branch review found two more. The `As now` drafts reset when Again went and stayed reset after Remove then Undo (Spline again then converted through slots and stripped the walnut; Key again the key materials), so they now return to As now when Again is offered again, as the spec says. And Remove dowels on a lone orphaned half had no panel, so the one-part view now mounts the Dowel panel (its Again / Remove row only). The one-part Key panel gap predates the branch (fu 1017). Built on branch `followups-2026-12-10h`, not merged; owed: copy review fu 1016, a browser check, "merge and deploy".

Closing (2026-12-10): the user took Claude's suggested wording for the copy review ("Use your suggested wording, then run the browser check"); fu 1016 (e) was built (`DOWEL_AGAIN_NO_CORNER`, `DOWEL_AGAIN_APRON`). The browser check passed 8/8 and found one note wrong (Spline again's success note after a conversion to through), fixed in the run. On "merge and deploy": merge `8a524fd7` (tree identical to the branch), 18580 + 3 todo on master, build clean, deployed as `index-CZ-HlvO2.js` (CSS unchanged), 200 on `/` and a deep route in-network and at the edge, the edge sha256 matching `dist/`, the old bundle 404 in-network, the edge CSP unchanged. Curl only; no production browser load.

## Follow-ups 2026-12-10i (fu 445 (1), 599 the refusal, 762, 763, 764, 1019; 1018)

The user picked 445 (1), 599, 762, 763 and 764. Told 599's named remedy (a window in the cam's floor) was spec-sized, they chose the narrow "Better refusal": `camFloorReach` read the near miss and the Holes panel named the depth that would pair (`… make the cam at least 13.6 mm deep.`), never a pair. 445 (1): Level the ends on a multi-selection. 762: a haunch strip's corners snap. 763: `mortiseNullCause`. 764: an end-face stepped mortise refuses levelling. The browser check found 1019 (a metric hole Depth field showed whole mm); the user said "fix 1019 first, then merge and deploy". Copy fu 1018 took Claude's suggested wording. Merge `3a9658b5`, deployed as `index-BtDV1cF0.js`, no schema change, browser check 8/8. Records written at the time live in `docs/rounds.md`; this narrative was added at the cam-floor-window close-out audit (2026-12-11).

## Cam floor window (fu 599; 1020, 1021)

The user then picked the floor window itself. Rulings in the spec conversation: a bolt may dip below the cam's floor only while its centre stays above the floor (option (a)); build the exact union shape (the cam's wall window opening onto the floor, a floor notch, the bolt's groove; option A); pairs within `DIP_MIN` (1e-4") of touching are drawn exactly touching, so the Häfele 13.5 mm cam pairs on both 19 mm and 3/4" stock. A builder check of the spec caught its own example wrong (19 mm is exact tangency), which is what raised the touching question. The plan's ten tasks ran subagent-driven, each with a task review: `camFloorCase` and the widened `meets` (clause 6 on the inscribed radius for a dipping pair, so the groove's end stays within the faceted floor); `camFloorPast` and a refusal that names the depth; `camGroove`, the ONE point home every reader takes; the mesh (each bolt crossing facet ONE planar polygon, overruling the plan's split at M, which would have opened the mouth chord); rims; drawings (a review caught an edge-on run and its chord overdrawn on the sheet, so each projected line is drawn once); part diagrams; X-ray voids (`VoidCap.polygon`, `VoidPiece.open`); pins for the readers that inherit a pair unchanged. Thirteen controller rulings are recorded in the round's close-out message. The browser check (8/8, rows 3–5 by the user's eye) found fu 1021, metric hole depths printing whole mm on the Plans keys and diagram notes; the user said "fix 1021 on this branch". The whole-branch review found one site 1021 had missed (a dowel square to a miter face) plus five minors, all fixed in one wave, and asked for an inv-16 guard (every groove rim segment is a mesh edge, now pinned). fu 1020 (a touching pair on a bolt under about 0.6 mm) stays record-only. On "merge and deploy": merge `3cd3baf0` (tree identical to the branch), 18703 + 3 todo, build clean, deployed as `index-I3QE_I-A.js` (CSS unchanged), checked by curl in-network and at the edge (sha256 matching `dist/`, the old bundle 404, CSP unchanged). No production browser load.

## A Bow between the shoulders (fu 417)

The problem: with fu 415 a bowed rail can be tenoned at the end its Bow is measured from, and `rebaseCurves` then keeps the curve on the wood by shifting its numbers. `start` stops being `[0, 0]`, `bowFields` / `cornerFields` return null, and the person sees "Curve cut" with Remove only, "Curve: 1 arc and 3 lines" in the Plans key and a bench line without its preset words. At the far end a Rise edit refit the Bow across the tenon. Geometry, the gate and unjoin were right; the fix was in how the curve is read and written. The user's ruling (2026-12-11): a Bow on a joined rail runs between the shoulders (B), a curve that does not land on the shoulders reads literally at its stored offset (A, the fallback), shoulders read off the part itself (approach 1; reading them from the whole project and a stored marker were declined). Branch `bow-between-shoulders`, no schema change, nothing stored.

What was built: `shoulders.ts` (`endShoulder`, `runOf`: tenon-shaped end cuts, a stored rect tenon, a round tenon), `curvePlace.ts` (`bowPlace`, `cornerPlace`, the run-aware writers), `bowFields` / `cornerFields` widened to a start offset and either end, `bowCurve` / `cornerCurve` writing `start`, the bench lines and Curves row notes. A builder check of the spec found the draft contradicted itself on a MAX-measured Bow (now read at any start) and that a start-0 Bow added after joinery runs across the shoulders (its own place, moved onto the run at the next edit). The cycle: a `curves` -> `shoulders` import closes `curves` -> `shoulders` -> `cuts` -> `curves` and broke 155 tests at load (biscuit modules), so the run-aware code went to its own file (R4, R8). The measurement (D6a): 18 joinery cases, imperial and metric, tenoned at either end and both, then unjoin: max |shoulder - start| = 0, so tolerance stays 1e-9 and the writer needs no correction; unjoin and the gate are untouched (`generate/joints/bowShoulders.test.ts`).

Controller rulings: R1 `cornerPlace` reads the corner's OTHER in-face dimension's edge, the face its arc meets. R2 no separate end-side-waste check for a corner: `endShoulder` (a) already needs a cut reaching that edge over the end slab. R3 a cut spanning the whole of `d` is not an end cut (excluded from the agreement set too). R4 `bowPlace` / `cornerPlace` live in `curvePlace.ts` because of the cycle. R5 `exports.test` stays red between tasks until the new exports are imported; any left over is un-exported, never allow-listed. R6 the plan's both-ends mutation expectation was a plan defect; the far-end and MAX tests catch the reorder. R7 two old `curves.test.ts` "mirrored short Bow stays plain" tests changed per spec D2. R8 `curves.ts` never imports shoulders / curvePlace; `bowCurve` / `cornerCurve` gain `start`, every run-aware writer lives in `curvePlace.ts`. R9 `across` only when the extent passes a shoulder, else `short` (applied in the final-review fix wave, with the MAX-measured `short` bench line fixed to name its own end). R10 a Radius edit keeps a corner's `start` as stored, for every place (a no-`start` corner on a tenoned end stays so); only the Corner select, the presets and a kind change place a corner at the run's end. R11 (Claude's call: a corner with a `start` never joins the four-corner collapse, so four corners on a rail tenoned at both ends read as four lines; pinned by test, and inv 53's full text now says "a corner with a start never collapses"). Copy review and the browser check were pending when these records were written. R12 parked three review items as fu 1022 (record-only). R13 the fix wave had reworded CLAUDE.md's existing condensed curve rules ("the ONE converters", "the ONE straight-fallback decision", "never changes what builds", "ANY"); they were restored byte for byte from `6448ab8d` and only the new shoulder sentence shortened.

Close-out (2026-12-11): the copy review was decided by the user with Claude's two corner changes (a corner shifted off its end names only the edge it rounds: `Round the corner of the width min side at the length min shoulder to a 1" radius`). Browser check 8/8 PASS in the user's Chrome (`docs/browser-verification-bow-between-shoulders.md`; joinery applied in the page with `findSites` + `applyJoints`, no paid runs). 18822 + 3 todo, two `curvesPerf` timing guards red under load and 34/34 alone twice; build clean. Merged `f1d36891`, DEPLOYED 2026-12-11 on the user's word as `index-xq4kBcK3.js` (CSS unchanged, schema 54), verified by curl in-network and at the edge.

## Follow-ups 2026-12-11b: fu 783 and fu 1023 (merge `0d9eb01e`, DEPLOYED 2026-12-11, `index-m2FC0Lmf.js`)

The user picked them ("Do 783 and 1023"). fu 783 turned out live for mortises (without band types any band reads as `off-flat`), but
no snap point changes today: the band term faults only features still inside the stock, where clean and clipped outlines agree.
The band types now reach all four in-stock deciders from the tape tool, move candidates and the store's held-point test, and a
band type edit re-judges held points; pinned with a band type list that counts its reads and a wrapped `snapPointsFor` in the store.
fu 1023's named remedy (closed everywhere) was rejected: it faults a mortise wall on a curve's edge where a rect cut is clean. The
mortise's own rule (closed at the floor, open in plane) was adopted. A first form (closed test, box shrunk in plane) passed the
suite and two scans that, the advisor pointed out, never reached the case (fillet-free roundovers, chamfers and coves touch a floor
plane only at a point); a third scan with filleted, bead, thumbnail and notch features did, and found the shrink-closed form
refusing 54 haunched Add apron plans on a float near-tangency (a thumbnail leaving the face tangentially), and a long wall on a
steep Bow's end faulting. Rebuilt on the robust open test with the box grown along the face axis: 730,950 layouts, no plan
changed, 434 already-refused layouts naming the other leg. Browser check 5/5 PASS. The VPS rebooted mid-round (scratchpad lost,
dev server restarted).

## Follow-ups 2026-12-11: fu 780 and fu 781 (merge `b2088dff`, DEPLOYED 2026-12-11, `index-Dn4BrQTm.js`)

The user picked the two small correctness items from the slots round's Task 4 review ("Do 780 and 781"). fu 780: the three
slot-like deciders composed `meets` through `slotMeets`, whose curve-and-profile term was joinery's OPEN `featureMeetsBox`, so a
slot whose box only touched a curve's or profile's waste was not faulted, against spec §4's "touching counts as meeting". A
closed twin, `featureTouchesBox` (through-extent to 1e-9, `rectMeetsWaste` in plane), now serves `slotMeets` alone; joinery, the
planners' probes, round tenons and mortises keep the open test. Reachability: the full suite passed with the closed test before any
new test; each slot planner turns a decider fault on its own plan into a named refusal or skip, never a throw. Mortises' identical
open term became fu 1023 (ask first: the joinery planners may sit a mortise on a roundover's tangent line). fu 781: a band type's
thickness edit in Materials & prices was unguarded by invariant; `bandRowRefusal` now judges, on a thickness change, every mortise,
miter slot, face slot and kerf of a part using the type (widened from slots alone as Claude's call, since all four read the strip),
through an optional `afterTypes` on the four `added…Faults` helpers. Invs 67–70 amended. The new sentence was kept as drafted
(fu 1024). Browser check 6/6 PASS in the user's Chrome.

## Follow-ups 2026-12-11c: fu 666 (merge `d2e591af`, DEPLOYED 2026-12-11, `index-Bahk16AO.js`, SCHEMA 55)

One hardware item per group of N holes: a linked hardware entry may carry `per` (2..999; absent means per hole, never stored as
1), and `hardware.ts` alone computes `count × ⌈row.count / per⌉` (inv 55's PROHIBITION). Schema 55 exists for the refusal gate:
an older build would count every hole. The user picked layout A in the browser and judged it by eye; copy (fu 1025) kept as
drafted. Browser check 7/7 PASS.

## Follow-ups 2026-12-11d: fu 271 (merge `7d3d16cc`, DEPLOYED 2026-12-11, `index-DXF7dV4v.js`)

Board-foot Buying counts rough lumber in quarters (4/4 to 16/4) by default, each board classed by its own exact thickness, so one
cut-list group may feed two class lines; thin pieces (splines, keys, loose tenons) fold into a class line that can hold them. Off
is stored only as `rough: false`. The user chose `at 4/4` over `net` for the line wording (fu 1029). Residue 1026–1028 (ask
first). Browser check 9/9 PASS.

## Follow-ups 2026-12-11e: fu 407 (merge `7fae6630`, DEPLOYED 2026-12-11, `index-B78HtfqL.js`)

With two or more parts selected, Properties shows one Hardware section for the selection (`setSelectionHardware`, one undo
entry); a count that differs across the parts shows mixed and writes nothing untouched (inv 5), and Add adds only where the type
is missing. A selection that includes an assembly is fu 1030 (ask first). Copy (fu 1031) approved as drafted. Browser check 7/7
PASS.

## Follow-ups 2026-12-11f: fu 405 (merge `8fea9706`, DEPLOYED 2026-12-11, `index-Amqv7D20.js`)

A browser library of hardware types, `sloyd.hardware.v1`, beside the materials library: `Your library` rows in Materials &
prices (`Add to library`, `Use library version`, `Delete`) and `From your library` in both Add hardware menus, where a pick adopts
the type and its count in ONE undo entry. Joint-counting (marked) types were kept out, and the two gaps that left became fu 1032
(their prices) and fu 1033 (a Save overwriting another tab's library). Copy (fu 1034) approved as drafted. Browser check 8/8 PASS.

## Follow-ups 2026-12-11g: fu 1032 and fu 1033 (merge `c3763f88`, DEPLOYED 2026-12-11, `index-D-iegeGZ.js`)

The user handed every choice over ("just use your best judgement"). fu 1032: `sloyd.jointHardware.v1` remembers a marked type's
price, pack size and (biscuit, cam) weight, matched by marker, never by name; `edit()` fills a NEW, marked, unpriced type from it
(`withRememberedHardware`), so every planner gets it without each one being taught. fu 1033: Save re-reads every store and plans
against what is stored now (`readFresh`, `mergeShop`), so another tab's work survives; App re-reads a store on a `storage` event
(`watchSettings`), but an open dialog never rebuilds its rows. Two task reviews found silent-loss paths (a Save-time read failure,
and a rename-only row writing the remembered store on retry). The final review found a third (a store turned unreadable while
the dialog was open), and its fix opened the reverse case (unreadable at open, readable later, controls on, the edit dropped).
A scoped re-review caught that. Now a store unreadable at open stays read-only for that dialog. The browser check (10/10, two
tabs) found a spacing bug by eye (`Dominos 5 × 30Pack size`), fixed in CSS. Copy (fu 1035) approved as drafted.

## Follow-ups 2026-12-11h: fu 1030 (merge `a68c2ea2`, DEPLOYED 2026-12-12, `index-CNIupJUu.js`)

The user picked fu 1030 from the ask-first set, and on the one open question (what an assembly in the selection stands for) chose
option A: the assembly takes the hardware on its OWN list, as the single-assembly panel already does. Option B (one on every part
inside it) was set aside because the same assembly would act differently alone and in a mixed selection. The build widened fu 407's
action and section rather than adding a second one: each selected id is a holder, two copies of one assembly write one definition,
and `updateContainer` is called only for a list that changes (it always builds a new document, which would cost a no-op undo entry;
a mutation test caught exactly that). Built inline. The whole-branch review was clean but for one stale doc comment, fixed. Browser
check 9/9, through a reload. Copy (fu 1036) approved as drafted.

## Follow-ups 2026-12-12: fu 667 (merge `a538faa5`, DEPLOYED 2026-12-12, `index-Civt1AW5.js`)

Every follow-up left open was ask-first or feature-sized. The user picked fu 667, keyed Plans balloons for hardware, and said "Just
dive in", so every design call was Claude's (recorded in the spec). Keys go on the exploded view only, where balloons already live
(callouts ruling R2 keeps the trios to lettered feature tags). One derivation, `hardwareKeys`, feeds both the table and the figure,
so they cannot disagree. A holder is a drawn placement: a part, or an assembly copy's parts. Part balloons keep their column room
and keys take what is left. Byte-identity was pinned on a hash of master's own exploded view. The whole-branch review was clean but
for a latent assembly row guard and two tests that could not fail, all fixed. The full suite then caught the exports guard
(`numberList` lost its production importer). Browser check 4/4. The look was accepted as is: shared leader dots, the pull on the
drawer bottoms, a leader crossing the drawing (fu 1037 (d)). Copy (fu 1038) approved as drafted. Found on the way: fu 821 was stale
(shipped as fu 677) and was closed. Owed: a real print.


## Band library: fu 399 (merge `69403c7c`, DEPLOYED 2026-12-12, `index-BmQLEboa.js`)

Every open follow-up was ask-first or feature-sized; the user picked fu 399 and, on the one question put to them, chose that a
library solid edging on a custom wood brings the wood in from the material library ("then just dive in"). Every other call was
Claude's: mirror the hardware library (fu 405) whole, keep the built-in `Iron-on veneer` out (its price is fu 1039), drop an invalid
entry rather than give it pine, judge a custom wood's offer through `pickerLibrary`, keep the per-side selects to project types.
Five subagent tasks, each reviewed; Task 1's shared validator first broke byte-identity (key order), rebuilt in the old order. The
whole-branch review found one real bug (I1): "Use library version" could copy in a wood the project lacked, after which Save refused;
the button now hides behind a note (adopting the wood on Save is fu 1041). The browser check (8/8) needed the part set to the custom
wood before the edging could pick it: existing behaviour, an unused custom material is pruned. Copy (fu 1040) approved as drafted.
Residue fu 1039, 1041, 1042.


## Follow-ups 2026-12-12b: fu 1042, 1039, 1041 (merge `0e7c53ec`, DEPLOYED 2026-12-12, `index-CePPFm8m.js`)

The user picked the band library's residue as a set. fu 1042 turned out to cover three libraries, not two: the materials library had
the same clash test against STORED names, so one planned-names view (`panels/libraryNames.ts`) now serves the notes, the plans and
the failed-write rebase of all three. fu 1039 was decided as Claude's call: the band library may hold one TAPE entry with the
built-in's id, never a library row, written like any project row; New project takes it whole. Showing the built-in's notes
everywhere broke 15 dialog tests (duplicate Add to library buttons); the rule was narrowed so an UNTOUCHED built-in stays quiet.
fu 1041: `adoptableWood`, one rule for the Use library version gate and the Save, the wood joining the one project edit. Two pins
were changed by ruling. A first spec edit after the advisor's review silently skipped replacements and was redone. In the browser
check (6/6) Undo seemed broken until the cut list, a modal, was closed first. Copy fu 1043 approved as drafted. Residue fu 1044.


## Follow-ups 2026-12-12c: fu 1044 (merge `c3a9fc40`, DEPLOYED 2026-12-12, `index-BFYY-iIm.js`)

The user picked fu 1044 from an ask-first list whose option read "price and allowances (no size field)". Of the two remedies the entry
named, the fill was taken and judging with the library rejected (recorded in the spec): a remembered tape's `thickness` and `tapeWidth`
are judged (size, `needs-straight`, `tape-narrow`), so filling them after the run would contradict its issue count; `pricePerFoot` and
`lengthAllowance` are read only by Buying and the tape runs. `withRememberedTapePrice` fills them in `useGenerations`' write, the
library read at write time (fu 1039's stale-closure lesson). The first hook test's design was itself at fault (a 1" top wider than the
7/8" stock tape). The advisor asked for one more pin: an untouched Save of such a project keeps the library entry (it does). Browser
check 4/4 with one paid run. The merged suite's one red was a `curvesPerf` timing guard under load (34/34 alone, twice).

Session close, the same day: the user asked for fu 946 (`cross-spawn`); it was 16 hours short of D18's two weeks, and the user chose
to wait. The audit also showed a new low `minimatch` advisory, recorded as fu 1045 (eligible 2026-12-14).

## Cap snaps: fu 349 and fu 1047 (merge `49c6e6a0`, DEPLOYED 2026-12-12, `index-B0oo0spl.js`)

The user asked for more follow-ups, picked 349 (snap points on section caps) from the ask-first set and, at the first brainstorming
question, said "just dive in": every design call is Claude's, recorded in the spec. `sectionSnapPointsFor` (`document/capSnaps.ts`)
returns `snapPointsFor` first, then the cap's own points: where a drawn sharp line or a mortise edge crosses the plane at a corner of
the cap outline, placed exactly on the plane, and a straight unheaded bore's centre cut across. Two test expectations were wrong
first (a mortise's station and inset are measured to its centre), and a stepped mortise offered a false corner mid-run until the
outline test became "a vertex where the outline turns". The fresh reviewer's one HIGH finding: with the plane lying in a face (a round
tenon's shoulder, a round mortise's floor) every facet vertex was offered; in-plane segments are now skipped. A redundant exemption in
`dropCapPointsIfGone` could not fail under mutation and was removed, the superset property pinned instead.

The browser check (the user's Chrome, Claude driving) found fu 1047: in a straight-down Top view the cut corner lost to the bottom
corner under it, because `pickSnapPoint` broke only EXACT screen ties by depth and the Top view's `TOP_TILT` parts stacked points by a
few thousandths of a pixel. A first tolerance of 1e-3 px was measured too small against that tilt; it is half a pixel. Check 7/7 after
it, fu 350's hand check re-run there. The exports guard caught `SCREEN_TIE_PX` exported with no importer; it was made private.
Merged tree 19289 + 3 todo, build clean; deployed on the user's "merge and deploy", verified by curl. Residue fu 1046 (record-only).


## Follow-ups 2026-12-12d: fu 539 closed by measurement (no code)

The user asked for more follow-ups and picked 539 (X-ray: click and snap through a faded part) from the ask-first set, then said
"use your best judgement, just dive in". Reading before building showed the entry's snap half was never true: `pickSnapPoint` works
in screen space with no occlusion test, so points inside a faded part were always offered. The click half would have worked against
X-ray's own goal, since clicking a faded part is how you walk a piece joint by joint. The guide picker's occluder raycast matches
what is drawn, because faded parts write depth. A browser probe on a duplicate of the tenoned stool confirmed it 4/4. The Tape
measured from a corner inside the faded seat, Move grabbed there and was offered a drop target there, and a click on a faded leg
selected it. Closed with no code; the X-ray spec's §9 carries a pointer.

## Dimensions in Save image: fu 622 (merge `9da3975a`, DEPLOYED 2026-12-12 at `ed3b97cd`, `index-C-zTqoyf.js`)

The user asked for 622, 641 and 1027, taken one at a time, smallest first, and approved 622's design: paint the values onto the
capture, because a drei `Html` label is DOM and never reaches the PNG. The derivation `PlacedDims` used became the one pure
`placedDimsDrawn` that the screen and the capture share. A pure layout puts each label in device pixels and a painter draws
`.dim-label`'s look. `Capture` copies the WebGL canvas into a 2D canvas in the same task as the render. Built inline in two tasks.
Two plan expectations changed by ruling: the stroke is inset half its width (a CSS border lies inside the box), and an empty-list
guard whose mutation could not fail was removed. The browser check (5/5) caught the PNG in the page instead of downloading it. The
fresh reviewer found no Critical or Important issue. Its `roundRect` minor was regraded Important and fixed: an older engine would
otherwise lose the whole image. The other minors are fu 1048. The full suite's only reds were `curvesPerf` timing guards on a
loaded machine, 34/34 when re-run alone.

## Editable rough-sizes table: fu 1027 (merge `0be41bb4`, DEPLOYED 2026-12-12 at `ed3b97cd`, `index-C-zTqoyf.js`)

The user picked 1027 after 622 and ruled one table for the whole shop. fu 271's module-private `QUARTERS` became the shop's
`surfacing` table, edited in Lumber & prices. It is absent until changed, sorted wherever it is read, and checked by
`surfacingFault`. Built inline in two tasks; three plan points were changed by ruling: sizes in inches (the dialog's ruling P1), the
helper file renamed for case-insensitive disks, and Buying sorting the table. The browser check found what the unit tests could not:
`setShopSettings` wrote only `layout` and `materials`, so a saved table vanished on reload. The fresh reviewer found no
Critical/Important issue. Its M1 (the too-thick note naming a size thicker than the part when planed sizes do not rise) was
re-graded and fixed, and that raised fu 271's own loose wording (`a 4" part … thicker than 16/4`). The user ruled "planes to"
everywhere. Minors are fu 1050.

## Add false front: fu 641 (merge `0d4c1f65`, DEPLOYED 2026-12-12 at `ed3b97cd`, `index-C-zTqoyf.js`)

The user chose sizing from the box and approved a short spec. The build ran inline in three tasks:
- a pure planner, `falseFront.ts`, with a gate, the part and the countersunk screw rows;
- the store's `addFalseFront`, modelled on `addApron` (the part set at its WORLD place, fu 931's lesson);
- a collapsed False front section in Properties.

The gate turned out to pass any outer panel of a box, because geometry cannot tell a front from a side; the section is
collapsed for that reason. The browser check found the section mounted in the multi-part view, where one selected front never
reached it. The fresh reviewer then found something Claude's own fixture had hidden: the outline took any touching part, so a
drawer resting on a cabinet bottom got a cabinet-wide false front. The outline is now the front plus the parts at its ends.
The reviewer also found that the overlap check covered only the first placement of a drawer placed twice. Both are fixed with
tests. Three questions went to the user (fu 1052): the section on every outer panel; refusing overlaps where Add apron notes
them; and a false front reaching below the floor.

## The false front's open questions and the copy reviews: fu 1052, 1049, 1051 (DEPLOYED 2026-12-12, `ce9ea7d7` then `b2410125`)

The user handed both fu 1052's three questions and the two copy reviews to Claude ("use your best judgement").
- The section stays collapsed on every outer panel.
- Overlaps stay refused.
- For a false front below the floor, Claude first chose to refuse. The browser re-check showed that the user's own drawer
  project sits on the floor, so with the defaults the refusal blocked the commonest case. The call became a trim: the bottom
  overlap stops at the floor, set by the lowest placement. This is the deployment rule's dev check earning its keep: the unit
  tests had passed both versions.
- The copy reviews changed one pair of labels: `Side overlap` and `Top/bottom overlap`. The draft wrapped to two lines. All
  else was kept as drafted.

## Wedges as cut-list pieces: fu 751 (merge `fbca8771`, DEPLOYED 2026-12-12, `index-UmIsngl0.js`)

The user picked fu 751 from four candidates and chose derived wedges with no schema change over a typed wedge wood and fat end
(fu 1053). The build copied the Keys / Loose tenons pattern: a Wedges block in the cut list, the pieces through every Buying
path, and a weight fill. Subagent-driven, four tasks. Two controller rulings changed the plan: the fat end prints and packs
rounded UP to the tick (the plan had nearest, which could print a blank short), and the weight fill is the part's unwedged
twin's wood rather than `n × kerf × depth × thickness` — Task 3's reviewer found that a round-ended (stadium) tenon is legal
wedged and the formula over-restored it. A first draft of the fill as a `restore` flag was caught before the plan went out:
`weightByMaterial` reads fills without `fillDelta` and would have subtracted it twice; an empty fill of NEGATIVE volume works
in both readers because both are linear in volume. A wedged part now weighs exactly its unwedged twin, superseding the
through-tenons spec's "weight ignores them". Browser check 6/6 on a copy of the through-tenons trestle (screenshots were blank,
the window off screen, so every row was read from the DOM). Copy review fu 1054 approved as drafted.

## Mortise-and-tenon joints named on Plans: fu 714 (merge `a7f8a706`, DEPLOYED 2026-12-12, `index-BS6HkCtA.js`)

The user picked fu 714 and handed the how to Claude ("use your best judgement, dive in"). Recon showed most of what the entry
asked for (haunch, through, wedge words) already printed on the tenon's and mortise's own key lines; what was missing was the
joint's name and any tie between the halves. Design: ONE line, identical on both halves, merged into one instance by the box-joint
corner machinery (JC-1–JC-5). The builder check caught two flaws in the first draft: a joint key from STORED identity
(`storedGroup`) would have merged a Shape's linked users into one tag (an apron table's eight joints as `(1×)`), and stored frames
would disagree with the drawing; the lookup moved to per-trio recognition over the drawn parts (`trioMortiseTenons`, as
`fingerCorners`), a half joining only when the trio keys both. Subagent-driven, three tasks, all approved first time; the final
review's minors went in one fix wave (fu 1056's examples re-derived as real output). Browser check 6/6, first from the DOM, then
by eye once screenshots worked: an apron table's Front view fans four `A` tags at each top corner (two legs' near and far joints
coincide); the user ruled one tag per joint. Copy review fu 1056 owed. The user then left copy review fu 1056 to Claude: the grammar
stood, but the through relation moved to its own last clause (`; tenon flush with the far face`), since after `; shoulders at the
end-cut angle` the bare `, flush` read as the shoulders'; merged `5ec1f2f6` and DEPLOYED (`index-BgYo-EDf.js`).

## One-part stretch and views out: fu 545, 541 (merges `dd0b710e`, `834e3e56`, DEPLOYED 2026-12-13, `index-DcwIJKoa.js`)

The user picked both from the ask-first set ("just dive in"). 545 needed almost no planning: `stretchPlan` already planned a lone
part, so the Overall size section simply shows for one part, headed Stretch, without its thickness axis. 541 became ONE capture loop
(`panels/captureViews.ts`) with no history, restoring the view through its one writers; that needed inv 43 amended (`applyHidden`'s
no-history mode). Save images sits in the Views footer and a Saved views box on the Plans sheet. No schema change.

## Unequal chamfer legs and wedge wood: fu 892, 1053 (merge `97d16db2`, DEPLOYED 2026-12-13, `index-B8yPQoCi.js`, SCHEMA 56)

The user asked for one schema bump for both. 892: a chamfer profile's `depth` is its leg down the edge, stored only when it differs
from `size`, edited as `Reach` / `Depth`; the generation wire's existing `depth` carries it, so `DESIGN_SCHEMA` did not change. 1053:
a tenon's wedges take their own wood (`wedgeMaterial`) and a typed fat end (`wedgeFat`), with a per-tenon swap fill in the weight
(inv 63 amended) and a `wedge-fat` fault. The line `Chamfer <a> × <b>` was a draft; fu 1061 later made it `<a> reach, <b> deep`.

## Make it stopped: fu 894 (merge `65186372`, DEPLOYED 2026-12-13, `index-DUymR6d3.js`)

An Angles chamfer row offers `Make it stopped`: it replaces the cut with a stopped chamfer profile (`stoppedChamferOf`) in one undo
entry, judged by `profileAddRefusal`, now THE added-profile fit decider shared with + Add. The hard part was proving the stored
stopped run is contained in the plane's wood; a mid-run section check settled it. Withheld with its reason when it would not fit.

## Drawbore pins: fu 711, then 1058 the stopped pin (merges `d9d585d1`, `a345dba7`, DEPLOYED 2026-12-13 at `4040999a`, SCHEMA 57)

The user said "go ahead with 711", then "go ahead with 1058 first", handing every call to Claude. A pin is a pair of bores, one
on each half (`pinDiameter`, `pinAt`, `pinFrom`, `pinOffset`, and `pinDepth` for a stopped pin), each judged by its own decider and
never as a tenon or mortise fault (inv 67). `drawbore` recognises the joint's state (`drawbored <draw>`, `pins don't line up`,
`pinned on one side only`); `drawborePlan.ts` is the one walk over the joints that share a tenon or a pin; `setDrawbore` writes
every member in one undo entry. Limits recorded rather than built: linked legs (one Shape) cannot all be bored from outside, and a
tenon shared by two joints needing it bored in two places is refused (`DRAWBORE_TWO_PLACES`). Their residue became fu 1062–1066.

## Drawbore follow-ups: fu 1062, 1063, 1065, 1066, 1064 (DEPLOYED 2026-12-13, five rounds; production `435437cd`, SCHEMA 59)

Each was "go ahead with N" with the calls Claude's, then "merge and deploy".
- 1062 (`c40d4f2f`): Add apron, Fit and Mortise to fit now carry a joint's existing pin onto the new mortise in the same edit
  (`carryDrawbore`), guarded so they never change a stored pin (`keepsEveryPin`).
- 1063 (`7b56260b`, SCHEMA 58): two pins per tenon (`pinSpacing`, centre to centre), the `crowded` fault, and pair forms of every
  pin sentence. Its browser check found two things that were right but surprising: at a corner, a pair refused as `meets` (the
  neighbour's bore), not `crowded`; and a refusal from a select showed at the bottom of the block. These became 1065 and 1066.
- 1065 (`d9b188aa`): a corner leg's first pair leans off centre exactly when a centred one would leave the other joint no room for
  its own pair (`roomForPair`). The test's guessed lean sign was wrong (−1/8", not +1/8"); the expectation was corrected from the
  code's measured output. A first mutation (counting pinned neighbours) survived, so the test gained a pinned neighbour.
- 1066 (`9217bebc`): a refusal shows under the select that caused it, and clears when anything changes.
- 1064 (`435437cd`, SCHEMA 59): a staggered pair (`pinStagger`, signed; `pinAt` the midpoint, so the draw is unchanged), the two
  halves' signs related by `pinSense` (σ). Built by a subagent from the spec; every joint the planner makes has σ = −1, so σ = +1
  was tested on a hand-reframed tenon. Browser check rows 39–45; the 3D view could not resolve a 1/8" depth difference, so the
  bores' places rest on the stored numbers and unit tests.

## The 2026-12-13 copy review: fu 1061 (merge `aaa716db`, DEPLOYED 2026-12-13 at `cc956f08`, `index-Bhje0XbW.js`)

The user said "go ahead with 1061"; Claude read every listed word in the code and proposed three changes, and the user said
"yes, build them". (1) An off-centre pin now names its direction on both halves (`1/8" off centre toward the top edge` /
`…toward the top end`): `1/8" off centre` alone did not tell the bench which side to mark. (2) The signed fields `Along the
mortise` and `Stagger` keep their labels, since the joint's line above them names the direction once a value is typed. (3) A
chamfer with unequal legs reads `Chamfer <a> reach, <b> deep`. Everything else stood as drafted. The browser confirmed the two
halves of each joint name the same physical side.

## fu 946 closed; fu 1045 waits (2026-12-13)

`cross-spawn` 7.0.6 → 7.1.2, the lockfile's only change (merge `ec47c46d`); it also cleared a third advisory on the same range
that had appeared since the entry was written. The bundle came out byte-identical, so nothing was deployed. The user then asked for
fu 1045 (`minimatch`, low); its fix 11.0.10 reaches D18's two weeks at 2026-12-14T19:39 UTC, about 25 hours later, and the user
chose to wait, as they had for 946.

## Drawbore pegs: fu 1057 (merge `46231dd4`, DEPLOYED 2026-12-13, `index-B3QaJfZ0.js`)

The user picked 1057 from four candidates and chose "derived only": no schema change, the peg's wood taken from the mortised
part (a picked peg wood became fu 1067). Each drawbored joint's bores become pegs in a numbered Pegs block after Wedges: bore
depth + 1" long, the pin + 1/16" square (plated to the pin's round), rounded up to the tick; a joint that is only half pinned or
misaligned makes none. Buying packs them as thin pieces beside wedges; the weight is unchanged (holes never enter bodies). Built
subagent-driven in four tasks; seven rulings recorded (among them: the metric line prints the plate size at display precision,
left to the copy review fu 1068). Full suite 677 files / 19818 + 3 todo; browser check 6/6 on a pinned table; the user said
"yes, go ahead" to merge and deploy.

## The peg copy review: fu 1068 (merge `d9172b69`, DEPLOYED 2026-12-13, `index-gT143Zn3.js`)

The user said "go ahead with 1068"; Claude read the six new peg words against the wedge wording and proposed two changes, and the
user said "yes, build both changes". (1) `plated to a 1/4" peg` became `drive through a 1/4" dowel plate`: "plated" is not a bench
word, and the row now gives an instruction like the wedge row's. (2) The planing note says `split or rip the pegs square, the grain
running straight along their length`: a drawbore peg is bent hard as it is driven, and runout snaps it. The metric `6 mm` for a
1/4" pin stands (the pin's own block prints the same number).

## One builder for the thin-piece blocks: fu 1069 (merge `6eb87e96`, DEPLOYED 2026-12-13, `index-hEaxSOhP.js`)

The user asked for more follow-ups and picked 1069 (hygiene) from the open ask-first list. `cutlist.ts` had five near-copies of one
collapse-sort-number loop (Splines, Keys, Loose tenons, Wedges, Pegs); they became one `thinBlock` taking a `ThinBlockSpec` per block,
and `buildCutList` carries one running row number through the five. The no-op was proved by instrumenting `buildCutList` to log every
result across the 58 test files that build a cut list (2964 lists, every block present) before and after: byte-identical once generated
ids are normalised (a first pass moved a round loose tenon's `round` key ahead of `material`; an optional trailing `flags` hook put it
back). Five mutations of the shared builder each failed the block tests. The first full suite caught `keyedMiters.ts`' `Key` left with
no production importer (`exports.test.ts`); it became module-private. Full suite 677 files / 19818 + 3 todo; no browser check (the
capture is stronger evidence for an output-identical change); the user said "merge and deploy".

## A picked peg wood: fu 1067 (merge `51f6a521`, DEPLOYED 2026-12-14, `index-5A-P9ePm.js`, SCHEMA 60)

The user said "go ahead with 1067". The design (approved in chat): store the pick on the MORTISE (`pegMaterial`, beside the pin
group; one bore, one wood, also for a shared mortise), a `Peg wood` select in the Drawbore pin block, schema 60, weight unchanged.
A builder check on the spec found three pin rebuilders that would silently erase a pick (Fit again's `keepMortisePin`, the fu 1062
carry, and the panel's other pin controls through `send`); the spec gained them, plus two calls of Claude's: solid woods only, and a
new joint joining closures with different peg woods takes no pin (`keepsEveryPin`). Built subagent-driven in four tasks plus docs;
the reviews caught a closure test that could not fail (one Shape mortise) and a keeps-the-pick test whose stopped steps were refused
and so vacuous; both rebuilt and mutation-checked. Full suite 680 files / 19850 + 3 todo; browser check 11/11 on a duplicate of the
pegs check project; the user said "Yes, go ahead" to merge and deploy.

## The plywood peg note: fu 1072 (merge `16adc06e`, DEPLOYED 2026-12-14, `index-D0-oMwlh.js`, no schema change)

Unpicked pegs take the mortised part's wood, so a pinned joint in plywood listed plywood pegs. Offered a note, a changed default (the
tenoned part's wood, which would have changed untouched projects' cut lists and the just-kept `Same as the mortised part`), or closing
it, the user chose the note. It first sat in the select's half-width column (three lines); the user asked for it full width, then
merge and deploy.

## The Rough sizes table's minors: fu 1050 (a)–(c), copy fu 1073 (merge `8d79d5d2`, DEPLOYED 2026-12-14, `index-BsfsgWp9.js`, no schema change)

Three minors from the Rough sizes round. Bought sizes that print alike now count as the same size, compared at their 1/64" reading.
A damaged table is refused once, in the section, with its fields marked. `validateShop` no longer lets a damaged table blank every
price. Checking a damaged table in the browser meant copying the user's stored prices aside and restoring them byte for byte
afterwards, because the dev profile is theirs. The copy (fu 1073) was approved before merge.

## The peg note's words: fu 1072 copy review (merge `f7781b87`, DEPLOYED 2026-12-14, `index-C0L8RzkO.js`, no schema change)

The review found two problems with the plywood peg note. A custom sheet named like a wood ("Walnut ply") read as a claim about the
wood itself. The note also said `split`, which was narrower than the refusal's `split or ripped`. The user chose the sheet wording
over the solid-wood wording: `pegSheetNote` now calls the material a sheet.

## A glue-up's thickness by price: fu 558, first half (merge `38cc115c`, DEPLOYED 2026-12-14, `index-D4Gw1CSQ.js`, no schema change)

The user asked only to close out the first half: price picks a glue-up's strip thickness, and the fewest strips win a tie. Each
option is priced on the material's whole purchase, because a thicker strip can share boards another part already buys. The final
review ran a 600-case differential and found the change correct but slow (194 ms on a large project). Caching each thickness
group's packing brought it to about 44 ms, with a guard test. Two comment-only leftovers, the `base === null` skip and the
`gluePlan` JSDoc, followed in `1a1c8866`; the bundle was unchanged, so nothing was deployed.

## Face lamination: fu 559 (merge `87a69023`, DEPLOYED 2026-12-14, `index-CpwWwt5U.js`, no schema change)

A part too thick for every listed thickness is laminated from equal layers of one thickness, the user's choice. The final review's
M1 found that a part a hair over a listed thickness, which prints the same as that thickness, was laminated with a self-contradicting
note (no stock is that thick, beside stock that reads the same). The user ruled that a thickness that reads the same counts as fitting.
`thickEnough` changed for every part, which moved four rough-sizes tests. Two test expectations were wrong: a hand-derived $36, where layers sharing boards gave $30, and
the plan's 38 mm case, which could not catch an inch-only rule (a 38.2 mm case was added). The code was right both times, which is
why tests are mutated, not trusted.

## Scarf joints: fu 560 (merge `a1dc78e1`, DEPLOYED 2026-12-14, `index-BUlFR5wN.js`, no schema change)

A part too long for every board is scarfed from equal pieces at a fixed 1:8 slope, the user's choice. The build broke two more
existing tests than the plan named, both long parts that had been refused and now scarfed; they were widened to stay refusals. For
the second round running, the final review found a gate half (the thin-piece guard) that no test covered. The fix added one test
for lamination too.

## End-grain parts by the piece: fu 561, 274 (merge `b061ad30`, DEPLOYED 2026-12-14, `index-BtNCIXnc.js`, no schema change)

End grain had been refused outright since by-the-piece Buying began. The user chose the two-glue-up method plus single blocks, which
also closed fu 274. The design reuses everything: the per-part placement became `place(part)`, and an end-grain part feeds it
long-grain stand-ins, so a panel too wide for any board is glued from strips and priced exactly like a long-grain part. The one new
seam is the stand-in ids: a panel's strips carry two `#glue:` tags, so the cut list's layout numbering walks back through both. For
the third round running, the final review found an untested gate half: `buyable`'s too-wide clause. Without it, a panel that
would split cleanly is instead scarfed and refused. Note for the next glue-up round: check every new gate's halves with a
mutation before the review does.

## Gluing in place of planing, by price, and the joint switch: fu 558 second half (merge `f94ce646`, DEPLOYED 2026-12-14, `index-fdD6fX2h.js`, no schema change)

The first half let price pick a glue-up's thickness; this half lets price replace a planed board with a glue-up of thinner strips,
only below the board's thickness (approach A; the same-thickness swap the user declined stays out). The design leaned on the first
half's loop: a planed part simply joins `glued` with the board as its default pick. Two lessons. The approved wording's example said
`5/4 stock`, but `tradeLength` prints inches; caught while planning, not shipped. And the final review's critical finding was a
reading question, not arithmetic: a thickness a hair below the board's that PRINTS the same (19 mm beside 3/4") is not thinner to a
woodworker, and offering it brought the declined swap back under a false note. The test that was meant to pin "no planing, no
change" could not reach that path. Its second finding, that a one-at-a-time loop never moves identical parts sharing a board, became
the joint switch at the user's word, and it now applies to every glue-up the loop decides.

## A Labels-sheet sticker per glue-up piece: fu 563 (merge `9ed32178`, DEPLOYED 2026-12-14, `index-B_arf8Iv.js`, no schema change)

The stickers are for keeping a part's strips together until glue-up, so they had to name exactly what Buying cuts, and since fu 558
Buying's pieces depend on the shop's prices. So the Labels sheet reads Buying itself, through an out array of `buildPurchase` (the
`bought` pattern): the design first put the pieces on `PurchaseEntry`, which would have moved every identity hash that covers Buying's
whole output for no change in what it buys; caught while planning. The review found nothing blocking; it confirmed the flat ids
Buying uses are the cut list's own, which is what lets an assembly placed twice get each copy's strips after that copy.

## Glue seams in the viewport and on Plans: fu 562 (merge `5dac2459`, DEPLOYED 2026-12-14, `index-qRKuIMBM.js`, no schema change)

A part with a stored glue-up (fu 556) now shows where its strips meet. The seams are N − 1 planes across the grain, dividing
the CORE (banding comes off first) equally, and each is sliced through the part's own bodies by the section cut's slicer, so a
hole, notch, curve or miter takes the seam away exactly where it takes the wood. `glueSeams.ts` is their one home; inv 16 now
says plainly that a seam is not an edge. Plans draws only the visible spans, through the same hidden-line pass, as a thinner,
lighter path. In the viewport the spec asked for half the edges' opacity; in the user's Chrome that was invisible on an
unselected part (the edges themselves barely show against the grain), and the user ruled "keep them as strong as the edges".
The final review caught one real bug: the seam cache keyed on the part's geometry, which on a square part does not tell
length-grain from width-grain, so a grain change left the seams running the wrong way.

### Pointed hole bottoms (fu 334, 2026-12-14; merge `1ffbdf20`, schema 62)

A twist bit leaves a 118° cone below a blind bore; Sloyd's holes were all flat-bottomed, so a 3/8" hole in 1/2" stock
looked safe on the screen while the bit's tip came within a few thousandths of the back face. A row now stores
`point: true`; `depth` stays the full-diameter depth and the cone is a third piece in `holePieces`, judged as a cylinder to
the tip (conservative) and `too-deep` at the tip. The final review found the point decided in three places that
disagreed (a partly cam-paired row was pointed in the geometry and flat in the words; a square bore entering an end miter
was honoured against the spec; the `boardHoles` readers saw cones the rules said to ignore). The fix gave the point ONE
decider (`pointHonoured`) and ONE drop (`honourPoints`) in `holeFaults.ts`, read through `honouredHoles` everywhere, with a
test that fails if any production module goes back to the raw `boardHoles`. The user judged the cone's shading on real
hardware: "shading looks right".

## fu 1083: the unused-point note names its reason (2026-12-14)

Asked for "the next logical follow-up" with nothing asked-for open, Claude found that fu 334 had shipped without the copy
review every other round had. Reading its strings turned up a real error: the note under a row whose stored point is not
used said `(only a straight blind hole takes one)`, but `pointHonoured` refuses three ways, and a cam-paired row or one
entering an end cut IS straight and blind. The Bottom select hides on those rows, so the wrong note was their only word.
The user approved one note per reason. `pointRefusal` returns which test refused, in the decider's order, and
`pointHonoured` became `pointRefusal(...) === null`, so the reason cannot disagree with what is drawn. Merged `904633b2`,
DEPLOYED as `index-SCW_EoI-.js`, no schema change.

## fu 1078: the design form learns `point` (2026-12-14)

Asked for the next logical follow-up again, Claude measured fu 1078 before proposing it: a pointed shelf-pin row that
Refine's model changed at all (one more pin) came back flat, silently. The user chose teaching the design form `point`
over keeping pointed parts whole. One required boolean on the existing hole item (fu 322's cheap kind) compiled on the
first probe, both forms. The two paid runs passed but the second showed Refine's change list saying nothing of a
flipped point, so `holeLines` learned `now pointed` / `now flat-bottomed`. Before merge, a check of the approved §5 found
that a point-aware `sameHoles` gave a flipped row a fresh id and so dropped its linked hardware; the user ruled for
point-blind matching with the model's point applied (`withPoint`). Merged `b53b882d`, DEPLOYED as `index-aBLwGGb_.js`.

## fu 1081: brad-point bottoms (2026-12-14)

Asked to go ahead with 1081 after the Generate check, Claude proposed storing a brad point as `point`'s second value
(`'brad'`), since every rule about where a point is used is the same for both bits, accepting SCHEMA 63 because a v62
loader drops the whole row for an unknown value. The user approved the nominal D/4 × D/4 spur over a fixed 1/16".
`pointReach` became the one reach; the spur is the point piece at its own radius, so the floor is an annulus the mesh
draws like a counterbore's step and the X-ray void caps. fu 1078's boolean `point` in the design form became `bottom`
(flat, twist, brad) so Refine could carry the bit; both compile probes passed first time. Live: the model kept brad
rows while adding pins, chose `"brad"` when asked, and a plain shelf-pin Generate stayed flat. The full suite's one real
failure was the exports guard: `coneReach` lost its last production importer and became private. The user judged the
spur by eye ("Spur looks right"). Merged `bd196ece`, DEPLOYED as `index-CsZtsGfD.js`.

## fu 1080: a closer envelope for a hole's point (2026-12-14)

Asked for the next logical follow-up, Claude measured fu 1080 before proposing it: a ¼" twist-point hole beside a
back-face dado 0.1" off its axis was refused `off-flat` though its cone cleared the dado by 0.017". The named remedy
(exact cone tests) would have touched seven rules in five modules; Claude proposed instead slicing the point's envelope
into stacked cylinders, which every rule already reads, and the user chose 4 slices. A timing measurement found the
five-piece envelope tripled meets-hole on pointed shelf-pin rows (42 → 135 ms per edit), and that pointed rows were
already 7× flat for want of a broad phase; caching each envelope per call and skipping pairs by a capsule box brought it
to 12.7 ms, with a perf guard. Countersinks keep their mouth cylinder (noted). Merged `7a7078f4`, DEPLOYED as
`index-DB3ztnez.js`.

## fu 1079: points on tilted rows (2026-12-15)

Next after fu 1080. Tilted blind rows are real (rung sockets, dowelled legs, dowelled miters) and a twist bit's cone runs
0.23" past a ¾" socket's depth, so a point that could not be set left breakthroughs unjudged. The point now runs along the
bit from the bottom disc; the one subtle rule is that a point piece STARTS square to the bit, never on the face-plane
ellipse every other tilted piece starts on, so every tilted reader of a piece's start asks `pieceRole`. Tilted too-deep takes
the deeper of the apex and the downhill rim. Plans draws the cone's true silhouette (in a view along the tilt the cylinder's
generators would be wrong). Mutation testing found three conservative widenings no test caught (a slid slice start in
breaks-out, off-flat and the prism); each got a case that only the widening faults. In the browser check Claude's script
closed overlays by clicking every "✕" on the page, which deleted the four hole rows; the user saw a plain leg, and the
store's undo restored them. The user: "Points look right". Merged `c98dffa2`, DEPLOYED as `index-DS3vmDCM.js`.

## fu 573: plugs as cut-list pieces (2026-12-15)

Asked for the next logical follow-up after the point rounds, Claude listed every plainly open entry (all feature-sized) and
proposed fu 573: the Counterbored screw preset already said it "takes a 3/8" plug" but nothing counted plugs. Built on fu 1057's
pegs (derived pieces in a thin-piece block, nothing counted stored). A counterbore row stores only `plug: true` (SCHEMA 64:
the loader rebuilds rows from known keys, so an older build would silently drop it); the user took all four recommended
decisions (preset plugged, the part's wood, not in Buying, the counterbore still drawn open) and the clearing rule (a head
change takes the plug with it). The exports guard turned the store's helper and refusal constant private (its allow list
only shrinks). In the browser check the overlays were closed by their own labelled button, after fu 1079's "✕" incident.
Merged `4f25cce0`, DEPLOYED as `index-CyW4HJV7.js`.

## fu 572: a far-side counterbore on a through hole (2026-12-15)

Asked to dive in and design for the bolt-and-nut case: a through bore counterbored from both faces, so a bolt head sits
below one face and its nut below the other. The far-side head is a third hole piece with role `'exit'`, found by `pieceRole`
(the entry head stays `[0]` by design); `exit-blind` is judged before the entry reach test, and making the hole blind is
refused while the far-side counterbore is set. SCHEMA 65 (an older build would silently drop the stored head). The user
approved the design and wording and left the build to Claude. Merged `d3587ef7`, DEPLOYED as `index-DUgsZoGT.js`.
Residue 1086–1092; fu 577 (1) closed with it.

## fu 1090: the Bolt and nut preset brings its bolt, nut and washer (2026-12-15)

Next after fu 572, built with Claude's defaults. The preset adds and links a `5/16" × <L> hex bolts` type (or `M8 × <L> mm`),
a nut and a washer; the length is the longest stock length that seats the nut without standing proud, else the
shortest that is long enough. Types are reused
by unmarked name, nothing counted is stored (inv 55), and one undo takes it all back. The final review caught the Hinge cup
default going to "Don't link" once the preset's three types existed (fu 1015 (d) again), fixed with `isBoltPresetType`.
Merged `6ce5317f`, DEPLOYED as `index-nKZan7HM.js`. Residue 1093, 1094.

## fu 1094: preset-made hardware types take the library's version (2026-12-15)

Next after fu 1090, widened to the Hinge cup preset (same gap). A preset's NEW type is the browser hardware library's entry
of that name, whole, id included (`libraryMatch`), so Materials & prices shows it as in the library; project types are
reused and never repriced. The review found that a library name spelled differently (`M8 Nuts`) broke `isBoltPresetType`
and flipped the Hinge default again; the bolt preset now matches names ignoring case throughout. The browser check found
that fu 1090's check had written `5/16" nuts` into the user's library through a Materials & prices price edit (such edits
auto-write to the library); it was removed. Merged `fc78667e`, DEPLOYED as `index-B8wxYNuH.js`.

## fu 1093: a bolt type declares its length (2026-12-15)

Picked as the last open residue of fu 1090. The follow-up said flagging a stale bolt needed a stored marker; checked as a
hypothesis, it held: inv 55 says a type's name is never parsed, and the name was the only place the length lived. The user
chose a schema bump over relaxing that rule (SCHEMA 66): `HardwareType.bolt: { size, length }`, a declaration rather than a
counted marker. `boltFit` judges it against the row (too short for the washer and nut, or standing out past the far
counterbore AND longer than the preset's own pick, so a still-fitting bolt never nags), and the Holes note offers
`Use X bolts`, one edit. The builder check settled two calls (a type declaring another bolt is never reused for this one; a
bolt type is named in its own system). Before review, Materials & prices' Save was found to rebuild types from named keys and
drop the declaration; the review found the library's `Differs` note could not be cleared once the preset declared an adopted
entry. The VPS rebooted mid-round (scratchpad, dev server and the user's tunnel lost; the suite re-run). Merged `7166838f`,
DEPLOYED as `index-BlFo1P-u.js`. Residue 1095, 1096.

## fu 1095 and 1096: the bolt note in the bolt's own system; a minted name beside a library entry (2026-12-15)

1095 was a wording question the review raised: after a units switch the note read in the project's units while the type
its button made was named in the bolt's own (`Use 1-3/16" bolts` making `M8 × 30 mm hex bolts`). The user picked the bolt's
own system, and spec §4 was amended. 1096 (Claude's call): a bolt type minted beside a library entry that declares another
bolt took that entry's name, which Materials & prices flags as a clash; it now takes `<name> (1)`, matched by name key as the
clash is. Merged `809b6f9d`, DEPLOYED as `index-Cg84i23U.js`, no schema change.

## fu 1084: a picked plug wood (2026-12-15)

Plugs took the part's own wood (fu 573 decision B); contrasting plugs are common, and a plywood part's plugs read as plywood.
The user picked 1084 as the next follow-up and approved the design and words in chat. A plugged counterbore row now stores
`plugMaterial` (SCHEMA 67), read only by `plugsOf`; a `Plug wood` select sits under `Plugged`. Claude's calls: stored on the
row (a part or document setting could not tell two rows apart); solid woods only (the store refuses a sheet pick with `A plug
is cut from solid wood.`, the loader drops one); the wood goes with the plug (unticking or losing the counterbore clears it);
only a NEW or changed pick is judged, so a stale stored id never blocks an unrelated edit; the bench line stays `, plugged`.
The first full run failed 47 tests: the bump's sed of `toBe(66)` missed the `newer version` literals (67, some as a second
assertion on the next line), `sameHoleRow`'s every-field test, and an exported refusal no production module imported. Fixed;
the second run was green. Merged `7d40e69d`, DEPLOYED as `index-BUP29n15.js`. Residue 1097 (an unpicked plug on a sheet-good
part, record-only).

## fu 1087: a plug in the far-side counterbore (2026-12-15)

A through bolt counterbored on both faces could plug only its mouth (fu 573); the far plug was cut by hand and never listed.
Claude picked 1087 as the next logical follow-up; the user approved the design and words in chat. A flat `exitPlug: true` beside
the exit keys (fu 572's flat-key rule), SCHEMA 68; `plugsOf` adds a blank per hole from the exit counterbore and `hasPlugs` reads
either end; a `Far side plugged` checkbox; the bench line's far `, plugged`. Claude's calls: one `plugMaterial` per row covers both
plugs (the `Plug wood` select shows once, under whichever plugged box comes first, also under a countersunk mouth); the far plug goes
with the far counterbore; the Bolt and nut preset stays unplugged. The version literals were bumped `newer` first this time (fu
1084's lesson), so the first full run had only one red test, a `holesPerf` timing guard under load (12/12 alone twice). Merged
`924bcef0`, DEPLOYED as `index-DAZf4Xaf.js`.

## fu 331: holes open at an edge (2026-12-15)

A Forstner bit at the edge of a board (a finger pull, a closet-rod cradle, a half-hole rack) was a `breaks-out` fault and refused.
The user said "go ahead with 331" and twice "use your best judgement", so the case, the design and the words were Claude's
calls (recorded in the spec). A research pass found the viewport already drew a breaking-out hole's true shape through its
faulted (clipped) path, so the round was a flag and the readers that draw lines: `HoleRow.open` (schema 69), `openNotch` as the
ONE predicate, the `breaks-out` exemption (unbanded side, no cam pair, no end-cut entry), rims clipped and the notch's side-face
lines, the stock edges cut, Plans clipped, the cut-list diagram's masked outline, exact corner snaps, `, open at <edge>`, and the
`Open at the edge` checkbox. Mutation passes caught two redundant guards (removed) and a sed mutant that never applied (bracket
expression in the pattern: python for mutations since). Merged `8a0e1d78`, DEPLOYED as `index-B3EnilcL.js`. fu 1086 (an exit
countersink) was closed by measurement first: the mixed hole is drawn from the countersink face.

## fu 449: tapered (reamed) sockets (2026-12-15)

Staked furniture reams the seat's socket to a taper and shaves the leg's tenon to match; Sloyd could only bore a cylinder. The
user picked it, said "use your best judgement" on approach and scope (Claude chose the whole joint drawn true, legs only, a typed
included angle, schema 70), then "Design and wording approved, build it yourself". Built inline in nine tasks: `taper` on a hole
row and a round tenon; the cone in `holes.ts` (`radiusAlong`, `widest`, `coneSilhouettes`/`coneGenerators`), its fault
(`too-deep` with `taper`), drawings and words; the tapered tenon as convex cone bodies (`ttenon`), not view curves; seating at one
angle within 1/64" at the mouth; a reamed row refused by every other joint's matcher; Bore leg sockets reaming from the underside
with the legs' shoulders fitted to 1/64". An advisor review before the browser check found the viewport's UV memo blind to a
tapered tenon (a stale mesh no unit test sees), the Plans key without the taper words, an exit head not excluded, and the
design-check hint comparing diameters a reamed pair never shares: all fixed and mutation-tested. The browser check then found a
fitted 1-1/64" shoulder printed `1"` (the document's 1/16" precision): a tapered tenon's diameters now print at 1/64" at least.
In-page store reads need the app's own `?t=` module URL; the canvas takes wheel and pointer events dispatched in-page. Merged
`eecf5dd6`, DEPLOYED as `index-BWnoeNEJ.js`.

## fu 1097: the sheet-good plug note (2026-12-15)

With nothing asked-for open, Claude proposed fu 1097 as the next task. When no `Plug wood` is picked, the plugs take the part's own
wood (`plugsOf`), and a plywood or MDF part's plugs were listed as the sheet, which no plug cutter can turn into a face-grain plug.
The user approved fu 1072's peg-note wording for plugs. `plugSheetNote` (`plugText.ts`) shows under `Plug wood` at either end while
unpicked (or the pick is no longer in the catalog) on a part that is not solid wood. It is a note only. Four mutations were killed.
The browser check (5/5) was read from the DOM because this window's screenshots came back black. Merged `2f14ade9`, DEPLOYED as
`index-tt9FaAYj.js`; verified by curl.

## fu 1085: plugged counterbores drawn filled (2026-12-16)

With nothing asked-for open, the user picked fu 1085 from Claude's list and approved the split: the finished views (viewport,
X-ray, section, Plans, snaps) draw a plugged counterbore FILLED, the cut list's part diagram (a drilling view) draws it open.
One decider, `pluggedEnds` in `holeFaults.ts` (in `plugs.ts` it would have closed an import cycle), with `openPieces` the
solid-side reader; a hole not in the stock draws open, so a plug never hides a fault. The viewport draws a flush disc from the
counterbore's own ring vertices with the face's UVs, in the part's grain or the picked plug wood. Spec, plan and subagent-driven
build in 6 tasks with a review each, then an opus whole-branch review and one fix wave (`hasPlugs` reused at every gate, `holeVoid`
given the stock checks, a culled ring). Three older fixtures used the now-plugged preset and were unplugged so they still pin the
open geometry. One more madge cycle accepted (310 to 311; no guard in the repo). Full suite 755 files / 20778 + 3 todo; build
clean. Browser 7/7 on dev, Plans judged from `drawView`'s data because the dialog's drawings are too small to read in a
screenshot. Residue fu 1100 (record-only). Merged `acb10e18`, DEPLOYED as `index-BsJdGlJ2.js`; verified by curl. The
user then passed the plug faces by eye ("plugs look good").

## fu 1100 (e): a plug is wood to guide hits and snaps (2026-12-16)

With nothing asked-for open, the user picked fu 1100 (e) from Claude's list. Round 1085 drew a plug filled, but the two "is this
point air?" readers, guide-line face hits (`lineFaces.ts`) and the stock probe behind the lattice and pocket snaps (`cuts.ts`
`stockProbe`), still tested `insideHole` against the whole hole, counterbore included. `airHoles` (`holeFaults.ts`) replaces a
hole with a plugged end by its `openPieces` through the same decider (`pluggedEnds`), gated by `hasPlugs`. Tests in
`plugDrawn.test.ts`, mutation-tested (the stock gate, the exit clause, the whole hole dropped); an advisor review asked for the
held-point case, pinned by a store test (a held guide hit on the plug face is dropped when the plug is unticked), itself
mutation-tested. One more madge cycle (311 to 312) accepted. Browser 5/5: a guide down the exact axis shows nothing new (the
hole's mouth centre was always a snap), so the check used a guide 0.15" off the axis. Merged `8e26773c`, DEPLOYED as
`index-FGarVpU1.js`; verified by curl.

**2026-12-16: fu 1092 closed by measurement, fu 577 (2) closed (test-only, branch `faulted-head-tests-1092-577`).** Nothing
asked-for was open; Claude took the record-only items carrying no ask-first mark. fu 1092 (a clamped head's far ring on the far
face dropped under `visibleOnly`) did not reproduce: only clean rows are culled, and the ring on the near face is drawn visible,
hidden lines on or off, from below, from above and through a flipped section. Pinned, and mutated red two ways. Full suite 755 files / 20789 + 3 todo green; build clean. fu 577 (2)
gained the line-count test its entry asked for (4 lines on an outrun head, none zero-length); the existing fu 576 position test
had stayed green with the guard removed. Bundle unchanged (`index-FGarVpU1.js`): nothing to deploy. fu 1091 (heads that meet:
step rings in the other head's air) stays open; it touches the viewport and wants a browser check.

### 2026-12-16 — heads that meet drawn as their true shape (fu 1091; merge `707cc190`, DEPLOYED, `index-B5pjA7lB.js`)

The user: "go ahead with 1091". Measuring first showed more than the entry named: beside the step rings in the other head's air and
the floor snap at a floor that isn't there, the mesh had 96 open edges in every meeting case (a gap you could see through when the
radii differed), the part diagram drew both heads whole and overlapping, and its face views drew an 11/32" bore circle that no longer
exists. Claude asked how far to go; the user chose "True shape everywhere". ONE decider, `headsMeet` (`holes.ts`), returns the union's
`near`/`far` pieces, the junction `at`, a `step` (facing the wider side's mouth) or a countersink `crease`; equal cylinders are one
wall. Every drawing and snapping reader takes it; `holePieces`, faults and joinery keep the stored pieces. This revises fu 572's
"two walls only / each closed" (its spec §7 amended). Every test mutated red but one (the shared junction ring survives under
Float32; recorded as defensive). Browser 6/6 on dev; the user judged the sections by eye ("Sections look right; merge and deploy").
Full suite 756 files / 20838 + 3 todo, 4 `curvesPerf` timing guards red under load (34/34 alone twice). No schema change; rollback to
`8e26773c` free. Verified by curl: sha256 local = edge = in-network, old bundle 404, CSP intact.

### 2026-12-16 — a reamed bore entering through its end cut drawn as its cone (fu 1099 (e); merge `c681bd64`, DEPLOYED, `index-B01dTSYN.js`)

Everything open was "ask first"; Claude listed four and recommended 1099 (e); the user took it. Measured first: reachable (the store
takes a taper on an entering row, and no fault), the mesh cut the cone correctly, but Plans and the diagram's side band fell back to
the straight bore, and the viewport rims and the X-ray void slid the mouth ring along the axis, off the cone (~0.017" on the fixture).
`slideToCut` now slides a reamed bore's point along its own generator (`coneGenerator`, `holes.ts`); the two exclusions went. Faults
never slide, so nothing judged changed. The diagram's tilted face-view ellipse improved (0.0195" → 0.0059" off) and stays schematic
(recorded). Every test mutated red, the removed exclusions put back included. Full suite 757 / 20860 + 3 todo green; browser 5/5;
the user: "Looks right; merge and deploy". No schema change; rollback to `707cc190` free. Verified by curl.

### 2026-12-16 — a plug's section cap in its own wood, and a glue line round every plug (fu 1100 (a); merge `92e7b951`, DEPLOYED, `index-CpUrlVEd.js`)

Nothing asked-for was open; Claude listed the ask-first items and recommended 1100 (a); the user took it. `SectionCap.plugs`
fills a plug in another wood in that wood over the cap, chosen by `pluggedEnds`; `pieces` and `outline` stay as they were, so
Plans and cap snaps did not move. The final review found the cap cache blind to the part's own material (`capKey` fixed it).
On the user's eye the colour was right, but a plug in the part's OWN wood vanished on the cut; of a glue line and a shade shift
they picked the glue line: `SectionCap.plugLines`, drawn with the cap outline and never part of it (no new snap points).
Full suite 757 / 20879 + 3 todo; browser 6/6; "merge and deploy". No schema change; verified by curl.

### 2026-12-16 — the plug glue line on the Plans section (fu 1100 (h); merge `0ce2fc23`, DEPLOYED, `index-DNwM8hJJ.js`)

The user picked it next from Claude's list. `CapDrawing.plugLines` projects the cap's plug lines; `SectionBlock` draws them at a
part edge's weight between the visible lines and the heavy cap outline, the hatch running through. Three mutations, all red.
Full suite 757 / 20883 + 3 todo; browser row 7; "Looks right; merge and deploy". A second hatch in the plug stays residue (j).

### 2026-12-16 — glue seams as snap points and tape targets (fu 1075; merge `afea6ce5`, DEPLOYED, `index-CQJQ4mhN.js`)

The user picked fu 1075 (fu 562's residue) from Claude's list. `sectionSnapPointsFor` now adds a stored glue-up's seam points,
section on or off: a corner where a drawn sharp line or an end band meets a seam, and the middle of each straight run between
two. A mortise's floor void sits 1e-7" off the drawn floor, so the drawn crossing is offered, not the slice vertex (an
exact-value test pins it). One more madge cycle (312 to 313). Eight mutations, seven red; the survivor (the turn test) is
equivalent. Full suite 759 / 20896 + 3 todo; browser 3/3; "Looks right; merge and deploy". No schema change; verified by curl.
Residue (record-only): placed-dimension anchors, bore-rim points, a marker colour.

### 2026-12-16 — open notches' meets-hole measured (fu 1098 (a); closed by measurement, merge `47ff1bfe`, test-only, bundle unchanged)

Nothing asked-for was open; the user picked 1098 (a) from Claude's list. The entry's example (two notches whose circles overlap
only past the edge) cannot be built: `openNotch` keeps the centre on the face and one edge crossed, so a meeting past that edge
with another notch or an in-stock hole always has an in-stock point too. The mortise, joint-zone and stretch readers compare
against regions in the part, so none over-reports. A scratch probe (4,000 random pairs, 2,500 meetings, none without an in-stock
point) became `openHole.meets.test.ts`: the tightest legal pair, a bounded 600-draw search, and the one meeting only in air (a
notch beside a hole that already breaks out, kept). Mutations: two red, one defensive skip survives. Full suite 760 / 20899 + 3 todo; build clean. Spec §6 amended. Residue:
D4.3's `holeAgainst` refuses a corner move for a part standing off a notch's open edge by more than `TOUCH` but less than the radius
(found by reading; record-only, in 1098).

### 2026-12-16 — an open notch's air reaches nothing in D4.3 (fu 1098 (g); merge `a58639a3`, DEPLOYED, `index-n7DsAIu5.js`)

The residue found while measuring 1098 (a), picked by the user. Reproduced first: Box joint's move-out of a thinned Back refused
("would pull its holes away from Bottom") for a 1" half-hole notch on Back's bottom edge with the Bottom 1/10" or 1/4" below, where a
closed hole at that edge plans from 1/10". `holeAgainst`'s `holeBoxes` now reads `notchClipped`: a hole `openNotch` names has its
box cut back to the part along the edge's dimension; holes that break out and slivers keep their whole box. Four tests beside D4.3's;
three mutations, all red. Full suite 760 / 20902 + 3 todo; build clean, bundle `index-n7DsAIu5.js`; browser 2/2 PASS in the
user's Chrome. No schema change: rollback free. "merge and deploy"; verified by curl.

### 2026-12-16 — a plug in an end-grain face shows long grain (fu 1100 (b); merge `45d7057a`, DEPLOYED, `index-N2llQxS6.js`)

The user picked it from Claude's list. A plug's flush face took the slot of the face it sits in, so on an end the plug showed the
end's rings; a plug is cut across a board's grain, so its top is long grain anywhere. `plugFacesMesh` now draws a plug on an
end-grain face in a face-grain slot with `crossGrainPlan`: the plug wood's face tile, the grain along the end face's longer side
(Claude's call, passed by the user's eye). Long-grain faces stay grain matched. Twelve tests over every posture and turn, four
mutations red; full suite 760 / 20914 + 3 todo; browser 3/3; "Looks right; merge and deploy". No schema change; verified by curl.

### 2026-12-16 — a solid plug wood in a sheet good takes its own wood's tile (fu 1100 (c); merge `f267a490`, DEPLOYED, `index-CZphE1Nr.js`)

The user picked it from Claude's list. Measured first: a picked solid plug wood drew at the part's tiling, so a walnut plug in
plywood ran 24" along the grain (its own tile is 16"), in MDF 8", and on a plywood edge the FIT axis squeezed its grain to the
thickness. A plug whose wood's family is not the part's now takes `crossGrainPlan` on every face, as an end-grain plug does since
1100 (b); same-family plugs stay grain matched. Thirteen tests, two mutations red; full suite 760 / 20927 + 3 todo; browser 3/3;
"Looks right; merge and deploy". No schema change; verified by curl.

### 2026-12-16 — a clean open notch draws its X-ray void (fu 1098 (e); merge `c76e8d5b`, DEPLOYED, `index-DK-4u70h.js`)

The user picked it from Claude's list. A clean open notch drew no X-ray void and kept its rims on top, as a faulted hole does,
because `drawsVoid` admitted only holes wholly in the stock and clean end-cut entries. It now admits a notch with no fault of
its own, and `notchVoid` cuts the bore's piece back to the stock at its edge. The first build left the piece open on the edge
plane (that side is air); the user's eye caught the ghost cut off from one angle: the ghost draws only BACK faces, so an
open side drops whatever the missing face would have covered. The piece is now closed on that plane. Shown the faulted
corner notch (full rims, the board's straight edges: the faulted path's drawing by design), the user ruled "Leave as is for
now". Full suite 762 / 20949 + 3 todo; no schema change; verified by curl.

### 2026-12-16 — an open notch through an edge band; band glue lines drawn only on wood (fu 1098 (b); merge `3e4ae88d`, DEPLOYED, `index-CkG2iw_j.js`)

The user picked it from Claude's list. Measured first: any open notch across a banded side faulted (fu 331's conservative
call), yet a mid-run rect notch through the same band was accepted, the shop order being band first, then cut. The harm the
clause guarded against already existed: a solid band's glue line ran straight across a rect notch's gap, through air, and
over a face hole or a dado crossing the seam. The spec put that to the user, who approved it. The band clause is dropped, and
`bandGlueLines` (`glueSeams.ts`) draws each run `glueLines` decides as the seam plane sliced through the part, the slicer
glue-up seams already use. The browser check caught a wall line oriented downward by a float rounding error, fixed and
pinned. Full suite 762 / 20943 + 3 todo; browser 4/4; "Looks right; merge and deploy". No schema change; verified by curl.

### 2026-12-16 — a tapered tenon's cone shades as one surface (fu 1099 (g); merge `84479441`, DEPLOYED, `index-DsU4rfN7.js`)

Measured first: a reamed bore already shaded smooth. The faceted cone was the tapered round TENON, built as convex bodies and
lit by flat `computeVertexNormals`. `coneFacetOf` (`bodies.ts`) became the ONE cone-facet test; the edge rule and the shading
both read it, and `bodyMesh` hands such a part its normals part-level. Round rect tenons were left flat, as their own spec said.
Full suite 763 / 20957 + 3 todo; "Looks right; merge and deploy when green". No schema change; verified by curl.

### 2026-12-16 — round rect tenons and round-ended mortises shade as one surface (fu 1101; merge `85a1eac6`, DEPLOYED, `index-BfVHOjzb.js`)

The user picked this over the round-cut-tenons spec's flat-shading note. `stadiumNormal` (`hulls.ts`) is the ONE stadium normal:
`tenonSurfaceNormal` gives it to a round tenon's sides (wedge kerf walls stay flat) and keeps 1099 (g)'s cone; `mortisesMesh`
gives it, reversed, to a round mortise's walls. Loose tenons and Dominos were left flat as residue (then 1102). Full suite 763 /
20964 + 3 todo. No schema change; verified by curl.

### 2026-12-16 — smooth loose tenons and Dominos, and a faded part's halves in X-ray (fu 1102, 1103; merge `fb59c694`, DEPLOYED, `index-M9fY3VWN.js`)

1102 carried the stadium normal to loose tenons and Dominos. Its browser check found the halves invisible in Front with X-ray,
reproduced on the production build (pre-existing); the user asked to check production and then build 1103 on the same branch.
The user's next check found the faded legs' corner and the aprons' end edges popping a few degrees either side of Front when
zoomed out: the faded half's polygon offset, fixed there too. Full suite on the merge 764 / 20970 + 3 todo. No schema change.

### 2026-12-16 — a plug hatched as its own piece on the Plans section (fu 1100 (j); merge `5cec11e2`, DEPLOYED, `index-BAMq-DaK.js`)

Every plug's piece became `plugPieces` (inv 51, beside `plugs` and `plugLines`, none in `outline`), so the Plans section hatches a
plug as its own piece. Full suite 764 / 20982 + 3 todo; "Looks right; merge and deploy". No schema change; verified by curl.

### 2026-12-17 — a reamed bore's exact ellipses on the cut-list diagram (fu 1099 (f); merge `1d6f8672`, DEPLOYED, `index-C8M0XT-w.js`)

The part diagram drew a tilted reamed bore's mouth and exit as schematic ellipses; it now draws the exact ellipse the cone makes on each face. Full
suite 765 / 20996 + 3 todo; "Looks right; merge and deploy". No schema change; verified by curl.

### 2026-12-17 — a twist bit's point angle (fu 1082; merge `ff14f3b5`, DEPLOYED, `index-C3ZRmmNM.js`, SCHEMA 71)

A pointed twist-bit hole row may carry `pointAngle` (135° split point, 90° spotting bit; absent = 118°). `pointReach` stays the
ONE reach, `pointHonoured` decides where a stored point counts (inv 50). The user approved the angle set, the Bottom labels, the
bench words and the refusal, and ruled "Keep the part whole" for Refine. One `keysPerf` timing guard went red under load and passed
alone twice. Full suite 768 / 21028 + 3 todo. Schema 71: any earlier build refuses projects saved at 71.

### 2026-12-17 — a plug in a banded face measured (fu 1100 (d); closed by measurement, docs-only merge `f6da3a5c`)

Measured on dev: the plug draws its own wood through solid and tape bands, and no band line crosses it in the section. Correct as
drawn; nothing built (`docs/browser-verification-plug-band.md`).

### 2026-12-17 — Fit the stretcher again reams a tapered rung's socket (fu 1099 (a); merge `50bc5c88`, DEPLOYED, `index-D2C8dWlm.js`)

Fit stretcher never reamed: a tapered rung tenon met a straight socket. It now reams the socket to the tenon's taper. Claude built
it without the promised design write-up (small, no schema change, no new words) and said so. 12 mutations red; browser 5/5; full
suite 769 / 21036 + 3 todo. Schema 71 unchanged.

### 2026-12-17 — wedged round tenons (fu 1099 (b); merge `ecf8563e`, DEPLOYED, `index-C_8MAV9v.js`, SCHEMA 72)

A round tenon, straight or tapered, may carry ONE wedge kerf (`wedges: 1`, `wedgeDepth`, `wedgeKerf`, `wedgeSpread`, all or none;
optional `wedgeMaterial`, `wedgeFat`). The user approved schema 72, the spread as a setting (`width` or `thickness`), and every new
word. A wedged tenon builds as bodies (`bodyTenons`, never view curves); `roundKerf` cuts the kerf last, two convex slabs past its
bottom; `roundKerfWood` gives weight the kerf's wood back as wedge. The cut list's Wedges block gets one wedge as wide as the tenon
at the kerf bottom. `wedgesAcrossGrain` grew a spread; `roundWedgeGrainRisks` notes a through socket's split risk, and a new wedge
defaults along the receiver's grain (`wedgeSpreadFor`). Two latent losses fixed on the way: `updateTenon` dropped a stretcher's typed
`depth`, and `TENON_FIELDS` let a typed-depth tenon match a tapered one. The full suite caught two exports with no production
importer: `taperedTenons` was retired (every reader meant `bodyTenons`) and `roundKerf` went private. The final review asked for
Plans and the section on a STRAIGHT wedged tenon (a path only tapered tenons took before), the new `mortiseJoints → tenonJoints`
edge (no cycle), and the spec's part-diagram claim (it draws no kerf; spec corrected, residue (i)). Measured on the splayed stool:
the leg's section sits rotated in plan, so the default spread runs 33.5° off the seat's grain and the other choice 123.5°; residue
(h). 29 mutations, 28 red, one equivalent; browser 7/7; full suite 774 / 21095 + 3 todo. Schema 72: no free rollback.

### 2026-12-17 — a wedge's kerf turned about its axis (fu 1099 (h); BUILT on `wedge-angle-1099h`, not merged, SCHEMA 73)

The user picked it from Claude's list ("1099 (h) kerf angle (Recommended)"), approach "Store an angle", words approved as written.
A wedged round tenon gains `wedgeAngle?` (degrees, folded into (−45°, 45°] by `foldKerf`, rounded to 0.1° before the spread is
chosen; no key at 0); `kerfTheta` is the one reader of the kerf's direction and `roundKerf` turns the slab by it, absent angle =
the old planes exactly. A mirror along width or thickness reverses the turn. `wedgeSquareTo` (replacing `wedgeSpreadFor`) squares
the default to the seated through receiver's grain; the panel gets `Wedge turned` and `Square to {Seat}'s grain`. Two corrections
by measurement: the splayed stool's default kerf is 34.3° off square ACROSS the tenon (the (b) records' 33.5° was the leg
section's plan-view turn), and the spec's weight claim was wrong: `roundKerfWood` is angle-independent on a square tip and on any
planar tip cut that does not reach the kerf bottom, changing only when the cut reaches the kerf's depth. Schema 73: no free rollback.

**fu 1099 (i), a wedged round tenon's kerf on the part diagram (2026-12-17).** The user picked it from Claude's list. Measured
first: a rect tenon draws nothing at all on the part diagram, so the user ruled "round tenons only" and the rect half became fu 1104.
`diagram.ts` builds the kerf per view (`tenonKerf`): the end view's two wall chords, and a side view's hidden outline reaching
`m(ρ) = ρ` while the whole radius lies in the slab, else `w·|n·l| + √(ρ² − w²)·|k·l|`. On a mitered end each edge stops where its
reach point (off the centre in depth when it is a wall's) meets the plane, by bisection. Run natively (the user: "go native"). Merged as `c2041be7` and deployed the same day on the user's "merge and deploy" (`index-B1dtEXW_.js`, CSS `index-ChOG-bBq.css`), verified by curl only.

**fu 1104, rect tenons on the cut-list part diagram (2026-12-17).** The user picked it from Claude's list after fu 1099 (i) found that a rect tenon adds nothing to the part diagram, and chose to open an end view per tenon, as round tenons do. `diagram.ts` builds each view's `rectTenons` polylines from `rectTenons.ts`' own planes and spans (`rectTenonLines`); the side views take round tenons' convention, the slice at the tenon's centre in depth. Measured at planning: every fixture fault-free and the miter's shoulder x = 18.5 − y/5. Two plan fixes, both test-side: the haunch test read a thickness view a bore had pre-empted, and the mid-depth mutation could not fail on a centred tenon (an off-centre miter test added). Drawbore pin bores, never on the diagram, recorded as fu 1105. The final review (opus) found two lines drawn where the part has no edge (a cheek past a haunch, a hidden kerf bottom past a round end); Claude fixed both test-first and amended the spec. Merged as `3994b735` and deployed the same day on the user's "merge and deploy once green" (`index-D9z3JnNq.js`), verified by curl only.

**fu 1105, drawbore pin bores on the cut-list part diagram (2026-12-17).** Recorded by fu 1104. The user ruled that a pin opens its own drill face's view ("Open its view"). `buildDiagrams` takes `pinHoles` into its hole passes, so a pin bore is drawn as a hole row's bore, with no note. Inv 50 amended. The final review was clean. Merged as `f1056b0c` and deployed the same day, with no schema change.

**fu 1099 (i)'s deferred Minor, a wedge kerf clipped at a steep miter (2026-12-17).** Measured reachable first: on a built tenon with a 45° end and a 1/4" kerf, the bottom line ran to 1.5" and the walls to 1.496" while the wood stopped at 1.25". The kerf's bottom line and end-view walls are now clipped to the wood. The final review was clean, and a 2500-case fuzz agreed. Merged as `bb5c0bbf` and deployed, with no schema change.

**fu 1099 (d), pins through round tenons (2026-12-17, SCHEMA 74).** The user's call ("do pins first"). One pin goes through a seated round tenon and its plain, untilted socket. Each half is its own stored bore with its own decider (`roundPinFaults`, `socketPinFaults`), never a tenon or hole fault (a new inv 58 PROHIBITION). The world recogniser `roundPin` reads a joint as pinned, drawbored up to 1/8", misaligned, or pinned on one side only. One writer, `setRoundPin`, works over the shared-storage closure, so one leg Shape in four sockets is pinned from the same side of every leg. Leaning parts and tilted sockets are refused (fu 1106). The final review found a pin's wall wrong against a miter sloping square to it; fixed. Its minors became fu 1110. Merged as `007ef99f` and deployed.

**fu 1110, the round pin review's minors (2026-12-17).** All seven were fixed test-first:
- Plans draws the pin's mouths as saddle curves on the tenon's surface (`roundMouthOnSurface`, with the radius per station on a taper).
- A through socket shared by two tenons is refused in words that name the other part.
- Socket pins meet tenon pins on the same part.
- `Remove pin` appears where the Pin block cannot reach.
- A pin on the tenon only shows its size.
- The suggested size comes from the tenon alone.
- The draw bound reads 3.175 mm.

The final review's Important was that a mouth seen along the tenon was a chord; fixed. Its side-view claim did not reproduce. Merged as `0c336c50` and deployed, with no schema change.

**fu 1108, round pin pegs (2026-12-17, SCHEMA 75).** A pinned or drawbored round joint now gets a peg in the cut list's Pegs block, unlike a rect pin, whose recogniser has no draw-0 state. The blank is the socket bore plus 1" long and the pin plus 1/16" square, and it collapses with rect pegs of the same size and wood. The wood is the picked one or the socketed part's. The pick is stored on the socket row (`HoleRow.pegMaterial`), written over the closure, refused when it is not solid, and given the rect block's sheet note.

The final review found that the Holes panel's `Remove pin` left the peg wood behind, which kept a dead material and split cut-list rows. `pegWithPin` in the store now drops the wood with the pin. On a bad stored value, the loader drops only the key. The spec had wrongly claimed that copied fu 1067's rule, which drops the whole mortise. The user ruled "keep it as built". Merged as `309d6bbe` and deployed.

**fu 1111, the round pin and peg words (2026-12-17, copy only).** Claude built a review sheet (`docs/copy-review-round-pins.md`) of every string fu 1099 (d), 1110 and 1108 had added, and flagged one real defect: the Pin block's `Bored from` options printed raw internal words (`Width min face`) and called a length end a face, and the browser check had recorded that without noticing. The user took every proposal. Three calls were Claude's: B2 (the socket's hole line) kept `in from the face`, because the rect mortise lines say the same; E3 named the open edge and the cam its proposal had left out; and the draw bound became a function given `MAX_DRAW` rather than importing it, which would have made a runtime import cycle. Merged as `360d8e34` and deployed, with no schema change.

**fu 1106, staked pins (2026-12-17, SCHEMA 76).** The user wanted a staked stool's legs pinned into the seat, the pin straight in from the seat's edge and level, the legs separate parts. The seat's pin now stops past the tenon (`pinDepth`) and the leg's tenon carries the same line at whatever angle the lean makes (`pinTurn`, `pinTilt`, folded to one stored form). Linked three-legged stools turned out to be unbuildable (part turns are quarter turns), so the user's "refuse them" held by itself. The browser check found that re-picking a misaligned pin was refused because the misalignment was carried as a draw. The final review then found four real problems: "Remove pin" in the Holes panel left the stop behind and the loader dropped the whole socket row (silent data loss); Claude's own ruling had the oblique pin's reach along the tenon wrong (`r·cos t` for `r / cos t`, the spec had it right); Plans drew an oblique pin's walls as if it ran square; and "Stopped" had been offered on staked joints only, against the spec. All four were fixed test-first before the merge, `c12fcc0d`.

**fu 1115, the staked pin words (2026-12-17, copy only).** A review sheet (`docs/copy-review-staked-pins.md`); the user took every proposal. The useful catch was E1: the round stopped pin's fault said the pin "stops before it has crossed the socket" when it had crossed but by less than its diameter; it now reads the rect stopped pin's sentence, from one shared home. The misaligned note now says the cure (choose the pin again). Merged as `bac47cf7`.

**fu 1116 (a), (b), (f), the staked pin minors (2026-12-17, no schema change).** Three of the final review's deferred minors. (a) A typed off-grid Bore depth had been stored exactly on the target row only, every other row of the closure snapping its own stop up to the grid; a row whose far wall is the target's now stores the typed depth too. (b) The Stopped side's stops were computed from the default pin, so a 5/16" pin showed a 1/4" pin's stops; they now follow the stored pin. (f) An oblique pin's angle printed in whole degrees in one place and to 0.1° in another; the user chose `13.0°`, and `tiltAngleText` is now the one formatter. Two of Claude's own test expectations were wrong on the way (a row's `pinAt` read from the wrong face; a pin's angle off its tenon compared with the seat bore's resultant angle, which is a different angle). Merged as `7162f6d8`.

**fu 1113, pins follow the leg (2026-12-18, no schema change).** Changing a pinned leg's rake used to leave the pin reading "the pin's bores don't line up" until it was picked again. The leg follow that re-levels and re-bores a leaning leg now re-pins it through the pin's one writer (`followPins`), in the same undo step; a pin it cannot re-plan is left as it was rather than refusing the lean edit (the user's ruling, P5 (A), "skip"). A typed stop the new angle makes too short takes the side's stop for the stored pin. Two planned tests passed for the wrong reason and were rebuilt until a mutation turned them red; a third (a hand-placed rung) was unreachable and moved to the staked leg's width edit. Mutating `store.ts` in the main tree during the check HMR-reset the open dev page to an empty document; a reload restored it, nothing was lost, and mutations now run in a worktree. Turns, moves and seat edits are left to 1117 and 1118. Merged as `469e567a`.

**fu 1118, a re-bore carries the pins (2026-12-18, no schema change).** The follow-up assumed a seat edit left the sockets seated and only broke the stopped pin. Measured first, that was wrong: a seat's thickness, width or length edit unseats the tilted sockets before it touches a pin, so the user's cure was always Bore leg sockets, and the re-bore then left the pin misaligned or stopping short. The user chose "re-boring carries the pins" over a seat follow (recorded as fu 1119). Bore leg sockets now re-pins, in its own undo step, every joint it re-bored that was pinned before the button and reads misaligned after (`followSocketPins`): the pin keeps its distance from the tenon's shoulder, and takes the side's stop when the kept one falls short. The browser check caught a real bug on its last row: a spec equal to the stored pin is the pin writer's no-op, which returns the same document, so "no refusal" had been read as success and the deeper stop was never tried. A re-pin now counts only if the joint reads pinned (`repinOne`), which also tightens fu 1113's `followPins`; the browser's own project is a regression test.

**Visual review and stale records (2026-12-18).** The user looked at four drawings owed to their eye on dev, Claude driving: fu 1106's oblique pin walls and fu 1110's saddle mouth on Plans (the latter magnified in the page, since at sheet scale the pin is a few pixels), fu 1099 (d)'s pins in the viewport, fu 1099 (i)'s kerf on the part diagram; all four "look right". Claude then recommended fu 1061, a copy review the owed index still listed, and found on reading the entry that it had been decided and deployed on 2026-12-13 (with 1062 and 1063, listed on the same stale line, and fu 894's `Make it stopped`). The index lines, the fu 1115 sheet that had called those words drafts, and 26 source comments were corrected. Lesson: an index line is a summary; the entry's last Status line governs, and it is read before anything is recommended from the index.

**fu 1119, a seat edit carries its legs (2026-12-18, no schema change).** fu 1118 had cut a seat resize's cure to two steps (the edit, then Bore leg sockets again); this removes the button. The leg follow (`followLegs`) was keyed on edited legs; it now also takes an edited seat, a part whose width, thickness or length changed and that carried a leg socket before the edit, and re-bores every socket it had through the same `socketDoc`, then re-pins through fu 1118's `followSocketPins`. Claude's calls, approved with the design: the legs stay and the sockets move to them (legs keeping their inset from the seat's edges would move legs and break stretchers, fu 1117's ground); length counts for a seat though not for a leg; a fitted through tenon is re-fitted by the leg follow's own `fittedTop` rule. Building it changed fu 1118's tests: they had staged stale sockets with a typed seat edit, which now follows, so they make the edit inside a gesture. The final review found that `followSocketPins` scanned the whole document: a plumb drawbore edited in the same selection as the seat was re-pinned with no draw, since fu 1118's premise (every joint the button touches is staked) does not hold for an edit. The follow now takes only the rows the seat groups re-bored. One mutation survives by design (the seat test's socket check; probed: a plain part's section edit keeps a pin joint pinned or unseats it). Browser 5/5 on a duplicate of the fu 1113 stool, the last row after the fix.

**fu 1117, a seat's turn or move carries its legs (2026-12-18, no schema change; merge `569f4d44`).** Measured before designing: a moved leg or seat already had a two-step cure (the note, then Bore leg sockets again), but a seat turned 90° or 270° put every pin on the wrong leg, because the button pairs rows to legs by place and the pin keys ride the row. fu 1119's seat follow now also runs on a seat's typed position or turn and on a Move-tool move outside a gesture, re-boring each row at the leg it served before. Three faults surfaced on the way, each from a different check: the build (re-bores judged against rows still in their old places, so a 90° turn skipped every one; a turned seat's pin side stored in its own frame), the browser (a half turn on the three-legged stool, whose linked legs share one pin, refused because their rows were remapped one at a time) and the full suite (T9a, which used a typed lowering to stage the button's case and now saw the follow do it). The reviewer also caught that the planned mirror trigger was unreachable and its test vacuous. What still does not follow is fu 1120.

**fu 1120 (a), re-boring a stale-turned seat keeps each pin with its leg (2026-12-18, no schema change; merge `e8955e49`).** fu 1117 made a typed seat turn carry its legs, but a seat can still go stale by a turn: grouped on its own and its assembly turned, or saved before fu 1117. Pressing Bore leg sockets then pairs rows to legs by place, and since a pin's halves are stored apart (the tenon's on the leg, the socket's on the row), each row took its pin half to another leg. Measuring before designing found it worse than recorded: with all four legs pinned, a stale quarter turn read `pinned` everywhere while silently moving every leg's pin (fu 1118's re-pin took the neighbour row's side), and the three-legged stool paired no old row at all and bored three new bare ones. On a symmetric stool a stale 90° seat is geometrically a right one pinned on the other diagonal, so only the legs could tell them apart: the leg became the truth. `staleLegPins` re-plans each re-seated joint's pin from its tenon (its place, and the side along its pin's world line, the nearest face where the row's own is not on it; the user's Q1 widened it to the seated `half` pair a stale half turn leaves). Two things the build found: the nearest-face rule could not be told from the row's own side on any fixture until a pin entered from the far edge was added (the four-legged stool's far face crosses another socket, so the three-legged stool carries that test); and the final review found the pass ran over every seat in the document, so a press on one stool rewrote another's pins and a no-op press wrote an undo entry. The old rows the three-legged stool leaves behind are fu 1121.

### 2026-12-18 — fu 1122 D6: a pin's crossing drawn on Plans and the part diagram (`faa77093`)

The viewport round (`0b3a5ab6`) opened a pin's crossing in 3D; Plans and the cut-list diagram still drew the pin straight through its socket or mortise. D6 added three printed-line solvers to the one crossing home (`cavitySpan`, `boreSpan`, `crossingLoops`, built on the loops' own per-generator solves), cut Plans' wall lines with them and drew the loops (a mortise loop seen edge-on as one segment), and gave the diagram's bands axial `breaks`. Two lessons: the planned mortise-line cut proved unreachable under `withCrossings`' guard (its mutation could not fail) and was dropped; symmetric fixtures hid a pin-wall swap until a reamed socket was added. The final review found the cut-entry band left out (a socket under an end miter) and a renderer test that pinned only a count; both fixed before merge. Browser 4/4 on two existing dev projects.

### 2026-12-18 — fu 1120 (b): a seat's other paths carry its legs (`60b4f496`)

fu 1117 made a seat's typed turn or move carry its legs. Measuring fu 1120 (b) found five more paths that skipped the follow: an assembly's turn (90°/270° unseated every leg), an assembly's or a linked seat's mirror (every joint `half`, or `misaligned` with distinct pins), Align and spacing (`applyDeltas`), and fu 1117's own hole, a Move of a seat grouped alone with the instance selected (`followLegs` matched world part ids only). The fix: every path hands `followLegs` its items' world parts (`worldIdsUnder`); the seat gate also reads a reflection (`sideAt`), and a seat only placed anew follows only when a row left its leg, so a stool moved, turned or mirrored whole stays the plain edit; the assembly and mirror paths follow seats only (`seatsOnly`), because a reflection changes a leaning leg's world lean with no lean edit.

The final review (opus) found the round's one real regression: `seatRows` was filled before `socketDoc` ran, so a REFUSED re-bore (one copy of a shared seat turned) still remapped the shared rows' pin sides, and the copy that did not move went from `pinned` to `misaligned`. Fixed: a refused group's pins are left alone. That also undid the evidence for "a linked seat's own mirror follows": it had only come right through the same shared-row remap, with a partner over no legs. With the fix, both measured layouts are refused (the plain mirror). The wiring was briefly removed, then restored after the advisor's check showed it changes no measured result and is safe either way. A second, low finding: a move exactly along parallel legs' axis keeps every row coaxial, so the gate skipped the re-fit; the gate now also asks that a fitted tenon still reach the top.

Browser (dev, the user's Chrome, duplicate `fu 1120b check: seat paths` of the three-legged staked stool): group, turn 90°, mirror, undo, Align: every leg seated and pinned, one undo entry each; the mirror re-run after the fixes. Merged `60b4f496`, deployed `index-COHzC0Bp.js`.

### 2026-12-18 — fu 1121: sockets no leg stands in, named (`802bd3e9`)

Bore leg sockets never deletes a row, so a seat could carry angled through bores no leg stands in: drawn, cut and listed as holes through nothing. Measuring found them reachable without a stale save: a deleted leg leaves its socket, a leg moved out from under leaves one, a leg moved and re-leaned adds a new socket beside the old, and a stale turn of the three-legged stool doubles its holes (3 → 6). The design (approved) names them rather than deleting: `deadSockets` in `legSockets.ts`, a note on each such row in Holes, and a count in Bore leg sockets' note, following fu 979's orphaned-joint notes.

The final review found the round's bug: a seat linked to a copy over no legs named every row on that copy, and its ✕ would have removed a live, pinned socket from the stool using it; a row is now dead only in every copy. It also found a raised seat (a drag, no follow) naming every socket. Claude's first fix let any parallel leg whose axis meets the underside vouch for a row; the advisor's check showed that hid a bench's deleted leg's socket (its partner shares the lean) and a hand-bored hole parallel to a seated leg, and that a test had been loosened to fit the code instead of the other way round. The test was restored, a bench case added, both run red first, and only a leg with no socket of its own now vouches. The user approved the wording and the rule on dev, then merge and deploy.

### 2026-12-19 — fu 1123: the leg-copies refusal gets its own words (`2753dde5`)

With "Tenon the legs" ticked, Bore leg sockets refused a leg whose linked copy stood off the seat with the seat-copies sentence ("Its copies stand over different legs … make this part unique"), read on the seat's button as the seat's copies. fu 1121's measuring found it reachable from a plain 3" seat drag. The user chose split wording: a copy under no seat is named as a stray, with the leg it copies; copies all under seats whose tenons differ get a sentence of their own; both end with the way out the checkbox gives (clearing "Tenon the legs" bores the sockets alone). Claude extended the approved sentence to a plural and named strays before a mismatch (moving them back is the first fix). `fitLegs` now keeps strays apart from mismatches; the seat-copies refusal is untouched. Browser on dev (a new imported stool, Back left moved off): the stray sentence, then the sockets bored with the box clear. Merged and deployed on the user's "Yes, go ahead".

### 2026-12-19 — fu 1120 (c): a leg's turn keeps its world splay; its move and mirror carry its joint (`4aa910fc`)

A lean was stored in the part's own frame, so turning a splayed leg swung its splay round the room and left its socket behind; a 270° press of Bore leg sockets after a linked turn even moved Back left's pin. The user kept the world splay and ruled that a linked leg's Turn is refused, since its copy shares the lean. A Turn of an unlinked leaning leg now rewrites the stored lean (`turnedLean`), the face swapped on a quarter turn, so it only chooses which face shows (inv 57 changed). A linked one is refused with "Front right shares its lean with Back left (linked): unlink it to turn it alone." (Back left splays the other way in the room, so "leans the same way" was dropped). A leg's typed move, Move, Align, spacing and mirror re-bore and re-pin in the same edit; a gizmo drag stays stale. `keepsPinned` refuses any re-pin that would move a pin that read pinned. An assembly's turn or mirror of a leg is still unfollowed (the leg leaves its socket under every such op tried). Browser 5/5 on dev, including the staked stool's rake-only leg. Merged and deployed on the user's "yes".

### 2026-12-19 — fu 1120 (c) residue: an assembly's turn or mirror carries its legs' joints (`440991e1`)

Legs grouped and then turned or mirrored left their joints stale or misaligned, and after a mirror the button could not mend them. Measured first: dropping `seatsOnly` re-levelled reflected legs at their old tops, and putting them in the follow's moved set fixed every mirror but left every turn misaligned. The design (the user left the button unchanged, Q1 (a)) carried such legs in the moved set; at build, a half turn showed a staked pin's own side still on its world line but facing away, so an unpinned joint's side goes to the nearest face, all rows at once (one at a time each new pin met its neighbours' stale ones). The fresh-subagent review found a refused re-pin left a leg seated and misaligned where the plain op left it stale; the carry became whole or nothing (`lineJointsHeld`), and its fixtures became T11 and T12. Browser 5/5 (mirror, 90°, one undo, redo). Merged and deployed on the user's "Merge and deploy".

### 2026-12-19 — fu 1125: a linked leg's height move refused (`440991e1` → `1a9ab22c`)

The last unfollowed leg edit: a typed Y on one linked leg left it stale, though both copies moved together followed. The user chose to refuse it, after fu 1120 (c)'s linked-Turn ruling. The design said the re-fit would change the leg's length; the build measured otherwise: `fitTop` keeps the length, slides the leg back along its axis to the seat and re-levels its end cuts, which the copies share. So the sentence names the fitted ends: "Front right shares its fitted ends with Back left (linked): unlink it to move it alone." The review found the refusal also froze a gizmo drag silently (a gesture, never followed); it is now skipped inside a gesture. Seen in the browser and left as is: a typed Y on an unlinked fitted leg is re-seated by the follow, so the field shows where it went. Browser 3/3. Merged and deployed on the user's "Yes, go ahead".

### 2026-12-19 — fu 1126: a linked leg's move refused on the Move tool, Align and spacing (`1a9ab22c` → `904b2355`)

fu 1125's residue: the Move tool, a group move, Align and spacing still wrote a linked leg's move stale. The user chose the same refusal and words, and that a refused Move-tool commit drops the grab (the sentence shows under the tool until the next grab, tool change, selection change, edit or undo). The design's decider was fu 1125's (re-fit the moved leg at its own socket, refuse when its stored ends change). Rather than trust it, the build ran it against the follow itself: `movesRefusal` mocked off, every path over every set of legs and seat on the stool, and on stools with a copy already nudged or stranded, comparing "refused" with "left stale". That found three errors the unit tests could not: a leg moved out from under its seat is skipped by the follow linked or not, so refusing it was wrong; a copy is re-fitted under whatever seat it stands, not by its socket pairing; and a seat moving in the same edit must be judged where it lands. The decider now asks the follow's own question (would the copies' re-fits differ), which retired fu 1125's keep-the-ends shortcut. 1,122 cases, no mismatch; a fresh review re-ran it on turned, mirrored and two-stool layouts with the same result. Left on record: a moved seat over an already stranded copy, a reamed copy under another seat, Stretch (no leg follow at all). Browser 5/5. Merged and deployed on the user's "Yes, go ahead".


### 2026-12-19 — fu 1126 residue, fu 1127, fu 1122 (b): Stretch carries the legs; a re-pin keeps its partner's depth; a pin leaving its socket across it (`904b2355` → `9be94333`)

Built under "work on follow-up tasks, even those marked ask-first, and use your best judgement", three stacked branches. Stretch had no leg follow at all, so a stretched seat's sockets went stale: it now writes `followLegs` in the stretch's one edit and refuses through `movesRefusal` (moved to `legSockets.ts`) so the preview shows it; a 1,215-case matrix against the unguarded follow found no mismatch. Measuring that found fu 1127: a closure re-pin dropped over its partner's 1/16" because `keepsPinned` judged it with the depths the re-pin had just changed; it is now judged again with every still-pinned row's stored depth put back (`keptDepths`). fu 1122 (b), Claude's call that it is a fault: `leaves-socket` was judged only along the socket axis, so a tilted socket's pin could break the mouth face, a through socket's far face or a blind floor and read clean; `leavesSocket` now judges all three (never more lenient, untilted rows unchanged; 65 pinned rows on the dev profile, no flips). Merged and deployed on "Yes, merge and deploy all three".

### 2026-12-19 — fu 1122 (a), fu 546, fu 547: socket windows zipped; Stretch re-lays hole rows; Stretch along dovetailed corners (`9be94333` → `c366f08c`)

Three stacked branches. A wide pin's socket window was triangulated by earcut and reached 0.023" into its bore; `windowTriangles` now zips column by column (0.0010"). Stretch re-lays a hole row the line runs between at its pitch (`relay`; off-pitch and over-500 refusals; the preview names changed rows). A dovetail along the joint line is kept as stored and re-lays from the grown span, measured first (every kind partitions); a mate that would not stretch with it, or a shrink too narrow for its tails, refuses. Box joints along J were left as fu 547's residue. Reviews moved fu 546's cap check and fu 547's gate. Merged and deployed on "Yes, merge and deploy all three".

### 2026-12-19 — fu 547 residue: Stretch along a box-jointed corner re-lays the fingers (`c366f08c` → `da92dc86`)

Picked by Claude under "choose a feature-sized task/follow-up … build/test/ship it". `relaidFingerCuts` re-lays a finger set over the stretched span at its own width (ids from the stored J min, so the mate's set agrees); `stretchPlan` keeps every finger corner of a grown part paired and reads `capFault`. The review found a mirrored linked side threw; fixed, and the re-review ran 3,245 cases exact against the planner. The deploy was first blocked by auto mode: "ship it" in a task brief is not the explicit merge-and-deploy go the classifier needs; it went out on the user's "go ahead and merge/deploy".

### 2026-12-19 — fu 503: box joints and dovetails on one part (`da92dc86` → `e1d50de3`)

Picked by Claude under "pick another feature-sized follow-up and build it": a drawer dovetailed at the front and box-jointed at the back. Each planner refused a part carrying the other kind (`featureOf`). With both refusals lifted in a worktree, the happy paths already worked (both orders, re-plans, half-blind and lipped fronts, linked sides, Stretch, the cut list), and four layouts broke silently: both kinds at one end, a three-way corner (0.406" overlap the only signal), lips along the edges moving a box-jointed part's faces (its corner lost), and box joints beside edge lips. Those became R1–R4 (per-end `endRefusal`s and a new `JointKind.crossDimRefusal` in `planCorners`' step 3), plus a dovetail-side net (`partedBoxCorner`); the box side has no net, which would need a `boxJoints` ↔ `dovetails` import cycle. The review found the one hole that left: `featureOf` had also been the fu 982 move-out's D4.3 guard, so a box re-plan could move a thinned Back whole off a sound dovetail; `JointKind.crossJoints` now refuses it, naming the partner. The re-review found only lost names in two refusals (fu 1128, record-only). No schema change. Browser 6/6; merged and deployed on "Yes, go ahead".

## H stretchers (fu 476) — 2026-12-19

Picked by Claude under "choose a feature-sized task/follow-up, use your best judgement … and build it". The stretcher planner turned out nearly generic over its two holders: only the line (`rungLine`, where a LEG's axis crosses `y = h`) and the finder (`rungLegAt`, upright only) assumed legs. So one line dispatch (`lineBetween`) and a rails finder run after the unchanged upright-first one. A probe before planning (a hand-built middle rung on the square stool) showed support needed nothing new. The advisor's pre-plan review moved the station from world extents to SHOULDER spans and named the linked-rails case. Testing that case showed a turned twin's shared row is mirrored about the middle, so only a centred rung works on linked facing rails. The final review then found Fit again boring a second row into linked rails when a socket was missing; it was fixed before merge. A read-only sweep of the dev profile (437 projects) found nothing newly treated as a middle rung. Dev-page trap repeated: after a reload, the app's store is at a `?t=` module URL, and a plain import gets a fresh, empty instance (the name guard caught it). Merge `5ff98d08`, `index-Cq8e0r5U.js`.

## Proud fingers and tails (fu 487/499) — 2026-12-19

Picked by Claude under "choose another feature-sized follow-up and build it". The two follow-ups are one feature: the same allowance at the same kind of end. The pre-build review caught the station problem: lengthening a part moves its cut end, so every hole or cut station measured from that end would drift. The banding precedent decided it: the sheet keeps the model's stations, measured from the finished end, and the proud line says so; the joint lines print the depth to cut. The final review found the banding note (`coreNote`) still printing the flush cut size (fixed) and proposed gauging the dovetail bench's baseline at the depth to cut; measured, that re-sloped every tail (40 values moved, the pin fixed at the end), so it was reverted and the bench stays the finished joint. Schema 77 (`stock.proud`): the first refusing boundary since 76. The first full run had 5 failures in 2 files: three were `mirrorFreeIdentity` (the default allowance dropped in its canonicaliser, as fu 557 did), the other two went uncaptured (tail -25) and did not recur on the green run. Dev-page trap: an edit in the main tree HMR-reset the open dev page; reloaded before touching it again. Merge `94a25b56`, `index-DWqgUBAX.js`.

## Four-finger box-joint corners (fu 489, narrowed) — 2026-12-20

Picked by Claude under "choose a feature-sized task/follow-up, use your best judgement … and build it". The layout's floor was five fingers because three read as a tenon to `findTenons`. Measured before building: four fingers read cleanly part-locally, but three still re-read equal-thirds tenons and centred slots as fingers, so the floor moved to four and three stays open (it needs a reading confirmed by the partner part). An uneven corner or a span-read stretch landing on four now gets the odd-count refusal with a suggested width. The final review pinned the moved uneven/stretch boundary at four. A read-only sweep of 441 dev projects found nothing newly read as a four-finger set. Assembled flush corners drew only faint end-grain lines, so the look was re-checked exploded (the user's eye owed). No schema change. Merge `f75b43bc`, `index-_lyqZX4u.js`.

## Joinery tolerates round tenons (fu 460) — 2026-12-20

Picked by Claude under "choose another feature-sized follow-up and build it". Add joinery, Repair and a joined Refine refused the whole document when any part had a round tenon (`tenonRefusal`). Following fu 905 round 1's and fu 970's pattern, the refusal was deleted and each harm measured instead of assumed: growing a tenoned entering part moved its tenon off its end, and a pocket in the slab from shoulder to end faulted the tenon. So a round-tenoned part is LEFT ALONE (never grown, trimmed or moved), and every kind whose pocket meets a tenon's zone is ruled out at that site (word `round tenons`). The remedy fu 460 itself named (a `resize` rebase) was not built: leaving the part alone made it unnecessary. Measured safe and pinned: seats survive every kind, a rung makes no site with its legs, a half-lap move of a socket holder is already refused by the move guard, and loose tenons are never planned at a tenon's end or zone. Read-back and the joined Refine's guard compare `tenons`; the guard was widened in `run.ts`, not `keptWhole`, so which assemblies Refine keeps is unchanged. Eight mutations all red. Browser 4/4 on dev (2 paid runs): 4 mortise-and-tenon joints, seats intact, a joined Refine keeping all four. No schema change. Merge `d6ade44d`, `index-iZCrgLWA.js`.

## Prices in the shop's currency (fu 270) — 2026-12-20

Picked by Claude under "choose a feature-sized task/follow-up to work on, use your best judgement when it comes to questions, and build it", after ruling out the ask-first and already-measured candidates (492 reopens 441's ask-first refusal; three-finger corners need a partner-confirmed reading across ~30 callers; glue clearance falls below display precision; exploding along joints is mostly the user's eye). Sloyd printed every price as US dollars. A browser-level Currency now sits in Materials & prices beside the prices it labels (`sloyd.shop.v1`'s `currency`, absent = dollars), so no schema change; `formatMoney(cost, currency)` stays the one home of money text (en-US grouping on purpose, the currency's own decimals) and Buying threads the shop's code through every priced line. It relabels and never converts: exchange rates would need a network call the CSP forbids. A malformed stored code reads as dollars with its own notice (fu 1050 (b)'s pattern); a Save takes the currency only when changed (fu 1033). The first mutation pass found four live gaps (the piece, tape and hardware lines; an explicit USD stored), each then pinned. Browser 5/5 on dev, the user's stored prices copied aside and restored byte for byte. Merge `0e3b4417`, `index-CsCAAfeV.js`.

## Add joinery chooses box joints (fu 488) — 2026-12-20

Picked by Claude under "choose another feature-sized follow-up and build it". Joinery could only leave a box-jointed part alone; now its model may choose `box-joint` at a corner, and the joint is made by Box joint the corners' own planner, so there is still one decider of fingers (inv 61). The kind is ADDED by a trial rather than offered everywhere and narrowed (the loose-tenon round's shape inverted): `allowedFor` is untouched, so every site list without a corner is byte for byte. Two review findings shaped the trial: the joined-Refine pin showed a kept box-jointed part being offered fingers (so the trial skips every part joinery leaves alone), and a linked drawer, whose Shapes refuse a corner planned without their mates, was offered nothing until the candidates were planned together. Box-first and box-after gave the same document on a drawer with a dadoed bottom, so the build sits after `applyJoints`, beside the loose build. On dev the model gave a drawer four box joints and a carcase none; a joined Refine of the jointed drawer came back unjoined through inv 61's (c) guard (fu 1130, ask first). Merge `bc10d1e7`, `index-CKKe3KQj.js`.

## Add joinery chooses through dovetails (fu 501, narrowed) — 2026-12-20

Picked by Claude under "choose a feature-sized task … use your best judgement". fu 488's box-joint trial and build were generalised into one `cornerTrial` and one `buildCorners` over corner kinds (`BOX`, `DOVETAIL`), so Add joinery may now choose `dovetail` (1:8, Auto count, through only) at a corner Dovetail the corners can plan; the drawer rule of thumb was split on purpose so a drawer prefers dovetails. A linked front/back Shape left unturned is refused by `dovetailPlan`, which a pin exposed. Merge `3d4eb505`, `index-d_w80I5N.js`, no schema change.

## Add joinery chooses half-blind dovetails (fu 501's half-blind round) — 2026-12-20

Claude's pick under "choose another feature-sized follow-up and build it". A third corner kind, `HALF_BLIND` (Auto lap): the trial records which part takes the lap as `Site.lapIn`, printed `(lap in <part>)`, and the build runs after the through dovetails. The browser check taught a viewport lesson: the "Front" preset looks from +Z and shows a drawer's BACK, so the half-blind front was measured by drawn lines per face (0 on the outside, 18 inside) rather than judged by eye. Lipped dovetails were measured afterwards and found not to be a joint choice (a lipped joint grows the front; an overlay front refuses). Merge `863f284f`, `index-DnuXOycM.js`, no schema change.

## Add apron Through and Wedged (fu 755) — 2026-12-20

The user picked it from Claude's list ("Go with 755, use your best judgement"), reversing the through-tenons spec's "aprons are blind" call. A `Through` checkbox under Mortise and tenon plans through mortises and gives each tenon its own leg's depth, flush with the far face; `Wedged` adds two kerfs at the hand section's defaults, now one home (`wedgeDefaults`). Leaning legs refuse, since a square tip cannot lie flush on a face it meets at an angle. Two mutations survived the first pass (the found apron's ends were only ever read as a pair) and were pinned end by end. After the build, the advisor asked for a linked-legs probe and it found the real gap: legs linked as ONE Shape, as Generate makes a table's legs, put both ends' through mortises in one hole cut from opposite faces, and `seatedInMortise` only seats a tenon entering at the mouth face. The planner had refused with a misleading "would meet another mortise"; it now says why (D9), and the real fix, a through mortise entered from either face, is fu 1131 (ask first: an inv 67 recogniser change). A first full-suite run beside the mutation runs had two unexplained failures; the run alone on the final head was clean (841 files, 22283 + 3 todo). Merge `d8532458`, `index-CJvd0ptC.js`, no schema change.

## Pinned box joints (fu 490, narrowed) — 2026-12-20

Claude's pick under "choose a feature-sized task or a set of related follow-ups to work on, use your best judgement … and build it" (a typed dovetail pin width was passed over: the user ruled the pin fixed). A probe measured the gap first: a through bore drilled along a box-jointed corner's J on both parts faulted off-flat on each (it runs through the part's own notches) and listed nothing to make. The build keeps inv 61's shape: a pin is two ordinary through rows, recognised by `boxPins.ts`; `holeFaults` judges its off-flat with the set's own notches filled (the partner's fingers fill them), the drawn wall stays clipped, `pegs.ts` lists one peg per pinned corner, and Pin the corners in the Box joints section writes them. The browser check found what the unit tests had not: the Cuts section's kept-overlap note named the pin as "a hole reaching the box joints", and the store would have refused editing the pin's row under Holes; a pin is now its set's own joint everywhere a zone is read (D3a, `pinOfZone`), which also keeps it through Box joint the corners again. The advisor then caught two holes in the tests: every fixture had one thickness, so swapping the pin's station and inset passed (a 3/4"-front drawer now pins it), and the too-thick bound printed `thinner / 2` unrounded (now whole grid steps, the printed size the accepted size). No schema change.

## Ramp stops for stopped chamfers (fu 893, narrowed) — 2026-12-20

Claude's pick under "Choose another feature-sized follow-up and build it". fu 492 (kept assemblies) was passed over because it would reopen fu 441, an ask-first decision; the ramp was the bounded half of 893 (a lamb's tongue is curved, and a scaled roundover is not convex). A stopped chamfer's `Stops` can now be `Ramp`: beyond each station the chamfer's triangle shrinks to the arris over twice its larger leg, one tetrahedron per stop, so bodies stay convex. The ramp travels into the geometry view as `CurveSpan.ramp`, beside round tenons' `square`, and every reader of a run-out branches there: the pieces, the independent oracle, the air tester, the reach. Schema 78, because a v77 build would silently drop the key and draw the router's cone. Two things only showed up outside the geometry. The Profiles row rebuilds every edit from chunk-1 fields that know nothing of the stop, so the first draft would have lost the ramp on any Reach edit; the row now carries it. The browser check found the Plans key still saying `, stopped`. Mutation testing found that on equal 1/4" legs the ramp's reach equals the router's (both 1/2": the router's bound is bearing + leg), so the reach test could not fail; it now uses unequal legs. The advisor's close-out asked to measure what a stored ramp does on a tight arch. The first draft's `ramp-swept` fault leaked into the straight judgement and so blocked the fallback to straight, which the routed stop takes: the stop was built swept and faulted. The fault is now judged only when authoring, as `chamfer-full` already was, and a fallen-back stop builds the router's run-out.

## Per-project prices (fu 265, narrowed) — 2026-12-20

Claude's pick under "Choose another feature-sized follow-up and build it": the lumber-yield round's option C, the user's own. Prices were browser-level only (`sloyd.shop.v1`), so an exported project could not say what it was priced at. Now a project may carry its own price per material (`doc.prices`, SCHEMA 79): per bd ft, or per sheet for a sheet good, typed in a field under each Buying entry. It is used only where this browser buys the material the same way (a piece-bought material's entry says the project price is not used), and a note names both prices. `projectPrices.ts` is the one home; `buildPurchase` derives an effective shop at its top (`projectShop`, the same object when the project has none, so every unpriced project prints byte for byte as before — the cut-list identity hashes held). `pruneMaterials` takes a dropped custom material's price with it (inv 49). Refine carries the prices at both of its sites; the second (the re-join) turned out to be an equivalent mutant, since joinery's tree is written back from the already-carried design. fu 270's spec reasoning ("prices do not travel, so currency should not") was amended: the currency stays the browser's for a different reason (one total, one currency). Browser 6/6 on dev. Residue 1136, copy review 1137.


## Lamb's tongue stops (fu 1134 (a)) — 2026-12-20

Claude's pick under "choose a feature-sized task … and build it": the classic hand-cut stop for a stopped chamfer, the residue of the ramp round. A third stop kind, `runout: 'tongue'` (SCHEMA 80): beyond each station the chamfer section is scaled toward the arris by the ogee (1 + cos πu)/2 over 3 × the larger leg, tangent to the chamfer at the station and to the arris at the end. It reuses the ramp's path wholesale — the span carries `ramp: L` plus `tongue: true`, so every ramp reader (reach, testers, keys) needed no change — and only the shape asks. Convexity (inv 48) comes from slabs: in each slab the scale is affine, so each piece is the ramp's own construction. The part that looked risky, drawing it as one surface, fell out of the existing a2 machinery: tagging the slabs' chamfer-face planes with their section-edge index (the ramp's are untagged) made the smooth-pair rule join them to each other and to the band, and a branch in `runoutNormals().lineNormals` gives the true normal. The bump was forced by the 79 loader dropping the whole chamfer for an unknown `runout`; from 80 an unknown stop string refuses the project instead, so the next stop kind needs no bump. 15 mutants, all red. Browser on dev: one smooth tongue, no facet lines, words in the row, cut list and Plans. Residue 1138, copy review 1139.

## Per-project piece prices (fu 1136 (a), 2026-12-20, schema 81)

Claude picked this under "Choose another feature-sized follow-up and build it". It was fu 265's named non-goal: a project could
carry its own price per bd ft or per sheet, but not a board's price where the browser buys by the piece. fu 265 left it out
because shop sizes are keyed by browser-local ids, so P2 keys a project price by SIZE instead, read as the stock table reads it
(1/64"). The price lives on the existing `ProjectPrice` as an optional `size` (P1), so fu 265's carriers (prune, Refine, undo)
come for free. `projectShop` writes the price into every stock entry of that size, so the packer and the price-plan search take
it as the browser's own price; a test pins that it changes which boards are bought. Schema 81, because an 80 build would read a
sized price as the price per bd ft.

The browser check found a gap the unit tests had not. A browser with unpriced pine stock bought a 1×6, and fu 273's note said a
1×4 would hold the parts (no price set), but there was no field to price the 1×4. The fields now include the smaller unpriced
sizes that note names. Pricing the 1×4 then switched the purchase to it. 12 mutants, all red.

## fu 257 — explode along joints (2026-12-20, branch `explode-joints-257`)

Claude's pick under "Choose another feature-sized follow-up and build it". The exploded view gains an opt-in `Along joints`
mode: each recognised joint (round and rect tenons, loose tenons, dowels, box joints, dovetails) gives its two parts an
engagement axis, a part moves away from its partner along it, and a part's directions are summed so opposite pulls cancel.
On a mortise-and-tenon stool the aprons hold their ring and the legs slide off diagonally, which is how a drawing of the joinery
reads; the radial explode scattered the aprons up and away. Assemblies still move as units, and the radial mode stays the
default so saved views and earlier sheets are unchanged. No schema change.

Two test gaps closed by mutation: the dowel and loose-tenon tests read the reach off the part under test, so a mutant that
moved nothing passed (r = 0 matched [r, 0, 0]); both now require r > 1. The browser check found that a page-side import of the
store after a hot reload is a second copy (it read "Untitled"); the check drove the UI instead.

## fu 1134 (b) — swept ramps (2026-12-21, branch `swept-ramps-1134b`)

Claude's pick under "Choose another feature-sized follow-up and build it". Ramp and lamb's tongue stops used to work only on a
straight one-side run. Now they also build on a swept run: a stopped chamfer that follows a shaped side, or one that runs round
a corner onto a second side. The condition is that each stop sits on a straight stretch. The ramp is built in the stop's own frame,
along the chord away from the run and inward from the edge. It uses the same planes as the straight build, and a test pins that
equality on a straight side to 1e-12. A stop on an arc keeps the fault. A flat ramp there would miss the curved edge by about
L²/2R, which measures 0.04" for a 1/2" ramp on a 3" radius. No schema change.

Two findings came out of the work:

- S6 changed twice. The first draft built the ramp on every fallen-back stop. The existing D3 pin overturned it: its fixture's
  stop sits on a corner arc, so the row carries the swept fault and would have built a ramp while saying it needs a straight
  edge. The second draft then stripped the ramp on every fallback, which went too far. The advisor's close-out asked about a
  notch mid-run: such a run falls back with both stops straight and no fault, so the row showed Ramp, gave no reason, and built
  the router's run-out. The strip now uses the fault's own test, `stopOnArc`.
- Mutation found that no test had a stop moved onto the arch by the BUILT path's end-chord zone while the judged path kept it
  straight. A stop 0.01" short of the arch now pins it. The positional `endStops` fix has
  no red test, and none is possible: a wrong value at a non-stop end can't be observed. A through end's cap lies off the part,
  and a B1 station's lies inside its cutter's air (no difference in 20,000 points). 15 mutants red, those two survive by design.

## 2026-12-21 — free curves (fu 364 narrowed), BUILT and DEPLOYED

Claude's pick under "Choose another feature-sized follow-up and build it". The curves spec had planned for it since
schema 17: a new segment type is refused by every older build, so it needs no bump. Measured first: about eight branches on
the stored type and fifteen on the local kind; every binary "arc or else line" site became right by construction once a
spline was emitted as its own straight chords (`LocalSpline`), and the sites where "line" meant "a straight side" (the clip
plan's boundary test, profile paths, bands, snap marks, words) were taken one by one. The advisor's review before the panel
caught the crossing check reading only each segment's start (an arc in the outline would be judged on its chord) and the
decider/loader split: a natural spline overshoots between close, uneven offsets, the loader drops a crossing outline, so
`crosses-itself` became a fault every writer is refused. The Free curve row: Start moves the curve whole, Span stretches the
stations, so no edit orphans an offset. In the browser the first refusal said "reduce the Depth" where raising it was the
cure; the remedy for a Free curve now names the offsets. Two hand-worked spline values pin the solver (the first could not
catch an elimination error: one interior knot never runs the loop). 18 mutants red.

The advisor's close-out review asked for a sweep pinning that the decider and the loader agree, and found the chord cap
could be passed (floor each span, then at least one: measured 97 against 96). Both now share ONE predicate,
`outlineDropped` (a crossing, a fold onto a point, no area): the loader drops on it, `curveFaults` reports it alone as
`crosses-itself`, so the common overshoot (a batten dipping under its own edge crosses its closing line) now reads
`crosses-itself` rather than `runs-off`. The budget scales to `max − n` first. A mutant inside the shared predicate
survived the sweep (both sides moved together) until the fold rule got its own pin. 22 mutants red; full suite at
`1cf3164c` 855 files / 22558 + 3 todo; browser 7/7 (Section through the curve added).

**MERGED and DEPLOYED 2026-12-21** on the user's "Yes, merge and deploy": merge `7f8c8854`, `index-CwNaTfKw.js` (CSS
unchanged), no schema change; sha256 local = in-network = edge, edge CSP intact, old bundle 404 in-network. Curl only.

## Compound curves (fu 366, narrowed) — 2026-12-21

Claude's pick under "choose a feature-sized task or a set of related follow-ups to work on, use your best judgement … and
build it". The note on fu 366 ("a cabriole leg is two curves on two faces — allowed, nothing designed for it") was taken at
its word and measured before anything was written: a 28 × 2-3/4 × 2-3/4 leg with front and back Free curves on two adjacent
faces already built EXACTLY (the bodies' volume against an independent integral of the two faces' kept widths, for every
subset of the four curves), watertight, under the chord caps; its cost is the product of the two axes' chords (1,156
bodies, 0.41 s to mesh, 0.44 s to draw). An independent integral first disagreed by 40 in³; the cause was the check (a max-side
curve's local v is measured from min), not the geometry. So the round was authoring and words: `Trace on <edge>` writes a
curve's twin on the next face (`tracedCurve`), and a traced pair is one bench line with the shop order.

The advisor's close-out review found two holes the single-leg checks never exercised: a leg mirrored along a cross
dimension flips one curve's side and not its twin's, so the pair was lost and the row offered a trace onto a face already
holding the other pattern; and the button showed on every thin apron, where it could only be refused. Both measured, then
fixed (`tracedTwin` on either diagonal; a trace that would fault is withheld), with a mortise refusal pinned. 13 mutants
red, 2 equivalent; full suite at `330eec27` 857 files / 22581 + 3 todo; browser 7/7.

**MERGED and DEPLOYED 2026-12-21** on the user's "Yes, merge and deploy": merge `5f403873`, `index-CrSxLYy8.js` (CSS
unchanged), no schema change; sha256 local = in-network = edge, edge CSP intact, old bundle 404 in-network. Curl only.

## Handholds (fu 1146 (b), narrowed) — 2026-12-21

Claude's pick under "Choose another feature-sized follow-up and build it": the inner cut-out fu 364's residue recorded.
Measured before anything was written: a stadium loop in the middle of a tote end already built exactly (68.4177 in³
against the exact 68.4110, the chords' shortfall), watertight, kept by the loader, and left the outer edge's roundover and
band alone. The same four segments with the arcs bowing the other way built a rectangle with two half-round bites, 1.16 in³
off, with NO fault: so one writer (`handholdCurve`) and one reader (`handholdFields`), pinned by a volume test that the
flipped winding turns red. The rest was authoring and words: a Handhold row (Slot length and Slot width, since the part's
own Size fields already say Length and Width), + Add curve ▸ Handhold, a bench line with the shop order (bore each end,
saw between), a Plans key, "runs into the handhold". The field's own "Must be greater than zero" made a planned width
refusal unreachable; a mutation survivor showed a dead remedy branch; both removed.

The advisor's close-out asked for H7 measured rather than asserted: a turn is placement (the stored curve untouched); a
stretch past the opening moves it +δ exactly and one through it is refused; a roundover all round plus a handhold is
watertight and exact; no other curve's Kind select offers Handhold. All four pinned. Full suite at `9bb62d0b` 859 files /
22605 + 3 todo; browser 7/7.

**MERGED and DEPLOYED 2026-12-21** on the user's "Yes, merge and deploy": merge `b3fb849f`, `index-CAY0qZkS.js` (CSS
unchanged), no schema change; sha256 local = in-network = edge, edge CSP intact, old bundle 404 in-network. Curl only.

## Curved recesses (fu 365, narrowed) — 2026-12-21

Claude's pick under "Choose another feature-sized follow-up and build it": fu 365's last open piece, blind curved recesses,
narrowed to the handhold's slot routed to a depth from one face. Measured on master first: a stadium as a square span built a
blind pocket exactly (71.0559 against 71.0537 in³, watertight), but master's loader kept the curve and dropped the unknown
`face`/`depth`, so an older build would cut the recess RIGHT THROUGH, silently: the harm that made it SCHEMA 82. The stored
form is `recess: { face, depth }` on a handhold form; `recessView` is the one place it becomes a square span marked `recess`, and
the readers that skipped joint waste (`squareSpan`) now skip `jointSpan` instead, so holes, snaps and the diagram see the pocket.

The browser found what the tests had not: the part diagram drew a max-face recess hatched in the min face's view as a through
opening (R13, fixed and pinned). The close-out found two more: a schema bump moves about 150 version-pinned tests one step (done
as the 81 bump had), and a mirror across a recess's through dimension had to be pinned on a reachable case (no posture puts the
thickness across a mirror, so the test is a width recess). 24 mutants red; full suite at `90863660` 861 files / 22644 + 3 todo;
browser 9/9.

**MERGED and DEPLOYED 2026-12-21** on the user's "Yes, merge and deploy": merge `556a142d`, `index-Uypgx0J2.js` (CSS
unchanged), SCHEMA 82 (the first rollback cost since 81); sha256 local = in-network = edge, edge CSP intact, old bundle 404
in-network. Curl only.

## Cut-outs and pockets (fu 1150 (c), narrowed) — 2026-12-21

Claude's pick: the handhold's residue "rectangular and round-cornered cut-outs", with fu 1152 (a)'s pocket. A rounded
rectangle (four lines, four quarter arcs stored by `radius`) already built exactly on master with the handhold's winding, and
again the other winding built less wood with no fault, so the writer (`cutoutCurve`) was measured on all six through/along pairs
before anything depended on it, and its reader (`cutoutFields`) shares one bound (`cutoutFits`) with the row, so the loader never
drops what the row stored. Master's loader dropped a recessed one whole (a recess was kept only on a handhold): SCHEMA 83.

Authoring went into the handhold row rather than a second one: an Ends select (Round / Rounded corners) and a Corner radius,
the title naming which of four it is (Handhold, Recess, Cut-out, Pocket). The advisor's close-out found the Add presets'
withholding untested (deleting either gate passed); pinned with the recess round's hole cases. 19 mutants red; full suite at
`6569e075` 863 files / 22692 + 3 todo; browser 9/9.

**MERGED and DEPLOYED 2026-12-21** on the user's "Yes, merge and deploy": merge `2e3986cb`, `index-srb7JnoK.js` (CSS
unchanged), SCHEMA 83; sha256 local = in-network = edge, edge CSP intact, old bundle 404 in-network. Curl only.

## Profiles round an opening (fu 1150 (b), narrowed) — 2026-12-21

Claude's pick: the handhold's residue (b), "a roundover or chamfer round the opening", which the cut-out round's residue (1154 (g))
asked for again. `faceOutline` reads only the outer loop, so the run could not reuse a side or All round: a new run shape,
`{ around: <curve id> }`, whose path is the opening's own chords, wound clockwise so the wood is on the left as on the outer
loop. The straight skeleton swept it unchanged; the rest of the face became the outline's convex pieces minus the (convex) wave,
so the bodies stay convex (inv 48). No schema bump: an older loader refuses the unknown run key whole (content-keyed).

The measurements first: a roundover's volume against Pappus came out 9.4% off, which was the chorded section every swept profile
already uses (a straight run shows the same factor), so the test scales by that measured factor rather than loosening. A
too-tight arc (under the bearing) reuses `too-tight`; the band is held strictly inside the outline (`runs-off`); a new fault,
`no-opening`, keeps a run whose curve was recessed rather than dropping it, and the Curves row refuses removing or recessing
the opening under a profile.

The browser check crashed the viewport on the first add: `sweptEdges.ts`' smooth-edge rule read each chord's normal off the
outer outline through `cover`, empty round an opening. No unit test had asked for a part's edge lines. Fixed to read the path's
own chords; a test now asks for `edges` on both faces (red without the fix). The advisor's close-out then asked which copies
mint fresh curve ids: Duplicate (and Copy in a row) did, and left the copy's run naming the source's curve, so the copy's
roundover faulted and the next load dropped it; `copyBoard` now re-keys `around` (a store test, red without it). 28 tests,
nine mutations red, full suite at `4ea3c731` 865 files / 22722 + 3 todo; browser 13/13.

**MERGED and DEPLOYED 2026-12-21** on the user's "Yes, merge and deploy": merge `76252d2d`, `index-CrIrMzjE.js` (CSS
unchanged), no schema change; sha256 local = in-network = edge, edge CSP intact, old bundle 404 in-network. Curl only.

## Profiles round a pocket's mouth (fu 1156 (a), 1152 (d) narrowed) — 2026-12-21

Claude's pick: the opening round's own residue (a), which 1152 (d) asked for from the recess side. The question was where the
floor comes from: the swept intersection runs before the curves loop, and round an opening the rest of the face was the
outline minus the wave, with the opening itself left as air. Giving the opening's region back as one more `restPieces` piece
made it wood right through, and the curves loop then carves the pocket by `recessView` exactly as on a plain pocket, so no
new body kind. The oracle is a volume identity: the wood the run removes round a pocket equals what it removes round the same
through opening, and the part stays watertight, on both faces, for cut-outs and handholds.

`openingCurve` now takes the profile's face (a pocket is open on its own face only), and a new fault, `past-floor`, keeps a run
whose depth down the wall reaches the floor. No bump: a probe on master showed the old loader keeps such a run and faults it
`no-opening`, keeping the pocket. Mutation testing left one survivor: reading the reach instead of the depth, invisible on a
roundover (reach = depth); an asymmetric chamfer killed it. The advisor's close-out asked whether a mirror keeps the run's face and the recess's face
equal (M1 ties two flags): it does (`mirrorFeaturesAlong` flips both); pinned along each dimension, red with the profile's
flip removed. 24 tests, full suite at `3b6d31aa` 867 files / 22744 + 3 todo;
browser 11/11.

**MERGED and DEPLOYED 2026-12-21** on the user's "Yes, merge and deploy": merge `163fc75f`, `index-TQ9K7LMj.js` (CSS
unchanged), no schema change; sha256 local = in-network = edge, edge CSP intact, old bundle 404 in-network. Curl only.
