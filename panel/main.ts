import { connectHost, HostRequestError, type GuestProject, type GuestSessionRecord, type GuestWorkflowRun } from '@openchamber/sdk';
import {
  applyHostReady,
  moveListSelection,
  mountBadge,
  mountBanner,
  mountButton,
  mountEmpty,
  mountSpinner,
  navigationKey,
  type BannerHandle,
  type BannerProps,
  type NavigableItem,
  type Tone,
} from '@openchamber/sdk/ui';

const host = connectHost();
const root = document.querySelector<HTMLElement>('#root')!;

interface RunAgentInfo {
  id?: string;
  name?: string;
  model?: string;
  state: string;
}

interface RunPhaseInfo {
  name: string;
  state?: string;
}

interface RunInfo {
  sessionId: string | null;
  sessionTitle: string;
  projectId: string;
  projectName: string;
  projectDirectory: string;
  runId: string;
  name: string;
  state: string;
  attempt: number;
  currentPhase: string | null;
  agentsTotal: number;
  agents: RunAgentInfo[];
  phases: RunPhaseInfo[];
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
}

interface RunGroup {
  key: string;
  name: string;
  projectId: string;
  projectName: string;
  projectDirectory: string;
  runs: RunInfo[];
}

const CONCURRENCY = 5;
const DISK_CONCURRENCY = 6;
const DISK_DIR = '~/.config/openchamber/workflow-runs';
const DISK_FILE_RE = /^wf_.*\.json$/;
const FILE_VERSION_MAX = 2;
const PAGE_SIZE = 10;
const INCOMPLETE_STATES = new Set(['running', 'awaiting-approval', 'waiting']);
const GLYPHS: Record<string, string> = {
  completed: '✓',
  failed: '✗',
  running: '▶',
  stopped: '⏸',
  declined: '✋',
  'awaiting-approval': '🙋',
  waiting: '💤',
};

type DiskRunRecord = {
  id?: unknown;
  name?: unknown;
  savedName?: unknown;
  state?: unknown;
  attempt?: unknown;
  currentPhase?: unknown;
  agentsTotal?: unknown;
  agentsStarted?: unknown;
  agents?: unknown;
  createdAt?: unknown;
  startedAt?: unknown;
  endedAt?: unknown;
  directory?: unknown;
  parentSessionId?: unknown;
  version?: unknown;
};

const PANEL_CSS = `
html, body { margin: 0; padding: 0; height: 100%; }
#root { height: 100%; }
.fd-shell { display: flex; flex-direction: column; height: 100%; background: var(--oc-bg, #fff); color: var(--oc-fg, #111827); font-family: var(--oc-font, inherit); }
.fd-banners { display: flex; flex-direction: column; gap: 6px; padding: 8px 8px 0; }
.fd-banners:empty { padding: 0; }
.fd-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 4px 8px 8px; }
.fd-bar { flex: 0 0 auto; display: flex; gap: 8px; justify-content: flex-end; align-items: center; padding: 8px; border-top: 1px solid var(--oc-border, #e5e7eb); background: var(--oc-bg, #fff); }
.fd-list { display: flex; flex-direction: column; gap: 2px; outline: none; }
.fd-group { display: flex; flex-direction: column; gap: 2px; }
.fd-gh { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 8px; padding: 10px 4px 4px; background: var(--oc-bg, #fff); }
.fd-gh-toggle { display: inline-flex; align-items: center; gap: 6px; min-width: 0; flex: 0 1 auto; font-size: 0.8125rem; font-weight: 600; text-align: left; background: none; border: 0; padding: 0; color: inherit; font-family: inherit; cursor: pointer; }
.fd-gh-toggle:hover .fd-gh-name { text-decoration: underline; }
.fd-gh-chevron { flex: 0 0 auto; width: 1em; color: var(--oc-muted, #6b7280); font-size: 0.75rem; }
.fd-gh-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fd-gh-open { flex: 0 0 auto; background: none; border: 0; padding: 0 2px; color: var(--oc-muted, #6b7280); cursor: pointer; font: inherit; font-size: 0.75rem; line-height: 1; }
.fd-gh-open:hover { color: var(--oc-fg, #111827); }
.fd-gh-project { font-size: 0.75rem; color: var(--oc-muted, #6b7280); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; background: none; border: 0; padding: 0; font-family: inherit; text-align: left; }
button.fd-gh-project { cursor: pointer; }
button.fd-gh-project:hover { text-decoration: underline; color: var(--oc-fg, #111827); }
.fd-gh-count { margin-left: auto; flex: 0 0 auto; }
.fd-gh-failed { flex: 0 0 auto; }
.fd-row { display: flex; align-items: center; gap: 8px; padding: 5px 6px 5px 22px; border-radius: 6px; cursor: pointer; min-width: 0; }
.fd-row:hover { background: var(--oc-hover, rgba(0, 0, 0, 0.05)); }
.fd-row[data-active="true"] { background: var(--oc-selection, rgba(0, 0, 0, 0.1)); }
.fd-glyph { flex: 0 0 auto; width: 1.25em; text-align: center; font-size: 0.8125rem; line-height: 1; }
.fd-glyph[data-tone="success"] { color: var(--oc-success, #16a34a); }
.fd-glyph[data-tone="warning"] { color: var(--oc-warning, #d97706); }
.fd-glyph[data-tone="error"] { color: var(--oc-error, #dc2626); }
.fd-glyph[data-tone="info"] { color: var(--oc-info, #2563eb); }
.fd-glyph[data-tone="neutral"] { color: var(--oc-muted, #6b7280); }
.fd-row-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.fd-row-title { font-size: 0.875rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fd-row-sub { font-size: 0.75rem; color: var(--oc-muted, #6b7280); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fd-row-badge { flex: 0 0 auto; }
.fd-show-more-wrap { padding: 4px 6px 4px 22px; }
.fd-show-more { background: none; border: 1px solid var(--oc-border, #e5e7eb); border-radius: 6px; padding: 4px 10px; font: inherit; font-size: 0.75rem; color: var(--oc-muted, #6b7280); cursor: pointer; }
.fd-show-more:hover { color: var(--oc-fg, #111827); background: var(--oc-hover, rgba(0, 0, 0, 0.05)); }
.fd-notice { display: flex; gap: 8px; align-items: flex-start; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--oc-border, #e5e7eb); background: var(--oc-surface, #f9fafb); }
.fd-notice[data-tone="warning"] { border-color: color-mix(in srgb, var(--oc-warning, #d97706) 35%, var(--oc-border, #e5e7eb)); }
.fd-notice[data-tone="error"] { border-color: color-mix(in srgb, var(--oc-error, #dc2626) 35%, var(--oc-border, #e5e7eb)); }
.fd-notice-body { flex: 1 1 auto; min-width: 0; }
.fd-notice-title { font-size: 0.8125rem; font-weight: 600; }
.fd-notice-text { font-size: 0.75rem; color: var(--oc-muted, #6b7280); margin-top: 2px; }
.fd-notice-actions { display: flex; gap: 6px; flex: 0 0 auto; flex-wrap: wrap; }
.fd-detail { display: flex; flex-direction: column; gap: 12px; padding: 8px 4px; }
.fd-detail-top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.fd-back { background: none; border: 1px solid var(--oc-border, #e5e7eb); border-radius: 6px; padding: 4px 10px; font: inherit; font-size: 0.8125rem; color: var(--oc-fg, #111827); cursor: pointer; }
.fd-back:hover { background: var(--oc-hover, rgba(0, 0, 0, 0.05)); }
.fd-open-host { background: none; border: 1px solid var(--oc-border, #e5e7eb); border-radius: 6px; padding: 4px 10px; font: inherit; font-size: 0.8125rem; color: var(--oc-fg, #111827); cursor: pointer; }
.fd-open-host:hover { background: var(--oc-hover, rgba(0, 0, 0, 0.05)); }
.fd-detail-note { font-size: 0.75rem; color: var(--oc-muted, #6b7280); }
.fd-detail-header { display: flex; flex-direction: column; gap: 8px; }
.fd-detail-title-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.fd-detail-title { font-size: 1rem; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fd-detail-meta { display: flex; flex-direction: column; gap: 4px; padding: 8px 0; border-top: 1px solid var(--oc-border, #e5e7eb); border-bottom: 1px solid var(--oc-border, #e5e7eb); }
.fd-detail-meta-line { display: flex; gap: 8px; font-size: 0.8125rem; min-width: 0; }
.fd-detail-key { flex: 0 0 110px; color: var(--oc-muted, #6b7280); }
.fd-detail-val { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
.fd-detail-section { display: flex; flex-direction: column; gap: 6px; }
.fd-detail-section-head { display: flex; align-items: baseline; gap: 8px; }
.fd-detail-section-title { font-size: 0.875rem; font-weight: 600; }
.fd-detail-section-count { font-size: 0.75rem; color: var(--oc-muted, #6b7280); }
.fd-detail-list { display: flex; flex-direction: column; gap: 4px; }
.fd-detail-item { display: flex; align-items: center; gap: 8px; padding: 4px 0; min-width: 0; }
.fd-detail-item-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.fd-detail-item-name { font-size: 0.8125rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fd-detail-item-sub { font-size: 0.75rem; color: var(--oc-muted, #6b7280); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fd-detail-item-state { flex: 0 0 auto; }
.fd-detail-empty { font-size: 0.8125rem; color: var(--oc-muted, #6b7280); }
`;

