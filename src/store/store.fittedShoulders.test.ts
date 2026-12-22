import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument, flatDocument, migrateDocument, worldParts } from '../document/document';
import { buildCutList } from '../document/cutlist';
import { squareStoolDocument } from '../document/stoolFixture';
import { STRETCHER_NOT_A_STRETCHER, stretcherLinkedDisagree } from '../document/stretcherText';
import { stretcherOf } from '../document/stretchers';
import { tenonsOf } from '../document/roundTenons';

/** Fu 478: a stretcher's shoulders cut to its legs through the store (fitted shoulders spec F8): one entry each, inv 4. */
const s = () => useStore.getState();
const leg = (id: string, x: number, z: number) => createBoard({ id, name: `Leg ${id}`, length: 28, width: 1.75, thickness: 1.75, posture: 'upright', position: [x, 0, z] });
const world = () => worldParts(s().doc);
const rung = () => world().find((b) => b.name.startsWith('Stretcher'))!;
const kind = () => stretcherOf(world(), rung())!.fitted;
const start = (dz: number, fitted?: boolean) => {
  s().replaceDocument(migrateDocument({ ...createDocument('Pair'), boards: [leg('A', 0, 0), leg('D', 30, dz)] }));
  expect(s().addStretcher(['A', 'D'], 8, 1, 5 / 8, fitted)).toBeNull();
  useStore.setState({ past: [], future: [] });
};
beforeEach(() => start(12));

describe('setStretcherShoulders (fu 478)', () => {
  it('Add stretcher is square unless asked', () => {
    expect(kind()).toBeUndefined();
    start(12, true);
    expect(kind()).toBe('flush');
  });
  it('cuts to the legs in ONE entry, and undo gives the square rung back', () => {
    const before = s().doc;
    expect(s().setStretcherShoulders(rung().id, 'fitted')).toBeNull();
    expect(s().past).toHaveLength(1);
    expect(kind()).toBe('flush');
    s().undo();
    expect(s().doc).toEqual(before);
  });
  it('the kind it already is: nothing, no entry; and on legs square to it, nothing to cut', () => {
    expect(s().setStretcherShoulders(rung().id, 'square')).toBeNull();
    expect(s().past).toHaveLength(0);
    start(0);
    expect(s().setStretcherShoulders(rung().id, 'fitted')).toBeNull();
    expect([s().past.length, kind()]).toEqual([0, undefined]);
  });
  it('a typed depth and Fit again keep it cut to the legs', () => {
    start(12, true);
    const end = tenonsOf(rung())[0]!.end;
    expect(s().setStretcherDepth(rung().id, end, 0.75)).toBeNull();
    expect(kind()).toBe('flush');
    expect(s().fitStretcher(rung().id)).toBeNull();
    expect([s().past.length, kind()]).toEqual([1, 'flush']);
  });
  it("the tenon row's own edits keep the slope", () => {
    start(12, true);
    const t = tenonsOf(rung())[0]!;
    const { id, ...rest } = t;
    expect(s().updateTenon(rung().id, id, { ...rest, diameter: 0.5 })).toBeNull();
    expect(tenonsOf(rung())[0]).toEqual({ ...t, diameter: 0.5 });
  });
  it('a part that is no stretcher, a stale id, and while exploded', () => {
    expect(s().setStretcherShoulders('A', 'fitted')).toBe(STRETCHER_NOT_A_STRETCHER);
    expect(s().setStretcherShoulders('gone', 'fitted')).toBeNull();
    s().setExplode(1);
    expect(s().setStretcherShoulders(rung().id, 'fitted')).toBeNull();
    s().setExplode(0);
    expect(kind()).toBeUndefined();
  });
});

/** The names on each cut-list row holding a rung. */
const rungRows = () => {
  const names: string[][] = [];
  JSON.stringify(buildCutList(flatDocument(s().doc)), (k, v: unknown) => { if (k === 'names' && (v as string[])[0]!.startsWith('Stretcher')) names.push(v as string[]); return v; });
  return names;
};
const named = (n: string) => world().find((b) => b.name === n)!.id;
const stool = (fitted: boolean) => {
  s().replaceDocument(squareStoolDocument());
  expect(s().addStretcher([named('Front right'), named('Front left')], 5 + 5 / 16, 1, 5 / 8, fitted)).toBeNull();
  expect(s().addStretcher([named('Back left'), named('Back right')], 5 + 5 / 16, 1, 5 / 8, fitted)).toBeNull();
};

describe('rungs that are one piece take one cut-list row (inv 18: no float noise is stored)', () => {
  it.each([false, true])('between the same legs at three heights, either leg first (fitted %s)', (fitted) => {
    s().replaceDocument(migrateDocument({ ...createDocument('Pair'), boards: [leg('A', 0, 0), leg('D', 31.3, 13.7)] }));
    expect(s().addStretcher(['A', 'D'], 6, 1, 5 / 8, fitted)).toBeNull();
    expect(s().addStretcher(['A', 'D'], 12, 1, 5 / 8, fitted)).toBeNull();
    expect(s().addStretcher(['D', 'A'], 17.3, 1, 5 / 8, fitted)).toBeNull();
    expect(rungRows()).toEqual([['Stretcher', 'Stretcher (1)', 'Stretcher (2)']]);
  });
  it("a stool's front and back square rungs", () => {
    stool(false);
    expect(rungRows()).toEqual([['Stretcher', 'Stretcher (1)']]);
  });
});

describe('linked rungs and turned assemblies', () => {
  it('two linked rungs whose legs ask for different ends refuse, and nothing is written (F10)', () => {
    stool(false);
    s().linkBoards([named('Stretcher'), named('Stretcher (1)')]);
    const before = s().doc, n = s().past.length;
    expect(s().setStretcherShoulders(named('Stretcher'), 'fitted')).toBe(stretcherLinkedDisagree(['Stretcher', 'Stretcher (1)']));
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(n);
  });
  it('inside an assembly at any turn, a fitted rung reads flush and Fit again writes nothing', () => {
    s().replaceDocument(migrateDocument({ ...createDocument('Pair'), boards: [leg('A', 0, 0), leg('D', 31.3, 13.7)] }));
    expect(s().addStretcher(['A', 'D'], 6, 1, 5 / 8, true)).toBeNull();
    s().selectBoard('A');
    s().toggleSelected('D');
    s().toggleSelected(rung().id);
    s().groupSelected();
    for (const q of [90, 180, 270] as const) {
      s().turnAssembly(s().doc.instances[0]!.id, q);
      const n = s().past.length;
      expect(kind()).toBe('flush');
      expect(s().fitStretcher(rung().id)).toBeNull();
      expect(s().past).toHaveLength(n);
    }
  });
});
