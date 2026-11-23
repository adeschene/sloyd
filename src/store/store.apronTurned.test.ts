import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { migrateDocument } from '../document/document';
import { worldParts } from '../document/tree';
import { squareStoolDocument } from '../document/stoolFixture';
import { STOOL_TENONS } from '../document/apronTenonsFixture';
import type { ApronOptions } from '../document/aprons';
import { worldSolids } from '../document/designCheck';
import { boardHoles } from '../document/holes';
import { toWorld } from '../document/snapPoints';
import type { Board, Rotation, SloydDocument } from '../document/types';

/**
 * Code review R5b (the user's ruling 2026-11-23): Fit the apron refuses only a run that swung to the other world axis (aprons
 * spec §6.4, as Fit the stretcher does); an apron that runs the other way along its run — its assembly turned, or a turned copy
 * of its definition — is fitted in its own direction. It used to refuse `… would now run the other way`, even untouched, and
 * delete-and-add only moved the refusal to the other copy.
 */
const s = () => useStore.getState();
const D: ApronOptions = { top: 16, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 16, apronDepth: 1 };
const LEGS = ['Front left', 'Front right', 'Back left', 'Back right'];
const load = (d: object): SloydDocument => migrateDocument(JSON.parse(JSON.stringify(d)));
const reset = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
const named = (n: string) => worldParts(s().doc).filter((b) => b.name === n).map((b) => b.id);
const aprons = () => worldParts(s().doc).filter((b) => b.name.startsWith('Apron'));
beforeEach(() => reset(squareStoolDocument()));

/** The square stool with an apron along X (dowels), one along Z (tenons) and a stretcher, at copy `at` of the current doc. */
function addJoinery(at = 0) {
  const id = (n: string) => named(n)[at]!;
  expect(s().addApron([id('Front right'), id('Front left')], D)).toBeNull();
  expect(s().addApron([id('Front right'), id('Back right')], STOOL_TENONS)).toBeNull();
  expect(s().addStretcher([id('Front left'), id('Back left')], 6, 0.75, 5 / 8)).toBeNull();
}
/** The legs (copy `at`'s, which every copy shares) splayed 10° and their ends levelled, so every apron needs a re-fit. */
function splay(at = 0) {
  expect(s().setLean(LEGS.map((n) => named(n)[at]!), { rake: 10 }, { keepSign: true })).toBeNull();
  for (const n of LEGS) expect(s().levelEnds(named(n)[at]!)).toBeNull();
}
/** The current top-level parts as ONE definition placed once (turn `rot`), or twice with the second turned `second`. */
const placed = (rot: Rotation, second?: Rotation) => {
  const d = s().doc;
  return load({ ...d, boards: [], definitions: [...d.definitions, { id: 'dd', boards: d.boards, instances: [], hardware: [] }],
    instances: [{ id: 'i', name: 'Stool', definition: 'dd', position: [0, 0, 0], rotation: rot },
      ...(second === undefined ? [] : [{ id: 'j', name: 'Stool 2', definition: 'dd', position: [60, 0, 30], rotation: second }])] });
};
/**
 * The definition's wood, placed once at the identity: per part its world solids and every bore's mouth and far end, rounded
 * to 1e-7. Geometry, not bytes: a centred bore may be stored `min` or `max` across (`tieNormal`), as either copy's frame ties it.
 */
const wood = (): string => {
  const d = load({ ...s().doc, instances: [{ id: 'k', name: 'K', definition: 'dd', position: [0, 0, 0], rotation: 0 }] });
  const r = (v: number) => Math.round(v * 1e7) / 1e7 + 0;
  const pts = (b: Board) => boardHoles(b).flatMap((h) => [h.centre, h.centre.map((c, i) => c + h.bit[i]! * h.depth)])
    .map((q) => toWorld(b, { length: q[0]!, width: q[1]!, thickness: q[2]! }).map(r).join(',')).sort();
  return JSON.stringify(worldParts(d).map((b) => [b.name, worldSolids(b).map((x) => [...x.min, ...x.max].map(r).join(',')).sort(), pts(b),
    (b.mortises ?? []).length]).sort());
};

