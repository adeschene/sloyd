import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { Board, RoundTenon, SloydDocument } from './types';
import { stoolDocument } from './stoolFixture';
import { worldParts, flatDocument } from './tree';
import { mapWorld } from './treeEdit';
import { legTenonPlan, socketPlan } from './legSockets';
import { relationKey, roundWedgeGrainRisks, wedgeSquareTo } from './mortiseJoints';
import { tenonAt } from './roundTenons';
import { tenonJoints } from './tenonJoints';
import { roundWedgeAcrossGrainNote, tenonLine } from './tenonText';
import { partFeatures } from './featureKeys';
import { useStore } from '../store/store';

// fu 1099 (b), wedged round tenons spec §3, §7, §9: the joint side — the grain note, the default spread, Fit seat, the words.
const IN = { display: 'imperial-fractional', precision: 16 } as const;
const W = { wedges: 1 as const, wedgeDepth: 1, wedgeKerf: 1 / 16 };
const named = (doc: SloydDocument, n: string) => worldParts(doc).find((b) => b.name === n)!;
function fitted(): SloydDocument {
  const doc = stoolDocument();
  const seat = named(doc, 'Seat');
  const p = socketPlan(doc, seat.id, 1, true);
  if (typeof p === 'string') throw new Error(p);
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (w) => w.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
const wedge = (doc: SloydDocument, leg: string, spread: 'width' | 'thickness', extra: Partial<RoundTenon> = {}) =>
  mapWorld(doc, (w) => w.map((b) => (b.name !== leg ? b : { ...b, tenons: b.tenons!.map((t) => (t.end === 'max' ? { ...t, ...W, wedgeSpread: spread, ...extra } : t)) })));

describe('the grain note and the default spread (spec §7, §9)', () => {
  const doc = fitted();
  const fr = named(doc, 'Front right');
  const top = tenonAt(fr, 'max')!;
  it('the fixture: the leg\'s top tenon is seated in a THROUGH socket of the solid seat', () => {
    const flat = flatDocument(doc);
    const j = tenonJoints(flat).find((x) => flat.boards[x.a]!.id === fr.id && x.tenon === top.id)!;
    expect(flat.boards[j.b]!.name).toBe('Seat');
    expect(flat.boards[j.b]!.holes.find((r) => r.id === j.row)!.depth).toBe('through');
  });
  it('the default spread is the one along the seat\'s grain; the other is flagged, it is not', () => {
    const along = wedgeSquareTo(flatDocument(doc).boards, fr, top)!.wedgeSpread;
    const across = along === 'width' ? 'thickness' : 'width';
    const risks = (s: 'width' | 'thickness') => roundWedgeGrainRisks(flatDocument(wedge(doc, 'Front right', s)).boards);
    expect(risks(along).size).toBe(0);
    const r = risks(across);
    // The legs share their stored tenon (one definition), so every copy's wedge is flagged; each into the Seat.
    expect([...r.keys()]).toContain(relationKey(fr.id, top.id));
    for (const i of r.values()) expect(flatDocument(doc).boards[i]!.name).toBe('Seat');
  });
  it('turning the seat\'s grain turns the default (the rule reads the receiver\'s grain)', () => {
    const turned = mapWorld(doc, (w) => w.map((b) => (b.name === 'Seat' ? { ...b, grain: b.grain === 'length' ? 'width' as const : 'length' as const } : b)));
    expect(wedgeSquareTo(flatDocument(turned).boards, fr, top)).not.toEqual(wedgeSquareTo(flatDocument(doc).boards, fr, top));
  });
  it('no note into a sheet good, nor a blind socket; width when unseated', () => {
    const ply = mapWorld(wedge(doc, 'Front right', 'width'), (w) => w.map((b) => (b.name === 'Seat' ? { ...b, material: 'plywood' } : b)));
    const ply2 = mapWorld(wedge(doc, 'Front right', 'thickness'), (w) => w.map((b) => (b.name === 'Seat' ? { ...b, material: 'plywood' } : b)));
    expect(roundWedgeGrainRisks(flatDocument(ply).boards).size + roundWedgeGrainRisks(flatDocument(ply2).boards).size).toBe(0);
    const loose = createBoard({ id: 'X', name: 'Loose', material: 'oak', length: 10, width: 1.5, thickness: 1.5, tenons: [{ id: 't', end: 'max', diameter: 1, length: 1.5 }] });
    expect(wedgeSquareTo([loose], loose, { id: 't' })).toBeNull();
  });
  it('the note\'s words (approved)', () => {
    expect(roundWedgeAcrossGrainNote('Seat')).toBe("This wedge spreads across Seat's grain and could split it — turn it to spread along the grain, or check Seat's grain.");
  });
});

describe('Fit seat keeps the wedge (spec §3)', () => {
  it('a re-fit after the seat drops keeps every wedge key on the new tenon', () => {
    const doc = wedge(fitted(), 'Front right', 'width', { wedgeMaterial: 'walnut', wedgeFat: 0.25 });
    const fr = named(doc, 'Front right');
    const low = { ...named(doc, 'Seat'), position: [-7, 15.5, -7] as [number, number, number] };
    const p = legTenonPlan(low, fr, 1, IN);
    if (typeof p === 'string') throw new Error(p);
    expect(p.tenons!.find((t) => t.end === 'max')).toMatchObject({ ...W, wedgeSpread: 'width', wedgeMaterial: 'walnut', wedgeFat: 0.25 });
  });
});

describe('Fit seat keeps the turn (fu 1099 (h), spec §4)', () => {
  const refit = (extra: Partial<RoundTenon>) => {
    const doc = wedge(fitted(), 'Front right', 'thickness', extra);
    const fr = named(doc, 'Front right');
    const low = { ...named(doc, 'Seat'), position: [-7, 15.5, -7] as [number, number, number] };
    const p = legTenonPlan(low, fr, 1, IN);
    if (typeof p === 'string') throw new Error(p);
    return p.tenons!.find((t) => t.end === 'max')!;
  };
  it('a re-fit keeps wedgeAngle', () => {
    expect(refit({ wedgeAngle: -30 })).toMatchObject({ wedgeSpread: 'thickness', wedgeAngle: -30 });
  });
  it('an unturned wedge re-fits with no wedgeAngle key', () => {
    expect('wedgeAngle' in refit({})).toBe(false);
  });
});

describe('the words (spec §9)', () => {
  const b = createBoard({ id: 'L', name: 'Leg', material: 'maple', posture: 'upright', length: 18, width: 1.5, thickness: 1.5, position: [0, 0, 0] });
  const t: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 1.5, ...W, wedgeSpread: 'thickness' };
  it('the bench line', () => {
    expect(tenonLine({ ...b, tenons: [t] }, t, IN)).toBe('1" round tenon, 1-1/2" long, 1 wedge kerf 1" deep, 1/16" kerf, spreading along the thickness — make 1 wedge per tenon — at the length max end, shoulder 16-1/2" from the other end');
  });
  it('the Plans key', () => {
    const keys = partFeatures({ ...b, tenons: [t] }, IN).map((k) => k.text);
    expect(keys).toContain('Round tenon 1" dia × 1-1/2" long, 1 wedge kerf 1" deep, 1/16" kerf, spreading along the thickness — make 1 wedge per tenon');
  });
});

