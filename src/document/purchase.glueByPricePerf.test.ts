import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, buildCutList } from './document';
import type { Board, FlatDocument } from './types';
import { buildPurchase, defaultShop, type StockBoard } from './purchase';

// fu 558's final review (minor, fixed at the user's word): choosing a glue-up's thickness by price re-packed the WHOLE material once
// per option per glued part. A part's option changes only the two thickness groups it moves between, so every other group's packing
// is reused. The case: 6 priced thicknesses × 10 sizes, 40 ordinary 3/4" parts and 10 glued tops (each with alternatives).
const THICK = [0.75, 1, 1.25, 1.5, 1.75, 2];
const WIDTHS = [1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.25, 8.5, 9.25, 11.25];
const stock: StockBoard[] = THICK.flatMap((t, i) => WIDTHS.map((w, j): StockBoard =>
  ({ id: `s${i}-${j}`, thickness: t, width: w, length: 96, price: Math.round((4 + w * 2.2 + t * 6 + ((i * 7 + j * 3) % 5)) * 100) / 100 })));
const parts: Board[] = [
  ...Array.from({ length: 40 }, (_, k) => createBoard({ id: `p${k}`, name: `p${k}`, material: 'pine', length: 12 + (k % 7) * 5, width: 2 + (k % 5), thickness: 0.75 })),
  ...Array.from({ length: 10 }, (_, k) => createBoard({ id: `top${k}`, name: `top${k}`, material: 'pine', length: 30 + k * 2, width: 16 + k, thickness: 0.75 })),
];
const doc: FlatDocument = { ...createDocument('T'), boards: parts };
const s0 = defaultShop();
const shop = { ...s0, materials: { ...s0.materials, pine: { mode: 'piece' as const, stock } } };

describe('glue-ups by price stay fast with many glued parts (fu 558)', () => {
  it('buildPurchase on 10 glued tops over 60 priced sizes: at most 120 ms (the minimum of 5)', () => {
    const list = buildCutList(doc);
    const runs: number[] = [];
    for (let i = 0; i < 5; i++) { const t0 = performance.now(); buildPurchase(doc, list, shop); runs.push(performance.now() - t0); }
    const best = Math.min(...runs);
    expect(best).toBeLessThan(120);
  });
});
