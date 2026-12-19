import type { Board, FlatDocument, SloydDocument } from './types';
import { materialKind } from './types';
import { catalogOf } from './materials';
import type { CutList } from './cutlist';
import { cutSize } from './proud';
import { hardwareTotals, hardwareUseText } from './hardware';
import { glueStripPart, type GlueUp } from './purchase';
import { formatLength, formatSize, isMetric, type Units } from '../units/length';

/**
 * Printable part labels (part labels spec): the ONE home of label strings and sticker-sheet geometry. A label's number is
 * `CutListRow.number` — the one series the cut list and the Plans balloons share — never recounted. Every string a person
 * reads off a label is built here (inv 19); `LabelsSheet` prints them.
 */

/** One sticker sheet: exact page geometry in its own unit (spec §3). Cells run row-major from the top left. */
export interface LabelStock {
  id: string;
  name: string;
  page: 'letter' | 'a4';
  cols: number;
  rows: number;
  width: number;
  height: number;
  top: number;
  left: number;
  colPitch: number;
  rowPitch: number;
  unit: 'in' | 'mm';
}

/**
 * The presets, Letter then A4, most labels first. The four of v1 are unchanged. Fu 528's seven: the COUNT and LABEL SIZE are Avery's
 * published ones (in each name); their margins and pitches are DERIVED, no published source being reachable (fu 528's status): each
 * margin centres the grid on the page, and each pitch is the v1 stock's of the same label width, column count and paper (4" × 2 on
 * Letter: 4.1875"; 63.5 mm × 3 on A4: 66.04 mm, left 7.25 as L7160; 99.1 mm × 2: 101.6 mm, left 4.65 as L7163), rows butted (row
 * pitch = height). A real print on each is owed.
 */
export const LABEL_STOCKS: readonly LabelStock[] = [
  { id: 'avery-5160', name: 'Avery 5160 / 8160 — 30 per sheet, 2-5/8" × 1"', page: 'letter', cols: 3, rows: 10, width: 2.625, height: 1, top: 0.5, left: 0.1875, colPitch: 2.75, rowPitch: 1, unit: 'in' },
  { id: 'avery-5161', name: 'Avery 5161 / 8161 — 20 per sheet, 4" × 1"', page: 'letter', cols: 2, rows: 10, width: 4, height: 1, top: 0.5, left: 0.15625, colPitch: 4.1875, rowPitch: 1, unit: 'in' },
  { id: 'avery-5162', name: 'Avery 5162 / 8162 — 14 per sheet, 4" × 1-1/3"', page: 'letter', cols: 2, rows: 7, width: 4, height: 4 / 3, top: 5 / 6, left: 0.15625, colPitch: 4.1875, rowPitch: 4 / 3, unit: 'in' },
  { id: 'avery-5163', name: 'Avery 5163 / 8163 — 10 per sheet, 4" × 2"', page: 'letter', cols: 2, rows: 5, width: 4, height: 2, top: 0.5, left: 0.15625, colPitch: 4.1875, rowPitch: 2, unit: 'in' },
  { id: 'avery-5164', name: 'Avery 5164 / 8164 — 6 per sheet, 4" × 3-1/3"', page: 'letter', cols: 2, rows: 3, width: 4, height: 10 / 3, top: 0.5, left: 0.15625, colPitch: 4.1875, rowPitch: 10 / 3, unit: 'in' },
  { id: 'l7159', name: 'Avery L7159 — 24 per sheet, 63.5 × 33.9 mm', page: 'a4', cols: 3, rows: 8, width: 63.5, height: 33.9, top: 12.9, left: 7.25, colPitch: 66.04, rowPitch: 33.9, unit: 'mm' },
  { id: 'l7160', name: 'Avery L7160 — 21 per sheet, 63.5 × 38.1 mm', page: 'a4', cols: 3, rows: 7, width: 63.5, height: 38.1, top: 15.15, left: 7.25, colPitch: 66.04, rowPitch: 38.1, unit: 'mm' },
  { id: 'l7161', name: 'Avery L7161 — 18 per sheet, 63.5 × 46.6 mm', page: 'a4', cols: 3, rows: 6, width: 63.5, height: 46.6, top: 8.7, left: 7.25, colPitch: 66.04, rowPitch: 46.6, unit: 'mm' },
  { id: 'l7162', name: 'Avery L7162 — 16 per sheet, 99.1 × 33.9 mm', page: 'a4', cols: 2, rows: 8, width: 99.1, height: 33.9, top: 12.9, left: 4.65, colPitch: 101.6, rowPitch: 33.9, unit: 'mm' },
  { id: 'l7163', name: 'Avery L7163 — 14 per sheet, 99.1 × 38.1 mm', page: 'a4', cols: 2, rows: 7, width: 99.1, height: 38.1, top: 15.15, left: 4.65, colPitch: 101.6, rowPitch: 38.1, unit: 'mm' },
  { id: 'l7165', name: 'Avery L7165 — 8 per sheet, 99.1 × 67.7 mm', page: 'a4', cols: 2, rows: 4, width: 99.1, height: 67.7, top: 13.1, left: 4.65, colPitch: 101.6, rowPitch: 67.7, unit: 'mm' },
];

