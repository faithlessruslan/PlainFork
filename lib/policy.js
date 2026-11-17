/**
 * Steering policy: turns a verifier verdict into a decision and the exact
 * correction message the main model receives.
 *
 * The policy is deliberately conservative. A false steer costs the user a
 * full extra model step, so every guard below fails open (no steer).
 */

import { fixFor, ticById, ticNames, normalizeTicIds } from './tics.js'

/**
 * @typedef {object} Verdict
 * @property {boolean} ok the verifier produced a usable answer
 * @property {boolean} flag the answer should be rewritten
 * @property {string[]} tics tic ids that fired
 * @property {string[]} evidence short quotes from the answer
 * @property {string} fix imperative correction written by the guide model
 * @property {'qwen'|'cache'|'lexical'} source where the verdict came from
 * @property {number} ms wall time spent
 * @property {string} model model id used
 */

/**
 * @typedef {object} SteerConfig
 * @property {number} maxRewritesPerTurn default 1
 * @property {boolean} requireQwen when true, a lexical-only verdict never steers
 * @property {boolean} fallbackToLexical steer on the lexical verdict when the guide is down
 * @property {number} maxEvidenceQuotes default 3
 * @property {number} maxMessageChars default 1200
 */

/**
 * Clean one quote for inclusion in a steering message.
 * @param {string} quote
 * @returns {string}
 */
