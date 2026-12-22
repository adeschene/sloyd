import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GenerateDialog } from './GenerateDialog';
import type { PlanLine, RunRow } from '../useGenerations';

const props = (over: Partial<Parameters<typeof GenerateDialog>[0]> = {}) => ({
  hasKey: true, libraryAvailable: true, rows: [] as RunRow[], live: 0, plan: null,
  onGenerate: vi.fn(), onCancel: vi.fn(), onOpenProject: vi.fn(), onOpenSettings: vi.fn(), onClose: vi.fn(),
  ...over,
});

describe('GenerateDialog', () => {
  it('generates with parsed limits and the chosen count', async () => {
    const p = props();
    render(<GenerateDialog {...p} />);
    await userEvent.type(screen.getByLabelText('Description'), 'A five-shelf bookcase');
    await userEvent.type(screen.getByLabelText('Max width'), '3\'');
    await userEvent.type(screen.getByLabelText('Max height'), '72');
    await userEvent.selectOptions(screen.getByLabelText('Primary material'), 'plywood');
    await userEvent.selectOptions(screen.getByLabelText('Style'), 'shaker');
    await userEvent.click(screen.getByRole('radio', { name: '3' }));
    await userEvent.click(screen.getByRole('button', { name: 'Generate' }));
    expect(p.onGenerate).toHaveBeenCalledWith({
      description: 'A five-shelf bookcase', width: 36, depth: null, height: 72,
      material: 'plywood', style: 'shaker', detail: 'moderate',
    }, 3);
  });

  it('never offers glass as the primary material (glass spec G6)', () => {
    render(<GenerateDialog {...props()} />);
    expect([...(screen.getByLabelText('Primary material') as HTMLSelectElement).options].map((o) => o.value)).toEqual(['any', 'pine', 'oak', 'maple', 'walnut', 'cherry', 'plywood', 'mdf']);
  });

  it('disables Generate for a whitespace-only description', async () => {
    render(<GenerateDialog {...props()} />);
    await userEvent.type(screen.getByLabelText('Description'), '   ');
    expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled();
  });

  it.each(['abc', '-3', '0'])('blocks an unparseable or non-positive max size: %s', async (bad) => {
    render(<GenerateDialog {...props()} />);
    await userEvent.type(screen.getByLabelText('Description'), 'a box');
    await userEvent.type(screen.getByLabelText('Max depth'), bad);
    expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled();
    expect(screen.getByText(/not a length/i)).toBeInTheDocument();
  });

  it('disables Generate while a batch is live — a double click cannot start two', async () => {
    render(<GenerateDialog {...props({ live: 2 })} />);
    await userEvent.type(screen.getByLabelText('Description'), 'a box');
    expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });

  it('replaces Generate with a settings link when there is no key', async () => {
    const p = props({ hasKey: false });
    render(<GenerateDialog {...p} />);
    expect(screen.queryByRole('button', { name: 'Generate' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /set up your api key/i }));
    expect(p.onOpenSettings).toHaveBeenCalled();
  });

  it('disables Generate with the reason when the library is unavailable', async () => {
    render(<GenerateDialog {...props({ libraryAvailable: false })} />);
    await userEvent.type(screen.getByLabelText('Description'), 'a box');
    expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled();
    expect(screen.getByText(/storage is unavailable/i)).toBeInTheDocument();
  });

  it('shows a retry after an unusable answer as a retry, with no issue count', () => {
    const rows: RunRow[] = [{ key: 1, letter: null, status: 'retrying', round: 2, costUsd: null }];
    render(<GenerateDialog {...props({ rows })} />);
    expect(screen.getByText('Retrying (round 2/3)…')).toBeInTheDocument();
    expect(screen.queryByText(/fixing/i)).not.toBeInTheDocument();
  });

  it('renders each run row and opens a ready project', async () => {
    const rows: RunRow[] = [
      { key: 1, letter: 'A', status: 'repairing', round: 1, issues: 2, costUsd: null },
      { key: 2, letter: 'B', status: 'ready', projectId: 'p2', projectName: 'Bench — B', issues: 1, costUsd: 0.081 },
      { key: 3, letter: 'C', status: 'failed', error: 'Rate limited.', costUsd: null },
    ];
    const p = props({ rows });
    render(<GenerateDialog {...p} />);
    expect(screen.getByText(/fixing 2 issues \(round 1\/3\)/i)).toBeInTheDocument();
    expect(screen.getByText(/1 issue/)).toBeInTheDocument();
    expect(screen.getByText('≈ $0.08')).toBeInTheDocument();
    expect(screen.getByText(/rate limited/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open Bench — B' }));
    expect(p.onOpenProject).toHaveBeenCalledWith('p2');
  });

  it.each([
    [{ status: 'planning', costUsd: null }, 'Planning 3 contrasting designs…'],
    [{ status: 'ready', costUsd: 0.012 }, 'Concepts'],
    [{ status: 'fallback', costUsd: null }, 'Concepts unavailable — using built-in variations'],
    [{ status: 'failed', costUsd: null, error: 'API key was rejected — check Settings.' }, 'Failed: API key was rejected — check Settings.'],
    [{ status: 'cancelled', costUsd: null }, 'Cancelled'],
  ] as [PlanLine, string][])('renders the plan line: %o', (plan, text) => {
    const rows: RunRow[] = ['A', 'B', 'C'].map((letter, i) => ({ key: i, letter, status: 'waiting', costUsd: null }));
    render(<GenerateDialog {...props({ plan, rows })} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('a failed run shows what it spent, and a sub-cent spend never reads as free (fu 168)', () => {
    const rows: RunRow[] = [
      { key: 1, letter: 'A', status: 'failed', error: 'Network error.', costUsd: 0.034 },
      { key: 2, letter: 'B', status: 'failed', error: 'Network error.', costUsd: 0.003 },
    ];
    render(<GenerateDialog {...props({ rows })} />);
    expect(screen.getByText('≈ $0.03')).toBeInTheDocument();
    expect(screen.getByText('< $0.01')).toBeInTheDocument();
    expect(screen.queryByText('≈ $0.00')).toBeNull();
  });

  it('shows the planning cost when known', () => {
    const rows: RunRow[] = [{ key: 1, letter: 'A', status: 'waiting', costUsd: null }];
    render(<GenerateDialog {...props({ plan: { status: 'ready', costUsd: 0.012 }, rows })} />);
    expect(screen.getByText('≈ $0.01')).toBeInTheDocument();
  });

  // Fu 175: the plan line and the run rows change while the batch runs, and nothing announced them.
  it('announces the plan line and the run rows politely', () => {
    const rows: RunRow[] = [{ key: 1, letter: 'A', status: 'designing', costUsd: null }];
    render(<GenerateDialog {...props({ plan: { status: 'ready', costUsd: null }, rows })} />);
    expect(document.querySelector('.generate-plan')).toHaveAttribute('role', 'status');
    expect(document.querySelector('.generate-runs')).toHaveAttribute('aria-live', 'polite');
  });

  it('a waiting row says so, and a row shows its concept', () => {
    const rows: RunRow[] = [
      { key: 1, letter: 'A', status: 'waiting', costUsd: null },
      { key: 2, letter: 'B', status: 'designing', concept: 'Trestle base', costUsd: null },
    ];
    render(<GenerateDialog {...props({ plan: { status: 'ready', costUsd: null }, rows })} />);
    expect(screen.getByText('Waiting for its concept…')).toBeInTheDocument();
    expect(screen.getByText('Trestle base')).toBeInTheDocument();
    // Verify DOM order: concept span comes after letter span and before status span
    const li = screen.getByText('Trestle base').closest('li');
    const letterSpan = li?.querySelector('.generate-run-letter');
    const conceptSpan = li?.querySelector('.generate-run-concept');
    const statusSpan = li?.querySelector('.generate-run-status');
    expect(letterSpan).not.toBeNull();
    expect(conceptSpan).not.toBeNull();
    expect(statusSpan).not.toBeNull();
    expect(letterSpan!.compareDocumentPosition(conceptSpan!) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(conceptSpan!.compareDocumentPosition(statusSpan!) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it('shows no plan line for a batch of 1', () => {
    const rows: RunRow[] = [{ key: 1, letter: null, status: 'designing', costUsd: null }];
    render(<GenerateDialog {...props({ rows })} />);
    expect(screen.queryByText(/Planning|Concepts/)).not.toBeInTheDocument();
  });

  it('labels detail caps as different parts', () => {
    render(<GenerateDialog {...props()} />);
    expect(screen.getByRole('option', { name: 'Simple (up to 12 different parts)' })).toBeTruthy();
  });
});