const PENDING_RUN_KEY = 'flowdeck.pendingOpenRun';

let mounted = false;
let isPhone = false;
let currentDirectory: string | null = null;
let runs: RunInfo[] = [];
let projectLatestSession = new Map<string, string>();
let projectDirs = new Map<string, string>();
let collapsedGroups = new Set<string>();
let collapseTouched = new Set<string>();
const visibleCounts = new Map<string, number>();
let loading = false;
let activeId: string | null = null;
let selectedRunKey: string | null = null;
let detailAgentLimit = PAGE_SIZE;
let detailPhaseLimit = PAGE_SIZE;
let listScrollTop = 0;
let pendingListScrollTop: number | null = null;
let pendingDetailScrollTop: number | null = null;
let loadNotice: BannerProps | null = null;
let actionNotice: BannerProps | null = null;
let switchRunNotice: RunInfo | null = null;
let bannerHandles: { dispose(): void }[] = [];
let listEl: HTMLElement | null = null;
let navItems: NavigableItem[] = [];
let refreshButton: ReturnType<typeof mountButton> | null = null;
let bannerSlot: HTMLElement | null = null;
let scroller: HTMLElement | null = null;

function stateTone(state: string): Tone {
  switch (state) {
    case 'running': return 'info';
    case 'completed': return 'success';
    case 'failed': return 'error';
    case 'stopped':
    case 'declined':
    case 'awaiting-approval': return 'warning';
    case 'waiting': return 'info';
    default: return 'neutral';
  }
}

