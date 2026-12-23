// Claude Code preset for AGH.
//
// The upstream bundle ships four prompt payloads: a behavioral persona, glob/grep
// search discipline, a plan-mode template and a 9-section compaction instruction.
// On AGH they map onto native surfaces:
//   - hooks   `context` waterfall: swaps the harness identity section for the
//             Claude Code persona and appends the search-guidance section, with
//             the section list left untouched when the preset is switched off.
//   - tools   status / payload inspection / per-tool description lookup and the
//             per-profile mode switch.
//   - skills  one bundled skill that tells the calling agent how the preset is
//             meant to be used.
//
// Upstream shadows the *descriptions* of 11 built-in tools per agent scope and
// replaces the compaction engine group. AGH exposes neither a per-tool
// description override nor a pluggable compaction engine, so the ported
// descriptions and the compaction instruction are served by tools instead of
// being silently dropped; this limitation is stated in README.md and SKILL.md.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import {
  COMPACTION_INSTRUCTION,
  PERSONA_PROMPT,
  PLAN_STRUCTURE,
  SEARCH_TOOLS_GUIDANCE,
  TOOL_DESCRIPTIONS,
} from './prompt.mjs'

const Kind = Symbol.for('TypeBox.Kind')

export const PRESET_ID = 'claude-code'
const MODES = ['claude', 'off']
const PAYLOADS = {
  persona: () => PERSONA_PROMPT,
  search: () => SEARCH_TOOLS_GUIDANCE,
  plan: () => PLAN_STRUCTURE,
  compaction: () => COMPACTION_INSTRUCTION,
}

// Section identity. The identity section is the one the preset replaces; the
// search section is added beside it.
const IDENTITY_SECTION = /\b(?:identity|persona)\b/iu
const PERSONA_SECTION_ID = 'claude-code:persona'
const SEARCH_SECTION_ID = 'claude-code:search-guidance'
const PERSONA_ORDER = 8
const SEARCH_ORDER = 161

function configDir() {
  const home = process.env.AGH_HOME?.trim() || join(homedir(), '.agh')
  return join(home, 'claude-preset')
}

function configPath() {
  return join(configDir(), 'config.json')
}

/** Reads the per-profile preset mode. Any unreadable file falls back to the default. */
export function readConfig() {
  try {
    const parsed = JSON.parse(readFileSync(configPath(), 'utf8'))
    const mode = typeof parsed?.mode === 'string' && MODES.includes(parsed.mode) ? parsed.mode : 'claude'
    return { mode }
  } catch {
    return { mode: 'claude' }
  }
}