/** Letter stock for an imperial project, A4 for a metric one: the likely paper (spec §3). By id, never by position (fu 528). */
export const defaultStock = (units: Units): LabelStock => LABEL_STOCKS.find((s) => s.id === (isMetric(units) ? 'l7160' : 'avery-5160'))!;

export const stockCells = (s: LabelStock): number => s.cols * s.rows;

/**
 * A TYPED stock (fu 528): the user's own sheet, every length in INCHES (the fields read the project's units; the page is drawn in
 * inches whichever paper). Stored browser-level beside the chosen id (`StorageAdapter.getCustomLabelStock`), never in a document.
 */
export type CustomGeometry = Omit<LabelStock, 'id' | 'name' | 'unit'>;
export const CUSTOM_STOCK_ID = 'custom';
/** The smallest typed label size or pitch (1/16"): a field's floor, and the decider's. */
export const CUSTOM_MIN_SIZE = 1 / 16;
export const CUSTOM_STOCK_NAME = "Custom — your sheet's sizes";
/** The geometry alone, whatever it is read from (a `LabelStock` carries id, name and unit too): what is judged and stored. */
export const geometryOf = (g: CustomGeometry): CustomGeometry => ({ page: g.page, cols: g.cols, rows: g.rows, width: g.width, height: g.height,
  top: g.top, left: g.left, colPitch: g.colPitch, rowPitch: g.rowPitch });
export const customStock = (g: CustomGeometry): LabelStock => ({ ...geometryOf(g), id: CUSTOM_STOCK_ID, name: CUSTOM_STOCK_NAME, unit: 'in' });
const PAGE_INCHES = { letter: [8.5, 11], a4: [210 / 25.4, 297 / 25.4] } as const;

/** A stock's geometry in inches: the starting point of a custom stock (the stock showing when Custom is chosen). */
export function toCustom(s: LabelStock): CustomGeometry {
  const k = s.unit === 'mm' ? 1 / 25.4 : 1;
  return { page: s.page, cols: s.cols, rows: s.rows, width: s.width * k, height: s.height * k, top: s.top * k, left: s.left * k,
    colPitch: s.colPitch * k, rowPitch: s.rowPitch * k };
}

/**
 * The ONE custom-stock fault decider (fu 528), or null when the sheet is sound: labels overlapping (a pitch under the label's size),
 * or the grid running off the page. The fields refuse an edit that leaves a fault (inv 5); the sheet ignores a stored stock with one.
 */
export function customFault(g: CustomGeometry, units: Units): string | null {
  // The fields floor each size at CUSTOM_MIN_SIZE; this is the decider's own guard (a zero-size label is never drawn or stored).
  if (Math.min(g.width, g.height, g.colPitch, g.rowPitch) < CUSTOM_MIN_SIZE - 1e-9) return `Label sizes and pitches must be at least ${formatLength(CUSTOM_MIN_SIZE, units)}.`;
  if (g.colPitch < g.width - 1e-9) return 'Labels would overlap across: the across pitch is less than the label width.';
  if (g.rowPitch < g.height - 1e-9) return 'Labels would overlap down: the down pitch is less than the label height.';
  const [W, H] = PAGE_INCHES[g.page];
  const right = g.left + (g.cols - 1) * g.colPitch + g.width - W;
  if (right > 1e-9) return `The labels run ${formatLength(right, units)} past the right edge of the page.`;
  const bottom = g.top + (g.rows - 1) * g.rowPitch + g.height - H;
  if (bottom > 1e-9) return `The labels run ${formatLength(bottom, units)} past the bottom edge of the page.`;
  return null;
}

/** A custom label's type size from its height (Claude's call, fu 528; the presets' own sizes follow the same steps). */
export const customFontPt = (heightInches: number): number => (heightInches < 1.2 ? 7 : heightInches < 1.6 ? 8 : heightInches < 2.5 ? 10 : 12);

/** Cell `i` (row-major) of a page, in the stock's unit. */
export function cellBox(s: LabelStock, i: number): { left: number; top: number; width: number; height: number } {
  const r = Math.floor(i / s.cols), c = i % s.cols;
  return { left: s.left + c * s.colPitch, top: s.top + r * s.rowPitch, width: s.width, height: s.height };
}

/** One sticker's lines (spec §2). `grain` is null on a plain sheet (MDF has none); `copy` is null on a quantity-1 row. */
export interface PartLabel {
  key: string;
  number: number;
  name: string;
  size: string;
  material: string;
  grain: string | null;
  project: string;
  copy: string | null;
  /** A banded part's FINISHED size (fu 531): `Finished <length> × <width>`, the piece's own board (the model is the finished
   *  size, inv 54) where its core differs. ABSENT on a band-free part and a strip, so their labels are byte for byte as before. */
  finished?: string;
}

/** A hardware type's sticker (fu 531), for the bag it goes in: its name, its total (`hardwareTotals`, the ONE counter, inv 55),
 *  where it goes (the cut list's own where-used line) and the project. */