function stateLabel(state: string): string {
  return state.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function glyphFor(state: string): string {
  return GLYPHS[state] ?? '•';
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function fmtDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

function durationText(run: RunInfo): string | null {
  if (!run.startedAt) return null;
  const ms = (run.endedAt ?? Date.now()) - run.startedAt;
  if (!Number.isFinite(ms) || ms < 0) return null;
  return fmtDuration(ms);
}

function relativeText(ts: number): string {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function agentsText(run: RunInfo): string {
  const shown = run.agents.length;
  const done = run.agents.filter(a => a.state === 'completed').length;
  const failed = run.agents.filter(a => a.state === 'failed').length;
  let text = `${done}/${shown} agents`;
  if (run.agentsTotal > shown) text += ` of ${run.agentsTotal}`;
  if (failed) text += `, ${failed} failed`;
  return text;
}

function retryProps(): { label: string; onClick: () => void } {
  return { label: 'Retry', onClick: () => void loadRuns() };
}

function toRunInfo(run: GuestWorkflowRun, session: GuestSessionRecord, project: GuestProject): RunInfo {
  return {
    sessionId: session.id,
    sessionTitle: session.title || session.id,
    projectId: project.id,
    projectName: project.name || project.directory || project.id,
    projectDirectory: project.directory || '',
    runId: run.id,
    name: run.name || 'Untitled',
    state: run.state || 'unknown',
    attempt: run.attempt,
    currentPhase: run.currentPhase || null,
    agentsTotal: run.agentsTotal || 0,
    agents: (run.agents || []).map((a) => ({
      id: a.sessionId || String(a.index),
      name: a.phase ? `#${a.index + 1} ${a.phase}` : `Agent ${a.index + 1}`,
      model: undefined,
      state: a.state || '',
    })),
    phases: (run.phases || []).map((p) => ({ name: p })),
    createdAt: run.createdAt || 0,
    startedAt: run.startedAt ?? null,
    endedAt: run.endedAt ?? null,
  };
}

function optionKey(run: RunInfo): string {
  return `fd-opt-${run.runId}`.replace(/[^\w-]/g, '_');
}

function normalizePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/\/+$/, '') || '/';
}

function isSameOrInside(parent: string, child: string): boolean {
  const p = normalizePath(parent);
  const c = normalizePath(child);
  return p === c || c.startsWith(p + '/');
}

function resolveCurrentProjectId(): string | null {
  if (!currentDirectory) return null;
  const current = normalizePath(currentDirectory);
  let best: { id: string; len: number } | null = null;
  for (const [projectId, dir] of projectDirs) {
    if (!dir) continue;
    const nd = normalizePath(dir);
    if (!isSameOrInside(nd, current)) continue;
    if (!best || nd.length > best.len) best = { id: projectId, len: nd.length };
  }
  return best?.id ?? null;
}

function groupRuns(all: RunInfo[]): { groups: RunGroup[]; byId: Map<string, RunInfo>; currentProject: string | null } {
  const map = new Map<string, RunGroup>();
  const byId = new Map<string, RunInfo>();
  for (const run of all) {
    const key = `${run.projectId}\u0000${run.name}`;
    let group = map.get(key);
    if (!group) {
      group = { key, name: run.name || 'Untitled', projectId: run.projectId, projectName: run.projectName, projectDirectory: run.projectDirectory, runs: [] };
      map.set(key, group);
    }
    group.runs.push(run);
    byId.set(optionKey(run), run);
  }
  const groups = [...map.values()];
  for (const group of groups) group.runs.sort((a, b) => b.createdAt - a.createdAt);
  const currentProject = resolveCurrentProjectId();
  groups.sort((a, b) => {
    const ac = currentProject && a.projectId === currentProject ? 0 : 1;
    const bc = currentProject && b.projectId === currentProject ? 0 : 1;
    if (ac !== bc) return ac - bc;
    const ap = a.projectName.localeCompare(b.projectName, undefined, { sensitivity: 'base' });
    if (ap !== ap) return 0;
    if (ap !== 0) return ap;
    const an = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    if (an !== 0) return an;
    return (b.runs[0]?.createdAt ?? 0) - (a.runs[0]?.createdAt ?? 0);
  });
  return { groups, byId, currentProject };
}

function span(className: string, text: string): HTMLSpanElement {
  const node = document.createElement('span');
  node.className = className;
  node.textContent = text;
  return node;
}

function buildRow(run: RunInfo, id: string, pos: number, setSize: number): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'fd-row';
  row.id = id;
  row.setAttribute('role', 'option');
  row.setAttribute('aria-posinset', String(pos));
  row.setAttribute('aria-setsize', String(setSize));
  row.dataset.active = activeId === id ? 'true' : 'false';

  const glyph = span('fd-glyph', glyphFor(run.state));
  glyph.dataset.tone = stateTone(run.state);
  glyph.setAttribute('aria-hidden', 'true');

  const main = document.createElement('div');
  main.className = 'fd-row-main';
  main.append(span('fd-row-title', run.sessionTitle || run.sessionId || 'Trigger run'));
  const parts: string[] = [];
  if (run.currentPhase) parts.push(run.currentPhase);
  parts.push(`attempt ${run.attempt}`);
  const dur = durationText(run);
  if (dur) parts.push(dur);
  const rel = relativeText(run.createdAt);
  if (rel) parts.push(rel);
  parts.push(agentsText(run));
  main.append(span('fd-row-sub', parts.join(' · ')));

  const badgeHost = span('fd-row-badge', '');
  row.append(glyph, main, badgeHost);
  mountBadge(badgeHost, { label: stateLabel(run.state), tone: stateTone(run.state) });

  row.addEventListener('click', () => {
    setActive(id);
    listEl?.focus();
    openRunDetail(run);
  });
  return row;
}

function isGroupCollapsed(group: RunGroup, currentProject: string | null): boolean {
  if (collapseTouched.has(group.key)) return collapsedGroups.has(group.key);
  return !(currentProject && group.projectId === currentProject);
}

function toggleGroup(group: RunGroup, currentProject: string | null): void {
  const collapsed = isGroupCollapsed(group, currentProject);
  collapseTouched.add(group.key);
  if (collapsed) collapsedGroups.delete(group.key);
  else collapsedGroups.add(group.key);
  render();
}

function visibleCountFor(key: string, total: number): number {
  const stored = visibleCounts.get(key) ?? PAGE_SIZE;
  if (total <= 0) return PAGE_SIZE;
  const clamped = Math.max(PAGE_SIZE, Math.min(stored, total));
  return clamped;
}

