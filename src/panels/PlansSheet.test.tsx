import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useStore } from '../store/store';
import { buildCutList, createBoard, createDocument, defaultHole, flatDocument } from '../document/document';
import { ARCH } from '../document/curveFixtures';
import { cabinetsDoc } from '../document/treeFixtures';
import { PlansSheet } from './PlansSheet';
import { PlanTrio, trioScale } from './PlanFigure';
import { labelWidth } from './diagramLabels';
import { EXT_GAP } from './planDims';
import { DIM_BAND, DIM_ROW, MAX_PLAN_SCALE, PLACED_ROWS_MAX, PLAN_WIDTH, TRIO_MAX_HEIGHT, VIEW_GAP } from './planLayout';
import { IMPERIAL } from '../units/length';
import type { DimAxis, HoleRow, PlacedDimension } from '../document/types';
import { boardsBounds } from '../document/geometry';
import { worldParts } from '../document/tree';
import { dovetailedDrawer } from '../document/jointCalloutFixtures';
import { doorFrame } from '../document/looseTenonFixtures';
import type { Board, Definition, Mortise, RectTenon } from '../document/types';
import { createBoard as mkBoard } from '../document/document';
import { planRelations } from '../document/mortiseJoints';
import { frameParts, FRAME } from '../document/splineFixtures';
import { applyKeys, keyPlan } from '../document/keyedMiters';
import { biscuitFrame } from '../document/biscuitFixtures';
import { boxParts, BOX } from '../document/splineFixtures';
import { applyBiscuits, biscuitPlan } from '../document/biscuits';
import { applySplines, splinePlan } from '../document/splines';
import type { SloydDocument } from '../document/types';

// Wraps `partFeatures` in a counting passthrough (an ESM namespace cannot be spied on; no test hook in production code).
const counted = vi.hoisted(() => ({ partFeatures: 0 }));
vi.mock('../document/featureKeys', async (importOriginal) => {
  const real = await importOriginal<typeof import('../document/featureKeys')>();
  return { ...real, partFeatures: (...a: Parameters<typeof real.partFeatures>) => { counted.partFeatures += 1; return real.partFeatures(...a); } };
});

beforeEach(() => useStore.getState().replaceDocument(createDocument('Test')));

