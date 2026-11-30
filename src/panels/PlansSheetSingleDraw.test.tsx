import { act, render } from '@testing-library/react';
import { useStore } from '../store/store';
import { unevenBoxDrawer } from '../document/boxJointsUnevenFixtures';
import { worldParts } from '../document/tree';
import { FRONT, SIDE, TOP } from '../document/drawing';
import { PlansSheet } from './PlansSheet';

// Counts drawView calls (an ESM namespace cannot be spied on; PlanFigure imports it from this module).
const calls = vi.hoisted(() => ({ drawn: [] as unknown[][] }));
vi.mock('../document/drawing', async (importOriginal) => {
  const real = await importOriginal<typeof import('../document/drawing')>();
  return { ...real, drawView: (...a: Parameters<typeof real.drawView>) => { calls.drawn.push([a[0], a[1]]); return real.drawView(...a); } };
});

describe('PlansSheet: the piece trio is drawn once (fu 869 task review)', () => {
  it('trioScale and the piece PlanTrio share one drawing: FRONT, SIDE and TOP of the piece, once each', () => {
    const doc = unevenBoxDrawer({ below: 0, above: 0.5 });
    act(() => useStore.getState().replaceDocument(doc));
    const piece = worldParts(useStore.getState().doc);
    calls.drawn.length = 0;
    render(<PlansSheet onClose={() => {}} />);
    // The exploded isometric also draws the piece (another view); the trio's three are what must not double.
    for (const view of [FRONT, SIDE, TOP]) expect(calls.drawn.filter(([p, v]) => p === piece && v === view), view.title).toHaveLength(1);
  });
});
