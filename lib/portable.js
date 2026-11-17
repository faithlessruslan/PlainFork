/**
 * Model-agnostic checker for other AI clients.
 *
 * The DSH plugin hooks into one agent's turn loop. Other models (Claude,
 * ChatGPT, Cursor, a shell script) cannot use those hooks, so this module
 * exposes the same check as a plain function. The CLI and the MCP server are
 * thin wrappers around it.
 *
 * Two modes:
 * - guide mode runs the local model (Ollama) to confirm the weak candidates.
 * - lexical mode uses only deterministic rules, needs no model, and runs in
 *   milliseconds.
 */

import { scan } from './detect.js'
import { verifyGroups } from './groups.js'
import { readingGrade } from './readability.js'
import { buildSteerMessage, readingBand } from './policy.js'
import { TICS, contractText, fixFor, ticNames, normalizeTicIds } from './tics.js'
import { essayPreflightText } from './essay.js'
import { resolveConfig } from './config.js'
import { createQwen } from './qwen.js'
import {
  EMPTY_VERDICT,
  isStrictCandidate,
  lexicalVerdict,
  mergeStrict,
  normalizeVerdict,
  strictVerdict,
} from './verdict.js'

export { contractText, essayPreflightText }

/** Default steer message limits, same as the DSH policy defaults. */
const STEER_CONFIG = Object.freeze({
  maxRewritesPerTurn: 1,
  requireQwen: false,
  fallbackToLexical: true,
  maxEvidenceQuotes: 3,
  maxMessageChars: 1200,
})

/**
 * The catalog as plain data. Used by the CLI and by the prompt pack.
 * @returns {Array<object>}
 */
export function catalog() {
  return TICS.map((tic) => ({
    id: tic.id,
    name: tic.name,
    definition: tic.definition,
    example: tic.example,
    fix: tic.fix,
    deterministic: tic.deterministic === true,
  }))
}

/**
 * Check one piece of text.
 *
 * @param {{text: string, qwen?: {verify: Function}, lexical?: boolean,
 *   maxGroups?: number, signal?: AbortSignal, readingTarget?: number,
 *   readingTolerance?: number}} input
 * @returns {Promise<object>} a verdict plus a ready-to-send rewrite message
 */