function buildListbox(groups: RunGroup[], byId: Map<string, RunInfo>, currentProject: string | null): { el: HTMLElement; items: NavigableItem[] } {
  const list = document.createElement('div');
  list.className = 'oc-sdk fd-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Workflow runs');
  list.tabIndex = 0;
  const items: NavigableItem[] = [];
  let headSeq = 0;
  let pos = 0;
  const total = groups.reduce((n, g) => {
    if (isGroupCollapsed(g, currentProject)) return n;
    return n + Math.min(visibleCountFor(g.key, g.runs.length), g.runs.length);
  }, 0);
  for (const group of groups) {
    const collapsed = isGroupCollapsed(group, currentProject);
    const groupEl = document.createElement('div');
    groupEl.className = 'fd-group';
    groupEl.setAttribute('role', 'group');
    const headId = `fd-gh-${headSeq += 1}`;
    groupEl.setAttribute('aria-labelledby', headId);

    const head = document.createElement('div');
    head.className = 'fd-gh';
    head.id = headId;

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'fd-gh-toggle';
    toggle.tabIndex = -1;
    toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    toggle.title = collapsed ? 'Show runs' : 'Hide runs';
    const chevron = span('fd-gh-chevron', collapsed ? '▸' : '▾');
    chevron.setAttribute('aria-hidden', 'true');
    toggle.append(chevron, span('fd-gh-name', group.name));
    toggle.addEventListener('click', () => { toggleGroup(group, currentProject); listEl?.focus(); });
    toggle.addEventListener('keydown', (event) => event.stopPropagation());
    head.append(toggle);

    const latest = group.runs[0];
    if (latest && latest.state === 'failed') {
      const failedHost = span('fd-gh-failed', '');
      head.append(failedHost);
      mountBadge(failedHost, { label: 'Last failed', tone: 'error' });
    }

    if (!isPhone) {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'fd-gh-open';
      openBtn.tabIndex = -1;
      openBtn.title = 'Open Workflows panel';
      openBtn.setAttribute('aria-label', `Open Workflows panel for ${group.name}`);
      openBtn.textContent = '↗';
      openBtn.addEventListener('click', () => void openWorkflows());
      openBtn.addEventListener('keydown', (event) => event.stopPropagation());
      head.append(openBtn);
    }

    const projectBtn = document.createElement('button');
    projectBtn.type = 'button';
    projectBtn.className = 'fd-gh-project';
    projectBtn.tabIndex = -1;
    projectBtn.textContent = group.projectName;
    projectBtn.title = `Open ${group.projectName}`;
    projectBtn.addEventListener('click', () => void openProject(group.projectId));
    projectBtn.addEventListener('keydown', (event) => event.stopPropagation());
    head.append(projectBtn);

    const countHost = span('fd-gh-count', '');
    head.append(countHost);
    mountBadge(countHost, { label: `${group.runs.length} ${group.runs.length === 1 ? 'run' : 'runs'}` });
    groupEl.append(head);

    if (!collapsed) {
      const visible = visibleCountFor(group.key, group.runs.length);
      const shownRuns = group.runs.slice(0, visible);
      for (const run of shownRuns) {
        const id = optionKey(run);
        items.push({ id });
        pos += 1;
        groupEl.append(buildRow(run, id, pos, total));
      }
      if (group.runs.length > shownRuns.length) {
        const moreWrap = document.createElement('div');
        moreWrap.className = 'fd-show-more-wrap';
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'fd-show-more';
        more.tabIndex = -1;
        const remaining = group.runs.length - shownRuns.length;
        more.textContent = `Show 10 more (${remaining} remaining)`;
        more.addEventListener('click', () => {
          visibleCounts.set(group.key, shownRuns.length + PAGE_SIZE);
          render();
        });
        more.addEventListener('keydown', (event) => event.stopPropagation());
        moreWrap.append(more);
        groupEl.append(moreWrap);
      }
    }
    list.append(groupEl);
  }
  return { el: list, items };
}

function setActive(id: string | null): void {
  activeId = id;
  if (!listEl) return;
  if (id) listEl.setAttribute('aria-activedescendant', id);
  else listEl.removeAttribute('aria-activedescendant');
  for (const row of listEl.querySelectorAll<HTMLElement>('.fd-row')) {
    row.dataset.active = row.id === id ? 'true' : 'false';
  }
  listEl.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
}

function onListKeydown(event: KeyboardEvent): void {
  const step = navigationKey(event);
  if (step) {
    event.preventDefault();
    setActive(moveListSelection(navItems, activeId, step));
    return;
  }
  if ((event.key === 'Enter' || event.key === ' ') && activeId) {
    event.preventDefault();
    const run = currentById.get(activeId);
    if (run) openRunDetail(run);
  }
}

let currentById = new Map<string, RunInfo>();

function paintBanners(): void {
  if (!bannerSlot) return;
  for (const handle of bannerHandles) handle.dispose();
  bannerHandles = [];
  if (switchRunNotice) {
    const run = switchRunNotice;
    const notice = document.createElement('div');
    notice.className = 'fd-notice';
    notice.dataset.tone = 'warning';
    notice.setAttribute('role', 'alert');
    const body = document.createElement('div');
    body.className = 'fd-notice-body';
    const title = document.createElement('div');
    title.className = 'fd-notice-title';
    title.textContent = 'Run belongs to another project';
    const text = document.createElement('div');
    text.className = 'fd-notice-text';
    text.textContent = `Switch to ${run.projectName} to open “${run.name}”.`;
    body.append(title, text);
    const actions = document.createElement('div');
    actions.className = 'fd-notice-actions';
    notice.append(body, actions);
    bannerSlot.append(notice);
    bannerHandles.push(mountButton(actions, {
      label: 'Switch and open',
      variant: 'primary',
      size: 'xs',
      onClick: () => { const target = switchRunNotice; switchRunNotice = null; actionNotice = null; render(); if (target) void switchAndOpenRun(target); },
    }));
    bannerHandles.push(mountButton(actions, {
      label: 'Dismiss',
      variant: 'outline',
      size: 'xs',
      onClick: () => { switchRunNotice = null; render(); },
    }));
    bannerHandles.push({ dispose: () => notice.remove() });
  }
  const notices = [actionNotice, loadNotice].filter((n): n is BannerProps => n !== null);
  for (const notice of notices) bannerHandles.push(mountBanner(bannerSlot, notice));
}

