import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { IMPERIAL } from '../units/length';
import { createBoard } from '../document/document';
import { buildDiagrams } from '../document/diagram';
import type { HoleRow } from '../document/types';
import { PartDiagram } from './PartDiagram';

// fu 331, open holes spec §5: the cut-list diagram breaks the outline across an open notch and keeps its circle on the part.
const PULL: HoleRow = {
  id: 'r1', face: 'thickness', from: 'max', diameter: 1.5, depth: 0.375, along: 'length', alongFrom: 'min', station: 9,
  count: 1, pitch: 0, acrossFrom: 'max', inset: 0.25, open: true,
};
const EDGE_HOLE: HoleRow = {
  id: 'r2', face: 'width', from: 'max', diameter: 0.25, depth: 1, along: 'length', alongFrom: 'min', station: 3,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375,
};
const views = (holes: HoleRow[]) =>
  buildDiagrams(createBoard({ id: 'P', name: 'Front', length: 18, width: 6, thickness: 0.75, posture: 'flat', holes }), IMPERIAL);
const draw = (holes: HoleRow[], key: string) => render(<PartDiagram view={views(holes).find((v) => v.key === key)!} />).container;

afterEach(cleanup);

describe('PartDiagram and an open notch (spec §5)', () => {
  it('the outline is masked and the circle clipped to it; the centre cross stays (the centre is on the part)', () => {
    const c = draw([PULL], 'thickness|max');
    const mask = c.querySelector('mask')!;
    expect(mask.querySelectorAll('ellipse')).toHaveLength(1);
    expect(c.querySelector('.cutlist-diagram-outline')!.getAttribute('mask')).toBe(`url(#${mask.id})`);
    const clip = c.querySelector('clipPath')!;
    expect(c.querySelector('ellipse.cutlist-diagram-hole')!.getAttribute('clip-path')).toBe(`url(#${clip.id})`);
    expect(c.querySelectorAll('.cutlist-diagram-hole-centre')).toHaveLength(1);
  });
  it('a closed hole: no mask, no clip', () => {
    const { open: _o, ...closed } = PULL;
    const c = draw([{ ...closed, inset: 2 }], 'thickness|max');
    expect(c.querySelector('mask')).toBeNull();
    expect(c.querySelector('.cutlist-diagram-outline')!.hasAttribute('mask')).toBe(false);
    expect(c.querySelector('ellipse.cutlist-diagram-hole')!.hasAttribute('clip-path')).toBe(false);
  });
  it('seen from the side it opens through, its box is drawn solid', () => {
    const c = draw([PULL, EDGE_HOLE], 'width|max');
    expect(c.querySelectorAll('.cutlist-diagram-hole-side-open').length).toBeGreaterThan(0);
  });
});