describe('Fit the apron in a turned assembly (R5b)', () => {
  for (const rot of [90, 180, 270] as const) {
    it(`assembly turned ${rot}: an untouched apron's Fit is a no-op — null, the same document, no undo entry`, () => {
      addJoinery();
      const doc = placed(rot);
      for (const a of worldParts(doc).filter((b) => b.name.startsWith('Apron'))) {
        reset(doc);
        expect(s().fitApron(a.id), a.name).toBeNull();
        expect(s().doc).toBe(doc);
        expect(s().past.length).toBe(0);
      }
    });
    it(`assembly turned ${rot}, legs splayed: Fit makes the wood the unturned assembly's Fit makes`, () => {
      addJoinery();
      splay();
      const fitAll = (doc: SloydDocument) => {
        reset(doc);
        for (const n of ['Apron', 'Apron (1)']) {
          const a = aprons().find((b) => b.name === n)!;
          expect(s().fitApron(a.id), n).toBeNull();
        }
        expect(s().past.length).toBeGreaterThan(0);
        return wood();
      };
      const unturned = placed(0);
      const turned = placed(rot);
      const want = fitAll(unturned);
      expect(fitAll(turned)).toBe(want);
      // Not vacuous: the fit moved the wood.
      reset(unturned);
      expect(wood()).not.toBe(want);
    });
  }
});

describe('a re-planned centred bore is written as Add writes it (R5b, inv 40)', () => {
  it('assembly turned 180, legs splayed: every re-fitted centred apron row is stored acrossFrom min, as the unturned Fit stores it', () => {
    addJoinery();
    splay();
    const rowsOf = (doc: SloydDocument) => {
      reset(doc);
      for (const n of ['Apron', 'Apron (1)']) expect(s().fitApron(aprons().find((b) => b.name === n)!.id)).toBeNull();
      return s().doc.definitions[0]!.boards.filter((b) => b.name.startsWith('Apron')).flatMap((b) => (b as Board).holes
        .filter((r) => Math.abs(2 * r.inset - (b as Board).thickness) <= 1e-9).map((r) => `${b.name} ${r.id} ${r.acrossFrom}`)).sort();
    };
    const unturned = placed(0);
    const turned = placed(180);
    const want = rowsOf(unturned);
    expect(want.length).toBeGreaterThan(0);
    expect(want.every((x) => x.endsWith(' min'))).toBe(true);
    expect(rowsOf(turned)).toEqual(want);
  });
});

describe('Fit the apron from either copy of a definition (R5b)', () => {
  for (const second of [180, 270, 90] as const) {
    for (const at of [0, 1]) {
      it(`second copy turned ${second}, joinery added from copy ${at}: Fit from either copy makes the same wood`, () => {
        reset(squareStoolDocument());
        const doc = placed(0, second);
        reset(doc);
        addJoinery(at);
        splay();
        const ready = s().doc;
        const results = [0, 1].map((c) => {
          reset(ready);
          for (const n of ['Apron', 'Apron (1)']) {
            const a = aprons().filter((b) => b.name === n)[c]!;
            expect(s().fitApron(a.id), `${n} from copy ${c}`).toBeNull();
          }
          expect(s().past.length).toBeGreaterThan(0);
          return wood();
        });
        expect(results[1]).toBe(results[0]);
        reset(ready);
        expect(wood()).not.toBe(results[0]);
      });
    }
  }
});

describe('two Shape-linked aprons, one turned end for end to match the other (R5b)', () => {
  const linkedPair = (turnBack: boolean) => {
    const id = (n: string) => named(n)[0]!;
    expect(s().addApron([id('Front right'), id('Front left')], D)).toBeNull();
    expect(s().addApron([id('Back left'), id('Back right')], D)).toBeNull();
    s().linkBoards(aprons().map((b) => b.id));
    if (turnBack) {
      const back = aprons().find((b) => b.name === 'Apron (1)')!;
      s().updateBoard(back.id, { rotation: ((back.rotation + 180) % 360) as Rotation });
    }
    splay();
    return aprons().find((b) => b.name === 'Apron')!.id;
  };
  it('turned to match: Fit plans, one write, the Shape kept (it refused "would now run the other way")', () => {
    const a = linkedPair(true);
    const n = s().past.length;
    expect(s().fitApron(a)).toBeNull();
    expect(s().past.length).toBe(n + 1);
    expect(new Set(aprons().map((b) => b.shape)).size).toBe(1);
  });
  it('linked as placed (their outsides face opposite ways): the linked-disagree refusal, unchanged', () => {
    const a = linkedPair(false);
    expect(s().fitApron(a)).toBe('These linked aprons need different lengths or end cuts: Apron, Apron (1) — unlink them, then fit again.');
  });
});
