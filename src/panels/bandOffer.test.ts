import { describe, expect, it } from 'vitest';
import type { BandType, CustomMaterial } from '../document/types';
import { offerableBandTypes } from './bandOffer';

const tape = (id: string, name: string): BandType => ({ id, name, kind: 'tape', thickness: 0.02, lengthAllowance: 0.5, tapeWidth: 1, pricePerFoot: null });
const solid = (id: string, name: string, material: string): BandType => ({ id, name, kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material, widthAllowance: 0.0625 });
const wood = (id: string, label: string): CustomMaterial => ({ id, label, color: '#aa8855', density: 30, kind: 'solid' } as CustomMaterial);
const ids = (r: { type: BandType }[]) => r.map((o) => o.type.id);

describe('offerableBandTypes (fu 399)', () => {
  const project = { bandTypes: [tape('p', 'Project tape')], materials: [wood('m-s-a', 'Alder')] };

  it('offers a tape, a built-in solid, a solid on a project wood (nothing to adopt) and one on a library-only wood (that entry)', () => {
    const lib = wood('m-s-b', 'Birch');
    const out = offerableBandTypes(project, [tape('t', 'Maple tape'), solid('s1', 'Maple', 'maple'), solid('s2', 'Alder edge', 'm-s-a'), solid('s3', 'Birch edge', 'm-s-b')], [lib]);
    expect(ids(out)).toEqual(['t', 's1', 's2', 's3']);
    expect(out.map((o) => o.materials)).toEqual([[], [], [], [lib]]);
  });

  it('does not offer an id the project holds, a name a project type holds, or a sheet-good wood', () => {
    const out = offerableBandTypes(project, [tape('p', 'Other name'), tape('x', ' project TAPE '), solid('y', 'Ply', 'plywood')], []);
    expect(ids(out)).toEqual([]);
  });

  it('does not offer a wood in neither the project nor the library (Review Focus 1)', () => {
    expect(offerableBandTypes(project, [solid('s', 'Ghost', 'm-s-c')], [wood('m-s-z', 'Zebra')])).toEqual([]);
  });

  it('does not offer a wood whose label a project material already has', () => {
    expect(offerableBandTypes(project, [solid('s', 'Clash', 'm-s-d')], [wood('m-s-d', 'alder')])).toEqual([]);
  });

  it('does not offer a missing wood when the material library is unreadable (null), but still offers the rest', () => {
    const out = offerableBandTypes(project, [solid('s', 'Birch edge', 'm-s-b'), solid('m', 'Maple', 'maple'), solid('a', 'Alder edge', 'm-s-a')], null);
    expect(ids(out)).toEqual(['m', 'a']);
  });
});