describe('PlansSheet', () => {
  it('says so when there is nothing to draw', () => {
    render(<PlansSheet onClose={() => {}} />);
    expect(screen.getByText('Nothing to draw yet.')).toBeInTheDocument();
  });
  it('an empty sheet still says how many placed dimensions it cannot draw (inv 65: nothing disappears silently; code review R9)', () => {
    const doc = { ...createDocument('Gone'), dimensions: [{ id: 'd', axis: 'x' as const, a: { part: 'gone', frac: { length: 0 as const, width: 0 as const, thickness: 0 as const } }, b: { at: [1, 0, 0] as [number, number, number] } }] };
    act(() => useStore.getState().replaceDocument(doc));
    expect(useStore.getState().doc.dimensions).toHaveLength(1);
    render(<PlansSheet onClose={() => {}} />);
    expect(screen.getByText('Nothing to draw yet.')).toBeInTheDocument();
    expect(screen.getByText('1 placed dimension not drawn — its part was deleted')).toBeInTheDocument();
  });

  it('a metric Plans sheet carries the sheet note; an imperial one does not', () => {
    act(() => useStore.getState().replaceDocument(cabinetsDoc()));
    const first = render(<PlansSheet onClose={() => {}} />);
    expect(screen.queryByText('Dimensions in mm')).toBeNull();
    expect(first.container.querySelector('.cutlist-sheet')).not.toHaveClass('sheet-metric');
    first.unmount();
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    const second = render(<PlansSheet onClose={() => {}} />);
    expect(screen.getByText('Dimensions in mm')).toBeInTheDocument();
    expect(second.container.querySelector('.cutlist-sheet')).toHaveClass('sheet-metric');
  });

  it('the stylesheet repeats the note in every printed page\'s margin, for the metric named page only (fu 357)', () => {
    const css = readFileSync('src/styles.css', 'utf8').replace(/\s+/g, ' ');
    expect(css).toContain('@page metric-sheet { @top-right { content: "Dimensions in mm";');
    expect(css).toMatch(/@media print \{[^@]*\.sheet-metric \{ page: metric-sheet; \}/);
    // No unnamed @page rule carries it: an imperial print gains nothing.
    expect(css).not.toMatch(/@page \{[^}]*Dimensions in mm/);
  });

  it('the cutting line\'s letters take the sheet\'s text colour, not SVG\'s black (fu 1196)', () => {
    const css = readFileSync('src/styles.css', 'utf8').replace(/\s+/g, ' ');
    expect(css).toMatch(/\.plans-cut-mark text \{ fill: currentColor;/);
  });

  it('draws the exploded view, the piece, then each assembly with its count', () => {
    act(() => useStore.getState().replaceDocument(cabinetsDoc()));
    render(<PlansSheet onClose={() => {}} />);
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(['Exploded view', 'Cabinets', 'Cabinet × 3', 'Cabinet › Drawer × 4', 'Solo']);
  });

  it('notes mirrored copies', () => {
    const doc = cabinetsDoc();
    doc.instances = doc.instances.map((i) => (i.id === 'c2' ? { ...i, mirrored: true } : i));
    act(() => useStore.getState().replaceDocument(doc));
    render(<PlansSheet onClose={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Cabinet × 3 (one copy mirrored)' })).toBeInTheDocument();
  });

  it('re-draws the exploded figure at the sheet amount, apart from the viewport', () => {
    act(() => useStore.getState().replaceDocument({ ...createDocument('One'), boards: [createBoard()] }));
    render(<PlansSheet onClose={() => {}} />);
    const fig = screen.getByRole('img', { name: 'Exploded view' });
    expect(fig).toHaveAttribute('data-amount', '0.6');
    fireEvent.change(screen.getByRole('slider', { name: 'Explode' }), { target: { value: '0.2' } });
    expect(screen.getByRole('img', { name: 'Exploded view' })).toHaveAttribute('data-amount', '0.2');
    expect(useStore.getState().explode).toBe(0);
  });

  it('closes on Escape and takes focus on mount', () => {
    const onClose = vi.fn();
    render(<PlansSheet onClose={onClose} />);
    expect(document.activeElement).toHaveClass('plans-sheet');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('PlansSheet in metric (chunk 2)', () => {
  it('a metric document draws bare mm dimensions', () => {
    const doc = { ...createDocument('Metric'), units: { display: 'metric-mm' as const, precision: 16 }, boards: [createBoard({ length: 30, width: 12, thickness: 2 })] };
    act(() => useStore.getState().replaceDocument(doc));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    const labels = [...container.querySelectorAll('.plans-figure text')].map((t) => t.textContent!);
    expect(labels).toContain('762');
    expect(labels.some((t) => /^\d+$/.test(t))).toBe(true);
    expect(labels.join(' ')).not.toContain('"');
  });
});

// Plans balloons spec §4: one balloon per cut-list row on the exploded view, none on the elevations.
describe('part balloons (plans balloons §4)', () => {
  const balloons = (fig: HTMLElement) => [...fig.querySelectorAll('.plans-balloon')].map((g) => Number(g.getAttribute('data-number')));
  it('one balloon per row, numbered as the cut list numbers it, only in the exploded view', () => {
    const doc = createDocument('Table');
    doc.boards.push(
      createBoard({ name: 'Top', length: 30, width: 18, thickness: 0.75, position: [0, 28, 0] }),
      createBoard({ name: 'Leg A', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', position: [0, 0, 0] }),
      createBoard({ name: 'Leg B', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', position: [28.5, 0, 0] }),
    );
    act(() => useStore.getState().replaceDocument(doc));
    render(<PlansSheet onClose={() => {}} />);
    const rows = buildCutList(flatDocument(useStore.getState().doc)).groups.flatMap((g) => g.rows);
    const fig = screen.getByRole('img', { name: 'Exploded view' });
    expect(balloons(fig).sort()).toEqual(rows.map((r) => r.number).sort());
    for (const el of screen.getAllByRole('img').filter((e) => e !== fig)) expect(el.querySelector('.plans-balloon')).toBeNull();
  });
  it('a row hidden inside another part at explode 0 is named in the note, not ballooned', () => {
    const doc = createDocument('Box');
    doc.boards.push(
      createBoard({ name: 'Block', length: 10, width: 10, thickness: 10, position: [0, 0, 0] }),
      createBoard({ name: 'Inner', length: 2, width: 2, thickness: 2, position: [4, 4, 4] }),
    );
    act(() => useStore.getState().replaceDocument(doc));
    render(<PlansSheet onClose={() => {}} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Explode' }), { target: { value: '0' } });
    const inner = buildCutList(flatDocument(useStore.getState().doc)).groups.flatMap((g) => g.rows).find((r) => r.names[0] === 'Inner')!;
    expect(balloons(screen.getByRole('img', { name: 'Exploded view' }))).not.toContain(inner.number);
    expect(screen.getByText(`Not visible in this view: ${inner.number}.`)).toBeInTheDocument();
  });
  it('a row spread over assembly copies, one mirrored, still gets ONE balloon (Review Focus 5)', () => {
    const d = cabinetsDoc();
    d.instances = d.instances.map((i) => (i.id === 'c2' ? { ...i, mirrored: true } : i));
    act(() => useStore.getState().replaceDocument(d));
    render(<PlansSheet onClose={() => {}} />);
    const nums = balloons(screen.getByRole('img', { name: 'Exploded view' }));
    expect(new Set(nums).size).toBe(nums.length);
    const rows = buildCutList(flatDocument(useStore.getState().doc)).groups.flatMap((g) => g.rows);
    expect(nums.every((n) => rows.some((r) => r.number === n))).toBe(true);
  });
});

describe('PlansSheet: feature keys (feature callouts spec §2.1, §4.5)', () => {
  const sections = (c: HTMLElement) => [...c.querySelectorAll('section.plans-section')]
    .map((sec) => [sec.querySelector('h3')!.textContent, [...sec.querySelectorAll('.plans-key li')].map((li) => li.textContent)]);

  it('a loose arched apron is keyed in the piece trio; the exploded view carries no tags', () => {
    const apron = { ...createBoard({ id: 'a', name: 'Apron', length: 30, width: 5, thickness: 0.75 }), curves: [ARCH] };
    act(() => useStore.getState().replaceDocument({ ...createDocument('Table'), boards: [apron] }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(sections(container)).toEqual([
      ['Exploded view', []],
      ['Table', ['A Arch, 24" span, 1-1/2" rise (radius 48-3/4")']],
    ]);
    expect(container.querySelector('[aria-label="Exploded view"] .plans-key-mark')).toBeNull();
  });

  it('a hole on the drawer front is keyed on the Drawer trio only', () => {
    const doc = cabinetsDoc();
    doc.definitions = doc.definitions.map((d) => (d.id !== 'dd' ? d : {
      ...d, boards: d.boards.map((b) => ({ ...b, holes: [{ id: 'h', ...defaultHole(b as never) }] })),
    }));
    act(() => useStore.getState().replaceDocument(doc));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    const keyed = sections(container).filter(([, lines]) => (lines as string[]).length > 0);
    expect(keyed.map(([h]) => h)).toEqual(['Cabinet › Drawer × 4']);
  });
});

describe('PlansSheet: joint callouts (joint callouts spec §3, §4)', () => {
  const sections = (c: HTMLElement) => [...c.querySelectorAll('section.plans-section')]
    .map((sec) => [sec.querySelector('h3')!.textContent, [...sec.querySelectorAll('.plans-key li')].map((li) => li.textContent)]);

  it('a dovetailed drawer keys its dovetails under its trio, once; the exploded view carries no tags', () => {
    act(() => useStore.getState().replaceDocument(dovetailedDrawer()));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    const drawer = sections(container).find(([h]) => h === 'Drawer')!;
    expect((drawer[1] as string[]).filter((l) => / Through dovetails, 3 tails, 1:8/.test(l))).toHaveLength(1);
    expect(container.querySelector('[aria-label="Exploded view"] .plans-key-mark')).toBeNull();
  });

  it('a loose-tenoned door frame keys each mortise as its joint (fu 904)', () => {
    const flat = doorFrame();
    act(() => useStore.getState().replaceDocument({ ...createDocument('Door frame'), boards: flat.boards as Board[] }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    // The key collapses one line on eight tags to one entry with its count.
    expect(sections(container)).toEqual([['Exploded view', []], ['Door frame', ['A Loose tenon, 1 mortise 1/4" × 2", 1-1/16" deep (8×)']]]);
  });
});

describe('PlansSheet section views (fu 256)', () => {
  const one = () => ({ ...createDocument('One'), boards: [createBoard({ id: 'b', length: 30, width: 11.25, thickness: 0.75 })] });

  it('with Section off the sheet has no marker and no section block', () => {
    act(() => useStore.getState().replaceDocument(cabinetsDoc()));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(container.querySelector('.plans-cut-mark')).toBeNull();
    expect(screen.queryByText(/Section A–A/)).toBeNull();
  });

  it('with Section on: one marker on the piece trio, the section right after it, none on the assemblies', () => {
    const doc = cabinetsDoc();
    act(() => useStore.getState().replaceDocument(doc));
    // Through the middle of the piece, so the cut meets wood whatever the fixture's layout.
    const bounds = boardsBounds(worldParts(doc))!;
    act(() => useStore.getState().setSection({ axis: 'front', at: (bounds.min[2] + bounds.max[2]) / 2, flip: false }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(container.querySelectorAll('.plans-cut-mark')).toHaveLength(1);
    expect(container.querySelectorAll('path.plans-cap').length).toBeGreaterThan(0);
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings[0]).toBe('Exploded view');
    expect(headings[1]).toBe('Cabinets');
    expect(headings[2]).toMatch(/^Section A–A — Front cut /);
    expect(headings.slice(3)).toEqual(['Cabinet × 3', 'Cabinet › Drawer × 4', 'Solo']);
  });

  it('a spline in the cut is one toned piece over the lines beyond and under the cap outlines (fu 796)', () => {
    const doc = { ...createDocument('Box'), boards: boxParts(0.75) };
    const p = splinePlan(doc, BOX, { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null });
    if (typeof p === 'string') throw new Error(p);
    const show = (d: typeof doc) => {
      act(() => useStore.getState().replaceDocument(d));
      act(() => useStore.getState().setSection({ axis: 'top', at: 2, flip: false }));
      return render(<PlansSheet onClose={() => {}} />);
    };
    const plain = show(doc);
    expect(plain.container.querySelector('.plans-insert')).toBeNull();
    plain.unmount();
    const { container } = show(applySplines(doc, p) as typeof doc);
    const svg = container.querySelector('[aria-label^="Section A–A"]')!;
    expect(svg.querySelectorAll('.plans-insert')).toHaveLength(4);
    expect(svg.querySelectorAll('.plans-plug-ground')).toHaveLength(4);
    const order = [...svg.querySelectorAll('path')].map((x) => x.getAttribute('class')!);
    const last = (c: string) => order.reduce((m, x, i) => (x.includes(c) ? i : m), -1);
    const first = (c: string) => order.findIndex((x) => x.includes(c));
    expect(first('plan-visible')).toBeGreaterThan(-1);
    expect(first('plans-insert')).toBeGreaterThan(last('plan-visible'));
    expect(first('plans-cap-outline')).toBeGreaterThan(last('plans-insert'));
    act(() => useStore.getState().setSection(null));
  });

  it('a cut meeting no wood says so in one line', () => {
    act(() => useStore.getState().replaceDocument(one()));
    act(() => useStore.getState().setSection({ axis: 'front', at: 50, flip: false }));
    render(<PlansSheet onClose={() => {}} />);
    expect(screen.getByText('Section A–A: the cut meets no part of the assembled piece.')).toBeInTheDocument();
  });

  it('cuts the assembled piece while the viewport is exploded, with the note', () => {
    act(() => useStore.getState().replaceDocument(one()));
    act(() => useStore.getState().setSection({ axis: 'front', at: 5, flip: false }));
    act(() => useStore.setState({ explode: 0.5 }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(container.querySelectorAll('path.plans-cap')).toHaveLength(1);
    expect(screen.getByText("Cut through the assembled piece at the viewport's position.")).toBeInTheDocument();
    act(() => useStore.setState({ explode: 0 }));
  });
});

describe('PlansSheet construction lines (lines2 §6)', () => {
  const withLines = () => ({
    ...cabinetsDoc(),
    guides: [
      { id: 'g1', at: [0, 10, 0] as [number, number, number], axis: 'x' as const },
      { id: 'g2', at: [0, 0, 0] as [number, number, number], to: [1, 1, 0] as [number, number, number] },
    ],
  });
  const figures = (c: HTMLElement) => [...c.querySelectorAll('figure.plans-figure-wrap')];

  it('with the box unticked, the piece figure is byte for byte the same as without lines', () => {
    act(() => useStore.getState().replaceDocument({ ...withLines(), guides: [] }));
    const a = render(<PlansSheet onClose={() => {}} />);
    const without = figures(a.container)[1]!.outerHTML;
    a.unmount();
    act(() => useStore.getState().replaceDocument(withLines()));
    const b = render(<PlansSheet onClose={() => {}} />);
    expect(figures(b.container)[1]!.outerHTML).toBe(without);
    expect(b.container.querySelector('.plan-construction')).toBeNull();
  });

  it('ticked, only the piece figure draws them, one path per view', () => {
    act(() => useStore.getState().replaceDocument(withLines()));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Construction lines' }));
    const figs = figures(container);
    // One path per view, each holding every line that view shows (the X line is end-on in Side; the oblique is not).
    expect(figs[1]!.querySelectorAll('path.plan-construction')).toHaveLength(3);
    expect(figs.filter((f, i) => i !== 1 && f.querySelector('.plan-construction'))).toHaveLength(0);
  });

  it('the checkbox is disabled when the document has points only', () => {
    act(() => useStore.getState().replaceDocument({ ...cabinetsDoc(), guides: [{ id: 'p', at: [0, 0, 0] }] }));
    render(<PlansSheet onClose={() => {}} />);
    expect(screen.getByRole('checkbox', { name: 'Construction lines' })).toBeDisabled();
  });
});

// Placed-dimensions spec §6 (Task 6).
const pinDoc = () => {
  const doc = createDocument('Pin');
  doc.boards.push(
    createBoard({ id: 'top', name: 'Top', length: 30, width: 18, thickness: 0.75, position: [0, 28, 0] }),
    createBoard({ id: 'la', name: 'Leg A', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', position: [0, 0, 0] }),
    createBoard({ id: 'lb', name: 'Leg B', length: 28, width: 1.5, thickness: 1.5, posture: 'upright', position: [28.5, 0, 0] }),
  );
  return doc;
};

/** The piece figure of PIN_DOC, captured from the build BEFORE placed dimensions reached the sheet (placed-dimensions
 *  spec §6.2: a sheet with no placed dimensions is byte for byte as before). Never regenerate it from the current build. */
const PIECE_PIN = "<figure class=\"plans-figure-wrap\"><svg class=\"plans-figure\" viewBox=\"0 0 1000 980.4166666666666\" style=\"width: 100%;\" font-size=\"20\" role=\"img\" aria-label=\"Pin: front, side and plan\"><g><path class=\"plan-hidden\" d=\"M56.00 56.00L526.00 56.00M56.00 338.00L526.00 338.00M56.00 56.00L56.00 338.00M526.00 56.00L526.00 338.00M56.00 56.00L79.50 56.00M56.00 79.50L79.50 79.50M56.00 56.00L79.50 56.00M56.00 79.50L79.50 79.50M56.00 56.00L56.00 79.50M79.50 56.00L79.50 79.50M56.00 56.00L56.00 79.50M79.50 56.00L79.50 79.50M502.50 56.00L526.00 56.00M502.50 79.50L526.00 79.50M502.50 56.00L526.00 56.00M502.50 79.50L526.00 79.50M502.50 56.00L502.50 79.50M526.00 56.00L526.00 79.50M502.50 56.00L502.50 79.50M526.00 56.00L526.00 79.50\"></path><path class=\"plan-visible\" d=\"M56.00 56.00L526.00 56.00M56.00 338.00L526.00 338.00M56.00 56.00L56.00 338.00M526.00 56.00L526.00 338.00\"></path><g><line class=\"plan-ext\" x1=\"56\" y1=\"338\" x2=\"56\" y2=\"372\"></line><line class=\"plan-ext\" x1=\"526\" y1=\"338\" x2=\"526\" y2=\"372\"></line><g class=\"plan-dim\"><line x1=\"56\" y1=\"366\" x2=\"526\" y2=\"366\"></line><line x1=\"53\" y1=\"369\" x2=\"59\" y2=\"363\"></line><line x1=\"523\" y1=\"369\" x2=\"529\" y2=\"363\"></line><text class=\"plan-dim-label\" x=\"291\" y=\"362\" text-anchor=\"middle\">30\"</text></g></g><g><line class=\"plan-ext\" x1=\"79.5\" y1=\"56\" x2=\"79.5\" y2=\"22\"></line><line class=\"plan-ext\" x1=\"502.5\" y1=\"56\" x2=\"502.5\" y2=\"22\"></line><g class=\"plan-dim\"><line x1=\"79.5\" y1=\"28\" x2=\"502.5\" y2=\"28\"></line><line x1=\"76.5\" y1=\"31\" x2=\"82.5\" y2=\"25\"></line><line x1=\"499.5\" y1=\"31\" x2=\"505.5\" y2=\"25\"></line><text class=\"plan-dim-label\" x=\"291\" y=\"24\" text-anchor=\"middle\">27\"</text></g></g><g><line class=\"plan-ext\" x1=\"526\" y1=\"338\" x2=\"560\" y2=\"338\"></line><line class=\"plan-ext\" x1=\"526\" y1=\"56\" x2=\"560\" y2=\"56\"></line><g class=\"plan-dim\"><line x1=\"554\" y1=\"338\" x2=\"554\" y2=\"56\"></line><line x1=\"551\" y1=\"341\" x2=\"557\" y2=\"335\"></line><line x1=\"551\" y1=\"59\" x2=\"557\" y2=\"53\"></line><text class=\"plan-dim-label\" x=\"550\" y=\"197\" text-anchor=\"middle\" transform=\"rotate(-90 550 197)\">18\"</text></g></g><g><line class=\"plan-ext\" x1=\"56\" y1=\"338\" x2=\"22\" y2=\"338\"></line><line class=\"plan-ext\" x1=\"56\" y1=\"79.5\" x2=\"22\" y2=\"79.5\"></line><g class=\"plan-dim\"><line x1=\"28\" y1=\"338\" x2=\"28\" y2=\"79.5\"></line><line x1=\"25\" y1=\"341\" x2=\"31\" y2=\"335\"></line><line x1=\"25\" y1=\"82.5\" x2=\"31\" y2=\"76.5\"></line><text class=\"plan-dim-label\" x=\"24\" y=\"208.75\" text-anchor=\"middle\" transform=\"rotate(-90 24 208.75)\">16-1/2\"</text></g></g></g><g><path class=\"plan-hidden\" d=\"M56.00 485.75L526.00 485.75M56.00 474.00L526.00 474.00M56.00 485.75L56.00 474.00M526.00 485.75L526.00 474.00M56.00 924.42L56.00 485.75M79.50 924.42L79.50 485.75M56.00 924.42L79.50 924.42M56.00 485.75L79.50 485.75M56.00 485.75L79.50 485.75M502.50 924.42L502.50 485.75M526.00 924.42L526.00 485.75M502.50 924.42L526.00 924.42M502.50 485.75L526.00 485.75M502.50 485.75L526.00 485.75\"></path><path class=\"plan-visible\" d=\"M56.00 485.75L526.00 485.75M56.00 474.00L526.00 474.00M56.00 485.75L56.00 474.00M526.00 485.75L526.00 474.00M56.00 924.42L56.00 485.75M79.50 924.42L79.50 485.75M56.00 924.42L79.50 924.42M502.50 924.42L502.50 485.75M526.00 924.42L526.00 485.75M502.50 924.42L526.00 924.42\"></path><g><line class=\"plan-ext\" x1=\"56\" y1=\"924.4166666666666\" x2=\"56\" y2=\"958.4166666666666\"></line><line class=\"plan-ext\" x1=\"526\" y1=\"924.4166666666666\" x2=\"526\" y2=\"958.4166666666666\"></line><g class=\"plan-dim\"><line x1=\"56\" y1=\"952.4166666666666\" x2=\"526\" y2=\"952.4166666666666\"></line><line x1=\"53\" y1=\"955.4166666666666\" x2=\"59\" y2=\"949.4166666666666\"></line><line x1=\"523\" y1=\"955.4166666666666\" x2=\"529\" y2=\"949.4166666666666\"></line><text class=\"plan-dim-label\" x=\"291\" y=\"948.4166666666666\" text-anchor=\"middle\">30\"</text></g></g><g><line class=\"plan-ext\" x1=\"79.5\" y1=\"474\" x2=\"79.5\" y2=\"440\"></line><line class=\"plan-ext\" x1=\"502.5\" y1=\"474\" x2=\"502.5\" y2=\"440\"></line><g class=\"plan-dim\"><line x1=\"79.5\" y1=\"446\" x2=\"502.5\" y2=\"446\"></line><line x1=\"76.5\" y1=\"449\" x2=\"82.5\" y2=\"443\"></line><line x1=\"499.5\" y1=\"449\" x2=\"505.5\" y2=\"443\"></line><text class=\"plan-dim-label\" x=\"291\" y=\"442\" text-anchor=\"middle\">27\"</text></g></g><g><line class=\"plan-ext\" x1=\"526\" y1=\"924.4166666666666\" x2=\"560\" y2=\"924.4166666666666\"></line><line class=\"plan-ext\" x1=\"526\" y1=\"474\" x2=\"560\" y2=\"474\"></line><g class=\"plan-dim\"><line x1=\"554\" y1=\"924.4166666666666\" x2=\"554\" y2=\"474\"></line><line x1=\"551\" y1=\"927.4166666666666\" x2=\"557\" y2=\"921.4166666666666\"></line><line x1=\"551\" y1=\"477\" x2=\"557\" y2=\"471\"></line><text class=\"plan-dim-label\" x=\"550\" y=\"699.2083333333333\" text-anchor=\"middle\" transform=\"rotate(-90 550 699.2083333333333)\">28-3/4\"</text></g></g><g><line class=\"plan-ext\" x1=\"56\" y1=\"924.4166666666666\" x2=\"22\" y2=\"924.4166666666666\"></line><line class=\"plan-ext\" x1=\"56\" y1=\"485.75\" x2=\"22\" y2=\"485.75\"></line><g class=\"plan-dim\"><line x1=\"28\" y1=\"924.4166666666666\" x2=\"28\" y2=\"485.75\"></line><line x1=\"25\" y1=\"927.4166666666666\" x2=\"31\" y2=\"921.4166666666666\"></line><line x1=\"25\" y1=\"488.75\" x2=\"31\" y2=\"482.75\"></line><text class=\"plan-dim-label\" x=\"24\" y=\"705.0833333333333\" text-anchor=\"middle\" transform=\"rotate(-90 24 705.0833333333333)\">28\"</text></g></g></g><g><path class=\"plan-hidden\" d=\"M944.00 485.75L662.00 485.75M944.00 474.00L662.00 474.00M944.00 485.75L944.00 474.00M662.00 485.75L662.00 474.00M944.00 924.42L944.00 485.75M920.50 924.42L920.50 485.75M944.00 924.42L944.00 485.75M920.50 924.42L920.50 485.75M944.00 924.42L920.50 924.42M944.00 924.42L920.50 924.42M944.00 485.75L920.50 485.75M944.00 485.75L920.50 485.75M944.00 924.42L944.00 485.75M920.50 924.42L920.50 485.75M944.00 924.42L920.50 924.42M944.00 485.75L920.50 485.75\"></path><path class=\"plan-visible\" d=\"M944.00 485.75L662.00 485.75M944.00 474.00L662.00 474.00M944.00 485.75L944.00 474.00M662.00 485.75L662.00 474.00M944.00 924.42L944.00 485.75M920.50 924.42L920.50 485.75M944.00 924.42L920.50 924.42M944.00 485.75L920.50 485.75\"></path><g><line class=\"plan-ext\" x1=\"662\" y1=\"924.4166666666666\" x2=\"662\" y2=\"958.4166666666666\"></line><line class=\"plan-ext\" x1=\"944\" y1=\"924.4166666666666\" x2=\"944\" y2=\"958.4166666666666\"></line><g class=\"plan-dim\"><line x1=\"662\" y1=\"952.4166666666666\" x2=\"944\" y2=\"952.4166666666666\"></line><line x1=\"659\" y1=\"955.4166666666666\" x2=\"665\" y2=\"949.4166666666666\"></line><line x1=\"941\" y1=\"955.4166666666666\" x2=\"947\" y2=\"949.4166666666666\"></line><text class=\"plan-dim-label\" x=\"803\" y=\"948.4166666666666\" text-anchor=\"middle\">18\"</text></g></g><g><line class=\"plan-ext\" x1=\"662\" y1=\"474\" x2=\"662\" y2=\"440\"></line><line class=\"plan-ext\" x1=\"920.5\" y1=\"474\" x2=\"920.5\" y2=\"440\"></line><g class=\"plan-dim\"><line x1=\"662\" y1=\"446\" x2=\"920.5\" y2=\"446\"></line><line x1=\"659\" y1=\"449\" x2=\"665\" y2=\"443\"></line><line x1=\"917.5\" y1=\"449\" x2=\"923.5\" y2=\"443\"></line><text class=\"plan-dim-label\" x=\"791.25\" y=\"442\" text-anchor=\"middle\">16-1/2\"</text></g></g><g><line class=\"plan-ext\" x1=\"944\" y1=\"924.4166666666666\" x2=\"978\" y2=\"924.4166666666666\"></line><line class=\"plan-ext\" x1=\"944\" y1=\"474\" x2=\"978\" y2=\"474\"></line><g class=\"plan-dim\"><line x1=\"972\" y1=\"924.4166666666666\" x2=\"972\" y2=\"474\"></line><line x1=\"969\" y1=\"927.4166666666666\" x2=\"975\" y2=\"921.4166666666666\"></line><line x1=\"969\" y1=\"477\" x2=\"975\" y2=\"471\"></line><text class=\"plan-dim-label\" x=\"968\" y=\"699.2083333333333\" text-anchor=\"middle\" transform=\"rotate(-90 968 699.2083333333333)\">28-3/4\"</text></g></g><g><line class=\"plan-ext\" x1=\"662\" y1=\"924.4166666666666\" x2=\"628\" y2=\"924.4166666666666\"></line><line class=\"plan-ext\" x1=\"662\" y1=\"485.75\" x2=\"628\" y2=\"485.75\"></line><g class=\"plan-dim\"><line x1=\"634\" y1=\"924.4166666666666\" x2=\"634\" y2=\"485.75\"></line><line x1=\"631\" y1=\"927.4166666666666\" x2=\"637\" y2=\"921.4166666666666\"></line><line x1=\"631\" y1=\"488.75\" x2=\"637\" y2=\"482.75\"></line><text class=\"plan-dim-label\" x=\"630\" y=\"705.0833333333333\" text-anchor=\"middle\" transform=\"rotate(-90 630 705.0833333333333)\">28\"</text></g></g></g></svg><ul class=\"plans-notes\"><li>Plan: 2 small width spacings not labelled</li><li>Plan: 1 small depth spacing not labelled</li><li>Front: 2 small width spacings not labelled</li><li>Front: 1 small height spacing not labelled</li><li>Side: 1 small depth spacing not labelled</li><li>Side: 1 small height spacing not labelled</li></ul></figure>";

describe('PlansSheet placed dimensions (placed-dimensions spec §6)', () => {
  const pieceFigure = (c: HTMLElement) => c.querySelectorAll('figure.plans-figure-wrap')[1]!;

  it('a sheet with no placed dimensions is byte for byte the build before them', () => {
    act(() => useStore.getState().replaceDocument(pinDoc()));
    expect(useStore.getState().doc.dimensions).toEqual([]);
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(pieceFigure(container).outerHTML).toBe(PIECE_PIN);
  });

  it('PlanTrio with placed=[] is byte for byte PlanTrio without it', () => {
    const parts = worldParts(pinDoc());
    const a = render(<PlanTrio parts={parts} units={IMPERIAL} label="Pin" />);
    const without = a.container.innerHTML;
    a.unmount();
    const b = render(<PlanTrio parts={parts} units={IMPERIAL} label="Pin" placed={[]} />);
    expect(b.container.innerHTML).toBe(without);
  });

  const xDim = (from: number, to: number, id = 'd1'): PlacedDimension => ({ id, axis: 'x', a: { at: [from, 0, 0] }, b: { at: [to, 0, 0] } });
  // The trio draws top, front, side in that order, each one <g> (feature tags and the cutting mark come after).
  const views = (fig: Element) => [...fig.querySelectorAll('svg.plans-figure > g')].slice(0, 3);

  it('one X dimension: the piece\'s front view gains one placed group; the top, side and assembly trios none', () => {
    act(() => useStore.getState().replaceDocument({ ...cabinetsDoc(), dimensions: [xDim(0, 10)] }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    const figs = [...container.querySelectorAll('figure.plans-figure-wrap')];
    const [top, front, side] = views(figs[1]!);
    expect(front!.querySelectorAll('.plan-dim-placed')).toHaveLength(1);
    expect(top!.querySelector('.plan-dim-placed')).toBeNull();
    expect(side!.querySelector('.plan-dim-placed')).toBeNull();
    expect(figs.filter((f, i) => i !== 1 && f.querySelector('.plan-dim-placed'))).toHaveLength(0);
    expect(front!.querySelector('.plan-dim-placed text')!.textContent).toBe('10"');
  });

  it('a label wider than its span is drawn past it, left-anchored, never dropped', () => {
    act(() => useStore.getState().replaceDocument({ ...pinDoc(), dimensions: [xDim(10, 10.25)] }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    const g = views(pieceFigure(container))[1]!.querySelector('.plan-dim-placed')!;
    const text = g.querySelector('text')!;
    expect(text.textContent).toBe('1/4"');
    expect(text.getAttribute('text-anchor')).toBe('start');
    const dimLine = g.querySelector('.plan-dim > line')!;
    expect(Number(text.getAttribute('x'))).toBe(Number(dimLine.getAttribute('x2')) + EXT_GAP);
  });

  /** Each placed label's drawn extent along its text, from its anchor and `labelWidth` (never from the layout code). */
  const labelExtents = (svg: Element) => [...svg.querySelectorAll('.plan-dim-placed text')].map((t) => {
    const w = labelWidth(t.textContent!);
    const rotated = t.hasAttribute('transform');
    const at = Number(t.getAttribute(rotated ? 'y' : 'x'));
    const anchor = t.getAttribute('text-anchor');
    // Rotated −90, the text runs UP the paper: `start` extends to smaller y.
    const [lo, hi] = anchor === 'middle' ? [at - w / 2, at + w / 2]
      : (anchor === 'start') !== rotated ? [at, at + w] : [at - w, at];
    return { text: t, rotated, lo, hi };
  });
  /** Every line of every placed dimension (extension, dimension line, ticks) lies inside the viewBox. */
  const lines = (svg: Element, what = '') => {
    const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number);
    for (const l of svg.querySelectorAll('.plan-dim-placed line')) {
      for (const [x, y] of [['x1', 'y1'], ['x2', 'y2']] as const) {
        const px = Number(l.getAttribute(x));
        const py = Number(l.getAttribute(y));
        expect(px >= 0 && px <= width! && py >= 0 && py <= height!, `${what} line end (${px}, ${py}) of ${width}×${height}`).toBe(true);
      }
    }
  };
  const inside = (svg: Element, what = '') => {
    const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number);
    for (const e of labelExtents(svg)) {
      expect(e.lo, `${what} ${e.text.textContent} starts at ${e.lo}`).toBeGreaterThanOrEqual(0);
      expect(e.hi, `${what} ${e.text.textContent} ends at ${e.hi}`).toBeLessThanOrEqual(e.rotated ? height! : width!);
    }
  };

  it('a past label with no room past the side\'s right edge is drawn before from, inside the figure (Amended ruling 3)', () => {
    const parts = [createBoard({ id: 'b', length: 30, width: 11.25, thickness: 0.75 })];
    // Z 1-1/4" at the side's right edge (z = 0): the label does not fit the viewBox's right margin.
    const placed: PlacedDimension[] = [{ id: 'z', axis: 'z', a: { at: [0, 0, 0] }, b: { at: [0, 0, 1.25] } }];
    const { container } = render(<PlanTrio parts={parts} units={IMPERIAL} label="x" placed={placed} />);
    const svg = container.querySelector('svg')!;
    const z = labelExtents(svg)[0]!.text;
    expect(z.textContent).toBe('1-1/4"');
    expect(z.getAttribute('text-anchor')).toBe('end');
    expect(Number(z.getAttribute('x'))).toBe(Number(z.closest('.plan-dim')!.querySelector('line')!.getAttribute('x1')) - EXT_GAP);
    inside(svg);
  });

  it('a Y label at the front\'s top goes up into the plan–front gap, never off the bottom (fix round 2 repro)', () => {
    // Round 1 flipped this label below from = the floor, off the viewBox's bottom (to y = 490.5 of 468.07).
    act(() => useStore.getState().replaceDocument({
      ...createDocument('R'), boards: [createBoard({ id: 'b', length: 30, width: 11.25, thickness: 1.5 })],
      dimensions: [{ id: 'y', axis: 'y', a: { at: [0, 0, 0] }, b: { at: [0, 1.5, 0] } }],
    }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    const svg = pieceFigure(container).querySelector('svg')!;
    const [y] = labelExtents(svg);
    expect(y!.text.textContent).toBe('1-1/2"');
    expect(y!.text.getAttribute('text-anchor')).toBe('start');
    inside(svg);
  });

  it('the sweep: every placed label lies inside its figure, any board, axis, face and short span', () => {
    const boards = [
      createBoard({ id: 'flat', length: 30, width: 11.25, thickness: 1.5 }),
      createBoard({ id: 'tall', length: 84, width: 18, thickness: 12, posture: 'upright' }),
      createBoard({ id: 'small', length: 3, width: 3, thickness: 0.75 }),
      // A tall side panel seen edge-on in Side: too little room either side of a Z label, so the layout must reserve it.
      createBoard({ id: 'thin', length: 84, width: 18, thickness: 0.75, posture: 'upright' }),
    ];
    let cases = 0;
    for (const board of boards) {
      const bb = boardsBounds([board])!;
      for (const i of [0, 1, 2] as const) {
        for (const at of ['min', 'mid', 'max', 'ends at max'] as const) {
          for (const span of [0.25, 0.75, 1.5]) {
            const from = at === 'min' ? bb.min[i] : at === 'mid' ? (bb.min[i] + bb.max[i]) / 2 : at === 'max' ? bb.max[i] : bb.max[i] - span;
            const p = (v: number) => { const q: [number, number, number] = [bb.min[0], bb.min[1], bb.min[2]]; q[i] = v; return q; };
            const axis = (['x', 'y', 'z'] as const)[i];
            act(() => useStore.getState().replaceDocument({
              ...createDocument('S'), boards: [board], dimensions: [{ id: 'd', axis, a: { at: p(from) }, b: { at: p(from + span) } }],
            }));
            const { container, unmount } = render(<PlansSheet onClose={() => {}} />);
            const svg = pieceFigure(container).querySelector('svg')!;
            // Drawn whether or not its ends lie on the piece's drawing (fu 624): the paper takes them in.
            expect(svg.querySelectorAll('.plan-dim-placed text')).toHaveLength(1);
            expect(pieceFigure(container).textContent).not.toContain('not drawn');
            inside(svg, `${board.id} ${axis} from ${from} span ${span}`);
            lines(svg, `${board.id} ${axis} from ${from} span ${span}`);
            unmount();
            cases++;
          }
        }
      }
    }
    expect(cases).toBe(144);
  });

  it('every placed label of a crowded figure lies inside the viewBox', () => {
    const doc = cabinetsDoc();
    const b = boardsBounds(worldParts(doc))!;
    const dims: PlacedDimension[] = [];
    for (const [axis, i] of [['x', 0], ['y', 1], ['z', 2]] as const) {
      for (const [lo, hi] of [[b.min[i], b.min[i] + 0.25], [b.max[i] - 0.25, b.max[i]], [b.min[i], b.max[i]], [b.max[i] - 1.25, b.max[i]]]) {
        const p = (v: number) => { const q: [number, number, number] = [b.min[0], b.min[1], b.min[2]]; q[i] = v; return q; };
        dims.push({ id: `${axis}${dims.length}`, axis, a: { at: p(lo!) }, b: { at: p(hi!) } });
      }
    }
    const { container } = render(<PlanTrio parts={worldParts(doc)} units={IMPERIAL} label="c" placed={dims} />);
    const svg = container.querySelector('svg')!;
    expect(svg.querySelectorAll('.plan-dim-placed')).toHaveLength(dims.length);
    inside(svg);
    lines(svg);
  });

  it('a dimension too far from the piece is not drawn, and the note says so (Amended ruling 4, fu 624)', () => {
    // Twice the piece's largest size (30") is the reach: 60" is drawn (below), a hair past it is not.
    act(() => useStore.getState().replaceDocument({
      ...createDocument('P'), boards: [createBoard({ id: 'b', length: 30, width: 11.25, thickness: 1.5 })],
      dimensions: [{ id: 'z', axis: 'z', a: { at: [0, 0, -60.25] }, b: { at: [0, 0, -60] } }],
    }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(container.querySelector('.plan-dim-placed')).toBeNull();
    expect(screen.getByText('Side: 1 placed dimension not drawn — it reaches too far from the piece (Z 1/4")')).toBeInTheDocument();
    // Left out, it asks for no paper either.
    expect(trioScale(worldParts(useStore.getState().doc), [], useStore.getState().doc.dimensions, IMPERIAL)).toBe(trioScale(worldParts(useStore.getState().doc)));
  });

  // fu 624: paper for an anchor off the piece.
  const farSheet = (dimensions: PlacedDimension[]) => {
    // A wall cabinet's stand-in: 30 wide, 11-1/4 deep, its underside 54" above the floor.
    const board = createBoard({ id: 'b', length: 30, width: 11.25, thickness: 1.5, position: [0, 54, 0] });
    const { container, unmount } = render(<PlanTrio parts={[board]} units={IMPERIAL} label="far" placed={dimensions} />);
    const svg = container.querySelector('svg')!;
    const [top, front, side] = views(container);
    const box = (g: Element) => {
      const n = [...g.querySelectorAll('path')].flatMap((p) => [...p.getAttribute('d')!.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]));
      const k = (i: number) => n.map((q) => q[i]!);
      return { x0: Math.min(...k(0)), x1: Math.max(...k(0)), y0: Math.min(...k(1)), y1: Math.max(...k(1)) };
    };
    return { svg, top: box(top!), front: box(front!), side: box(side!), scale: trioScale([board], [], dimensions, IMPERIAL), text: container.textContent!, html: container.innerHTML, unmount };
  };
  const seg = (svg: Element, n = 0) => {
    const l = svg.querySelectorAll('.plan-dim-placed')[n]!.querySelector('.plan-dim line')!;
    return (['x1', 'y1', 'x2', 'y2'] as const).map((k) => Number(l.getAttribute(k)));
  };

  it('a height above the floor is drawn at its true length, and the three views stay in line (fu 624)', () => {
    const { svg, top, front, side, scale, text } = farSheet([{ id: 'y', axis: 'y', a: { at: [0, 0, 11.25] }, b: { at: [0, 54, 11.25] } }]);
    expect(text).not.toContain('not drawn');
    const [x1, y1, , y2] = seg(svg);
    expect(Math.abs(y2! - y1!)).toBeCloseTo(54 * scale, 6);
    // The upper end is at the cabinet's underside, the lower end 54" of paper below it.
    expect(Math.min(y1!, y2!)).toBeCloseTo(front.y1, 1);
    expect(x1!).toBeGreaterThan(front.x1);
    expect([top.x0, top.x1]).toEqual([front.x0, front.x1]);
    expect([side.y0, side.y1]).toEqual([front.y0, front.y1]);
    expect(top.y1).toBeLessThan(front.y0);
    inside(svg);
    lines(svg);
  });

  it('left, right, above and behind: each drawn at its true length, the views in line, clear of the next view (fu 624)', () => {
    const cases: [string, DimAxis, [number, number, number], [number, number, number]][] = [
      ['left', 'x', [-20, 54, 11.25], [0, 54, 11.25]],
      ['right', 'x', [30, 54, 11.25], [50, 54, 11.25]],
      ['above', 'y', [0, 55.5, 11.25], [0, 80, 11.25]],
      ['behind', 'z', [30, 54, -20], [30, 54, 0]],
      ['in front', 'z', [30, 54, 11.25], [30, 54, 30]],
      ['across', 'x', [0, 40, 11.25], [30, 40, 11.25]],
    ];
    for (const [name, axis, a, b] of cases) {
      const { svg, top, front, side, scale, text, unmount } = farSheet([{ id: 'd', axis, a: { at: a }, b: { at: b } }]);
      expect(text, name).not.toContain('not drawn');
      const [x1, y1, x2, y2] = seg(svg);
      const k = ({ x: 0, y: 1, z: 2, aligned: 0 } as const)[axis];
      expect(Math.abs(axis === 'y' ? y2! - y1! : x2! - x1!), name).toBeCloseTo(Math.abs(b[k] - a[k]) * scale, 6);
      expect([top.x0, top.x1], name).toEqual([front.x0, front.x1]);
      expect([side.y0, side.y1], name).toEqual([front.y0, front.y1]);
      // A Front dimension stays left of the side view, a Side one right of the front view, and all below the plan.
      if (axis === 'z') expect(Math.min(x1!, x2!), name).toBeGreaterThan(front.x1); else expect(Math.max(x1!, x2!), name).toBeLessThan(side.x0);
      expect(Math.min(y1!, y2!), name).toBeGreaterThan(top.y1);
      if (axis !== 'y') expect(y1!, name).toBeGreaterThan(front.y1); // its row is below the view and any paper it needed
      if (name === 'across') expect(y1!, name).toBeGreaterThan(front.y1 + 14 * scale);
      inside(svg, name);
      lines(svg, name);
      unmount();
    }
  });

  const floor: PlacedDimension = { id: 'y', axis: 'y', a: { at: [0, 0, 11.25] }, b: { at: [0, 54, 11.25] } };
  it('a width on the piece stays by the piece beside a height that runs to the floor (fu 624)', () => {
    const { svg, front } = farSheet([floor, { id: 'x', axis: 'x', a: { at: [0, 54, 11.25] }, b: { at: [12, 54, 11.25] } }, { id: 'z', axis: 'z', a: { at: [30, 54, 0] }, b: { at: [30, 54, 11.25] } }]);
    for (const l of [...svg.querySelectorAll('.plan-dim-placed .plan-dim > line:first-child')]) {
      const [y1, y2] = [Number(l.getAttribute('y1')), Number(l.getAttribute('y2'))];
      if (y1 === y2) expect(y1 - front.y1).toBeCloseTo(DIM_BAND + DIM_ROW - 8, 1); // its first row, as if the height were not there
    }
    expect(svg.querySelectorAll('.plan-dim-placed')).toHaveLength(3);
    inside(svg);
  });

  it('where the two bands would meet, the widths go below the height (fu 624)', () => {
    // A height's end a little below the view would run its extension line through the first row of widths.
    const x: PlacedDimension = { id: 'x', axis: 'x', a: { at: [0, 54, 11.25] }, b: { at: [12, 54, 11.25] } };
    const low = farSheet([{ ...floor, id: 'low', a: { at: [0, 49, 11.25] } }, x]);
    const rowOf = (svg: Element) => [...svg.querySelectorAll('.plan-dim-placed .plan-dim > line:first-child')].map((l) => [Number(l.getAttribute('y1')), Number(l.getAttribute('y2'))]).find(([a, b]) => a === b)![0]!;
    const drop = 5 * low.scale;
    expect(drop).toBeGreaterThan(DIM_BAND);
    expect(drop).toBeLessThan(DIM_BAND + DIM_ROW);
    expect(rowOf(low.svg) - low.front.y1).toBeCloseTo(drop + DIM_BAND + DIM_ROW - 8, 1);
    inside(low.svg);
    low.unmount();
    // A short width at the right edge: its label runs past the edge, into the height's column.
    const edge: PlacedDimension = { id: 'e', axis: 'x', a: { at: [29.75, 54, 11.25] }, b: { at: [30, 54, 11.25] } };
    const past = farSheet([floor, edge]);
    expect(rowOf(past.svg) - past.front.y1).toBeCloseTo(54 * past.scale + DIM_BAND + DIM_ROW - 8, 1);
    inside(past.svg);
    past.unmount();
    // The same width with no height beside it keeps its place.
    const alone = farSheet([edge]);
    expect(rowOf(alone.svg) - alone.front.y1).toBeCloseTo(DIM_BAND + DIM_ROW - 8, 1);
  });

  it('the reach is twice the largest size, and a depth at the floor grows all three views\' paper (fu 624)', () => {
    const at60 = farSheet([{ id: 'x', axis: 'x', a: { at: [-60, 54, 11.25] }, b: { at: [0, 54, 11.25] } }]);
    expect(at60.text).not.toContain('not drawn');
    at60.unmount();
    const { svg, front, side, scale, text } = farSheet([{ id: 'z', axis: 'z', a: { at: [30, 0, 0] }, b: { at: [30, 0, 11.25] } }]);
    expect(text).not.toContain('not drawn');
    expect([side.y0, side.y1]).toEqual([front.y0, front.y1]);
    // Its row clears its own ends, at the floor.
    expect(seg(svg)[1]! - side.y1).toBeCloseTo(54 * scale + DIM_BAND + DIM_ROW - 8, 1);
    inside(svg);
    lines(svg);
  });

  it('the height column clears every end off the right, a width\'s or its own (fu 624)', () => {
    const onIt: PlacedDimension = { id: 'y', axis: 'y', a: { at: [30, 54, 11.25] }, b: { at: [30, 55.5, 11.25] } };
    const column = (svg: Element) => [...svg.querySelectorAll('.plan-dim-placed .plan-dim > line:first-child')].map((l) => [Number(l.getAttribute('x1')), Number(l.getAttribute('x2'))]).find(([a, b]) => a === b)![0]!;
    const width = farSheet([onIt, { id: 'x', axis: 'x', a: { at: [30, 54, 11.25] }, b: { at: [50, 54, 11.25] } }]);
    expect(column(width.svg) - width.front.x1).toBeCloseTo(20 * width.scale + DIM_BAND + DIM_ROW - 8, 1);
    inside(width.svg);
    width.unmount();
    const own = farSheet([{ ...onIt, a: { at: [50, 54, 11.25] }, b: { at: [50, 55.5, 11.25] } }]);
    expect(column(own.svg) - own.front.x1).toBeCloseTo(20 * own.scale + DIM_BAND + DIM_ROW - 8, 1);
    inside(own.svg);
  });

  it('a short one off the piece has its value on the paper past it, as one on the piece does (fu 624)', () => {
    for (const d of [
      { id: 'x', axis: 'x', a: { at: [40, 54, 11.25] }, b: { at: [40.25, 54, 11.25] } },
      { id: 'z', axis: 'z', a: { at: [30, 54, -10.25] }, b: { at: [30, 54, -10] } },
    ] as PlacedDimension[]) {
      const { svg, unmount } = farSheet([d]);
      const label = svg.querySelector('.plan-dim-placed text')!;
      expect(label.getAttribute('text-anchor'), d.id).toBe('start');
      inside(svg);
      unmount();
    }
  });

  it('the paper to the left is room for a value with none on its right (fu 624)', () => {
    const post = createBoard({ id: 'p', length: 84, width: 3, thickness: 3, posture: 'upright' });
    const b = boardsBounds([post])!;
    const wide: PlacedDimension = { id: 'w', axis: 'x', a: { at: [b.min[0], b.min[1], b.max[2]] }, b: { at: [b.max[0] - 1 / 16, b.min[1], b.max[2]] } };
    const left: PlacedDimension = { id: 'l', axis: 'x', a: { at: [b.min[0] - 20, b.min[1], b.max[2]] }, b: { at: [b.min[0], b.min[1], b.max[2]] } };
    const anchorOf = (placed: PlacedDimension[]) => {
      const { container, unmount } = render(<PlanTrio parts={[post]} units={IMPERIAL} label="post" placed={placed} />);
      const svg = container.querySelector('svg')!;
      inside(svg);
      const a = labelExtents(svg).find((e) => e.text.textContent === '2-15/16"')!.text.getAttribute('text-anchor');
      unmount();
      return a;
    };
    expect(anchorOf([wide])).toBe('start');
    expect(anchorOf([wide, left])).toBe('end');
  });

  it('tags and the cutting line stay with their own views, and the section keeps the scale (fu 624)', () => {
    const hole: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 1, depth: 0.5, along: 'length', alongFrom: 'min', station: 6, count: 1, pitch: 1, acrossFrom: 'min', inset: 4 };
    const board = createBoard({ id: 'b', length: 30, width: 11.25, thickness: 1.5, position: [0, 54, 0], holes: [hole] });
    const section = { axis: 'front' as const, at: 5, flip: false };
    const look = (placed: PlacedDimension[]) => {
      const { container, unmount } = render(<PlanTrio parts={[board]} units={IMPERIAL} label="k" keyed={new Set(['b'])} section={section} placed={placed} />);
      const svg = container.querySelector('svg')!;
      const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number);
      const plan = [...views(container)[0]!.querySelectorAll('.plan-visible')].flatMap((p) => [...p.getAttribute('d')!.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const));
      const [x0, x1, y0, y1] = [Math.min(...plan.map((p) => p[0])), Math.max(...plan.map((p) => p[0])), Math.min(...plan.map((p) => p[1])), Math.max(...plan.map((p) => p[1]))];
      const scale = trioScale([board], [], placed, IMPERIAL);
      const tags = [...svg.querySelectorAll('.plans-key-mark')].map((g) => {
        const c = g.querySelector('.plans-key-tag')!;
        const d = g.querySelector('.plans-leader-dot')!;
        const n = (e: Element, k: string) => Number(e.getAttribute(k));
        expect(n(c, 'cx') >= 0 && n(c, 'cx') <= w! && n(c, 'cy') >= 0 && n(c, 'cy') <= h!).toBe(true);
        // On the plan, in the drawing's own inches; and how far the tag stands from what it names.
        return { x: (n(d, 'cx') - x0) / scale, y: (n(d, 'cy') - y0) / scale, off: Math.hypot(n(c, 'cx') - n(d, 'cx'), n(c, 'cy') - n(d, 'cy')) };
      });
      const cut = svg.querySelector('.plans-cut-line')!.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number);
      const out = { tags, cut: [cut[0]! - x0, cut[2]! - x1, (cut[1]! - y0) / (y1 - y0)] };
      unmount();
      return out;
    };
    const near = look([]);
    expect(near.tags.length).toBeGreaterThan(0);
    for (const placed of [[floor], [floor, { id: 'x', axis: 'x', a: { at: [-20, 54, 11.25] }, b: { at: [0, 54, 11.25] } } as PlacedDimension]]) {
      const far = look(placed);
      expect(far.tags).toHaveLength(near.tags.length);
      far.tags.forEach((t, i) => {
        expect(t.x).toBeCloseTo(near.tags[i]!.x, 1);
        expect(t.y).toBeCloseTo(near.tags[i]!.y, 1);
        expect(t.off).toBeLessThan(near.tags[i]!.off + DIM_BAND);
      });
      far.cut.forEach((c, i) => expect(c).toBeCloseTo(near.cut[i]!, 1));
    }
  });

  it('what hugs the piece stays by it when the paper grows, and a dimension on the piece grows none (fu 624)', () => {
    const on: PlacedDimension = { id: 'on', axis: 'x', a: { at: [0, 54, 11.25] }, b: { at: [12, 54, 11.25] } };
    const near = farSheet([on]);
    expect(near.scale).toBe(trioScale([createBoard({ id: 'b', length: 30, width: 11.25, thickness: 1.5, position: [0, 54, 0] })], [], [{ ...on, b: { at: [30, 54, 11.25] } }], IMPERIAL));
    near.unmount();
    const far = farSheet([{ id: 'y', axis: 'y', a: { at: [0, 0, 11.25] }, b: { at: [0, 54, 11.25] } }]);
    const overall = [...views(far.svg.parentElement!)[1]!.querySelectorAll('.plan-dim')].find((g) => !g.closest('.plan-dim-placed'))!.querySelector('line')!;
    expect(Number(overall.getAttribute('y1')) - far.front.y1).toBeCloseTo(DIM_BAND / 2, 1);
  });

  it('two too far off read plural; one across the drawing (perpendicular) counts too', () => {
    act(() => useStore.getState().replaceDocument({
      ...createDocument('P'), boards: [createBoard({ id: 'b', length: 30, width: 11.25, thickness: 1.5 })],
      dimensions: [
        { id: 'x', axis: 'x', a: { at: [-65, 0, 0] }, b: { at: [3, 0, 0] } },
        // Along X within the board, but 70" above it: its anchors are off the Front drawing across the span.
        { id: 'x2', axis: 'x', a: { at: [0, 71.5, 0] }, b: { at: [2, 71.5, 0] } },
      ],
    }));
    render(<PlansSheet onClose={() => {}} />);
    expect(screen.getByText('Front: 2 placed dimensions not drawn — they reach too far from the piece (X 68", X 2")')).toBeInTheDocument();
  });

  it('far off the piece, along or across the span, nothing placed leaves the paper (Amended ruling 4)', () => {
    const board = createBoard({ id: 'b', length: 30, width: 11.25, thickness: 1.5 });
    const bb = boardsBounds([board])!;
    for (const i of [0, 1, 2] as const) {
      const axis = (['x', 'y', 'z'] as const)[i];
      for (const shift of [-60, 60]) {
        for (const across of [false, true]) {
          // Along: the span itself sits 60" off. Across: the span is on the piece, the anchors 60" off another axis.
          const j = (i + 1) % 3;
          const p = (v: number) => {
            const q: [number, number, number] = [bb.min[0], bb.min[1], bb.min[2]];
            q[i] = across ? v : v + shift;
            if (across) q[j] = q[j]! + shift;
            return q;
          };
          act(() => useStore.getState().replaceDocument({
            ...createDocument('F'), boards: [board], dimensions: [{ id: 'd', axis, a: { at: p(bb.min[i]) }, b: { at: p(bb.min[i] + 0.25) } }],
          }));
          const { container, unmount } = render(<PlansSheet onClose={() => {}} />);
          const svg = pieceFigure(container).querySelector('svg')!;
          inside(svg, `${axis} ${shift} ${across ? 'across' : 'along'}`);
          lines(svg, `${axis} ${shift} ${across ? 'across' : 'along'}`);
          unmount();
        }
      }
    }
  });

  it('a guide point exactly on the piece\'s face is drawn', () => {
    act(() => useStore.getState().replaceDocument({
      ...createDocument('P'), boards: [createBoard({ id: 'b', length: 30, width: 11.25, thickness: 1.5 })],
      dimensions: [{ id: 'x', axis: 'x', a: { at: [0, 1.5, 11.25] }, b: { at: [30, 1.5, 11.25] } }],
    }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(container.querySelectorAll('.plan-dim-placed')).toHaveLength(1);
    expect(screen.queryByText(/not drawn/)).toBeNull();
  });

  it('rows are capped at PLACED_ROWS_MAX per band: the scale stays positive and the note names the rest (Amended ruling 2)', () => {
    const parts = [createBoard({ id: 'b', length: 20, width: 10, thickness: 1, posture: 'upright' })];
    // 19 spans about the middle, no two sharing an end (fu 623 has nothing to put on one line): each would open a row.
    const ys: PlacedDimension[] = Array.from({ length: 19 }, (_, k) => ({ id: `y${k + 1}`, axis: 'y', a: { at: [0, (18 - k) / 2, 0] }, b: { at: [0, 10 + (k + 1) / 2, 0] } }));
    const bb = boardsBounds(parts)!;
    const across = (bb.max[0] - bb.min[0]) + (bb.max[2] - bb.min[2]);
    const down = (bb.max[2] - bb.min[2]) + (bb.max[1] - bb.min[1]);
    // Every band full, from the constants alone: still room both ways.
    const bound = Math.min((PLAN_WIDTH - 4 * DIM_BAND - VIEW_GAP - PLACED_ROWS_MAX * DIM_ROW) / across,
      (TRIO_MAX_HEIGHT - 4 * DIM_BAND - VIEW_GAP - PLACED_ROWS_MAX * DIM_ROW) / down, MAX_PLAN_SCALE);
    expect(PLACED_ROWS_MAX).toBe(6);
    expect(bound).toBeGreaterThan(0);
    const scale = trioScale(parts, [], ys, IMPERIAL);
    expect(scale).toBeGreaterThanOrEqual(bound - 1e-12);
    const { container } = render(<PlanTrio parts={parts} units={IMPERIAL} label="s" placed={ys} />);
    const drawn = [...container.querySelectorAll('.plan-dim-placed text')].map((t) => t.textContent!);
    expect(drawn).toHaveLength(6);
    const note = [...container.querySelectorAll('.plans-notes li')].map((li) => li.textContent!).find((n) => n.includes('no room'))!;
    const m = /^Front: 13 placed dimensions not drawn — no room \((.*)\)$/.exec(note)!;
    expect(m).not.toBeNull();
    const named = m[1]!.split(', ');
    expect(named.every((n) => n.startsWith('Y '))).toBe(true);
    expect(new Set([...drawn, ...named.map((n) => n.slice(2))]).size).toBe(19);
    inside(container.querySelector('svg')!);
  });

  it.each([['y', 'floor', 'Front'], ['y', 'top', 'Front'], ['x', 'left', 'Front'], ['z', 'back', 'Side']] as const)(
    'fu 623: 19 along %s from the %s are all drawn, on running lines, and %s says how to read them', (axis, from, view) => {
      const parts = [createBoard({ id: 'b', length: 20, width: 20, thickness: 20 })];
      const i = ({ x: 0, y: 1, z: 2 } as const)[axis];
      const p = (v: number) => { const q: [number, number, number] = [0, 0, 0]; q[i] = v; return { at: q }; };
      const dims: PlacedDimension[] = Array.from({ length: 19 }, (_, k) => ({ id: `d${k + 1}`, axis, a: p(from === 'top' ? 20 : 0), b: p(from === 'top' ? 19 - k : k + 1) }));
      const { container } = render(<PlanTrio parts={parts} units={IMPERIAL} label="s" placed={dims} />);
      const svg = container.querySelector('svg')!;
      expect([...svg.querySelectorAll('.plan-dim-placed text')].map((t) => t.textContent!).sort()).toEqual(Array.from({ length: 19 }, (_, k) => `${k + 1}"`).sort());
      const circles = svg.querySelectorAll('.plan-dim-datum');
      expect(circles.length).toBeGreaterThan(0);
      expect(circles.length).toBeLessThanOrEqual(PLACED_ROWS_MAX);
      // Drawn after every placed line, so the extension lines through the datum are masked.
      const last = [...svg.querySelectorAll('.plan-dim-placed')].at(-1)!;
      for (const c of circles) expect(last.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      const along = axis === 'y' ? 'cy' : 'cx';
      expect(new Set([...circles].map((c) => Number(c.getAttribute(along)).toFixed(3))).size).toBe(1);
      // On one row each draws only its own stretch: none lies over another.
      const rows = new Map<string, [number, number][]>();
      for (const l of [...svg.querySelectorAll('.plan-dim-placed .plan-dim')].map((g) => g.querySelector('line')!)) {
        const [p1, p2, across] = (axis === 'y' ? ['y1', 'y2', 'x1'] : ['x1', 'x2', 'y1']).map((n) => Number(l.getAttribute(n))) as [number, number, number];
        rows.set(across.toFixed(2), [...(rows.get(across.toFixed(2)) ?? []), [Math.min(p1, p2), Math.max(p1, p2)]]);
      }
      for (const spans of rows.values()) {
        spans.sort((p, q) => p[0] - q[0]);
        for (let j = 1; j < spans.length; j++) expect(spans[j]![0]).toBeGreaterThanOrEqual(spans[j - 1]![1] - 1e-6);
      }
      const notes = [...container.querySelectorAll('.plans-notes li')].map((li) => li.textContent!);
      expect(notes).toContain(`${view}: dimensions sharing one line are each measured from its circle`);
      expect(notes.some((n) => n.includes('no room'))).toBe(false);
      inside(svg);
      lines(svg);
    });

  it('fu 623: six from the floor keep a row each, as before', () => {
    const parts = [createBoard({ id: 'b', length: 20, width: 10, thickness: 1, posture: 'upright' })];
    const ys: PlacedDimension[] = Array.from({ length: 6 }, (_, k) => ({ id: `y${k}`, axis: 'y', a: { at: [0, 0, 0] }, b: { at: [0, 3 * (k + 1), 0] } }));
    const { container } = render(<PlanTrio parts={parts} units={IMPERIAL} label="s" placed={ys} />);
    expect(container.querySelectorAll('.plan-dim-placed')).toHaveLength(6);
    expect(container.querySelector('.plan-dim-datum')).toBeNull();
    expect(container.textContent).not.toContain('measured from its circle');
  });

  it('a detached dimension is not drawn, and the note says so', () => {
    const gone: PlacedDimension = { id: 'g', axis: 'x', a: { part: 'nope', frac: { length: 0, width: 0, thickness: 0 } }, b: { at: [3, 0, 0] } };
    act(() => useStore.getState().replaceDocument({ ...pinDoc(), dimensions: [gone] }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(container.querySelector('.plan-dim-placed')).toBeNull();
    expect(screen.getByText('1 placed dimension not drawn — its part was deleted')).toBeInTheDocument();
    act(() => useStore.getState().replaceDocument({ ...pinDoc(), dimensions: [gone, { ...gone, id: 'g2' }] }));
    expect(screen.getByText('2 placed dimensions not drawn — their parts were deleted')).toBeInTheDocument();
  });

  it('the section block keeps the piece trio\'s scale when placed rows change it', () => {
    // Width-bound (30 + 11.25 across): two overlapping Y dimensions add two rows right of the front, so the scale falls.
    const ys: PlacedDimension[] = [
      { id: 'y1', axis: 'y', a: { at: [0, 0, 0] }, b: { at: [0, 0.75, 0] } },
      { id: 'y2', axis: 'y', a: { at: [0, 0.2, 0] }, b: { at: [0, 0.6, 0] } },
    ];
    const doc = { ...createDocument('One'), boards: [createBoard({ id: 'b', length: 30, width: 11.25, thickness: 0.75 })], dimensions: ys };
    const parts = worldParts(doc);
    expect(trioScale(parts, doc.bandTypes, ys, doc.units)).toBeLessThan(trioScale(parts, doc.bandTypes));
    act(() => useStore.getState().replaceDocument(doc));
    act(() => useStore.getState().setSection({ axis: 'front', at: 5, flip: false }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    // The piece's scale, read off the paper: its front overall dimension spans the 30" length.
    // (Placed dimensions draw first since code review R9, so the overall is the first `.plan-dim` outside a placed one.)
    const overall = [...views(pieceFigure(container))[1]!.querySelectorAll('.plan-dim')].find((g) => !g.closest('.plan-dim-placed'))!.querySelector('line')!;
    const pieceScale = (Number(overall.getAttribute('x2')) - Number(overall.getAttribute('x1'))) / 30;
    const svg = container.querySelector('[aria-label^="Section A–A"]')!;
    const sectionWidth = Number(svg.getAttribute('viewBox')!.split(' ')[2]);
    // The section of a 30"-long board cut across Z shows the 30" length, plus ISO_MARGIN (16) each side.
    expect((sectionWidth - 32) / 30).toBeCloseTo(pieceScale, 9);
    expect(pieceScale).toBeCloseTo(trioScale(parts, doc.bandTypes, ys, doc.units), 9);
    act(() => useStore.getState().setSection(null));
  });
});

describe('PlansSheet Hardware table (hardware-from-holes §5, fu 406)', () => {
  const row: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 1, count: 8, pitch: 1, acrossFrom: 'min', inset: 1 };
  const types = [
    { id: 'h1', name: 'Euro hinge', packSize: 6, pricePerPack: 4.5 },
    { id: 'h3', name: 'Shelf pin', packSize: 12, pricePerPack: 2 },
  ];
  const hwDoc = () => {
    const side = createBoard({ id: 'side', name: 'Side', length: 30, width: 10, thickness: 0.75, holes: [row],
      hardware: [{ type: 'h3', count: 1, row: 'r1' }, { type: 'h3', count: 2 }] });
    const door = createBoard({ id: 'door', name: 'Door', length: 20, width: 10, thickness: 0.75, position: [20, 0, 0], hardware: [{ type: 'h1', count: 2 }] });
    return { ...createDocument('HW'), hardwareTypes: types, boards: [side, door] };
  };

  it('the Plans sheet lists hardware with counts and where-used, linked counts included', () => {
    act(() => useStore.getState().replaceDocument(hwDoc()));
    render(<PlansSheet onClose={() => {}} />);
    const section = screen.getByRole('region', { name: 'Hardware' });
    expect(section).toHaveClass('plans-section', 'plans-hardware');
    expect(within(section).getByRole('heading', { name: 'Hardware' })).toBeInTheDocument();
    expect(within(section).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Key', 'Hardware', 'Count', 'Used by']);
    const rows = within(section).getAllByRole('row').slice(1).map((r) => Array.from(r.querySelectorAll('td')).map((c) => c.textContent));
    expect(rows).toEqual([
      ['H1', 'Euro hinge', '2', 'Door: 2'],
      ['H2', 'Shelf pin', '10', 'Side: 10 (8 from holes)'],
    ]);
  });

  it('fu 667: the Key column reads hardwareKeys, the exploded view\'s own; a project-only type\'s cell is empty', () => {
    const doc = { ...hwDoc(), hardwareTypes: [...types, { id: 'h9', name: 'Glue', packSize: 1, pricePerPack: null }], hardware: [{ type: 'h9', count: 1 }] };
    doc.boards = [doc.boards[0]!]; // the Door goes: Euro hinge is used by nothing, so it is not listed
    act(() => useStore.getState().replaceDocument(doc));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    const section = screen.getByRole('region', { name: 'Hardware' });
    const rows = within(section).getAllByRole('row').slice(1).map((r) => Array.from(r.querySelectorAll('td')).map((c) => c.textContent));
    expect(rows).toEqual([['H1', 'Shelf pin', '10', 'Side: 10 (8 from holes)'], ['', 'Glue', '1', 'Project: 1']]);
    expect(container.querySelector('g.plans-key-balloon[data-key="H1"]')).not.toBeNull();
    expect(container.querySelectorAll('g.plans-key-balloon')).toHaveLength(1);
  });

  it('fu 667: with no keyed type (project hardware only) the table has no Key column', () => {
    act(() => useStore.getState().replaceDocument({ ...hwDoc(), boards: [createBoard({ id: 'x', name: 'X', length: 5, width: 5, thickness: 1 })], hardware: [{ type: 'h1', count: 3 }] }));
    render(<PlansSheet onClose={() => {}} />);
    const section = screen.getByRole('region', { name: 'Hardware' });
    expect(within(section).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Hardware', 'Count', 'Used by']);
    expect(section.querySelector('.plans-hardware-key')).toBeNull();
  });

  it('no packs or prices appear', () => {
    act(() => useStore.getState().replaceDocument(hwDoc()));
    render(<PlansSheet onClose={() => {}} />);
    const text = screen.getByRole('region', { name: 'Hardware' }).textContent!;
    expect(text).not.toContain('$');
    expect(text.toLowerCase()).not.toContain('pack');
    expect(text).not.toContain('4.5');
  });

  it('hidden parts\' hardware is in the table', () => {
    const doc = hwDoc();
    act(() => { useStore.getState().replaceDocument(doc); useStore.getState().selectBoard('door'); useStore.getState().hideSelected(); });
    expect(useStore.getState().hiddenIds).toEqual(['door']); // the precondition: the Door really is hidden
    render(<PlansSheet onClose={() => {}} />);
    expect(within(screen.getByRole('region', { name: 'Hardware' })).getByText('Euro hinge')).toBeInTheDocument();
  });

  it('a hardware-free project\'s sheet is byte for byte as before (sha256 of the sheet\'s innerHTML, taken before the change)', () => {
    act(() => useStore.getState().replaceDocument(cabinetsDoc()));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(container.querySelector('.plans-hardware')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Hardware' })).toBeNull();
    // fu 524's weight line: asserted, then removed, so the rest is the same bytes as before.
    const weight = container.querySelector('.plans-weight')!;
    expect(weight.textContent).toBe('Weight: about 14 lb');
    weight.remove();
    // fu 541's Saved views box (no saved views here, so disabled): asserted, then removed, the same way.
    const views = container.querySelector('.plans-views')!;
    expect(views.textContent).toBe('Saved views');
    expect(views.querySelector('input')).toBeDisabled();
    views.remove();
    // fu 257's Along joints box (unchecked: the viewport's mode starts centre): asserted, then removed, the same way.
    const along = container.querySelector('.plans-along')!;
    expect(along.textContent).toBe('Along joints');
    expect(along.querySelector('input')).not.toBeChecked();
    along.remove();
    expect(createHash('sha256').update(container.innerHTML).digest('hex')).toBe('ed7e03c1d56070da8c5a1fb5b1d5bb53ac0c44d6f0d8379b1c58fdb1bd55f528');
  });
});

describe('the Plans key: a through tenon\'s relation words (through-tenons spec §7.3)', () => {
  const thr: Mortise = { id: 'm', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 11.5, acrossFrom: 'min', inset: 0.75, long: 0.5, short: 0.5, through: true };
  const tenon = (len: number): RectTenon => ({ id: 't0', end: 'min', length: len, width: 0.5, widthFrom: 'min', widthInset: 1.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.125 });
  const postA = (width = 1.5, z = 0): Board => mkBoard({ id: z ? 'pz' : 'pa', name: 'Post A', posture: 'upright', length: 30, width, thickness: 1.5, position: [-5.25 - width, 0, z - 0.75], mortises: [thr] });
  const rail = (len: number, id = 'r'): Board => mkBoard({ id, name: 'Rail', posture: 'on-edge', rotation: 0, length: 10.5 + len, width: 3, thickness: 0.75, position: [-5.25 - len, 10, -0.375], rectTenons: [tenon(len)] });
  const keyText = () => screen.queryAllByRole('listitem').map((l) => l.textContent ?? '').filter((t) => t.includes('Tenon '));

  it('a root-level stretcher: its seated pair keys as one joint line carrying the relation (fu 714)', () => {
    act(() => useStore.getState().replaceDocument({ ...createDocument('T'), boards: [postA(), rail(1.75)] }));
    render(<PlansSheet onClose={() => {}} />);
    const lines = screen.queryAllByRole('listitem').map((l) => l.textContent ?? '');
    expect(lines.filter((t) => t.includes('Mortise and tenon'))).toEqual(['A Mortise and tenon 1/2" × 1/2": tenon 1-3/4" long — length includes it; mortise through; tenon 1/4" proud of the far face']);
  });

  it('a stretcher stored in an assembly whose post is OUTSIDE it: the assembly\'s key still carries the relation', () => {
    const def: Definition = { id: 'dr', boards: [rail(1.75)], instances: [], hardware: [] };
    act(() => useStore.getState().replaceDocument({ ...createDocument('T'), boards: [postA()],
      instances: [{ id: 'i1', name: 'Rail unit', definition: 'dr', position: [0, 0, 0], rotation: 0 }], definitions: [def] }));
    render(<PlansSheet onClose={() => {}} />);
    expect(keyText().some((t) => t.includes(', proud 1/4"'))).toBe(true);
  });

  it('two copies of an assembly, one unseated: no relation words', () => {
    const def: Definition = { id: 'dr', boards: [rail(1.75)], instances: [], hardware: [] };
    act(() => useStore.getState().replaceDocument({ ...createDocument('T'), boards: [postA()],
      instances: [{ id: 'i1', name: 'Rail unit', definition: 'dr', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'Rail unit (1)', definition: 'dr', position: [0, 0, 40], rotation: 0 }], definitions: [def] }));
    render(<PlansSheet onClose={() => {}} />);
    expect(keyText().length).toBeGreaterThan(0);
    expect(keyText().join('\n')).not.toMatch(/proud|flush|short of/);
  });

  it('two copies seated in different relations (a thicker second post): planRelations says nothing; one relation for equal copies', () => {
    const def: Definition = { id: 'dr', boards: [rail(1.5)], instances: [], hardware: [] };
    const base = { ...createDocument('T'), definitions: [def] };
    const inst = (id: string, z: number) => ({ id, name: id, definition: 'dr', position: [0, 0, z] as [number, number, number], rotation: 0 as const });
    const dr = (d: typeof base) => planRelations(d, def)('r', 't0');
    const posts = (w2: number) => [postA(), { ...postA(w2, 40), id: 'pz' }];
    expect(dr({ ...base, boards: posts(1.75), instances: [inst('i1', 0), inst('i2', 40)] })).toBeUndefined();
    expect(dr({ ...base, boards: posts(1.5), instances: [inst('i1', 0), inst('i2', 40)] })).toEqual({ kind: 'flush' });
  });

  it('a feature the key has no letter room for is noted `Not lettered (no room)` (copy review fu 801 D; never `Not keyed`)', () => {
    const doc = { ...createDocument('Keyed frame'), boards: frameParts() };
    const plan = keyPlan(doc, FRAME, { count: null, kerf: null, depth: null, material: null });
    if (typeof plan === 'string') throw new Error(plan);
    act(() => useStore.getState().replaceDocument(applyKeys(doc, plan)));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    const notes = [...container.querySelectorAll('.plans-notes li')].map((li) => li.textContent!);
    expect(notes.some((n) => /^Not lettered \(no room\): /.test(n))).toBe(true);
    expect(notes.some((n) => n.startsWith('Not keyed'))).toBe(false);
  });
});

describe('PlansSheet Hardware table: derived biscuits (biscuits spec §7, §9)', () => {
  it('a biscuited frame with a #10 type lists `#10 biscuits`, 4, used by `Biscuit joints: 4`', () => {
    const doc = { ...createDocument('Frame'), boards: biscuitFrame('10'), hardwareTypes: [{ id: 'b10', name: '#10 biscuits', packSize: 100, pricePerPack: 12, biscuit: '10' as const }] };
    act(() => useStore.getState().replaceDocument(doc));
    render(<PlansSheet onClose={() => {}} />);
    const section = screen.getByRole('region', { name: 'Hardware' });
    const rows = within(section).getAllByRole('row').slice(1).map((r) => Array.from(r.querySelectorAll('td')).map((c) => c.textContent));
    expect(rows).toEqual([['#10 biscuits', '4', 'Biscuit joints: 4']]);
  });
});


describe('the Plans key: a mortise and tenon keys as one joint only when its trio keys BOTH halves (fu 714; spec §3.1, builder check 3)', () => {
  // A blind mortise in Post A and a rail tenoned at its min end, seated (the through-tenon fixture above, made blind).
  const blind: Mortise = { id: 'm', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 11.5, acrossFrom: 'min', inset: 0.75, long: 0.5, short: 0.5, depth: 1 + 1 / 16 };
  const tenon: RectTenon = { id: 't0', end: 'min', length: 1, width: 0.5, widthFrom: 'min', widthInset: 1.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.125 };
  const postA = (): Board => mkBoard({ id: 'pa', name: 'Post A', posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [-6.75, 0, -0.75], mortises: [blind] });
  const rail = (): Board => mkBoard({ id: 'r', name: 'Rail', posture: 'on-edge', rotation: 0, length: 11.5, width: 3, thickness: 0.75, position: [-6.25, 10, -0.375], rectTenons: [tenon] });
  const JOINT = 'Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it; mortise 1-1/16" deep';
  const keyLines = (root: ParentNode = document) => [...root.querySelectorAll('.plans-key li')].map((li) => li.textContent ?? '');

  it('PlanTrio keying both parts prints the joint line once; keying only one part prints that part\'s plain line', () => {
    const parts = [postA(), rail()];
    const both = render(<PlanTrio parts={parts} units={IMPERIAL} label="Both" keyed={new Set(['pa', 'r'])} />);
    expect(keyLines(both.container)).toEqual([`A ${JOINT}`]);
    both.unmount();
    const one = render(<PlanTrio parts={parts} units={IMPERIAL} label="Rail" keyed={new Set(['r'])} />);
    expect(keyLines(one.container)).toEqual(['A Tenon 1/2" × 1/2", 1" long — length includes it']);
    one.unmount();
    const other = render(<PlanTrio parts={parts} units={IMPERIAL} label="Post" keyed={new Set(['pa'])} />);
    expect(keyLines(other.container)).toEqual(['A Mortise 1/2" × 1/2" × 1-1/16" deep in the width face (max side), centred 11-1/2" from the length min end and 3/4" in from the thickness min side']);
  });

  it('a tongue held by a groove alone says so, when the grooved part is keyed too (fu 1226 (b))', () => {
    const post = mkBoard({ id: 'pa', name: 'Post', posture: 'upright', length: 24, width: 2.5, thickness: 0.75, cuts: [{ id: 'g', face: 'width', from: 'max', across: 'length', offset: 0.25, width: 0.25, depth: 0.375, stopMin: 0, stopMax: 0 }] });
    const tongue: RectTenon = { id: 't0', end: 'min', length: 0.375, width: 2.125, widthFrom: 'min', widthInset: 0, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
    const parts = [post, mkBoard({ id: 'r', name: 'Rail', posture: 'on-edge', length: 12, width: 2.5, thickness: 0.75, position: [2.125, 5, 0], rectTenons: [tongue] })];
    const both = render(<PlanTrio parts={parts} units={IMPERIAL} label="Both" keyed={new Set(['pa', 'r'])} />);
    expect(keyLines(both.container)).toEqual(['A Stub tenon 1/4" × 2-1/8", 3/8" long — length includes it, in a groove']);
    both.unmount();
    const one = render(<PlanTrio parts={parts} units={IMPERIAL} label="Rail" keyed={new Set(['r'])} />);
    expect(keyLines(one.container)).toEqual(['A Tenon 1/4" × 2-1/8", 3/8" long — length includes it']);
  });

  it('the sheet: post in a definition, rail in the piece: neither trio prints `Mortise and tenon`; both at the root: one line', () => {
    const def: Definition = { id: 'dp', boards: [postA()], instances: [], hardware: [] };
    act(() => useStore.getState().replaceDocument({ ...createDocument('T'), boards: [rail()],
      instances: [{ id: 'i1', name: 'Post unit', definition: 'dp', position: [0, 0, 0], rotation: 0 }], definitions: [def] }));
    const split = render(<PlansSheet onClose={() => {}} />);
    const lines = keyLines(split.container);
    expect(lines.some((t) => t.includes('Tenon 1/2" × 1/2", 1" long'))).toBe(true);
    expect(lines.some((t) => t.includes('Mortise 1/2" × 1/2" × 1-1/16" deep'))).toBe(true);
    expect(lines.join('\n')).not.toContain('Mortise and tenon');
    split.unmount();
    act(() => useStore.getState().replaceDocument({ ...createDocument('T'), boards: [postA(), rail()] }));
    const root = render(<PlansSheet onClose={() => {}} />);
    expect(keyLines(root.container).filter((t) => t.includes('Mortise and tenon'))).toEqual([`A ${JOINT}`]);
  });
});

describe('PlansSheet: slot joint callouts (slot joint callouts spec §3, §4, §6)', () => {
  const sections = (c: HTMLElement) => [...c.querySelectorAll('section.plans-section')]
    .map((sec) => [sec.querySelector('h3')!.textContent, [...sec.querySelectorAll('.plans-key li')].map((li) => li.textContent)] as const);
  /** A 12" x 16" mitered box, 10" tall (no 4" frame takes three #20s), 3 #20 biscuits per corner: planner output. */
  const biscuitedBox = (): SloydDocument => {
    const d: SloydDocument = { ...createDocument('Box'), boards: boxParts(0.75, 10) };
    const p = biscuitPlan(d, BOX, { size: '20', count: 3 });
    if (typeof p === 'string') throw new Error(p);
    return applyBiscuits(d, p);
  };

  it('a biscuited box lists `Biscuited miter, 3 #20 biscuits` once (all four corners), and no `Biscuit slot #20`', () => {
    act(() => useStore.getState().replaceDocument(biscuitedBox()));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(sections(container).find(([h]) => h === 'Box')![1]).toEqual(['A Miter 45.0° (8×)', 'B Biscuited miter, 3 #20 biscuits (8×)']);
  });

  it('a corner with one unjoined slot still lists `Biscuit slot #20`', () => {
    const doc = biscuitedBox();
    const boards = (doc.boards as Board[]).map((b) => (b.id === 'r' ? { ...b, miterSlots: undefined } : b));
    act(() => useStore.getState().replaceDocument({ ...doc, boards }));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(sections(container).find(([h]) => h === 'Box')![1]).toEqual(['A Miter 45.0° (8×)', 'B Biscuited miter, 3 #20 biscuits (4×)', 'C Biscuit slot #20 (6×)']);
  });

  it('an assembly trio lists the joint under its own heading', () => {
    const flat = biscuitedBox();
    const d: Definition = { id: 'd', boards: flat.boards, instances: [], hardware: [] };
    const doc: SloydDocument = { ...createDocument('Boxes'), boards: [], definitions: [d], instances: [
      { id: 'i1', name: 'Box', definition: 'd', position: [0, 0, 0], rotation: 0 },
      { id: 'i2', name: 'Box 2', definition: 'd', position: [40, 0, 0], rotation: 0 },
    ] };
    act(() => useStore.getState().replaceDocument(doc));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(sections(container).slice(1)).toEqual([
      ['Boxes', []],
      ['Box × 2', ['A Miter 45.0° (8×)', 'B Biscuited miter, 3 #20 biscuits (8×)']],
    ]);
  });

  it('stability: moving the Explode slider does not recompute the features of any trio', () => {
    act(() => useStore.getState().replaceDocument(biscuitedBox()));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    const slider = container.querySelector('.plans-explode input') as HTMLInputElement;
    const before = counted.partFeatures;
    expect(before).toBeGreaterThan(0);
    fireEvent.change(slider, { target: { value: '0.3' } });
    fireEvent.change(slider, { target: { value: '0.8' } });
    expect(counted.partFeatures).toBe(before);
  });
});