function paintContent(): void {
  if (!scroller) return;
  const currentScroll = scroller.scrollTop;
  const listScrollTopToRestore = pendingListScrollTop ?? currentScroll;
  pendingListScrollTop = null;
  const hadFocus = document.activeElement instanceof Node && scroller.contains(document.activeElement);
  scroller.replaceChildren();
  listEl = null;
  navItems = [];

  const { groups, byId, currentProject } = groupRuns(runs);
  currentById = byId;

  if (loading && groups.length === 0) {
    mountSpinner(scroller, { label: 'Loading workflow runs…' });
    return;
  }

  if (selectedRunKey) {
    const run = byId.get(selectedRunKey);
    if (run) {
      const detailScroll = pendingDetailScrollTop ?? currentScroll;
      pendingDetailScrollTop = null;
      scroller.append(buildDetail(run));
      scroller.scrollTop = detailScroll;
      const back = scroller.querySelector<HTMLButtonElement>('[data-fd-back]');
      if (back) back.focus();
      return;
    }
    // Selected run disappeared after refresh; fall back to list.
    selectedRunKey = null;
  }

  if (groups.length === 0) {
    if (!loadNotice) {
      mountEmpty(scroller, {
        title: 'No workflow runs',
        body: 'Runs from every project show up here as soon as they start.',
      });
    }
  } else {
    if (activeId && !byId.has(activeId)) activeId = null;
    const built = buildListbox(groups, byId, currentProject);
    listEl = built.el;
    navItems = built.items;
    if (activeId && !built.items.some((item) => item.id === activeId)) activeId = null;
    scroller.append(built.el);
    built.el.addEventListener('keydown', onListKeydown);
    setActive(activeId);
  }

  scroller.scrollTop = listScrollTopToRestore;
  if (hadFocus && listEl) listEl.focus();
}

function render(): void {
  paintBanners();
  paintContent();
}

function updateBar(): void {
  refreshButton?.update({ disabled: loading, loading });
}

async function openProject(projectId: string): Promise<void> {
  const sessionId = projectLatestSession.get(projectId);
  if (!sessionId) {
    actionNotice = {
      tone: 'warning',
      title: "Couldn't open project",
      body: 'No session found for this project yet.',
      action: { label: 'Dismiss', onClick: () => { actionNotice = null; render(); } },
    };
    render();
    return;
  }
  try {
    await host.openSession(sessionId);
    if (actionNotice || switchRunNotice) {
      actionNotice = null;
      switchRunNotice = null;
      render();
    }
  } catch (err) {
    actionNotice = {
      tone: 'error',
      title: "Couldn't open project",
      body: errText(err),
      action: { label: 'Dismiss', onClick: () => { actionNotice = null; render(); } },
    };
    render();
  }
}

async function switchAndOpenRun(run: RunInfo): Promise<void> {
  if (!run.sessionId) return;
  try {
    await host.storage.set(PENDING_RUN_KEY, { sessionId: run.sessionId, runId: run.runId });
  } catch {
    // Best-effort: still try switching; the run may be opened manually after.
  }
  try {
    await host.openSession(run.sessionId);
  } catch (err) {
    try { await host.storage.delete(PENDING_RUN_KEY); } catch { /* ignore */ }
    actionNotice = {
      tone: 'error',
      title: "Couldn't switch project",
      body: errText(err),
      action: { label: 'Dismiss', onClick: () => { actionNotice = null; render(); } },
    };
    render();
  }
}

async function consumePendingOpenRun(): Promise<void> {
  let pending: unknown;
  try {
    pending = await host.storage.get(PENDING_RUN_KEY);
  } catch {
    return;
  }
  if (!pending || typeof pending !== 'object') return;
  const rec = pending as { sessionId?: unknown; runId?: unknown };
  if (typeof rec.sessionId !== 'string' || typeof rec.runId !== 'string') {
    try { await host.storage.delete(PENDING_RUN_KEY); } catch { /* ignore */ }
    return;
  }
  try { await host.storage.delete(PENDING_RUN_KEY); } catch { /* ignore */ }
  try {
    await host.openWorkflowRun(rec.sessionId, rec.runId);
  } catch (err) {
    actionNotice = {
      tone: 'warning',
      title: "Switched project, but couldn't open the run",
      body: errText(err),
      action: { label: 'Dismiss', onClick: () => { actionNotice = null; render(); } },
    };
    render();
  }
}

function openRunDetail(run: RunInfo): void {
  listScrollTop = scroller?.scrollTop ?? 0;
  selectedRunKey = optionKey(run);
  detailAgentLimit = PAGE_SIZE;
  detailPhaseLimit = PAGE_SIZE;
  pendingDetailScrollTop = 0;
  actionNotice = null;
  switchRunNotice = null;
  render();
}

function closeDetail(): void {
  selectedRunKey = null;
  pendingDetailScrollTop = null;
  pendingListScrollTop = listScrollTop;
  render();
  listEl?.focus();
}

async function openRunInHost(run: RunInfo): Promise<void> {
  if (!run.sessionId) return;
  try {
    await host.openWorkflowRun(run.sessionId, run.runId);
    if (actionNotice || switchRunNotice) {
      actionNotice = null;
      switchRunNotice = null;
      render();
    }
  } catch (err) {
    if (err instanceof HostRequestError && err.code === 'HOST_REJECTED') {
      switchRunNotice = run;
      actionNotice = null;
    } else {
      switchRunNotice = null;
      actionNotice = {
        tone: 'error',
        title: "Couldn't open run",
        body: errText(err),
        action: { label: 'Dismiss', onClick: () => { actionNotice = null; render(); } },
      };
    }
    render();
  }
}

interface DetailItem {
  name: string;
  state?: string;
  model?: string;
  id?: string;
}

