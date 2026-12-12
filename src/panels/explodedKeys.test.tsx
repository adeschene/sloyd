import { createHash } from 'node:crypto';
import { render } from '@testing-library/react';
import { createBoard, createDocument } from '../document/document';
import type { HardwareType, SloydDocument } from '../document/types';
import { ExplodedFigure } from './PlanFigure';

/** fu 667 (hardware balloons spec §5; anti-goal 1): the exploded view's hardware key balloons. */
const TYPES: HardwareType[] = [
  { id: 'h1', name: 'Hinge', packSize: 1, pricePerPack: null },
  { id: 'h2', name: 'Pull', packSize: 1, pricePerPack: null },
];
const board = (id: string, x: number, y: number, over: object = {}) =>
  createBoard({ id, name: id, length: 20 + x / 10 + y, width: 6, thickness: 0.75, position: [x, y, 0], ...over });
const piece = (over: Partial<SloydDocument> = {}): SloydDocument => ({
  ...createDocument('Box'), hardwareTypes: TYPES,
  boards: [board('a', 0, 0), board('b', 30, 0), board('c', 0, 10), board('d', 30, 10)],
  ...over,
});
const svgOf = (doc: SloydDocument) => render(<ExplodedFigure doc={doc} amount={0.6} />).container.innerHTML;
const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

describe('ExplodedFigure: hardware keys', () => {
  it('a hardware-free piece, and one with only project hardware, draw byte for byte as before fu 667', () => {
    // Baseline taken from master's ExplodedFigure (a68c2ea2), before any fu 667 change.
    expect(hash(svgOf(piece()))).toBe('893af5d2d84bcbc2');
    expect(hash(svgOf(piece({ hardware: [{ type: 'h1', count: 2 }] })))).toBe('893af5d2d84bcbc2');
  });
});

describe('ExplodedFigure: keyed hardware', () => {
  const keyed = () => piece({
    boards: [board('a', 0, 0, { hardware: [{ type: 'h1', count: 2 }] }), board('b', 30, 0),
      board('c', 0, 10, { hardware: [{ type: 'h2', count: 1 }] }), board('d', 30, 10, { hardware: [{ type: 'h2', count: 1 }] })],
  });
  it('draws one rounded-square balloon per key, a leader end per placement, labelled with the key', () => {
    const { container } = render(<ExplodedFigure doc={keyed()} amount={0.6} />);
    const h1 = container.querySelector('g.plans-key-balloon[data-key="H1"]')!;
    const h2 = container.querySelector('g.plans-key-balloon[data-key="H2"]')!;
    expect(h1.querySelector('rect.plans-key-box')).not.toBeNull();
    expect(h1.querySelector('circle.plans-balloon-ring')).toBeNull();
    expect(h1.querySelector('text')!.textContent).toBe('H1');
    expect(h1.querySelectorAll('circle.plans-leader-dot')).toHaveLength(1);
    expect(h2.querySelectorAll('circle.plans-leader-dot')).toHaveLength(2);
    expect(h2.querySelectorAll('path.plans-leader')).toHaveLength(2);
    // the part balloons are all still there
    expect(container.querySelectorAll('g.plans-balloon')).toHaveLength(4);
  });
});
