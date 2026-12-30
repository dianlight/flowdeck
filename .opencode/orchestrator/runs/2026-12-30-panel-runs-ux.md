# run: panel-runs-ux   status: active
request: (1) show latest 10 executions per workflow group with "Show 10 more" link to reveal 10 more; (2) workflow name must have a red badge if the last run has errors; (3) open runs started from triggers too — all runs open inline in Flowdeck, and when host workflow open is possible show a link to open in host Workflows (reusing existing HOST_REJECTED/switch-project handling). — acceptance: all 3 requirements implemented; build passes (openchamber-guest-bundle + openchamber-guest-check); code review no blocking issues; verified at integration commit.
base: main @ 3b4451d

| id | kind | status | complexity | model | session | worktree/branch | validated_commit | rounds | depends_on |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| t1 | implementation | pending | normal | session-default | pending | pending | — | 0 | — |
| t2 | verification | pending | normal | session-default | pending | pending | — | 0 | t1 |

## Decisions
- 2026-12-30: (1) confirmed by user: each workflow group shows latest 10 runs by default; "Show 10 more" reveals next 10 (repeat), not inline expansion meaning.
- 2026-12-30: (2) red badge on workflow name when latest run in group has errors/failed state (newest run by createdAt).
- 2026-12-30: (3) confirmed by user: all runs open inline in Flowdeck; inline detail includes "Open in Workflows" link when host open is possible (sessionId present). Trigger/orphan runs show detail but no host-open link. Host API cannot openWorkflowRun for orphan runs (parentSessionId null; host filters run.parentSessionId===sessionId).
- 2026-12-30: Single implementation task (overlapping same file/surface). No research task needed (constraints known from prior run).

## Findings & risks
- openWorkflowRun requires sessionId and host scope (parentSessionId===sessionId). Orphan trigger runs cannot be opened via host API.
- Disk records contain rich fields (phases, agents, logs, result, steps, description) usable for inline detail; API summaries may be thinner.
- Keep existing behaviors: collapse groups, refresh in place, keyboard nav, phone handling, badge count, switch-project flow for HOST_REJECTED session runs.
