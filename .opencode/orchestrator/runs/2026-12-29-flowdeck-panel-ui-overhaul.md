# run: flowdeck-panel-ui-overhaul   status: done
request: Improve Flowdeck extension panel UI: richer grouped list, status icons/colors, workflow icon for panel, rail badge for incomplete workflows, runs grouped under workflow, workflow name → Workflows panel link, run name → run detail link, bottom bar with refresh + open workflows. — acceptance: all 8 requirements implemented, build passes (openchamber-guest-bundle + openchamber-guest-check), code reviewed with no blocking issues, verified at integration commit.
base: main @ 0444089

| id | kind | status | complexity | model | session | worktree/branch | validated_commit | rounds | depends_on |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| t1 | implementation | validated | normal | session-default | ses_d3e1f9f00ffexNli3JxTD3oDfS | flowdeck-t1-panel-ui / t1-panel-ui | 7d8f183 | 2 | — |
| t2 | verification | validated | normal | session-default | ses_d3dd7b126ffeHHm04u3WpUJBRf | flowdeck-t2-verify / t2-verify | 7d8f183 | 0 | t1 |
| t3 | implementation | validated | normal | session-default | ses_d3da928edffeRXEJrPVI0wk9UX | flowdeck-t3-disk-runs / t3-disk-runs | 26599da (pre-conflict db638c0) | 2 | — |

## Decisions

- 2026-12-29: t3 merge conflict (b2e2977 on main touched same panel files) resolved in t3 worktree by merging b2e2977 into t3-disk-runs, preserving both feature sets, regenerating main.js. Resolution commit 26599da reviewed (approve) + guest-check pass; integrated as 16521cf. (rejected: hand-merging minified bundle — regenerated from resolved main.ts)
- 2026-12-29: t3 integration 16521cf merged to main; t2+t3 worktrees/branches removed. Simplification pass not run (no remaining in-scope risk flagged; defer).

- 2026-12-29: t3 quality gate: request-changes (1 blocking — listDir NOT_FOUND on missing workflow-runs dir produced persistent warning; fixed by inner catch returning empty/no-issue). Re-review approved. Validated commit db638c0 (guest-check exit 0).
- 2026-12-29: t3 = disk-read merge for full run history (user chose via card "Read run files from disk"). Add `openchamber.contributes.filesystem: ["~/.config/openchamber/workflow-runs/*.json"]`, panel reads run files via host.listDir+readFile and merges with session API results (API entry wins on run-id conflict); orphan (parentSessionId null) runs shown but click → informative banner (host openWorkflowRun filter blocks them); NOT_GRANTED → banner asking re-approval, fall back to API-only. (rejected: API-only + notice — shows ~7 of 262 runs; rejected: upstream request only — no immediate fix)
- 2026-12-29: Root cause of missing runs: host workflow-reads endpoint filters `run.parentSessionId === sessionId` — trigger/webhook/scheduled runs (parentSessionId null) are invisible to ALL guest APIs; 255 of 262 runs on disk are orphaned. Not a panel bug (panel correctly renders everything the API returns). Evidence: app.asar workflow-reads handler + run-file census.
- 2026-12-29: Simplification pass deferred until t3 integrates — one pass over the full delta (base..final HEAD) instead of two partial passes. main pushed to origin at bcbf6b1 (includes t1 merge + ledger).
- 2026-12-29: End-to-end verification at integration commit satisfied by t2's ACCEPT evidence — `git diff 7d8f183 d0eea0c --stat` shows only the ledger file differs (integration tree == verified snapshot for all shipped content), guest-check exit 0 at d0eea0c. (rejected: dispatch a duplicate verification pass — no content delta to verify)
- 2026-12-29: Integration merge d0eea0c (no-ff) of validated 7d8f183 into main; conflict-free; t1 worktree + branch removed after moving the implementer session back to the main checkout first (its worktree .opencode/ harness metadata was the only untracked content).
- 2026-12-29: t1 quality-gate round 1 = request-changes (reviewer ses_d3df0d10cffevDj8b4XXQDyDB3). Blocking: loading-snapshot/incomplete-page swallowing could render false "No workflow runs"; rework = loading counter + incomplete-page failure counting + Map dedup + header keydown stopPropagation. Skipped reviewer suggestions 2 (setBadge null in outer catch) and 4 (stale banner) as follow-ups. All 8 requirements met, security clean (no innerHTML), bundle matches source.
- 2026-12-29: Group runs by run.name (grouped per project+name). — run.name == savedName in 100% of 260 stored runs; guest summaries exclude savedName so it's the only viable key; host's own workflowOfRun uses savedName ?? name. (rejected: group by savedName — unavailable to guests; group by session — user asked for workflow grouping)
- 2026-12-29: Run name click → host.openWorkflowRun(sessionId, runId) (unchanged from current). — user explicitly chose this over openSession. (rejected: openSession — user decision)
- 2026-12-29: Bottom bar = refresh + open Workflows panel only. — user decision.
- 2026-12-29: Status style = glyph (leading text) + colored badge (tone). — user decision; emoji render color-independent, so badge tone carries the theme color.
- 2026-12-29: Rail badge = count of unfinished runs (running, awaiting-approval, waiting). — user decision on semantics; platform limit: memory-only, cleared when panel opens, recomputed on load, stale while closed, absent until first open each app run; panel-scope badge accepted as recommended default (user approved plan without explicit badge choice).
- 2026-12-29: Badge count passes null (not 0) at zero unfinished runs. — host clamps 0..999 and doesn't document 0 as hidden; null is the documented clear.
- 2026-12-29: Panel-scoped badge approach (no background/statusSection contribution). — minimal scope; user approved plan.
- 2026-12-29: Cross-project runs stay visible but catch HOST_REJECTED with a visible banner. — openWorkflowRun rejects runs outside current project's scope; hiding them would lose the cross-project overview feature.
- 2026-12-29: Phone (ready.device.formFactor === 'phone') hides/disables openSurface('workflows') calls. — workflows surface is UNSUPPORTED on phone; openWorkflowRun itself opens the Workflows tab on phone and is fine.
- 2026-12-29: Single custom listbox rendering (not one mountList per group). — mountList has no header item type and N instances fragment keyboard navigation/ARIA; custom single listbox with injected CSS using host theme tokens.
- 2026-12-29: Load path parallelized with small concurrency cap, full run paging via runsOffset until complete, snapshot error/unavailable → banner, re-entrancy guard, in-place updates preserving scroll/focus. — rubber-duck findings on N+1 serial scan, 100-run page cap, silent error states, refresh race.
- 2026-12-29: stateTone returns valid Tone only ('default' removed). — 'default' is not a Tone; applyTone wrote data-tone="default" which matched no CSS rule.
- 2026-12-29: Panel icon: package.json openchamber.icon "git-merge" → "flow-chart". — flow-chart is the Workflows panel's own icon; Remixicon kebab name accepted by manifest.
- 2026-12-29: t2 is verification with per-requirement evidence (build+guest-check, code trace of all 8 requirements, link-error/tone/paging checks); host-visual items flagged for manual check. — rubber-duck: t2 as originally worded was unverifiable.