function buildDetailSection(
  title: string,
  items: DetailItem[],
  limit: number,
  setLimit: (n: number) => void,
  totalCount?: number,
): HTMLElement {
  const section = document.createElement('div');
  section.className = 'fd-detail-section';
  const head = document.createElement('div');
  head.className = 'fd-detail-section-head';
  head.append(span('fd-detail-section-title', title));
  const countText = totalCount && totalCount > items.length ? `${items.length} of ${totalCount}` : String(items.length);
  head.append(span('fd-detail-section-count', countText));
  section.append(head);

  if (items.length === 0) {
    section.append(span('fd-detail-empty', `No ${title.toLowerCase()}`));
    return section;
  }

  const shown = items.slice(0, Math.max(PAGE_SIZE, limit));
  const list = document.createElement('div');
  list.className = 'fd-detail-list';
  for (const item of shown) {
    const row = document.createElement('div');
    row.className = 'fd-detail-item';
    const left = document.createElement('div');
    left.className = 'fd-detail-item-main';
    left.append(span('fd-detail-item-name', item.name));
    const bits: string[] = [];
    if (item.id && item.id !== item.name) bits.push(item.id);
    if (item.model) bits.push(item.model);
    if (bits.length) left.append(span('fd-detail-item-sub', bits.join(' · ')));
    row.append(left);
    if (item.state) {
      const st = span('fd-detail-item-state', '');
      row.append(st);
      mountBadge(st, { label: stateLabel(item.state), tone: stateTone(item.state) });
    }
    list.append(row);
  }
  section.append(list);

  if (items.length > shown.length) {
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'fd-show-more';
    const remaining = items.length - shown.length;
    more.textContent = `Show 10 more (${remaining} remaining)`;
    more.addEventListener('click', () => setLimit(shown.length + PAGE_SIZE));
    section.append(more);
  }
  return section;
}

function buildDetail(run: RunInfo): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'oc-sdk fd-detail';

  const top = document.createElement('div');
  top.className = 'fd-detail-top';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'fd-back';
  back.dataset.fdBack = 'true';
  back.textContent = '← Back';
  back.addEventListener('click', () => closeDetail());
  top.append(back);

  if (run.sessionId && !isPhone) {
    const openHost = document.createElement('button');
    openHost.type = 'button';
    openHost.className = 'fd-open-host';
    openHost.textContent = 'Open in Workflows ↗';
    openHost.addEventListener('click', () => { void openRunInHost(run); });
    top.append(openHost);
  } else if (!run.sessionId) {
    top.append(span('fd-detail-note', 'Trigger run — no session to open in Workflows'));
  }
  wrap.append(top);

  const header = document.createElement('div');
  header.className = 'fd-detail-header';
  const titleRow = document.createElement('div');
  titleRow.className = 'fd-detail-title-row';
  const glyph = span('fd-glyph', glyphFor(run.state));
  glyph.dataset.tone = stateTone(run.state);
  glyph.setAttribute('aria-hidden', 'true');
  titleRow.append(glyph, span('fd-detail-title', run.name));
  const badgeHost = span('fd-row-badge', '');
  titleRow.append(badgeHost);
  mountBadge(badgeHost, { label: stateLabel(run.state), tone: stateTone(run.state) });
  header.append(titleRow);

  const meta = document.createElement('div');
  meta.className = 'fd-detail-meta';
  const metaLines: Array<[string, string]> = [
    ['Workflow', run.name],
    ['Run / session', run.sessionTitle || run.sessionId || 'Trigger run'],
    ['Project', run.projectName],
    ['State', stateLabel(run.state)],
    ['Attempt', String(run.attempt)],
  ];
  if (run.createdAt) metaLines.push(['Created', `${new Date(run.createdAt).toLocaleString()} (${relativeText(run.createdAt)})`]);
  if (run.startedAt) metaLines.push(['Started', new Date(run.startedAt).toLocaleString()]);
  if (run.endedAt) metaLines.push(['Ended', new Date(run.endedAt).toLocaleString()]);
  const dur = durationText(run);
  if (dur) metaLines.push(['Duration', dur]);
  if (run.currentPhase) metaLines.push(['Current phase', run.currentPhase]);
  for (const [label, value] of metaLines) {
    const line = document.createElement('div');
    line.className = 'fd-detail-meta-line';
    const k = document.createElement('span');
    k.className = 'fd-detail-key';
    k.textContent = label;
    const v = document.createElement('span');
    v.className = 'fd-detail-val';
    v.textContent = value;
    line.append(k, v);
    meta.append(line);
  }
  header.append(meta);
  wrap.append(header);

  const phaseItems: DetailItem[] = run.phases.map((p, i) => ({
    name: p.name || `Phase ${i + 1}`,
    state: p.state,
  }));
  wrap.append(buildDetailSection('Phases', phaseItems, detailPhaseLimit, (next) => {
    detailPhaseLimit = next;
    render();
  }));

  const agentItems: DetailItem[] = run.agents.map((a, i) => ({
    name: a.name || a.id || `Agent ${i + 1}`,
    state: a.state,
    model: a.model,
    id: a.id,
  }));
  wrap.append(buildDetailSection('Agents', agentItems, detailAgentLimit, (next) => {
    detailAgentLimit = next;
    render();
  }, run.agentsTotal));

  return wrap;
}

async function openWorkflows(): Promise<void> {
  try {
    await host.openSurface('workflows');
    if (actionNotice || switchRunNotice) {
      actionNotice = null;
      switchRunNotice = null;
      render();
    }
  } catch (err) {
    actionNotice = {
      tone: 'error',
      title: "Couldn't open the Workflows panel",
      body: errText(err),
      action: { label: 'Dismiss', onClick: () => { actionNotice = null; render(); } },
    };
    render();
  }
}

async function pool<T>(items: readonly T[], limit: number, task: (item: T) => Promise<void>): Promise<void> {
  const queue = items.slice();
  const workers: Promise<void>[] = [];
  for (let i = 0; i < Math.min(limit, queue.length); i++) {
    workers.push((async () => {
      for (;;) {
        const item = queue.shift();
        if (item === undefined) return;
        await task(item);
      }
    })());
  }
  await Promise.all(workers);
}