describe('the store (spec §3)', () => {
  const s = () => useStore.getState();
  const leg = (tenons: RoundTenon[]): Board => createBoard({ id: 'L', name: 'Leg', material: 'maple', posture: 'upright', length: 18, width: 1.5, thickness: 1.5, position: [0, 0, 0], tenons });
  const tenon = () => (s().doc.boards[0] as Board).tenons![0]!;
  const bare = (t: RoundTenon) => { const { id: _i, ...x } = t; return x; };
  it('a diameter edit keeps the wedge group and a typed depth (fu 479: once stripped)', () => {
    const t: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 1.5, depth: 0.75, ...W, wedgeSpread: 'width', wedgeMaterial: 'walnut', wedgeFat: 0.25 };
    s().replaceDocument({ ...createDocument('W'), boards: [leg([t])] });
    expect(s().updateTenon('L', 't', { ...bare(t), diameter: 0.875 })).toBeNull();
    expect(tenon()).toEqual({ ...t, diameter: 0.875 });
  });
  it('a wedge added, then cleared: no key left', () => {
    const t: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 1.5 };
    s().replaceDocument({ ...createDocument('W'), boards: [leg([t])] });
    expect(s().updateTenon('L', 't', { ...bare(t), ...W, wedgeSpread: 'width' })).toBeNull();
    expect(tenon()).toEqual({ ...t, ...W, wedgeSpread: 'width' });
    expect(s().updateTenon('L', 't', { ...bare(tenon()), wedges: undefined, wedgeDepth: undefined, wedgeKerf: undefined, wedgeSpread: undefined })).toBeNull();
    expect(Object.keys(tenon())).toEqual(['id', 'end', 'diameter', 'length']);
  });
  it('a wood or fat end without the group is not stored', () => {
    const t: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 1.5 };
    s().replaceDocument({ ...createDocument('W'), boards: [leg([t])] });
    expect(s().updateTenon('L', 't', { ...bare(t), wedgeMaterial: 'walnut', wedgeFat: 0.25 })).toBeNull();
    expect(Object.keys(tenon())).toEqual(['id', 'end', 'diameter', 'length']);
  });
  it('a kerf too deep or too wide is refused with the approved words, nothing changed', () => {
    const t: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 1.5, ...W, wedgeSpread: 'width' };
    s().replaceDocument({ ...createDocument('W'), boards: [leg([t])] });
    const words = "The wedge kerf doesn't fit: make it shallower than the tenon and narrower than its tip.";
    expect(s().updateTenon('L', 't', { ...bare(t), wedgeDepth: 1.5 })).toBe(words);
    expect(s().updateTenon('L', 't', { ...bare(t), wedgeKerf: 1 })).toBe(words);
    expect(s().updateTenon('L', 't', { ...bare(t), length: 1 })).toBe(words);
    expect(tenon()).toEqual(t);
  });
});

