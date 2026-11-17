/**
 * Shared verdict helpers.
 *
 * A verdict says whether a text broke the style contract. The DSH plugin, the
 * CLI, and the MCP server all build verdicts the same way, so the rules live
 * in one place.
 */

import { candidateTicIds } from './detect.js'
import { fixFor, normalizeTicIds, ticById } from './tics.js'

/** A verdict with nothing flagged, and no usable guide answer yet. */
export const EMPTY_VERDICT = Object.freeze({
  ok: false,
  flag: false,
  tics: [],
  evidence: [],
  fix: '',
  source: 'lexical',
  ms: 0,
  model: '',
})

/**
 * A lexical-only verdict from high-strength candidates. Used when the local
 * guide is down and the policy allows a fallback: a strong pattern match can
 * steer, but a weak pattern match is not.
 * @param {Array<{tic: string, strength?: string, quote?: string}>} candidates
 * @param {{maxEvidenceQuotes?: number}} [policy]
 * @returns {object|undefined}
 */
export function lexicalVerdict(candidates, policy = {}) {
  const strong = (candidates ?? []).filter((candidate) => candidate?.strength === 'high')
  if (strong.length === 0) return undefined
  const ids = normalizeTicIds(candidateTicIds(strong))
  if (ids.length === 0) return undefined
  const maxQuotes = policy.maxEvidenceQuotes ?? 3
  const evidence = strong
    .map((candidate) => String(candidate?.quote ?? '').trim())
    .filter((quote) => quote !== '')
    .slice(0, maxQuotes)
  return {
    ok: true,
    flag: true,
    tics: ids,
    evidence,
    fix: fixFor(ids),
    source: 'lexical',
    ms: 0,
    model: '',
  }
}

/**
 * Is this candidate a high-confidence hit on a tic that is enforced directly?
 * Those do not need the local guide.
 * @param {{strength?: string, tic?: string}} [candidate]
 * @returns {boolean}
 */
export function isStrictCandidate(candidate) {
  return candidate?.strength === 'high' && ticById(candidate.tic)?.deterministic === true
}

/**
 * High-confidence candidates whose tic is marked deterministic. Those do not
 * need the local guide: the register rule is mechanical and the 4B judge is
 * unreliable on it.
 * @param {Array<object>} candidates
 * @returns {object|undefined}
 */
export function strictVerdict(candidates) {
  const hits = (candidates ?? []).filter(isStrictCandidate)
  if (hits.length === 0) return undefined
  const ids = normalizeTicIds([...new Set(hits.map((candidate) => candidate.tic))])
  if (ids.length === 0) return undefined
  const evidence = [...new Set(hits.map((candidate) => {
    const sentence = String(candidate?.sentence ?? candidate?.quote ?? '').replace(/^[.!?\s]+/, '').trim()
    if (sentence.length <= 160) return sentence
    return `${sentence.slice(0, 160).replace(/\s+\S*$/, '')}...`
  }).filter(Boolean))].slice(0, 3)
  return { ok: true, flag: true, tics: ids, evidence, fix: fixFor(ids), source: 'lexical', ms: 0, model: '' }
}

/**
 * Fill the fixed fields of a guide answer, keeping only usable values.
 * @param {unknown} value
 * @returns {object}
 */
export function normalizeVerdict(value) {
  if (typeof value !== 'object' || value === null) return { ...EMPTY_VERDICT }
  return {
    ...EMPTY_VERDICT,
    ...value,
    tics: Array.isArray(value.tics) ? value.tics.filter((id) => typeof id === 'string') : [],
    evidence: Array.isArray(value.evidence) ? value.evidence.filter((quote) => typeof quote === 'string') : [],
  }
}

/**
 * Fold the strict (deterministic) verdict into the guide verdict. A strict hit
 * always wins: the text is flagged even when the guide said it was clean.
 * @param {object} base
 * @param {object} strict
 * @returns {object}
 */
export function mergeStrict(base, strict) {
  const guideFlagged = base.ok === true && base.flag === true
  return {
    ok: true,
    flag: true,
    tics: normalizeTicIds([...strict.tics, ...(base.tics ?? [])]),
    evidence: [...new Set([...strict.evidence, ...(base.evidence ?? [])])].slice(0, 6),
    fix: base.fix !== '' ? base.fix : strict.fix,
    source: guideFlagged ? 'qwen' : 'lexical',
    ms: base.ms,
    model: base.model,
  }
}
