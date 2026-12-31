# run: panel-runs-ux   status: done
request: (1) show latest 10 executions per workflow group with "Show 10 more" link to reveal 10 more; (2) workflow name must have a red badge if the last run has errors; (3) open runs started from triggers too — all runs open inline in Flowdeck, and when host workflow open is possible show a link to open in host Workflows (reusing existing HOST_REJECTED/switch-project handling). — acceptance: all 3 requirements implemented; build passes (openchamber-guest-bundle + openchamber-guest-check); code review no blocking issues; verified at integration commit.
base: main @ 3b4451d

| id | kind | status | complexity | model | session | worktree/branch | validated_commit | rounds | depends_on |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| t1 | implementation | validated | normal | session-default | ses_d39546153ffemx7kb5HlqYXP0z | flowdeck-t1-panel-runs-ux / t1-panel-runs-ux | 1d846cd | 2 | — |
| t2 | verification | skipped | normal | session-default | — | — | — | 0 | t1 |

## Decisions

- 2026-12-30: t2 skipped as separate task; acceptance covered by code review (2 rounds: 1 real blocking focus-loss fix, 1 stale false-positive re-review corrected) + guest-check at commit and integration. (rejected: dispatch separate t2 verification sub-agent — redundant given reviewer evidence and no host-runtime automation)
- 2026-12-30: t1 validated at 1d846cd (guest-check exit 0). Integrated as e513d82 (no-ff merge, clean). Worktree removed. Pushed to origin/main.
- 2026-12-30: (1) confirmed by user: each workflow group shows latest 10 runs by default; "Show 10 more" reveals next 10 (repeat), not inline expansion meaning.
- 2026-12-30: (2) red badge on workflow name when latest run in group has errors/failed state (newest run by createdAt).
- 2026-12-30: (3) confirmed by user: all runs open inline in Flowdeck; inline detail includes "Open in Workflows" link when host open is possible (sessionId present). Trigger/orphan runs show detail but no host-open link. Host API cannot openWorkflowRun for orphan runs (parentSessionId null; host filters run.parentSessionId===sessionId).
- 2026-12-30: Single implementation task (overlapping same file/surface). No research task needed (constraints known from prior run).

## Findings & risks
- Review found real a11y/focus bug: opening detail after row click left focus on removed list node because `hadFocus` gate skipped focusing Back button; fixed by focusing Back unconditionally.
- Sub-agent model availability was unstable (freemodel/gpt-6-astra unavailable, later openrouter/z-ai/glm-5.3:free); same session eventually completed commit when model recovered.

- openWorkflowRun requires sessionId and host scope (parentSessionId===sessionId). Orphan trigger runs cannot be opened via host API.
- Disk records contain rich fields (phases, agents, logs, result, steps, description) usable for inline detail; API summaries may be thinner.
- Keep existing behaviors: collapse groups, refresh in place, keyboard nav, phone handling, badge count, switch-project flow for HOST_REJECTED session runs.
