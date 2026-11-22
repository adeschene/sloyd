import { useEffect, useLayoutEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import type { InterleavedBufferAttribute } from 'three';
import { Line2, LineGeometry, LineMaterial } from 'three-stdlib';
import { noRaycast } from './dimDraw';

type P = readonly [number, number, number];

/**
 * Write a polyline's points into a line geometry IN PLACE when the segment count is unchanged (review V6). Returns false
 * when the geometry has no buffer of that size yet, and the caller must build one (`setPositions`). drei's `<Line>`
 * builds a NEW geometry for every new `points` and disposes its material with the old one, which destroyed and
 * recompiled the shared line shader on every step of a gizmo drag (measured: 40 programs created and 40 deleted over a
 * 40-step drag with Live sizes on; 0 with it off).
 */
export function writeLinePoints(geometry: LineGeometry, points: readonly P[]): boolean {
  const start = geometry.attributes.instanceStart as InterleavedBufferAttribute | undefined;
  const segments = points.length - 1;
  if (!start || start.data.array.length !== segments * 6) return false;
  const a = start.data.array as Float32Array;
  for (let i = 0; i < segments; i++) {
    const p = points[i]!;
    const q = points[i + 1]!;
    a[6 * i] = p[0]; a[6 * i + 1] = p[1]; a[6 * i + 2] = p[2];
    a[6 * i + 3] = q[0]; a[6 * i + 4] = q[1]; a[6 * i + 5] = q[2];
  }
  start.data.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  // Dash distances, in place for the same reason (`computeLineDistances` allocates a new buffer each call).
  const dist = geometry.attributes.instanceDistanceStart as InterleavedBufferAttribute | undefined;
  if (dist && dist.data.array.length === segments * 2) {
    const d = dist.data.array as Float32Array;
    let run = 0;
    for (let i = 0; i < segments; i++) {
      const p = points[i]!;
      const q = points[i + 1]!;
      d[2 * i] = run;
      run += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      d[2 * i + 1] = run;
    }
    dist.data.needsUpdate = true;
  }
  return true;
}

interface Props {
  points: readonly P[];
  color: string;
  lineWidth: number;
  dashed?: boolean;
  dashSize?: number;
  gapSize?: number;
}

/**
 * The dimension line (placed dimensions and live sizes, `dimDraw.ts`'s contract): one `Line2` per mounted line, its
 * points rewritten in place, its material kept for the line's whole life. Drawn on top (`COMMON`'s settings: no depth
 * test or write, transparent, not tone-mapped, render order 9), never raycast.
 */
export function DimLine({ points, color, lineWidth, dashed = false, dashSize = 1, gapSize = 1 }: Props) {
  const size = useThree((s) => s.size);
  const [line] = useState(() => {
    const material = new LineMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    const l = new Line2(new LineGeometry(), material);
    l.renderOrder = 9;
    l.raycast = noRaycast;
    return l;
  });

  useLayoutEffect(() => {
    const geometry = line.geometry as LineGeometry;
    if (!writeLinePoints(geometry, points)) {
      geometry.setPositions(points.flatMap((p) => [p[0], p[1], p[2]]));
      if (dashed) line.computeLineDistances();
    }
  }, [line, points, dashed]);

  useLayoutEffect(() => {
    const m = line.material as LineMaterial;
    m.color.set(color);
    m.linewidth = lineWidth;
    m.resolution.set(size.width, size.height);
    if (m.dashed !== dashed) {
      m.dashed = dashed;
      if (dashed) line.computeLineDistances();
    }
    m.dashSize = dashSize;
    m.gapSize = gapSize;
  }, [line, color, lineWidth, size.width, size.height, dashed, dashSize, gapSize]);

  // Freed when the line unmounts. Under StrictMode's simulated remount this frees GPU objects the same line then
  // reuses; three re-creates them on the next draw, a one-off in dev.
  useEffect(() => () => {
    line.geometry.dispose();
    (line.material as LineMaterial).dispose();
  }, [line]);

  return <primitive object={line} />;
}
