import { createHash } from 'node:crypto';
import { render } from '@testing-library/react';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { CutList } from './CutList';
import { defaultShop, type ShopSettings } from '../document/purchase';

// fu 271: finished-thickness pricing, as this test was written (the default shop buys board-foot materials rough).
const unrough = (s: ShopSettings = defaultShop()): ShopSettings => ({ ...s, materials: Object.fromEntries(Object.entries(s.materials).map(([k, v]) => [k, v.mode === 'board-foot' ? { ...v, rough: false as const } : v])) });

/**
 * Dovetails Task 7 (spec §5.2): a cut list sheet with no dovetail is byte for byte as before. The hash was taken from this
 * exact render BEFORE Task 7 touched `CutList.tsx` or `cutlist.ts`. Its own file, and the ONLY render in it: `useId` (the
 * diagram's pattern ids) counts renders, so a render before this one would change the bytes for a reason that is not ours.
 */
/** Fu 557's two fields each take a `useId` tick (DimensionField) BEFORE the part diagrams render, so every diagram's pattern id
 *  (`hatchr<n>`, `crossr<n>`: PartDiagram's stripped `useId`) moves up by exactly 2 (3 with fu 487/499's Proud allowance): moved back here, nothing else touched. */
const unshifted = (html: string) => html.replace(/(hatch|cross)r([0-9a-z]+)/g, (_m, kind: string, n: string) => `${kind}r${(parseInt(n, 32) - 3).toString(32)}`);

it('identity: a dovetail-free sheet (a dado row drawn, a plain row) renders byte for byte as before this round', () => {
  useStore.getState().replaceDocument({ ...createDocument('Id'), boards: [
    createBoard({ name: 'Shelf', material: 'oak', thickness: 0.75, length: 24, width: 8,
      cuts: [{ id: 'c1', face: 'thickness', from: 'min', across: 'width', offset: 6, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0 }] }),
    createBoard({ name: 'Side', material: 'oak', thickness: 0.75, length: 30, width: 8 }),
  ] });
  const { container } = render(<CutList onClose={() => {}} shop={unrough()} />);
  expect(container.querySelector('.cutlist-diagram')).not.toBeNull();
  // The weight round's additions (weight spec §5.1): asserted, then removed, so the rest is the same bytes as before.
  const added = [...container.querySelectorAll('.cutlist-weight, .cutlist-weight-total')];
  expect(added.map((e) => e.textContent)).toEqual(['8.2 lb', 'Weight: about 8.2 lb']);
  for (const e of added) e.remove();
  // fu 524's and 995's Buying weight notes: asserted, then removed.
  const buying = [...container.querySelectorAll('.cutlist-buying-weight, .cutlist-buying-bought')];
  expect(buying.map((e) => e.textContent)).toEqual(['In the finished piece: about 8.2 lb.', 'As bought: about 11 lb.']);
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
  const prices = [...container.querySelectorAll('.cutlist-project-price')];
  expect(prices.map((e) => e.querySelector('label')!.textContent)).toEqual(["This project's price per bd ft ($)"]);
  for (const e of prices) e.closest('fieldset')!.remove();
  // fu 996's total stock weight: asserted, then removed.
  const total = container.querySelector('.cutlist-buying-weight-total')!;
  expect(total.textContent).toBe('Stock to buy: about 11 lb');
  total.remove();
  expect(createHash('sha256').update(unshifted(container.innerHTML)).digest('hex'))
    .toBe('598619b2961648386209394de9e4fda275986969270a5d57be52eb84e8a1a88c'); // R13 (P3): the kerf field's EditLock fieldset; the markup without it hashes to the old d836a552…
});
