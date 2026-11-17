/**
 * Config defaults and normalization.
 *
 * resolveConfig never throws. A bad value falls back to its default and leaves
 * one warning string in config.warnings, so a typo in the profile patch can
 * never stop the plugin from loading.
 */

import { homedir } from 'node:os'

export const DEFAULTS = Object.freeze({
  enabled: true,
  contractInPrompt: true,
  minChars: 280,
  ollama: Object.freeze({
    url: 'http://127.0.0.1:11434',
    model: 'qwen3:4b',
    timeoutMs: 45000,
    numCtx: 4096,
    numPredict: 96,
    think: false,
  }),
  policy: Object.freeze({
    maxRewritesPerTurn: 1,
    requireQwen: true,
    fallbackToLexical: false,
    maxEvidenceQuotes: 3,
    maxMessageChars: 1200,
  }),
  tool: Object.freeze({ enabled: false }),
  essay: Object.freeze({
    /** Inject the pre-generation brief when a user asks for an essay. */
    enabled: true,
    /** Tic kinds checked at turn end for an essay (one guide call each). */
    checkGroups: 4,
    /** Most tic kinds the brief tells the model to self-check. */
    promptGroups: 4,
    /** Middle of the accepted reading band for an essay (Flesch-Kincaid). */
    readingGrade: 7.5,
    /** Steer when the estimate falls this far below or above the middle. */
    readingTolerance: 0.5,
    /** Enforce the grade target in essay turns. */
    readingCheck: true,
  }),
  logPath: '~/.dsh/logs/tics-guard.jsonl',
})

/** Expand one leading ~ to the home directory. */
export function expandHome(path, home = homedir()) {
  if (typeof path !== 'string') return path
  if (path === '~') return home
  if (path.startsWith('~/')) return `${home}${path.slice(1)}`
  return path
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readBool(value, key, fallback, warnings) {
  if (value === undefined) return fallback
  if (typeof value === 'boolean') return value
  warnings.push(`${key} must be a boolean; using ${fallback}`)
  return fallback
}

function readString(value, key, fallback, warnings, { allowEmpty = false } = {}) {
  if (value === undefined) return fallback
  if (typeof value !== 'string') {
    warnings.push(`${key} must be a string; using the default`)
    return fallback
  }
  const trimmed = value.trim()
  if (trimmed === '' && !allowEmpty) {
    warnings.push(`${key} must not be empty; using the default`)
    return fallback
  }
  return trimmed
}

function readNumber(value, key, fallback, warnings, { min, max, integer = false } = {}) {
  if (value === undefined) return fallback
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number)) {
    warnings.push(`${key} must be a finite number; using ${fallback}`)
    return fallback
  }
  let result = integer ? Math.round(number) : number
  if (result < min) {
    warnings.push(`${key} must be at least ${min}; clamped`)
    result = min
  }
  if (result > max) {
    warnings.push(`${key} must be at most ${max}; clamped`)
    result = max
  }
  return result
}

/**
 * Deep-merge a partial user config over the defaults.
 * @param {unknown} raw config from the loader row, possibly absent or partial
 * @returns {object} a complete config with a warnings string array
 */