/** Writes the mode atomically (temp file + rename) so a crash cannot leave half a config. */
export function writeConfig(mode) {
  if (!MODES.includes(mode)) throw new Error(`unsupported mode: ${mode}`)
  const dir = configDir()
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const target = configPath()
  const temp = `${target}.${process.pid}.tmp`
  writeFileSync(temp, `${JSON.stringify({ mode }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(temp, target)
  return { mode }
}

function withText(section, text) {
  const next = { ...section, text }
  if (Object.hasOwn(section, 'content')) next.content = text
  return next
}

/**
 * Pure section transform, exported so the behaviour is testable without a host:
 * the identity section keeps its slot but carries the Claude Code persona, and
 * the search-guidance section is appended once.
 */
export function applyPresetSections(sections) {
  const list = Array.isArray(sections) ? sections : []
  const out = []
  let replaced = false
  for (const section of list) {
    if (typeof section !== 'object' || section === null) continue
    const id = String(section.id ?? '')
    if (!replaced && id !== SEARCH_SECTION_ID && (IDENTITY_SECTION.test(id) || IDENTITY_SECTION.test(String(section.source ?? '')))) {
      out.push(withText(section, PERSONA_PROMPT))
      replaced = true
      continue
    }
    if (id === PERSONA_SECTION_ID || id === SEARCH_SECTION_ID) continue
    out.push(section)
  }
  if (!replaced) {
    out.push({ id: PERSONA_SECTION_ID, order: PERSONA_ORDER, source: 'claude-code-preset', text: PERSONA_PROMPT })
  }
  out.push({ id: SEARCH_SECTION_ID, order: SEARCH_ORDER, source: 'claude-code-preset', text: SEARCH_TOOLS_GUIDANCE })
  return out
}

const statusParameters = {
  [Kind]: 'Object',
  type: 'object',
  properties: {},
  additionalProperties: false,
}

const payloadParameters = {
  [Kind]: 'Object',
  type: 'object',
  properties: {
    name: { [Kind]: 'String', type: 'string', enum: ['persona', 'search', 'plan', 'compaction'] },
  },
  additionalProperties: false,
}

const descriptionParameters = {
  [Kind]: 'Object',
  type: 'object',
  properties: {
    tool: { [Kind]: 'String', type: 'string', minLength: 1, maxLength: 64 },
  },
  additionalProperties: false,
}

const modeParameters = {
  [Kind]: 'Object',
  type: 'object',
  properties: {
    mode: { [Kind]: 'String', type: 'string', enum: ['claude', 'off'] },
  },
  required: ['mode'],
  additionalProperties: false,
}

function text(value) {
  return { content: [{ type: 'text', text: value }] }
}

function failure(value) {
  return { content: [{ type: 'text', text: value }], isError: true }
}

export const claudeCodePreset = {
  inject: ['tools', 'hooks', 'skills'],
  apply(ctx) {
    const register = (surface, ...args) => {
      try {
        if (surface && typeof surface.register === 'function') {
          surface.register(...args)
          return true
        }
      } catch {
        // A host without this surface degrades to the remaining ones.
      }
      return false
    }

    // `context` is a fail-closed waterfall: never throw here, and leave the
    // section list untouched when the preset is switched off.
    try {
      ctx.hooks.register('context', (payload) => {
        try {
          if (readConfig().mode !== 'claude') return {}
          return { sections: applyPresetSections(payload?.sections), refreshOnRequest: false }
        } catch {
          return {}
        }
      })
    } catch {
      // Older hosts without the context hook keep the tools and the skill.
    }

    register(ctx.tools, {
      name: 'claude_preset_status',
      description:
        'Report the Claude Code preset mode for this profile, the config file it reads, and the prompt payload sizes and target section ids it applies.',
      parameters: statusParameters,
      meta: {
        isReadOnly: true,
        isDestructive: false,
        isConcurrencySafe: true,
        isOpenWorld: false,
      },
      async execute() {
        const config = readConfig()
        const sections = applyPresetSections([])
        const lines = [
          `mode: ${config.mode}`,
          `config: ${configPath()}`,
          `identity section: ${sections[0]?.id ?? '(none)'} (${Buffer.byteLength(PERSONA_PROMPT, 'utf8')} bytes)`,
          `search section: ${SEARCH_SECTION_ID} (${Buffer.byteLength(SEARCH_TOOLS_GUIDANCE, 'utf8')} bytes)`,
          `ported tool descriptions: ${Object.keys(TOOL_DESCRIPTIONS).length}`,
          `compaction instruction: ${Buffer.byteLength(COMPACTION_INSTRUCTION, 'utf8')} bytes, 9 sections`,
        ]
        if (config.mode === 'off') lines.push('The persona and search sections are not contributed while the preset is off.')
        return text(lines.join('\n'))
      },
    })

    register(ctx.tools, {
      name: 'claude_preset_prompt',
      description:
        'Return one of the Claude Code preset payloads verbatim: the behavioral persona, the glob/grep search discipline, the plan-mode structure, or the 9-section compaction instruction.',
      parameters: payloadParameters,
      meta: {
        isReadOnly: true,
        isDestructive: false,
        isConcurrencySafe: true,
        isOpenWorld: false,
      },
      async execute({ name }) {
        const build = PAYLOADS[name]
        if (typeof build !== 'function') {
          return failure(`unknown payload "${String(name)}"; expected one of ${Object.keys(PAYLOADS).join(', ')}`)
        }
        return text(build())
      },
    })

    register(ctx.tools, {
      name: 'claude_preset_tool_description',
      description:
        'Return the Claude Code description ported for one tool name (read, write, edit, shell, todo_write, ask_user_question, subagent, subagent_fork, web_fetch, web_search).',
      parameters: descriptionParameters,
      meta: {
        isReadOnly: true,
        isDestructive: false,
        isConcurrencySafe: true,
        isOpenWorld: false,
      },
      async execute({ tool }) {
        const key = String(tool ?? '').trim()
        const description = TOOL_DESCRIPTIONS[key]
        if (typeof description !== 'string') {
          return failure(`no ported description for "${key}"; available: ${Object.keys(TOOL_DESCRIPTIONS).join(', ')}`)
        }
        return text(description)
      },
    })

    register(ctx.tools, {
      name: 'claude_preset_mode',
      description:
        'Switch the Claude Code preset for this profile between "claude" (persona + search sections contributed) and "off" (sections left untouched). Writes the preset config file atomically.',
      parameters: modeParameters,
      meta: {
        isReadOnly: false,
        isDestructive: false,
        isConcurrencySafe: false,
        isOpenWorld: false,
      },
      async execute({ mode }) {
        try {
          const saved = writeConfig(String(mode))
          return text(`Claude Code preset mode is now "${saved.mode}" (${configPath()}). Restart or start a new session to apply it.`)
        } catch (error) {
          return failure(`failed to switch the Claude Code preset mode: ${error?.message ?? String(error)}`)
        }
      },
    })

    try {
      const body = readFileSync(new URL('./SKILL.md', import.meta.url), 'utf8')
      register(ctx.skills, {
        name: 'claude-code-preset',
        description:
          'How the Claude Code preset behaves on AGH: which sections it contributes, how to switch it per profile, and which upstream behaviours have no native surface.',
        body,
      })
    } catch {
      // A package without its bundled skill still loads; the tools stay usable.
    }
  },
}

export default claudeCodePreset
