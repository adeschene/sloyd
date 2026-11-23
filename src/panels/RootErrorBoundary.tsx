import { Component, useEffect, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { storage } from '../storage';
import { createDocument } from '../document/document';
import type { ProjectEntry } from '../storage/types';

/**
 * The root error boundary (code review R7, D3). A render that throws used to leave a blank page on every reload, because boot
 * opens the same project again. This screen keeps the person's work reachable without drawing it: the open project's file
 * as stored (never parsed), another project, or a new blank one. Opening one records it as active and reloads, so the app
 * starts clean. A HANG cannot be caught here; the load caps (`caps.ts`) are what stop those.
 */
export class RootErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Sloyd: the app failed to draw', error, info.componentStack);
  }

  render() {
    return this.state.error ? <RescueScreen error={this.state.error} /> : this.props.children;
  }
}

function RescueScreen({ error }: { error: Error }) {
  const activeId = storage.activeProjectId();
  const [projects, setProjects] = useState<ProjectEntry[]>([]);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    storage.listProjects().then(setProjects, () => setProjects([]));
  }, []);
  const open = async (id: string) => {
    await storage.setActiveProject(id);
    window.location.reload();
  };
  const fresh = async () => {
    const id = await storage.createProject(createDocument(), { activate: true });
    if (id === null) { setNote('Sloyd couldn’t make a new project in this browser’s storage.'); return; }
    window.location.reload();
  };
  const download = async () => {
    const ok = await storage.exportRawProject(activeId);
    if (!ok) setNote('There is no stored copy of this project to download.');
  };
  const current = projects.find((p) => p.id === activeId);
  const others = projects.filter((p) => p.id !== activeId);
  return (
    <div className="rescue" role="alert">
      <h1>Sloyd couldn’t show this project</h1>
      <p>
        Something went wrong while drawing {current ? <strong>{current.name}</strong> : 'the open project'}. Your projects are
        still saved in this browser; nothing has been changed.
      </p>
      {activeId && <p><button type="button" onClick={() => { void download(); }}>Download this project as stored</button></p>}
      {others.length > 0 && (
        <>
          <p>Or open another project:</p>
          <ul className="rescue-list">
            {others.map((p) => (
              <li key={p.id}><button type="button" onClick={() => { void open(p.id); }}>{p.name}</button></li>
            ))}
          </ul>
        </>
      )}
      <p><button type="button" onClick={() => { void fresh(); }}>Start a new blank project</button></p>
      {note && <p className="field-error">{note}</p>}
      <details>
        <summary>What went wrong</summary>
        <pre>{error.message}</pre>
      </details>
    </div>
  );
}