export function resolveConfig(raw) {
  const warnings = []
  let input = {}
  if (raw === undefined || raw === null) {
    input = {}
  } else if (isObject(raw)) {
    input = raw
  } else {
    warnings.push('config must be an object; using the defaults')
  }

  const ollamaRaw = input.ollama
  const ollama = isObject(ollamaRaw) ? ollamaRaw : {}
  if (ollamaRaw !== undefined && !isObject(ollamaRaw)) {
    warnings.push('ollama must be an object; using the defaults')
  }

  const policyRaw = input.policy
  const policy = isObject(policyRaw) ? policyRaw : {}
  if (policyRaw !== undefined && !isObject(policyRaw)) {
    warnings.push('policy must be an object; using the defaults')
  }

  const toolRaw = input.tool
  const tool = isObject(toolRaw) ? toolRaw : {}
  if (toolRaw !== undefined && !isObject(toolRaw)) {
    warnings.push('tool must be an object; using the defaults')
  }

  const essayRaw = input.essay
  const essay = isObject(essayRaw) ? essayRaw : {}
  if (essayRaw !== undefined && !isObject(essayRaw)) {
    warnings.push('essay must be an object; using the defaults')
  }

  const logPathRaw = readString(input.logPath, 'logPath', DEFAULTS.logPath, warnings)

  return {
    enabled: readBool(input.enabled, 'enabled', DEFAULTS.enabled, warnings),
    contractInPrompt: readBool(input.contractInPrompt, 'contractInPrompt', DEFAULTS.contractInPrompt, warnings),
    minChars: readNumber(input.minChars, 'minChars', DEFAULTS.minChars, warnings, {
      min: 0, max: 1000000, integer: true,
    }),
    ollama: {
      url: readString(ollama.url, 'ollama.url', DEFAULTS.ollama.url, warnings),
      model: readString(ollama.model, 'ollama.model', DEFAULTS.ollama.model, warnings),
      timeoutMs: readNumber(ollama.timeoutMs, 'ollama.timeoutMs', DEFAULTS.ollama.timeoutMs, warnings, {
        min: 1000, max: 300000, integer: true,
      }),
      numCtx: readNumber(ollama.numCtx, 'ollama.numCtx', DEFAULTS.ollama.numCtx, warnings, {
        min: 512, max: 131072, integer: true,
      }),
      numPredict: readNumber(ollama.numPredict, 'ollama.numPredict', DEFAULTS.ollama.numPredict, warnings, {
        min: 16, max: 4096, integer: true,
      }),
      think: readBool(ollama.think, 'ollama.think', DEFAULTS.ollama.think, warnings),
    },
    policy: {
      maxRewritesPerTurn: readNumber(policy.maxRewritesPerTurn, 'policy.maxRewritesPerTurn',
        DEFAULTS.policy.maxRewritesPerTurn, warnings, { min: 0, max: 10, integer: true }),
      requireQwen: readBool(policy.requireQwen, 'policy.requireQwen', DEFAULTS.policy.requireQwen, warnings),
      fallbackToLexical: readBool(policy.fallbackToLexical, 'policy.fallbackToLexical',
        DEFAULTS.policy.fallbackToLexical, warnings),
      maxEvidenceQuotes: readNumber(policy.maxEvidenceQuotes, 'policy.maxEvidenceQuotes',
        DEFAULTS.policy.maxEvidenceQuotes, warnings, { min: 0, max: 10, integer: true }),
      maxMessageChars: readNumber(policy.maxMessageChars, 'policy.maxMessageChars',
        DEFAULTS.policy.maxMessageChars, warnings, { min: 200, max: 8000, integer: true }),
    },
    tool: {
      enabled: readBool(tool.enabled, 'tool.enabled', DEFAULTS.tool.enabled, warnings),
    },
    essay: {
      enabled: readBool(essay.enabled, 'essay.enabled', DEFAULTS.essay.enabled, warnings),
      checkGroups: readNumber(essay.checkGroups, 'essay.checkGroups',
        DEFAULTS.essay.checkGroups, warnings, { min: 1, max: 8, integer: true }),
      promptGroups: readNumber(essay.promptGroups, 'essay.promptGroups',
        DEFAULTS.essay.promptGroups, warnings, { min: 1, max: 10, integer: true }),
      readingGrade: readNumber(essay.readingGrade, 'essay.readingGrade',
        DEFAULTS.essay.readingGrade, warnings, { min: 1, max: 20 }),
      readingTolerance: readNumber(essay.readingTolerance, 'essay.readingTolerance',
        DEFAULTS.essay.readingTolerance, warnings, { min: 0, max: 8 }),
      readingCheck: readBool(essay.readingCheck, 'essay.readingCheck', DEFAULTS.essay.readingCheck, warnings),
    },
    logPath: expandHome(logPathRaw),
    warnings,
  }
}
