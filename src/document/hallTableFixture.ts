// TEST-ONLY (never import it from product code). A hall table with curves on its aprons and top, for the checks' perf guard
// (designCheckPerf.test.ts, AI-curves plan Task 4): four 1 3/4 legs 29 high; four 3/4 aprons 4 1/2 wide, the front and the
// left side ARCHED on their lower edges (start 3, span L - 6, rise 1.5) and the back and right side plain boxes, so a box apron
// and a curved apron meet at a leg and the checks run both paths; a 3/4 top with four r = 2 corners.
import { createBoard, createDocument, flatDocument } from './document';
import { archCurve, cornerCurve } from './curves';
import type { Board, FlatDocument } from './types';

const arch = (length: number) => ({ id: 'arch', ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: length - 6, rise: 1.5 }) });
const corners = (['min', 'max'] as const).flatMap((uf) => (['min', 'max'] as const).map((vf) => ({ id: `${uf}${vf}`, ...cornerCurve({ through: 'thickness', uFrom: uf, vFrom: vf, radius: 2 }) })));

export function hallTable(): FlatDocument {
  const leg = (name: string, x: number, z: number): Board =>
    createBoard({ name, position: [x, 0, z], length: 29, width: 1.75, thickness: 1.75, posture: 'upright', rotation: 0 });
  const apron = (name: string, at: [number, number, number], length: number, rotation: 0 | 90, curved: boolean): Board =>
    createBoard({ name, position: at, length, width: 4.5, thickness: 0.75, posture: 'on-edge', rotation,
      ...(curved ? { curves: [arch(length)] } : {}) });
  const boards: Board[] = [
    leg('Leg FL', 0, 0), leg('Leg FR', 28.25, 0), leg('Leg BL', 0, 18.25), leg('Leg BR', 28.25, 18.25),
    apron('Apron F', [1.75, 24, 0.5], 26.5, 0, true), apron('Apron B', [1.75, 24, 18.5], 26.5, 0, false),
    apron('Apron L', [0.5, 24, 1.75], 16.5, 90, true), apron('Apron R', [28.5, 24, 1.75], 16.5, 90, false),
    createBoard({ name: 'Top', position: [-1, 29, -1], length: 32, width: 22, thickness: 0.75, posture: 'flat', rotation: 0, curves: corners }),
  ];
  return flatDocument({ ...createDocument('Hall table'), boards });
}