function baseName(path: string): string {
  const parts = path.replace(/[\\/]+$/, '').split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function projectForDirectory(directory: string, projects: GuestProject[]): { projectId: string; projectName: string; projectDirectory: string } {
  let best: GuestProject | null = null;
  for (const project of projects) {
    const dir = project.directory;
    if (!dir) continue;
    const exact = directory === dir;
    const prefixed = directory.startsWith(dir.endsWith('/') ? dir : `${dir}/`);
    if (exact || prefixed) {
      if (!best || dir.length > best.directory.length) best = project;
    }
  }
  if (best) return { projectId: best.id, projectName: best.name || best.directory || best.id, projectDirectory: best.directory || directory };
  const name = baseName(directory) || directory || 'Unknown project';
  return { projectId: `dir:${directory || name}`, projectName: name, projectDirectory: directory };
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toDiskRunInfo(record: DiskRunRecord, projects: GuestProject[]): RunInfo | null {
  const id = asString(record.id).trim();
  if (!id) return null;
  const name = asString(record.savedName).trim() || asString(record.name).trim() || 'Untitled';
  const state = asString(record.state).trim() || 'unknown';
  const attemptRaw = asNumber(record.attempt);
  const attempt = attemptRaw && attemptRaw > 0 ? attemptRaw : 1;
  const createdAt = asNumber(record.createdAt) ?? 0;
  const startedAt = asNumber(record.startedAt);
  const endedAt = asNumber(record.endedAt);
  const currentPhaseRaw = asString(record.currentPhase).trim();
  const directory = asString(record.directory).trim();
  const parentSessionIdRaw = asString(record.parentSessionId).trim();
  const sessionId = parentSessionIdRaw || null;

  const agentsRaw = Array.isArray(record.agents) ? record.agents : [];
  const agents = agentsRaw
    .filter((a): a is Record<string, unknown> => Boolean(a) && typeof a === 'object')
    .map((a) => {
      const key = asString(a.key).trim();
      const label = asString(a.label).trim();
      const model = asString(a.model).trim() || asString(a.modelUsed).trim();
      const idVal = key || asString(a.id).trim() || asString(a.sessionId).trim();
      return {
        id: idVal || undefined,
        name: label || undefined,
        model: model || undefined,
        state: asString(a.state),
      };
    });
  const agentsStarted = asNumber(record.agentsStarted);
  const agentsTotal = agentsStarted !== null && agentsStarted > agents.length
    ? agentsStarted
    : (asNumber(record.agentsTotal) ?? agents.length);

  const phasesRaw = Array.isArray(record.phases) ? record.phases : [];
  const phases = phasesRaw
    .filter((p): p is Record<string, unknown> | string => typeof p === 'string' || (Boolean(p) && typeof p === 'object'))
    .map((p) => {
      if (typeof p === 'string') return { name: p };
      const obj = p as Record<string, unknown>;
      return {
        name: asString(obj.name).trim() || asString(obj.title).trim() || 'Phase',
        state: asString(obj.state).trim() || undefined,
      };
    });

  const project = projectForDirectory(directory, projects);
  return {
    sessionId,
    sessionTitle: sessionId ? sessionId : 'Trigger run',
    projectId: project.projectId,
    projectName: project.projectName,
    projectDirectory: project.projectDirectory,
    runId: id,
    name,
    state,
    attempt,
    currentPhase: currentPhaseRaw || null,
    agentsTotal,
    agents,
    phases,
    createdAt,
    startedAt,
    endedAt,
  };
}

type DiskReadResult = { runs: RunInfo[]; issues: string[]; fsDenied: boolean };

async function readDiskRuns(projects: GuestProject[]): Promise<DiskReadResult> {
  const issues: string[] = [];
  const runs: RunInfo[] = [];
  try {
    let listed: { entries?: { name: string; kind: string }[] };
    try {
      listed = await host.listDir(DISK_DIR);
    } catch (err) {
      if (err instanceof HostRequestError && err.code === 'NOT_FOUND') {
        return { runs: [], issues: [], fsDenied: false };
      }
      throw err;
    }
    const files = (listed.entries ?? [])
      .filter((entry) => entry.kind === 'file' && DISK_FILE_RE.test(entry.name))
      .map((entry) => ({ name: entry.name, path: `${DISK_DIR}/${entry.name}` }));

    let parseErrors = 0;
    let missingFiles = 0;
    let driftFiles = 0;
    let badFiles = 0;

    await pool(files, DISK_CONCURRENCY, async (file) => {
      try {
        const res = await host.readFile(file.path);
        let parsed: unknown;
        try {
          parsed = JSON.parse(res.content);
        } catch {
          parseErrors += 1;
          return;
        }
        if (!parsed || typeof parsed !== 'object') {
          parseErrors += 1;
          return;
        }
        const record = parsed as DiskRunRecord;
        const version = asNumber(record.version);
        if (version !== null && version > FILE_VERSION_MAX) {
          driftFiles += 1;
          return;
        }
        const info = toDiskRunInfo(record, projects);
        if (!info) {
          badFiles += 1;
          return;
        }
        runs.push(info);
      } catch (err) {
        if (err instanceof HostRequestError && err.code === 'NOT_GRANTED') {
          throw err;
        }
        if (err instanceof HostRequestError && err.code === 'NOT_FOUND') {
          missingFiles += 1;
          return;
        }
        // oversized content / other read errors
        parseErrors += 1;
      }
    });

    if (parseErrors) issues.push(`${parseErrors} disk run file(s) couldn't be read/parsed`);
    if (missingFiles) issues.push(`${missingFiles} disk run file(s) went missing`);
    if (driftFiles) issues.push(`${driftFiles} disk run file(s) skipped (newer schema version)`);
    if (badFiles) issues.push(`${badFiles} disk run file(s) missing id`);
    return { runs, issues, fsDenied: false };
  } catch (err) {
    if (err instanceof HostRequestError && err.code === 'NOT_GRANTED') {
      return {
        runs: [],
        issues: ['Grant Flowdeck filesystem access (Settings → Extensions) to see trigger-started runs'],
        fsDenied: true,
      };
    }
    return { runs: [], issues: [`Disk runs couldn't be read (${errText(err)})`], fsDenied: false };
  }
}

async function loadRuns(): Promise<void> {
  if (loading) return;
  loading = true;
  actionNotice = null;
  switchRunNotice = null;
  updateBar();
  if (runs.length === 0) render(); // first load: show the spinner in place

  let projectFailures = 0;
  let sessionReadFailures = 0;
  let snapshotErrors = 0;
  let snapshotUnavailable = 0;
  let snapshotLoading = 0;

  try {
    const projectsSnap = await host.listProjects();
    const projects = projectsSnap.projects ?? [];
    const nextProjectDirs = new Map<string, string>();
    for (const project of projects) nextProjectDirs.set(project.id, project.directory || '');
    const refs: { session: GuestSessionRecord; project: GuestProject }[] = [];
    const nextLatestSession = new Map<string, string>();
    await pool(projects, CONCURRENCY, async (project) => {
      try {
        const snap = await host.listSessions(project.id);
        const sessions = snap.sessions ?? [];
        let best: GuestSessionRecord | null = null;
        for (const session of sessions) {
          refs.push({ session, project });
          if (!best || (session.updatedAt || session.createdAt || 0) > (best.updatedAt || best.createdAt || 0)) best = session;
        }
        if (best) nextLatestSession.set(project.id, best.id);
      } catch {
        projectFailures += 1;
      }
    });
    projectDirs = nextProjectDirs;
    projectLatestSession = nextLatestSession;

    const collected = new Map<string, RunInfo>();
    const apiDone = (async () => {
      await pool(refs, CONCURRENCY, async ({ session, project }) => {
        try {
          let offset = 0;
          for (;;) {
            const snap = await host.listWorkflowRuns(session.id, { runsOffset: offset });
            if (snap.state === 'error') {
              snapshotErrors += 1;
              return;
            }
            if (snap.state === 'unavailable') {
              snapshotUnavailable += 1;
              return;
            }
            if (snap.state === 'loading') {
              snapshotLoading += 1;
              return;
            }
            const page = snap.runs ?? [];
            for (const run of page) {
              collected.set(run.id, toRunInfo(run, session, project));
            }
            if (snap.complete) break;
            if (page.length === 0) {
              // An incomplete page that yielded nothing: count it, never fail silently.
              sessionReadFailures += 1;
              return;
            }
            offset += page.length;
            if (snap.runsTotal && offset > snap.runsTotal + 100) {
              sessionReadFailures += 1;
              return;
            }
          }
        } catch {
          sessionReadFailures += 1;
        }
      });
    })();

    const [diskResult] = await Promise.all([readDiskRuns(projects), apiDone]);

    // API entries win (live state); disk fills in what the API can't see.
    for (const run of diskResult.runs) {
      if (!collected.has(run.runId)) collected.set(run.runId, run);
    }

    runs = [...collected.values()].sort((a, b) => b.createdAt - a.createdAt);

    const issues: string[] = [];
    issues.push(...diskResult.issues);
    if (projectFailures) issues.push(`${projectFailures} project(s) couldn't be listed`);
    if (sessionReadFailures) issues.push(`${sessionReadFailures} session(s) couldn't be read`);
    if (snapshotErrors) issues.push(`${snapshotErrors} session(s) returned a read error`);
    if (snapshotUnavailable) issues.push(`${snapshotUnavailable} session(s) have workflows unavailable`);
    if (snapshotLoading) issues.push(`${snapshotLoading} session(s) still loading`);
    const hard = projectFailures + sessionReadFailures + snapshotErrors > 0;
    const fsDeniedOnly = diskResult.fsDenied && issues.length === diskResult.issues.length;
    loadNotice = issues.length === 0
      ? null
      : {
          tone: diskResult.fsDenied && fsDeniedOnly ? 'warning' : (hard ? 'error' : 'warning'),
          title: diskResult.fsDenied && fsDeniedOnly
            ? 'Filesystem access needed'
            : (hard ? "Couldn't load all workflow runs" : 'Some workflow runs may be missing'),
          body: issues.join(' · '),
          action: retryProps(),
        };

    try {
      const badgeCount = runs.filter(run => INCOMPLETE_STATES.has(run.state)).length;
      await host.setBadge(badgeCount > 0 ? badgeCount : null);
    } catch { /* badge is best-effort */ }
  } catch (err) {
    loadNotice = {
      tone: 'error',
      title: "Couldn't load workflow runs",
      body: errText(err),
      action: retryProps(),
    };
  } finally {
    loading = false;
    updateBar();
    render();
  }
}

function buildShell(): void {
  if (!document.getElementById('fd-style')) {
    const style = document.createElement('style');
    style.id = 'fd-style';
    style.textContent = PANEL_CSS;
    document.head.append(style);
  }

  const shell = document.createElement('div');
  shell.className = 'fd-shell';
  bannerSlot = document.createElement('div');
  bannerSlot.className = 'fd-banners';
  scroller = document.createElement('div');
  scroller.className = 'fd-scroll';
  const bar = document.createElement('div');
  bar.className = 'fd-bar';
  shell.append(bannerSlot, scroller, bar);
  root.replaceChildren(shell);

  refreshButton = mountButton(bar, {
    label: '↻ Refresh',
    variant: 'outline',
    size: 'sm',
    disabled: loading,
    onClick: () => void loadRuns(),
  });
  if (!isPhone) {
    mountButton(bar, {
      label: 'Open Workflows',
      variant: 'ghost',
      size: 'sm',
      onClick: () => void openWorkflows(),
    });
  }
}

host.onReady((context) => {
  applyHostReady(context, document.documentElement);
  currentDirectory = context.directory ?? currentDirectory;
  if (!mounted) {
    mounted = true;
    isPhone = context.device?.formFactor === 'phone';
    buildShell();
    void (async () => {
      await consumePendingOpenRun();
      await loadRuns();
    })();
  } else {
    render();
  }
});

host.onDirectory((directory) => {
  currentDirectory = directory ?? null;
  if (mounted) render();
});
