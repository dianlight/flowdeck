import { connectHost } from '@openchamber/sdk';
import { applyHostReady, mountEmpty, mountList, mountSpinner, mountText } from '@openchamber/sdk/ui';

const host = connectHost();
const root = document.querySelector<HTMLElement>('#root')!;

interface RunInfo {
  sessionId: string;
  sessionTitle: string;
  projectId: string;
  projectName: string;
  runId: string;
  name: string;
  state: string;
  currentPhase: string | null;
  agentsTotal: number;
  agentsCompleted: number;
  agentsFailed: number;
  createdAt: number;
}

let mounted = false;
let runs: RunInfo[] = [];
let loading = true;

function stateTone(state: string): string {
  switch (state) {
    case 'running': return 'info';
    case 'completed': return 'success';
    case 'failed': return 'error';
    case 'stopped': return 'warning';
    case 'declined': return 'warning';
    case 'awaiting-approval': return 'warning';
    case 'waiting': return 'info';
    default: return 'default';
  }
}

function stateLabel(state: string): string {
  return state.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function renderRuns() {
  root.innerHTML = '';
  if (loading) {
    mountSpinner(root);
    return;
  }
  if (runs.length === 0) {
    mountEmpty(root, {
      title: 'No workflow runs',
      action: { label: 'Refresh', onClick: () => void loadRuns() }
    });
    return;
  }

  const items = runs.map((run, i) => ({
    id: String(i),
    title: `${run.name || 'Untitled'} — ${stateLabel(run.state)}`,
    subtitle: `${run.projectName} / ${run.sessionTitle}${run.currentPhase ? ` · ${run.currentPhase}` : ''} · ${run.agentsCompleted}/${run.agentsTotal} agents${run.agentsFailed ? ` (${run.agentsFailed} failed)` : ''}`
  }));

  mountList(root, {
    items,
    onSelect: (id) => {
      const run = runs[Number(id)];
      if (run) void host.openWorkflowRun(run.sessionId, run.runId);
    }
  });
}

async function loadRuns() {
  loading = true;
  renderRuns();
  runs = [];

  try {
    const projectsSnap = await host.listProjects();
    const projects = projectsSnap.projects || [];

    for (const project of projects) {
      try {
        const sessionsSnap = await host.listSessions(project.id);
        const sessions = sessionsSnap.sessions || [];

        for (const session of sessions) {
          try {
            const runsSnap = await host.listWorkflowRuns(session.id);
            const sessionRuns = runsSnap.runs || [];
            for (const run of sessionRuns) {
              runs.push({
                sessionId: session.id,
                sessionTitle: session.title || session.id,
                projectId: project.id,
                projectName: project.name || project.directory || project.id,
                runId: run.id,
                name: run.name || 'Untitled',
                state: run.state || 'unknown',
                currentPhase: run.currentPhase || null,
                agentsTotal: run.agentsTotal || 0,
                agentsCompleted: (run.agents || []).filter(a => a.state === 'completed').length,
                agentsFailed: (run.agents || []).filter(a => a.state === 'failed').length,
                createdAt: run.createdAt || 0
              });
            }
          } catch { /* session not found or not granted — skip */ }
        }
      } catch { /* project session list failed — skip */ }
    }

    runs.sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    console.error('Failed to load runs:', err);
  }

  loading = false;
  renderRuns();
}

host.onReady((context) => {
  applyHostReady(context, document.documentElement);
  if (!mounted) {
    mounted = true;
    void loadRuns();
  }
});
