# Flowdeck

An OpenChamber extension that shows the status of all workflow runs across all projects.

## What it does

- Lists every registered project and its sessions
- Shows all workflow runs with state (running, completed, failed, etc.)
- Displays agent progress per run
- Click a run to open it in the Workflows panel

## Install

Add this folder in OpenChamber Settings → Extensions.

## Capabilities

- `sessions` — read project and session metadata
- `workflows` — read workflow run summaries and open runs

## Known limits

- Runs without a session (pure cron/webhook triggers) do not appear
- VS Code does not load extensions