function cleanQuote(quote) {
  const clean = String(quote ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[`"\\]/g, '')
    .trim()
  if (clean.length <= 120) return clean
  return `${clean.slice(0, 120).replace(/\s+\S*$/, '')}...`
}

/**
 * Build the correction message the main model must follow.
 * The message is a user-role message injected through agent.steer().
 * @param {{verdict: Verdict, text: string, config: SteerConfig}} input
 * @returns {string}
 */
export function buildSteerMessage({ verdict, text, config }) {
  const ids = normalizeTicIds(verdict.tics.length > 0 ? verdict.tics : [])
  const names = ticNames(ids)
  const quotes = (verdict.evidence ?? [])
    .map(cleanQuote)
    .filter((quote) => quote.length > 0)
    .slice(0, config.maxEvidenceQuotes ?? 3)
  const guideFix = String(verdict.fix ?? '').trim()
  const cannedFix = fixFor(ids)
  // The catalog rule is written by hand for the tic, so it is the dependable
  // instruction. The guide's own wording is added as a note only when it reads
  // like a real rewrite instruction instead of a stray phrase.
  const guideWords = guideFix.split(/\s+/).filter(Boolean).length
  const guideAction = /\b(delete|remove|drop|cut|rewrite|replace|state|say|name|merge|split|combine|end|start|shorten|avoid|use|put)\b/i
  const guideUsable = guideWords >= 7 && guideAction.test(guideFix)
  const rule = cannedFix.length > 0 ? cannedFix : (guideUsable ? guideFix : '')
  const sameAsCanned = guideFix.replace(/\s+/g, ' ').trim() === cannedFix.replace(/\s+/g, ' ').trim()
  const guideNote = cannedFix.length > 0 && guideUsable && !sameAsCanned ? guideFix : ''

  const lines = [
    '[prose check] The verifier flagged the answer you just wrote. It is too dull to keep as is.',
    names.length > 0 ? `Tics found: ${names.join('; ')}.` : 'Tics found: rhetorical shape that hides the claim.',
  ]
  if (quotes.length > 0) lines.push(`Evidence: ${quotes.map((quote) => `"${quote}"`).join(' ')}`)
  if (rule.length > 0) lines.push(`Rewrite rule: ${rule}`)
  if (guideNote.length > 0) lines.push(`Guide note: ${guideNote}`)
  lines.push(
    'Rewrite the answer now. Keep every fact and the same language. Shorter is fine.',
    'Return only the rewritten answer. Do not mention this check, the verifier, or the rewrite. Do not add a preface.',
  )
  return lines.join('\n').slice(0, config.maxMessageChars ?? 1200)
}

/**
 * Decide whether to steer, and build the message when the answer is yes.
 * @param {{verdict: Verdict, text: string, config: SteerConfig, rewritesThisTurn: number}} input
 * @returns {{steer: boolean, reason: string, message: string}}
 */
export function decideSteer({ verdict, text, config, rewritesThisTurn }) {
  const no = (reason) => ({ steer: false, reason, message: '' })

  if (!verdict || verdict.ok !== true) return no('verifier-unavailable')
  if (!verdict.flag) return no('clean')
  if ((rewritesThisTurn ?? 0) >= (config.maxRewritesPerTurn ?? 1)) return no('turn-budget-spent')

  const ids = normalizeTicIds(verdict.tics)
  if (ids.length === 0) return no('no-tics')
  if (verdict.source === 'lexical' && config.requireQwen !== false) {
    // A register rule can stand on its own when every flagged tic is marked
    // deterministic; the local guide is not reliable on those judgments.
    const allDeterministic = ids.every((id) => ticById(id)?.deterministic === true)
    if (!allDeterministic) return no('needs-qwen-confirmation')
  }
  if (!String(text ?? '').trim()) return no('empty-text')

  return {
    steer: true,
    reason: `flagged:${ids.join(',')}`,
    message: buildSteerMessage({ verdict: { ...verdict, tics: ids }, text, config }),
  }
}

/** Round a grade for display: 7 stays "7", 7.5 stays "7.5". */
function gradeLabel(value) {
  return String(Math.round(Number(value) * 10) / 10)
}

/**
 * Human label for the accepted grade band, for example "7 to 8".
 * @param {number} target middle of the band
 * @param {number} [tolerance] half-width of the band
 * @returns {string}
 */
export function readingBand(target, tolerance = 0.5) {
  return `${gradeLabel(target - tolerance)} to ${gradeLabel(target + tolerance)}`
}

/**
 * Message for an essay that reads below the requested band.
 * @param {{grade: number, target: number, tolerance?: number}} input
 * @returns {string}
 */
export function readingLevelMessage({ grade, target, tolerance = 0.5 }) {
  const band = readingBand(target, tolerance)
  return [
    `[prose check] The essay reads below the requested grade level: about grade ${grade}, band is grade ${band}.`,
    'Raise the level without padding:',
    '- Combine runs of short sentences into full sentences with one subordinate clause.',
    '- Replace general words with precise nouns and verbs.',
    '- Vary sentence length and keep one clear claim per paragraph.',
    'Keep the same facts and structure. Rewrite the whole essay now and return only the rewritten essay.',
    'Do not mention this check.',
  ].join('\n')
}

/**
 * Message for an essay that reads above the requested band.
 * @param {{grade: number, target: number, tolerance?: number}} input
 * @returns {string}
 */
export function readingLevelHighMessage({ grade, target, tolerance = 0.5 }) {
  const band = readingBand(target, tolerance)
  return [
    `[prose check] The essay reads above the requested grade level: about grade ${grade}, band is grade ${band}.`,
    'Bring the level down without losing facts:',
    '- Split long sentences and remove subordinate clauses that add nothing.',
    '- Replace uncommon words with common ones.',
    '- Cut stacked clauses so each sentence makes one claim.',
    'Keep the same facts and structure. Rewrite the whole essay now and return only the rewritten essay.',
    'Do not mention this check.',
  ].join('\n')
}

/** Short note appended when a tic rewrite should also raise the reading level. */
export function readingLevelNote(target, tolerance = 0.5) {
  return `Also raise the reading level to grade ${readingBand(target, tolerance)}: combine choppy sentences and choose precise words, without padding.`
}

/** Short note appended when a tic rewrite should also lower the reading level. */
export function readingLevelHighNote(target, tolerance = 0.5) {
  return `Also bring the reading level down to grade ${readingBand(target, tolerance)}: shorten sentences, use common words, and cut stacked clauses.`
}
