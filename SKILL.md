---
name: claude-code-preset
description: How the Claude Code preset contributes persona and search prompt sections on AGH, how to switch it per profile, and which upstream behaviours have no native surface.
---

# Claude Code preset

The preset ports Claude Code's behavioral system prompt onto AGH. It contributes two
prompt sections through the `context` hook and exposes the remaining payloads as
read-only tools.

## What is contributed

- `claude-code:persona` — the Claude Code behavioral prompt (task handling, code style,
  careful execution, delivery, communication, safety boundaries). It takes over the
  harness identity section's slot when one is present; otherwise it is added at order 8.
- `claude-code:search-guidance` — `glob` / `grep` discipline, added at order 161 so it
  sits next to the other tool sections.

Both sections are plain text. Nothing in them grants a tool permission, and the runtime
context, sandbox policy and approval prompt for the session still apply.

## Payloads you can read

| Tool | Payload |
| --- | --- |
| `claude_preset_prompt` with `name: "persona"` | behavioral persona |
| `claude_preset_prompt` with `name: "search"` | `glob` / `grep` discipline |
| `claude_preset_prompt` with `name: "plan"` | plan-mode structure |
| `claude_preset_prompt` with `name: "compaction"` | 9-section compaction instruction |
| `claude_preset_tool_description` | Claude Code description ported for one tool name |
| `claude_preset_status` | current mode, config path and payload sizes |

## Switching it

- `claude_preset_mode` with `mode: "off"` stops contributing both sections for the
  profile; `mode: "claude"` (default) turns them back on.
- The mode lives in `$AGH_HOME/claude-preset/config.json` (default
  `~/.agh/claude-preset/config.json`) and is written atomically.
- Take effect on the next session; a running turn keeps the sections it started with.

## Known limits

- AGH has no per-tool description override surface, so the 11 ported tool descriptions
  are served by `claude_preset_tool_description` instead of shadowing the built-in
  tools. Do not assume the built-in `read` / `edit` / `grep` descriptions changed.
- AGH has no pluggable compaction engine surface. The 9-section instruction is available
  as a payload; it is not installed as the compaction engine. Pass it as
  `customInstructions` through the host's compaction settings when you need it.
- The upstream agent-preset roster entry has no AGH equivalent; the mode switch above is
  the per-profile replacement.
