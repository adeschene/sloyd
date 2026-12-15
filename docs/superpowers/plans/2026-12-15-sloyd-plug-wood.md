# A picked plug wood (fu 1084) Implementation Plan

> **For agentic workers:** executed natively (the user: "build it yourself"). Steps use checkbox (`- [ ]`) syntax.

**Goal:** a plugged counterbore row may store `plugMaterial`, a solid wood its plugs are cut from (schema 67).

**Architecture:** one optional key on `HoleRow`, validated by the loader, written only through the store's `plugged` rule, read only
by `plugsOf` (and `materialUses`); a select in the Holes row.

**Tech Stack:** TypeScript, React, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-sloyd-plug-wood-design.md`

## Global Constraints

- Words, verbatim: `Plug wood`, `Same as the part`, refusal `A plug is cut from solid wood.`
- `CURRENT_VERSION` 67; no step; a 66 document loads byte-identical but `version`.
- Absent key = the part's wood; never written for `Same as the part`.

## Review Focus

1. A part's material changed after a pick: the pick stays (stored ids are never re-derived). Test in Task 2.
2. A custom solid wood used only by a plug survives `pruneMaterials`. Test in Task 1 (`materialUses`).
3. Unrelated row edits (Count) on a picked row keep the pick and are not refused. Test in Task 2.
4. A linked part (Shape user) picks: the Shape's row carries it, every user's plugs read it. Test in Task 2 (plugsOf over a Shape).
5. A stored pick no longer in the catalog shows `Same as the part` in the select. Test in Task 3.

---

### Task 1: the field, the loader, the bump, the uses

**Files:** `src/document/types.ts`, `src/document/holes.ts` (`HOLE_FIELDS`, `holeRowValues`), `src/document/document.ts`
(`validateHoleRows(raw, known)`, its caller in `validateSharedFields`, v67 comment, `CURRENT_VERSION`), `src/document/materials.ts`
(`materialUses`), `docs/versioning.md`. Tests: `src/document/plugWood.test.ts`.

- [ ] Failing tests: load keeps a known solid pick on a plugged row; drops the ROW for a non-string; drops the KEY for an unknown id,
  a sheet id (`plywood`-kind), a row without `plug`; a 66 doc round-trips byte-identical but `version`; `holeRowValues` differs
  with/without a pick; `materialUses` includes a part's, a Shape's and a definition part's plug wood.
- [ ] Implement; run tests green; existing version-pinned tests updated to 67.
- [ ] Commit.

### Task 2: the writer and the plugs

**Files:** `src/store/store.ts` (`plugged(next, cur, catalogIds)`, `storedHead` keys, export `PLUG_WOOD_NOT_SOLID`),
`src/document/plugs.ts`. Tests: `src/store/store.plugWood.test.ts`, `src/document/plugs.test.ts` additions.

- [ ] Failing tests: a pick stored; a sheet id and an unknown id refused (nothing changes); untick clears the wood; Head →
  Countersink clears it; `plugMaterial: undefined` removes the key; a Count edit keeps it; a part material change keeps it;
  `plugsOf` gives the picked wood, an unpicked row the part's; a Shape's picked row reaches every user.
- [ ] Implement; green; commit.

### Task 3: the panel and the Plugs block

**Files:** `src/panels/Holes.tsx`. Tests: `src/panels/Holes.plug.test.tsx`, `src/panels/CutList.test.tsx`.

- [ ] Failing tests: `Plug wood` shown only while Plugged; options `Same as the part` then solid woods only; picking stores; `''`
  removes; a vanished pick reads `''`; the Plugs block names the picked wood.
- [ ] Implement (markup after `Peg wood`'s); green; `npm run build`; commit.

### Task 4: records

`docs/module-map.md` (plugs.ts, Holes.tsx lines), `docs/follow-ups.md` (1084 status; a copy-review entry not needed: wording
approved), full suite in a worktree, browser check on the dev server (`docs/browser-verification-plug-wood.md`).
