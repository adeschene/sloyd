import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { DimLine } from './DimLine';
import { useLabelPortal } from './labelPortal';
import { useStore } from '../store/store';
import { formatLength } from '../units/length';
import { LABEL_Z, tokenColor } from './dimDraw';
import { partsBounds, worldParts } from '../document/document';
import { edgeOn, liveBox, liveDimLines, sideFor, type Side } from './liveDims';

const liveColor = () => tokenColor('--dim-live', '#7fb2c8');
const scratch = new THREE.Vector3();

interface View { side: Side; dir: [number, number, number] }

/**
 * Live sizes (fu 258; live dimensions spec): the selection's overall world width, height and depth on its box. Derived
 * from the document every change, so a Gizmo drag shows the size live; nothing stored. Mounted by Viewport under
 * `showSizes && tool === 'select' && explode === 0 && !clean`. The camera's side and the edge-on axes are read per frame,
 * but React state changes only when that KEY changes — orbiting re-renders only when it crosses a face. Drawing only:
 * no raycast, labels `pointer-events: none` at `LABEL_Z`, never a snap source. Not clipped by the section cut.
 */
export function LiveDims() {
  const doc = useStore((s) => s.doc);
  const selectedIds = useStore((s) => s.selectedIds);
  const color = useMemo(liveColor, []);
  const portal = useLabelPortal();
  const box = useMemo(() => liveBox(doc, selectedIds), [doc, selectedIds]);
  // The whole piece, for the outward push in a square-on view (`sideFor`). Every part, hidden ones too, as `liveBox` counts.
  const piece = useMemo(() => partsBounds(worldParts(doc)), [doc]);
  const [view, setView] = useState<View | null>(null);
  const key = useRef('');

  useFrame(({ camera }) => {
    if (!box) return;
    camera.getWorldDirection(scratch);
    const dir: [number, number, number] = [scratch.x, scratch.y, scratch.z];
    const side = sideFor(box, camera.position.toArray(), dir, piece);
    const k = `${side.join()}|${(['x', 'y', 'z'] as const).map((a) => (edgeOn(a, dir) ? 1 : 0)).join('')}`;
    if (k === key.current) return;
    key.current = k;
    setView({ side, dir });
  });

  const lines = useMemo(() => (box && view ? liveDimLines(box, view.side, view.dir) : []), [box, view]);

  return (
    <>
      {lines.map((l) => (
        <group key={l.axis}>
          <DimLine points={l.line} lineWidth={1.2} color={color} />
          {l.ext.map((e, k) => <DimLine key={k} points={e} lineWidth={1} color={color} />)}
          <Html portal={portal} position={l.mid} center zIndexRange={LABEL_Z} className="dim-label dim-label-live" style={{ pointerEvents: 'none' }}>
            {formatLength(l.value, doc.units)}
          </Html>
        </group>
      ))}
    </>
  );
}