describe('the rules\' edges (mutation-found)', () => {
  it('Refine\'s keep-whole predicate holds a wedged round tenon (its assembly kept whole, as a tapered one)', async () => {
    const { keptWhole } = await import('./leanKeep');
    const rail = createBoard({ id: 'R', name: 'Rail', material: 'oak', length: 10, width: 1.5, thickness: 1.5 });
    expect(keptWhole({ ...rail, tenons: [{ id: 't', end: 'max', diameter: 0.5, length: 1 }] })).toBe(false);
    expect(keptWhole({ ...rail, tenons: [{ id: 't', end: 'max', diameter: 0.5, length: 1, wedges: 1, wedgeDepth: 0.75, wedgeKerf: 1 / 16, wedgeSpread: 'width' }] })).toBe(true);
  });
  it('a seat in a sheet good takes the width by default, whatever its grain', () => {
    const doc = fitted();
    const fr = named(doc, 'Front right');
    const top = tenonAt(fr, 'max')!;
    // the grain that makes the solid default the thickness
    const thick = ['length', 'width'].map((g) => mapWorld(doc, (w) => w.map((b) => (b.name === 'Seat' ? { ...b, grain: g as 'length' | 'width' } : b))))
      .find((d) => wedgeSquareTo(flatDocument(d).boards, named(d, 'Front right'), top)?.wedgeSpread === 'thickness')!;
    expect(thick).toBeDefined();
    const ply = mapWorld(thick, (w) => w.map((b) => (b.name === 'Seat' ? { ...b, material: 'plywood' } : b)));
    expect(wedgeSquareTo(flatDocument(ply).boards, fr, top)).toBeNull();
  });
  it('no note for a wedge in a BLIND socket (a stretcher\'s rung into a leg, spreading across the leg\'s grain)', async () => {
    const { squareStoolDocument } = await import('./stoolFixture');
    const { stretcherPlan } = await import('./stretchers');
    const doc0 = squareStoolDocument();
    const p = stretcherPlan(doc0, [named(doc0, 'Front right').id, named(doc0, 'Front left').id], { height: 6, size: 1, diameter: 5 / 8 });
    if (typeof p === 'string') throw new Error(p);
    let doc: SloydDocument = { ...doc0, boards: [...doc0.boards, p.rung] };
    for (const e of p.legs) doc = mapWorld(doc, (w) => w.map((b) => (b.id === e.id ? { ...b, holes: e.holes } : b)));
    const rung = (d: SloydDocument) => worldParts(d).find((b) => b.id === p.rung.id)!;
    for (const s of ['width', 'thickness'] as const) {
      const d = mapWorld(doc, (w) => w.map((b) => (b.id !== p.rung.id ? b : { ...b, tenons: b.tenons!.map((t) => ({ ...t, wedges: 1 as const, wedgeDepth: 0.5, wedgeKerf: 1 / 16, wedgeSpread: s })) })));
      const flat = flatDocument(d);
      expect(tenonJoints(flat).filter((j) => flat.boards[j.a]!.id === rung(d).id)).toHaveLength(2);
      expect(roundWedgeGrainRisks(flat.boards).size).toBe(0);
    }
  });
});