export interface HardwareLabel {
  kind: 'hardware';
  key: string;
  name: string;
  total: string;
  uses: string;
  project: string;
}

export type SheetLabel = PartLabel | HardwareLabel;
export const isHardwareLabel = (l: SheetLabel): l is HardwareLabel => 'kind' in l && l.kind === 'hardware';

/** One label per hardware type in use, in `hardwareTotals`' order (fu 531). The biscuit and Domino lines count like any other. */
export function hardwareLabelsOf(doc: SloydDocument): HardwareLabel[] {
  return hardwareTotals(doc).map((t) => ({
    kind: 'hardware', key: `hw:${t.type.id}`, name: t.type.name, total: `${t.total} in all`, uses: hardwareUseText(t), project: doc.name,
  }));
}

/** `Finished <length> × <width>` when a piece is cut at another size than it finishes (a banded piece's core, fu 531; a proud end, fu
 *  487/499: `cutSize`), else null. Thickness never changes. */
function finishedLine(board: Board | undefined, flat: FlatDocument): string | null {
  if (!board) return null;
  const core = cutSize(board, flat.bandTypes, flat.stock.proud);
  return core.length === board.length && core.width === board.width ? null : `Finished ${formatSize([board.length, board.width], flat.units)}`;
}

const GRAIN_TEXT = { length: 'grain along length', width: 'grain across', thickness: 'end grain' } as const;

/** One label per PHYSICAL piece the cut list asks for — every row, strip rows included, each copy — in display order. `glueUps`
 *  (fu 563, from `buildPurchase`'s out array, so the stickers name exactly what Buying cuts): after a glued part's own sticker
 *  (it goes on the finished panel), one per piece of its glue-up, in glue-up order, with the part's number. */
export function labelsOf(flat: FlatDocument, list: CutList, glueUps: readonly GlueUp[] = []): PartLabel[] {
  const catalog = catalogOf(flat);
  const boards = new Map(flat.boards.map((b) => [b.id, b]));
  // Each glue-up under its ROOT part: an end-grain panel's strips (`Board#glue:p1`, fu 561) walk back to the end-grain part.
  const piecesOf = new Map<string, Board[]>();
  for (const g of glueUps) {
    let root = g.partId;
    for (let up = glueStripPart(root); up !== null; up = glueStripPart(up)) root = up;
    piecesOf.set(root, [...(piecesOf.get(root) ?? []), ...g.pieces]);
  }
  const out: PartLabel[] = [];
  for (const group of list.groups) {
    const material = catalog.label(group.material);
    const grainless = materialKind(group.material) === 'sheet-plain';
    for (const row of group.rows) {
      // ONE formatSize over the row's cut length and width (the numbers `row.dims` prints) and the group's thickness, so a
      // metric size carries its unit once (`508 × 89 × 19 mm`), never `row.dims`' own ` mm` mid-string.
      const size = `${formatSize([row.length, row.width, group.thickness], flat.units)}${row.nominal ? ` (${row.nominal})` : ''}`;
      for (let k = 1; k <= row.qty; k += 1) {
        // A strip row has no boards: no finished line. Each piece reads its OWN board (a row's pieces share a core and bands).
        const finished = row.boardIds.length > 0 ? finishedLine(boards.get(row.boardIds[k - 1]!), flat) : null;
        out.push({
          key: `${row.key}#${k}`,
          number: row.number,
          name: row.names[k - 1]!,
          size,
          material,
          grain: grainless ? null : GRAIN_TEXT[row.grain],
          project: flat.name,
          copy: row.qty === 1 ? null : `${k} of ${row.qty}`,
          ...(finished === null ? {} : { finished }),
        });
        const pieces = row.boardIds.length > 0 ? piecesOf.get(row.boardIds[k - 1]!) ?? [] : [];
        for (const p of pieces) {
          out.push({
            key: `${row.key}#${k}#${p.id}`, number: row.number, name: p.name,
            size: formatSize([p.length, p.width, p.thickness], flat.units), material,
            grain: grainless ? null : GRAIN_TEXT.length, project: flat.name, copy: null,
          });
        }
      }
    }
  }
  return out;
}

/**
 * The labels laid onto sheets: each page exactly `stockCells` cells, row-major; the first `startAt − 1` cells of the FIRST
 * page skipped (a partly used sheet), `null` for a skipped or empty cell. No labels, no pages. `startAt` is a legal 1-based
 * cell number (the field refuses any other, never clamps).
 */
export function pagesOf<T>(labels: readonly T[], stock: LabelStock, startAt: number): (T | null)[][] {
  if (labels.length === 0) return [];
  const n = stockCells(stock);
  const cells: (T | null)[] = [...Array<null>(startAt - 1).fill(null), ...labels];
  const pages: (T | null)[][] = [];
  for (let i = 0; i < cells.length; i += n) {
    const page = cells.slice(i, i + n);
    pages.push([...page, ...Array<null>(n - page.length).fill(null)]);
  }
  return pages;
}
