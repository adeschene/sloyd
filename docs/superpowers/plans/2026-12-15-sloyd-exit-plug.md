# A plug in the far-side counterbore (fu 1087) Implementation Plan

> Executed natively (the user: "build it yourself").

**Goal:** `HoleRow.exitPlug?: true` (schema 68): a far-side counterbore's plug, in the Plugs block. **Spec:**
`docs/superpowers/specs/2026-12-15-sloyd-exit-plug-design.md`.

## Global Constraints

- Words verbatim: `Far side plugged`; `Only a far-side counterbore takes a far plug.`; bench `…, far side <D> counterbore × <d> deep, plugged`.
- `CURRENT_VERSION` 68. Bump the tests' `newer version` literals 68 → 69 FIRST (fu 1084's lesson: some sit on the next line), then
  `toBe(67)` → 68.

## Review Focus

1. A countersunk mouth with a plugged far counterbore picks a wood (the select must appear). Task 3.
2. Unticking `Counterbore the far side` on a far-plugged row clears the plug, not refused. Task 2.
3. Unticking the far plug on a row whose mouth is also plugged keeps the wood. Task 2.
4. The far plug's blank uses the EXIT depth, not the mouth's. Task 2.
5. Mirror/copy keep the key (rows copied whole; nothing to do). Covered by `copyHoleRow`'s spread.

### Task 1: field, loader, bump — `types.ts`, `holes.ts`, `document.ts`, `docs/versioning.md`; test `exitPlug.load.test.ts`.
### Task 2: store and plugs — `store.ts` `plugged`, `storedHead`; `plugs.ts`; `holeText.ts` `farText`; tests `store.exitPlug.test.ts`, `plugs` additions.
### Task 3: panel — `Holes.tsx` (`cleanHead` keys, the checkbox, the wood select's placement); test `Holes.plug.test.tsx` additions.
### Task 4: records — module map, follow-ups, mutation pass, worktree suite, browser check.
