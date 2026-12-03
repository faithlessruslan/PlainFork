/**
 * Rewrite messages for flagged text.
 *
 * The message is plain text a caller can hand back to a model: the tics that
 * fired, the evidence, the catalog rule, and the instruction to return only the
 * rewrite.
 */

import { fixFor, ticNames, normalizeTicIds } from './tics.js'

/**
 * @typedef {object} Verdict
 * @property {boolean} ok
 * @property {boolean} flag
 * @property {string[]} tics tic ids that fired
 * @property {string[]} evidence short quotes from the text
 * @property {string} fix correction text supplied with the verdict
 */

/**
 * @typedef {object} SteerConfig
 * @property {number} [maxEvidenceQuotes] default 3
 * @property {number} [maxMessageChars] default 1200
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
 * Build the rewrite instruction that follows a flagged verdict.
 * @param {{verdict: Verdict, config: SteerConfig}} input
 * @returns {string}
 */
export function buildSteerMessage({ verdict, config }) {
  const ids = normalizeTicIds(verdict.tics.length > 0 ? verdict.tics : [])
  const names = ticNames(ids)
  const quotes = (verdict.evidence ?? [])
    .map(cleanQuote)
    .filter((quote) => quote.length > 0)
    .slice(0, config.maxEvidenceQuotes ?? 3)
  const verdictFix = String(verdict.fix ?? '').trim()
  const cannedFix = fixFor(ids)
  // The catalog rule is written by hand for the tic, so it is the dependable
  // instruction. The verdict's own wording is added as a note only when it
  // reads like a real rewrite instruction instead of a stray phrase.
  const fixWords = verdictFix.split(/\s+/).filter(Boolean).length
  const fixAction =
    /\b(delete|remove|drop|cut|rewrite|replace|state|say|name|merge|split|combine|end|start|shorten|avoid|use|put)\b/i
  const fixUsable = fixWords >= 7 && fixAction.test(verdictFix)
  const rule = cannedFix.length > 0 ? cannedFix : fixUsable ? verdictFix : ''
  const sameAsCanned =
    verdictFix.replace(/\s+/g, ' ').trim() === cannedFix.replace(/\s+/g, ' ').trim()
  const fixNote = cannedFix.length > 0 && fixUsable && !sameAsCanned ? verdictFix : ''

  const lines = [
    '[prose check] The check flagged the answer you just wrote. It is too dull to keep as is.',
    names.length > 0
      ? `Tics found: ${names.join('; ')}.`
      : 'Tics found: rhetorical shape that hides the claim.',
  ]
  if (quotes.length > 0) lines.push(`Evidence: ${quotes.map((quote) => `"${quote}"`).join(' ')}`)
  if (rule.length > 0) lines.push(`Rewrite rule: ${rule}`)
  if (fixNote.length > 0) lines.push(`Note: ${fixNote}`)
  lines.push(
    'Rewrite the answer now. Keep every fact and the same language. Shorter is fine.',
    'Return only the rewritten answer. Do not mention this check or the rewrite. Do not add a preface.',
    'The user sees one answer, this rewrite. Do not leave the flagged draft beside it or post the two versions side by side.',
  )
  return lines.join('\n').slice(0, config.maxMessageChars ?? 1200)
}
