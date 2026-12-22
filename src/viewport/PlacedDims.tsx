import { useMemo } from 'react';
import { Html } from '@react-three/drei';
import { DimLine } from './DimLine';
import { useLabelPortal } from './labelPortal';
import { useStore } from '../store/store';
import { formatLength } from '../units/length';
import { LABEL_Z, tokenColor } from './dimDraw';
import { placedDimsDrawn } from './dimLabels';
import type { DrawnDim } from './dimLabels';

/** The colour is the CSS token `--dim-placed` (styles.css), read once. */
const placedColor = () => tokenColor('--dim-placed', '#d9822b');

/**
 * Placed dimensions in the viewport (placed-dimensions spec §4): the segment A to A' (A with B's coordinate on the axis),
 * a dashed leg A' to B when they differ, a tick across each end of the segment, and the value at its midpoint.
 * Mounted under `explode === 0` only, and NOT under the Guides toggle. Skipped when detached or when an anchor's part is
 * hidden (draw-only, inv 43: the hidden set is filtered in a memo, never in a selector). The selected one looks as a hovered one
 * does; `GuidePicker` picks it, by the label's box (its text's `data-placed-dimension`: drei gives other props to the 3D group)
 * or the line (fu 618). Not a raycast target and not a snap source (`raycast={() => null}`; the label is `pointer-events: none`). The section cut does not clip it.
 *
 * `clean` (Save image's clean frame, fu 622): the lines only, never hovered; the capture paints the values itself
 * (`layoutDimLabels`, `paintDimLabels`), because a drei `Html` label is DOM and never reaches the canvas's PNG.
 */
export function PlacedDims({ clean }: { clean: boolean }) {
  const doc = useStore((s) => s.doc);
  const hiddenIds = useStore((s) => s.hiddenIds);
  const hovered = useStore((s) => s.hoveredDimension);
  const selected = useStore((s) => s.selectedDimension);
  const portal = useLabelPortal();
  const color = useMemo(placedColor, []);

  const drawn = useMemo<DrawnDim[]>(() => placedDimsDrawn(doc, hiddenIds), [doc, hiddenIds]);

  return (
    <>
      {drawn.map((d) => {
        const on = !clean && (hovered === d.id || selected === d.id);
        const width = on ? 3 : 1.6;
        return (
          <group key={d.id}>
            <DimLine points={d.seg} lineWidth={width} color={color} />
            {d.ticks.map((t, k) => <DimLine key={k} points={t} lineWidth={width} color={color} />)}
            {d.leg && <DimLine points={d.legPts} lineWidth={on ? 2 : 1} dashed dashSize={0.4} gapSize={0.4} color={color} />}
            {!clean && <Html portal={portal} position={d.mid} center zIndexRange={LABEL_Z} className={on ? 'dim-label dim-label-hover' : 'dim-label'} style={{ pointerEvents: 'none' }}>
              <span data-placed-dimension={d.id}>{formatLength(d.value, doc.units)}</span>
            </Html>}
          </group>
        );
      })}
    </>
  );
}
