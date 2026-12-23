# agh-claude-preset

Claude Code behavioral preset for AGH.

It ports Claude Code's behavioral system prompt onto AGH: the persona text, the
`glob` / `grep` search discipline, the plan-mode structure and the 9-section
compaction instruction. AGH's own sandbox policy, approval prompt, extended tools and
runtime context are left intact.

## What it registers

| Surface | Name | Purpose |
| --- | --- | --- |
| `hooks` | `context` | Contributes `claude-code:persona` (takes over the harness identity section slot) and `claude-code:search-guidance`. |
| `tools` | `claude_preset_status` | Read-only: mode, config path, payload sizes, ported description count. |
| `tools` | `claude_preset_prompt` | Read-only: returns the `persona`, `search`, `plan` or `compaction` payload. |
| `tools` | `claude_preset_tool_description` | Read-only: returns the Claude Code description ported for one tool name. |
| `tools` | `claude_preset_mode` | Switches the preset between `claude` (default) and `off` for the profile. |
| `skills` | `claude-code-preset` | Usage, switching and the known limits. |

## Install

```bash
agh plugins add ./agh-claude-preset --yes
```

Or pack it first and add the archive:

```bash
agh plugins pack ./agh-claude-preset agh-claude-preset.tgz
agh plugins add agh-claude-preset.tgz --yes
```

Start a new session afterwards so the prompt sections are composed with the preset in
place.

## Switch it per profile

```jsonc
// $AGH_HOME/claude-preset/config.json   (default ~/.agh/claude-preset/config.json)
{ "mode": "claude" } // or "off"
```

The same file is written by `claude_preset_mode`, atomically (temp file + rename). An
unreadable or missing file means the default `claude` mode; the `context` hook never
throws, so a broken config cannot block a turn.

## Known limits

- **No per-tool description override.** The upstream bundle shadowed the descriptions of
  11 built-in tools per agent scope. AGH exposes no such surface, so the ported
  descriptions are read through `claude_preset_tool_description` instead. The built-in
  tool descriptions are unchanged.
- **No pluggable compaction engine.** Upstream replaced the compaction engine inside an
  isolated group. AGH has no equivalent plugin surface; the 9-section instruction is
  available as a payload (`claude_preset_prompt` with `name: "compaction"`), not as a
  replacement engine.
- **No agent-preset roster entry.** The upstream plugin was selected from a preset
  dropdown. Here the per-profile mode switch replaces it.
- **`bash` / `pwsh` collapse onto `shell`.** AGH has a single shell tool, so the two
  upstream descriptions map onto one entry; sandbox and escalation rules still come from
  the host.

## License

MIT. Prompt text adapted from Claude Code v2.1.329 (`claude-code-system-prompts`), with
tool names mapped to AGH equivalents and capabilities AGH does not expose removed.
