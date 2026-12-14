import { render } from '@testing-library/react';
import { IMPERIAL } from '../units/length';
import { createBoard } from '../document/document';
import type { Board } from '../document/types';
import { PlanTrio, SectionBlock, trioScale } from './PlanFigure';

// fu 562 (glue seams spec §6): a stored glue-up's seams on the Plans sheet, as `plan-seam`, in the trio and the section block.
const plain = (): Board => createBoard({ id: 't', name: 'Top', material: 'pine', length: 40, width: 22, thickness: 0.75, position: [0, 0, 0] });
const glued = (): Board => ({ ...plain(), glueUp: { strips: 4 } });

describe('Plans glue seams (fu 562)', () => {
  it('the trio draws a plan-seam path for a glued top, under the visible lines', () => {
    const { container } = render(<PlanTrio parts={[glued()]} units={IMPERIAL} label="Top" />);
    const seam = container.querySelector('path.plan-seam');
    expect(seam).not.toBeNull();
    expect(seam!.getAttribute('d')).toMatch(/M/);
    // Drawn before (under) the visible path of its figure.
    expect(seam!.nextElementSibling?.getAttribute('class')).toBe('plan-visible');
  });

  it('the section block draws seams past the cut', () => {
    // A block beside the top, 4" to 6" high, is cut at 5"; the section looks down past the cut onto the glued top's face.
    const block = createBoard({ id: 'b', length: 6, width: 6, thickness: 2, position: [50, 4, 0] });
    const parts = [glued(), block];
    const fig = render(<SectionBlock parts={parts} section={{ axis: 'top', at: 5, flip: false }}
      units={IMPERIAL} scale={trioScale(parts)} exploded={false} />).container;
    expect(fig.querySelectorAll('path.plans-cap')).toHaveLength(1);
    expect(fig.querySelector('path.plan-seam')?.getAttribute('d')).toMatch(/M/);
  });

  it('the same top without a glue-up draws no plan-seam, and the same paths otherwise', () => {
    const a = render(<PlanTrio parts={[plain()]} units={IMPERIAL} label="Top" />).container;
    const b = render(<PlanTrio parts={[glued()]} units={IMPERIAL} label="Top" />).container;
    expect(a.querySelector('path.plan-seam')).toBeNull();
    const ds = (c: HTMLElement) => [...c.querySelectorAll('path:not(.plan-seam)')].map((p) => p.getAttribute('d'));
    expect(ds(b)).toEqual(ds(a));
  });
});
