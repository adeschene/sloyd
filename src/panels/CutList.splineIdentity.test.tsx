import { createHash } from 'node:crypto';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useStore } from '../store/store';
import { buildCutList, createBoard, createDocument, flatDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { buildPurchase, defaultShop, type ShopSettings } from '../document/purchase';
import { partFeatures } from '../document/featureKeys';
import { frameParts } from '../document/splineFixtures';
import { CutList } from './CutList';

/**
 * Splined miters Task 9 (spec G5): a slot-free project's cut list, Buying, Plans key and sheet are byte for byte as before this
 * task. Every hash was taken from this exact file BEFORE Task 9 touched `cutlist.ts`, `purchase.ts`, `CutList.tsx`,
 * `featureKeys.ts` or `splineText.ts`. Never re-capture. The fixture is the UNSPLINED mitered frame (pine: Buying by the piece)
 * plus an oak shelf with a dado (board-foot) and a plywood panel (sheet), so every Buying mode and a setup line are exercised.
 * One render in this file only (`useId` counts renders; CutList.dovetailIdentity's reason).
 */
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

function slotFree(): SloydDocument {
  const extra: Board[] = [
    createBoard({ id: 'S', name: 'Shelf', material: 'oak', thickness: 0.75, length: 24, width: 8, position: [20, 0, 0],
      cuts: [{ id: 'c1', face: 'thickness', from: 'min', across: 'width', offset: 6, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 }] }),
    createBoard({ id: 'P', name: 'Panel', material: 'plywood', thickness: 0.75, length: 30, width: 20, position: [50, 0, 0] }),
  ];
  return { ...createDocument('Id'), boards: [...frameParts(), ...extra] };
}

// fu 271: finished-thickness pricing, as this test was written (the default shop buys board-foot materials rough).
const unrough = (s: ShopSettings = defaultShop()): ShopSettings => ({ ...s, materials: Object.fromEntries(Object.entries(s.materials).map(([k, v]) => [k, v.mode === 'board-foot' ? { ...v, rough: false as const } : v])) });
/** Fu 557's two fields each take a `useId` tick (DimensionField) BEFORE the part diagrams render, so every diagram's pattern id
 *  (`hatchr<n>`, `crossr<n>`: PartDiagram's stripped `useId`) moves up by exactly 2 (3 with fu 487/499's Proud allowance): moved back here, nothing else touched. */
const unshifted = (html: string) => html.replace(/(hatch|cross)r([0-9a-z]+)/g, (_m, kind: string, n: string) => `${kind}r${(parseInt(n, 32) - 3).toString(32)}`);

it('identity: a slot-free cut list, Buying and Plans key are unchanged (JSON)', () => {
  const flat = flatDocument(slotFree());
  const list = buildCutList(flat);
  expect(sha(JSON.stringify(list))).toBe('3c8de5f69d23be0d4f3c5d69c51050b8584ac179e509a1953bddd6e06fbec668');
  expect(sha(JSON.stringify(buildPurchase(flat, list, unrough())))).toBe('a29cf6cc8b5e3bac949b978ce440476c83cb3f0e963222b6d02a55aa556231c8');
  expect(sha(JSON.stringify(flat.boards.map((b) => partFeatures(b, flat.units, flat.bandTypes))))).toBe('48db9c516b24a506848b25e82affb456c4402220cbc1f800b3ce83508c91146e');
});

it('identity: a slot-free sheet renders byte for byte as before (the one render in this file)', () => {
  useStore.getState().replaceDocument(slotFree());
  const { container } = render(<CutList onClose={() => {}} shop={unrough()} />);
  expect(container.querySelector('.cutlist-buying')).not.toBeNull();
  // fu 524's and 995's Buying weight notes: asserted, then removed, so the rest is the same bytes as before.
  const buying = [...container.querySelectorAll('.cutlist-buying-weight, .cutlist-buying-bought')];
  expect(buying.map((e) => e.textContent)).toEqual(['In the finished piece: about 3.6 lb.', 'As bought: about 4.8 lb.', 'In the finished piece: about 0.8 lb.', 'As bought: about 1.3 lb.', 'In the finished piece: about 9.4 lb.', 'As bought: about 72 lb.']);
  for (const e of buying) e.remove();
  // fu 557's glue-up allowance fields (beside Saw kerf, in its EditLock): asserted, then removed.
  const glue = [...container.querySelectorAll('.cutlist-glue')];
  expect(glue.map((e) => e.textContent)).toEqual(['Glue-up width allowance', 'Glue-up length allowance']);
  for (const e of glue) e.remove();
  // fu 487/499's proud allowance field (beside them, a third `useId` tick, moved back in `unshifted`): asserted, then removed.
  const proud = [...container.querySelectorAll('.cutlist-proud')];
  expect(proud.map((e) => e.textContent)).toEqual(['Proud allowance']);
  for (const e of proud) e.remove();
  // fu 265's project price fields (one per Buying entry, each in its own EditLock, after every diagram's `useId`): asserted, then removed.
  // fu 1136 (a): the pine entry (bought by the piece) shows its bought size's per-board field in place of the per-bd-ft one.
  const prices = [...container.querySelectorAll('.cutlist-project-price')];
  expect(prices.map((e) => e.querySelector('label')!.textContent)).toEqual(["This project's price per bd ft ($)", "This project's price per 1×2 × 6′ board ($)", "This project's price per sheet ($)"]);
  for (const e of prices) e.closest('fieldset')!.remove();
  // fu 996's total stock weight: asserted, then removed.
  const total = container.querySelector('.cutlist-buying-weight-total')!;
  expect(total.textContent).toBe('Stock to buy: about 78 lb');
  total.remove();
  expect(sha(unshifted(container.innerHTML))).toBe('6337dbcc73c23ba6b74e057ca73b19593eddde9df33d867602edd19aebc67346'); // R13 (P3): the kerf field's EditLock fieldset; the markup without it hashes to the old 8ab47bd7…
});
