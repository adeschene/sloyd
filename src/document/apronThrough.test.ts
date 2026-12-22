// fu 755: Add apron's Through (and Wedged) on the Mortise and tenon joint (spec
// docs/superpowers/specs/2026-12-20-sloyd-apron-through-design.md).
import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import { apronOf, apronPlan, apronRefitPlan, wedgeDefaults, type ApronPlan, type TenonApronOptions } from './aprons';
import { apronMortiseFaulted, apronReadout, apronThroughLeaning, apronThroughShared } from './apronText';
import { applyApronPlan, linkedTableDocument, pairNamed, STOOL_TENONS } from './apronTenonsFixture';
import { squareStoolDocument } from './stoolFixture';
import { flatDocument, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { checkDesign } from './designCheck';
import { isThrough, mortiseFaults, mortisesOf, withMortises } from './mortises';
import { rectTenonFaults, rectTenonsOf, withRectTenons } from './rectTenons';
import { mm } from './holes';
import type { Units } from '../units/length';

const IN: Units = { display: 'imperial-fractional', precision: 16 };
/** A plain table's front apron: 4" wide, 3/4" thick, a 1/4" tenon offset 1/8" (the typed length is never read when through). */
const O: TenonApronOptions = { joint: 'tenons', top: 27, width: 4, thickness: 0.75, tenon: 0.25, tenonLength: 1, offset: 1 / 8 };
const NO_LIMITS = { width: null, depth: null, height: null, maxParts: 50 };

const planOf = (doc: SloydDocument, a: string, b: string, o: TenonApronOptions): ApronPlan | string => apronPlan(doc, pairNamed(doc, a, b), o);
function added(doc: SloydDocument, a: string, b: string, o: TenonApronOptions): { doc: SloydDocument; apron: Board } {
  const p = planOf(doc, a, b, o);
  if (typeof p === 'string') throw new Error(p);
  const d = applyApronPlan(doc, p);
  return { doc: d, apron: worldParts(d).find((x) => x.id.endsWith(p.apron.id))! };
}
const legNamed = (doc: SloydDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;
const table = () => linkedTableDocument(false);

describe('Add apron, Through (fu 755)', () => {
  it('each tenon runs its leg\'s whole depth, flush with the far face, in a through mortise; the design checks clean', () => {
    const { doc, apron } = added(table(), 'Front left', 'Front right', { ...O, through: true });
    expect(rectTenonsOf(apron).map((t) => t.length)).toEqual([1.5, 1.5]);
    // The apron spans leg centre to leg centre less the legs, plus both tenons: 30 − 1.5 − 1.5 + 1.5 + 1.5.
    expect(apron.length).toBe(30);
    for (const name of ['Front left', 'Front right']) {
      const leg = legNamed(doc, name);
      expect(mortisesOf(leg)).toHaveLength(1);
      expect(isThrough(mortisesOf(leg)[0]!)).toBe(true);
      expect(mortiseFaults(leg, mortisesOf(leg)[0]!, doc.bandTypes)).toEqual([]);
    }
    expect(rectTenonsOf(apron).flatMap((t) => rectTenonFaults(apron, t))).toEqual([]);
    expect(checkDesign(flatDocument(doc), NO_LIMITS)).toEqual([]);
    const f = apronOf(worldParts(doc), apron, doc.bandTypes, doc);
    expect(f?.joint === 'tenons' && f.seated && f.through).toEqual([true, true]);
  });

  it('the readout says through (and wedged); a blind apron\'s readout is unchanged', () => {
    const read = (o: TenonApronOptions) => {
      const { doc, apron } = added(table(), 'Front left', 'Front right', o);
      const f = apronOf(worldParts(doc), apron, doc.bandTypes, doc)!;
      return apronReadout('Front left', 'Front right', f as Parameters<typeof apronReadout>[2], IN);
    };
    expect(read({ ...O, through: true })).toBe('Between Front left and Front right, top at 27" · through tenons 1/4" × 3-1/4" × 1-1/2" at each end, offset 1/8" toward the front');
    expect(read({ ...O, through: true, wedged: true })).toBe('Between Front left and Front right, top at 27" · through tenons 1/4" × 3-1/4" × 1-1/2" at each end, wedged, offset 1/8" toward the front');
    expect(read(O)).toBe('Between Front left and Front right, top at 27" · tenons 1/4" × 3-1/4" × 1" at each end, offset 1/8" toward the front');
  });

  it('the readout names one end through or wedged when only one is (a hand edit)', () => {
    const t = { thickness: 0.25, width: 3.25, length: 1.5 };
    const f = { top: 27, joint: 'tenons' as const, side: 'front' as const, tenons: [t, t] as const, tenonOffset: 0 };
    expect(apronReadout('A', 'B', { ...f, through: [true, false], wedged: [false, true] }, IN))
      .toBe('Between A and B, top at 27" · tenons 1/4" × 3-1/4" × 1-1/2" at each end, one end through, one end wedged, centred');
  });

  it('found back end by end: one tenon unwedged and its mortise made blind by hand read through and wedged at one end only', () => {
    const { doc, apron } = added(table(), 'Front left', 'Front right', { ...O, through: true, wedged: true });
    // The max end (Front right): its tenon shortened to 1" with no kerfs, its mortise blind 1-1/16" deep.
    const legR = legNamed(doc, 'Front right');
    const edited = mapWorld(doc, (w) => w.map((b) => {
      if (b.id === apron.id) {
        return withRectTenons(b, rectTenonsOf(b).map((t) => {
          if (t.end !== 'max') return t;
          const { wedges: _w, wedgeDepth: _d, wedgeKerf: _k, ...rest } = t;
          return { ...rest, length: 1 };
        }));
      }
      if (b.id === legR.id) return withMortises(b, mortisesOf(b).map(({ through: _t, ...m }) => ({ ...m, depth: 1 + 1 / 16 })));
      return b;
    }));
    const ap = worldParts(edited).find((b) => b.id === apron.id)!;
    const f = apronOf(worldParts(edited), ap, edited.bandTypes, edited);
    expect(f?.joint === 'tenons' && [f.through, f.wedged]).toEqual([[true, false], [true, false]]);
  });

  it('Wedged cuts two kerfs per tenon at the hand section\'s defaults; metric kerfs are 2 mm', () => {
    const { apron } = added(table(), 'Front left', 'Front right', { ...O, through: true, wedged: true });
    expect(rectTenonsOf(apron).map((t) => [t.wedges, t.wedgeDepth, t.wedgeKerf])).toEqual([[2, 1.125, 1 / 16], [2, 1.125, 1 / 16]]);
    expect(wedgeDefaults(1.5, { display: 'metric-mm', precision: 16 })).toEqual({ wedgeDepth: mm(28), wedgeKerf: mm(2) });
  });

  it('Wedged is read only on a through plan; through absent or false is byte for byte the blind plan', () => {
    const strip = (p: ApronPlan | string) => JSON.stringify(p).replace(/"id_[^"]*"/g, '"id"');
    const d = table();
    const blind = strip(planOf(d, 'Front left', 'Front right', O));
    expect(strip(planOf(d, 'Front left', 'Front right', { ...O, through: false }))).toBe(blind);
    expect(strip(planOf(d, 'Front left', 'Front right', { ...O, wedged: true }))).toBe(blind);
  });

  it('the typed tenon length is not read when through (a blank or bad one plans the same)', () => {
    const strip = (p: ApronPlan | string) => JSON.stringify(p).replace(/"id_[^"]*"/g, '"id"');
    const d = table();
    const ref = strip(planOf(d, 'Front left', 'Front right', { ...O, through: true }));
    expect(strip(planOf(d, 'Front left', 'Front right', { ...O, through: true, tenonLength: NaN }))).toBe(ref);
    expect(strip(planOf(d, 'Front left', 'Front right', { ...O, through: true, tenonLength: 3 }))).toBe(ref);
  });

  it('each end takes its own leg\'s depth: a 2" leg and a 1-1/2" one', () => {
    const d0 = table();
    const fat = legNamed(d0, 'Front right').id;
    const d = mapWorld(d0, (w) => w.map((b) => (b.id === fat ? { ...b, width: 2 } : b)));
    const { doc, apron } = added(d, 'Front left', 'Front right', { ...O, through: true });
    expect(rectTenonsOf(apron).map((t) => [t.end, t.length])).toEqual([['min', 1.5], ['max', 2]]);
    expect(checkDesign(flatDocument(doc), NO_LIMITS)).toEqual([]);
  });

  it('a leaning leg refuses, naming it (D4); the same apron blind still plans', () => {
    const s = squareStoolDocument();
    expect(planOf(s, 'Front right', 'Front left', { ...STOOL_TENONS, through: true })).toBe(apronThroughLeaning('Front left'));
    expect(typeof planOf(s, 'Front right', 'Front left', STOOL_TENONS)).not.toBe('string');
  });

  it('haunched and through together: the tenons keep their haunch, the mortises stay through and clean', () => {
    const { doc, apron } = added(table(), 'Front left', 'Front right', { ...O, through: true, haunched: true });
    expect(rectTenonsOf(apron).map((t) => [t.length, t.haunchLength])).toEqual([[1.5, 0.5], [1.5, 0.5]]);
    for (const name of ['Front left', 'Front right']) {
      const m = mortisesOf(legNamed(doc, name))[0]!;
      expect([isThrough(m), m.haunchDepth, mortiseFaults(legNamed(doc, name), m, doc.bandTypes)]).toEqual([true, 0.5 + 1 / 16, []]);
    }
    expect(checkDesign(flatDocument(doc), NO_LIMITS)).toEqual([]);
  });

  it('a second through apron into the same leg at the same height refuses (the mortises would meet); lower, it plans', () => {
    const { doc } = added(table(), 'Front left', 'Front right', { ...O, through: true });
    expect(planOf(doc, 'Front left', 'Back left', { ...O, through: true })).toBe("Front left's mortise would meet another mortise — choose a different height, or a smaller tenon.");
    const lower = added(doc, 'Front left', 'Back left', { ...O, top: 20, through: true });
    expect(checkDesign(flatDocument(lower.doc), NO_LIMITS)).toEqual([]);
  });

  it('a blind mortise left where the through one goes refuses (a through tenon never seats in it); a left through one is reused', () => {
    // An apron's mortises, then its apron deleted: Add again finds them in the way, or reuses them.
    const bare = (o: TenonApronOptions) => {
      const d = added(table(), 'Front left', 'Front right', o).doc;
      return { ...d, boards: d.boards.filter((b) => !b.name.startsWith('Apron')) };
    };
    expect(planOf(bare(O), 'Front left', 'Front right', { ...O, through: true })).toBe('Front left already has a different mortise there — remove it first.');
    const again = planOf(bare({ ...O, through: true }), 'Front left', 'Front right', { ...O, through: true });
    if (typeof again === 'string') throw new Error(again);
    expect(again.legs.some((l) => l.mortises !== undefined)).toBe(false);
  });

  it('D9: legs linked as one Shape refuse a HAUNCHED through apron in their own words (its slot is cut from one face); blind still plans', () => {
    // The four legs share ONE Shape: the front apron's two ends would cut the same stored mortise from opposite faces.
    const d = linkedTableDocument(true);
    expect(planOf(d, 'Front left', 'Front right', { ...O, offset: 0, through: true, haunched: true })).toBe(apronThroughShared('Front left', true));
    expect(typeof planOf(d, 'Front left', 'Front right', { ...O, offset: 0, tenonLength: 1 / 2 })).not.toBe('string');
    // Blind tenons long enough to meet in the shared Shape keep the existing words: D9 is the through plan's only.
    expect(planOf(d, 'Front left', 'Front right', { ...O, offset: 0, tenonLength: 1 })).toBe(apronMortiseFaulted('Front left', 'meet another mortise'));
  });

  it('D9: linked legs at two heights, their two holes overlapping without lining up, refuse in the other words', () => {
    const d = mapWorld(linkedTableDocument(true), (w) => w.map((b) => (b.name === 'Front right' ? { ...b, position: [b.position[0], 0.5, b.position[2]] as V3 } : b)));
    expect(planOf(d, 'Front left', 'Front right', { ...O, offset: 0, through: true })).toBe(apronThroughShared('Front left', false));
  });

  it('D9 is not a hole: a through mortise meeting a dowel hole keeps the existing words', () => {
    const d = added(table(), 'Front left', 'Front right', { top: 27, width: 4, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 1.25, apronDepth: 1 } as never).doc;
    expect(planOf(d, 'Front left', 'Back left', { ...O, through: true })).toBe(apronMortiseFaulted('Front left', 'meet a hole'));
  });

  it('D9 is only the shared case: a meet with a mortise this Add did not plan keeps the existing sentence', () => {
    const { doc } = added(table(), 'Front left', 'Front right', { ...O, through: true });
    expect(planOf(doc, 'Front left', 'Back left', { ...O, through: true })).toBe("Front left's mortise would meet another mortise — choose a different height, or a smaller tenon.");
  });

  it('Fit the apron again keeps a through apron through after a leg moves', () => {
    const { doc, apron } = added(table(), 'Front left', 'Front right', { ...O, through: true, wedged: true });
    const leg = legNamed(doc, 'Front right').id;
    const movedDoc = mapWorld(doc, (w) => w.map((b) => (b.id === leg ? { ...b, position: [b.position[0] + 0.5, b.position[1], b.position[2]] as V3 } : b)));
    const p = apronRefitPlan(movedDoc, apron.id);
    if (typeof p === 'string') throw new Error(p);
    const fitted = mapWorld(movedDoc, (w) => w.map((b) => {
      const a = p.aprons.find((e) => e.id === b.id);
      const l = p.legs.find((e) => e.id === b.id);
      if (!a && !l) return b;
      const next = { ...b, ...(a ? a.patch : {}), ...(l ? { holes: l.holes } : {}) };
      return l?.mortises ? withMortises(next, l.mortises) : next;
    }));
    const ap = worldParts(fitted).find((b) => b.id === apron.id)!;
    const f = apronOf(worldParts(fitted), ap, fitted.bandTypes, fitted);
    expect(f?.joint === 'tenons' && [f.seated, f.through, f.wedged]).toEqual([true, [true, true], [true, true]]);
    expect(checkDesign(flatDocument(fitted), NO_LIMITS)).toEqual([]);
  });
});