export async function checkText(input) {
  const text = typeof input?.text === 'string' ? input.text : ''
  const startedAt = Date.now()
  const qwen = input?.qwen
  const lexical = input?.lexical === true
  const maxGroups = Number.isFinite(input?.maxGroups) ? input.maxGroups : 5
  const readingTarget = Number.isFinite(input?.readingTarget) ? input.readingTarget : 7.5
  const readingTolerance = Number.isFinite(input?.readingTolerance) ? input.readingTolerance : 0.5

  const reading = readingGrade(text)
  const readingInfo = {
    grade: reading.grade,
    target: readingTarget,
    tolerance: readingTolerance,
    low: reading.grade < readingTarget - readingTolerance,
    high: reading.grade > readingTarget + readingTolerance,
    words: reading.words,
    sentences: reading.sentences,
  }

  if (text.trim() === '') {
    return {
      ok: true,
      flag: false,
      tics: [],
      names: [],
      evidence: [],
      fix: '',
      message: '',
      reading: readingInfo,
      source: 'lexical',
      ms: 0,
      candidates: 0,
      guide: 'skipped',
      partial: false,
    }
  }

  const { candidates } = scan(text)
  if (candidates.length === 0) {
    return {
      ok: true,
      flag: false,
      tics: [],
      names: [],
      evidence: [],
      fix: '',
      message: '',
      reading: readingInfo,
      source: 'lexical',
      ms: Date.now() - startedAt,
      candidates: 0,
      guide: 'skipped',
      partial: false,
    }
  }

  const strict = strictVerdict(candidates)
  const guideCandidates = candidates.filter((candidate) => !isStrictCandidate(candidate))
  let guide = 'skipped'
  let guideError = ''
  let verdict = { ...EMPTY_VERDICT, ok: true, flag: false }

  if (!lexical && guideCandidates.length > 0) {
    if (typeof qwen?.verify !== 'function') {
      guide = 'unavailable'
    } else {
      try {
        const checked = await verifyGroups(qwen, {
          text,
          candidates: guideCandidates,
          maxGroups,
          signal: input?.signal,
        })
        verdict = normalizeVerdict(checked.verdict)
        guide = 'ran'
      } catch (error) {
        guide = 'failed'
        guideError = String(error?.message ?? error)
      }
    }
  }

  // A guide failure still leaves the deterministic rules usable.
  if (guide === 'failed' && strict === undefined) {
    const fallback = lexicalVerdict(candidates, STEER_CONFIG)
    if (fallback !== undefined) verdict = fallback
  }
  if (strict !== undefined) verdict = mergeStrict(verdict, strict)

  const ids = normalizeTicIds(verdict.tics)
  const names = ticNames(ids)
  const message = verdict.flag === true
    ? buildSteerMessage({
      verdict: { ...verdict, tics: ids },
      text,
      config: STEER_CONFIG,
    })
    : ''

  // The guide was needed (weak candidates exist) but did not run. The result
  // is still usable when a deterministic hit flagged the text.
  const partial = !lexical && guideCandidates.length > 0 && guide !== 'ran'

  return {
    ok: verdict.ok === true && (partial === false || strict !== undefined),
    flag: verdict.flag === true,
    tics: ids,
    names,
    evidence: verdict.evidence ?? [],
    fix: fixFor(ids),
    message,
    reading: readingInfo,
    source: verdict.source ?? 'lexical',
    ms: Date.now() - startedAt,
    candidates: candidates.length,
    unverified: lexical ? guideCandidates.length : 0,
    guide,
    guideError,
    partial,
  }
}

/**
 * Build a checker that talks to the local Ollama model, with optional env
 * overrides for the CLI and the MCP server.
 * @param {Record<string, string|undefined>} [env]
 * @returns {{config: object, check: (text: string, options?: object) => Promise<object>}}
 */
export function checkerFromEnv(env = process.env) {
  const config = resolveConfig({})
  const ollama = { ...(config.ollama ?? {}) }
  if (typeof env.OLLAMA_URL === 'string' && env.OLLAMA_URL !== '') ollama.url = env.OLLAMA_URL
  if (typeof env.TICS_GUARD_MODEL === 'string' && env.TICS_GUARD_MODEL !== '') ollama.model = env.TICS_GUARD_MODEL
  const qwen = createQwen({ ...ollama })
  return {
    config: { ...config, ollama },
    check: (text, options = {}) => checkText({ text, qwen, ...options }),
  }
}

/**
 * Plain-text rendering of a check result, for the CLI.
 * @param {object} result
 * @returns {string}
 */
export function formatResult(result) {
  const lines = [result.flag ? 'flagged: yes' : 'flagged: no']
  if (result.tics.length > 0) lines.push(`tics: ${result.names.join('; ')}`)
  if (result.evidence.length > 0) {
    lines.push('evidence:')
    for (const quote of result.evidence.slice(0, 3)) lines.push(`- "${quote}"`)
  }
  if (result.fix !== '') lines.push(`rule: ${result.fix}`)
  lines.push(`reading: grade ${result.reading.grade} (band ${readingBand(result.reading.target, result.reading.tolerance ?? 0.5)})`)
  lines.push(`guide: ${result.guide}`)
  if (result.partial) lines.push('warning: the guide did not run, so only deterministic rules were applied')
  if (result.guideError !== '') lines.push(`guide error: ${result.guideError}`)
  if (result.source === 'lexical' && result.unverified > 0) {
    lines.push(`note: ${result.unverified} weak candidates were not checked (lexical mode)`)
  }
  if (result.flag) {
    lines.push('rewrite:')
    lines.push(result.message)
  }
  return lines.join('\n')
}
