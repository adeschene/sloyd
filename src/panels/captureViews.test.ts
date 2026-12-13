import { viewCapturer } from './captureViews';
import type { SavedView, SavedViewCamera } from '../document/types';
import type { ViewSnapshot } from '../store/store';

/** Views out (fu 541, spec C1): the loop's order, its restore, and its refusals, against a fake store and viewport. */
type CaptureDeps = Parameters<typeof viewCapturer>[0];
const cam = (x: number, ortho = false): SavedViewCamera => ({ ortho, position: [x, 0, 0], target: [0, 0, 0] });
const view = (id: string, c: SavedViewCamera): SavedView => ({ id, name: `View ${id}`, camera: c, section: null, explode: 0, hidden: [] });

function rig(o: { views?: SavedView[]; snapshot?: boolean; settles?: boolean[]; throwAt?: number } = {}) {
  const log: string[] = [];
  const views = o.views ?? [view('a', cam(1)), view('b', cam(2, true))];
  const snap = { tag: 'snap' } as unknown as ViewSnapshot;
  let ortho = false;
  const settles = [...(o.settles ?? [])];
  let captures = 0;
  const deps: CaptureDeps = {
    store: () => ({
      doc: { views },
      viewSnapshot: () => { log.push('snapshot'); return o.snapshot === false ? null : snap; },
      showViewForCapture: (id) => { log.push(`show ${id}`); return views.find((v) => v.id === id) ?? null; },
      restoreViewSnapshot: (s) => { log.push(s === snap ? 'restore' : 'restore ?'); },
    }),
    viewport: () => ({
      getCamera: () => cam(9),
      setCamera: (c) => { log.push(`camera ${c.position[0]}`); },
      settled: async () => { log.push('settled'); return settles.length ? settles.shift()! : true; },
      capture: async () => {
        log.push('capture');
        if (o.throwAt === captures++) throw new Error('boom');
        return new Blob(['png']);
      },
    }),
    ortho: () => ortho,
    setOrtho: (v) => { log.push(`ortho ${v}`); ortho = v; },
  };
  return { deps, log, run: viewCapturer(deps) };
}

describe('viewCapturer', () => {
  it('per view: show, projection, camera, settled, capture; then restore, projection back, camera back, settled', async () => {
    const { run, log } = rig();
    const out = await run();
    expect(out.map((c) => [c.id, c.name])).toEqual([['a', 'View a'], ['b', 'View b']]);
    expect(log).toEqual([
      'snapshot',
      'show a', 'camera 1', 'settled', 'capture',
      'show b', 'ortho true', 'camera 2', 'settled', 'capture',
      'restore', 'ortho false', 'camera 9', 'settled',
    ]);
  });

  it('restores after a capture throws, and rethrows', async () => {
    const { run, log } = rig({ throwAt: 1 }); // on view b, after its projection switch
    await expect(run()).rejects.toThrow('boom');
    expect(log.slice(-4)).toEqual(['restore', 'ortho false', 'camera 9', 'settled']);
  });

  it('a pose that never settles ends the run with what was taken, and still restores', async () => {
    const { run, log } = rig({ settles: [true, false] });
    const out = await run();
    expect(out.map((c) => c.id)).toEqual(['a']);
    expect(log).toContain('restore');
    expect(log.filter((l) => l === 'capture')).toHaveLength(1);
  });

  it('refused mid-gesture (no snapshot): nothing shown, nothing restored', async () => {
    const { run, log } = rig({ snapshot: false });
    expect(await run()).toEqual([]);
    expect(log).toEqual(['snapshot']);
  });

  it('a second call while one runs returns [] and does not interleave', async () => {
    const { run, log } = rig();
    const first = run();
    expect(await run()).toEqual([]);
    expect((await first).length).toBe(2);
    expect(log.filter((l) => l === 'snapshot')).toHaveLength(1);
  });

  it('no viewport: []', async () => {
    const { deps } = rig();
    expect(await viewCapturer({ ...deps, viewport: () => null })()).toEqual([]);
  });
});