## Findings & risks
- Guest run summaries (SDK GuestWorkflowRun) have NO savedName/workflow id: fields = id, sessionId, name, description, state, attempt, createdAt, startedAt, endedAt, currentPhase, phases, agents, agentsTotal.
- run.name == savedName in 100% of 260 stored runs in ~/.config/openchamber/workflow-runs (4 distinct workflows). run.name is agent-written (SDK doc) and truncated to 64 chars; grouping key is a heuristic, mitigated by scoping groups per project.
- openWorkflowRun requires the run be in scope of both the frame and the visible Workflows panel; cross-project runs return HOST_REJECTED (WORKFLOW_RUNS.md).
- openSurface('workflows') is UNSUPPORTED on phone (not in phone workspace-tab allowlist); host allowlist verified in app bundle = [diff, walkthrough, file, context, chat, browser, git, pr, notes, terminal, workflows, subagents, pages].
- Badge: memory-only useGuestBadgeStore; opening panel clears it; no always-on guest runtime. setBadge(count) clamps 0..999; null clears.
- Guest run schema caps: 100 runs/page (runsOffset paging), 100 agents (compare agents.length to agentsTotal), 100 phases, name 64 chars, description 500.
- SDK ui kit: mountList has leading (textContent only — no SVG), subtitle, meta, badge{label,tone}; tones = neutral|primary|success|warning|error|info. No header/section item type. mountBanner, mountEmpty, mountSpinner, mountText, mountButton available. CSS injected by ensureStyle in ui/dom.js.
- index.html has no viewport meta (check: it's a bare shell with #root + main.js).
- Build: node_modules/.bin/openchamber-guest-bundle panel/main.ts panel/main.js (browser IIFE, minified). No package-lock.json; node_modules present, untracked by .gitignore (which lists node_modules/, .DS_Store, bun.lockb).
- .opencode/ is NOT gitignored — ledger is tracked and must be committed with explicit paths (never git add -A; .opencode/.modelselect-cache/ is untracked cache noise, exclude).
- Run data dir: ~/.config/openchamber/workflow-runs/ (wf_*.json, 260 files). DIRECTORY_NAME="workflow-runs".
- host.openSession(sessionId, options?) exists but is NOT used per user decision (run detail, not session chat).
- Host workflow-reads endpoint (app.asar): `runs = deps.list({sessionId}).filter(run => run.parentSessionId === sessionId && !isUnderNodesRoot(run.directory))` — session-scoped ONLY. Same filter on operation "open" → openWorkflowRun(orphanRun) → NOT_FOUND.
- Run-file census: 262 runs, only 7 have parentSessionId (daily 2/114, merge 4/81, sentry 1/24, enable-free-models 0/43). Orphan runs = webhook/scheduled/trigger origin.
- Guest file API: relative path = `files` capability (project); `/…` or `~/…` = `filesystem` capability, must match `contributes.filesystem` globs (1–16, start with / or ~/). readFile content cap 2,000,000 chars. Manifest key: `openchamber.contributes.filesystem`.
- Run files on disk carry full records: id, name, savedName, state, attempt, createdAt/startedAt/endedAt, currentPhase, phases, agents, agentsStarted, directory, parentSessionId, version (FILE_VERSION=2, MAX_FINISHED_PER_WORKFLOW=500).
