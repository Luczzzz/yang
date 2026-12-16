## Agent skills

### Issue tracker

Issues live as markdown files under `.scratch/<feature>/` in this repo. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Subagent routing

- `code-review` skill: spawn its review sub-agents with `Agent` `agent: "review"` (one per axis, in parallel, foreground).
- `research` tasks: delegate the reading legwork to a background `Agent` with `agent: "explore"`.

### Commits

Commit messages are written in Chinese (简体中文).
