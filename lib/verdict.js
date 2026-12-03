/**
 * Verdict helpers.
 *
 * A verdict says whether a text broke the style contract. A strict verdict
 * exists when a high-confidence pattern hit a tic that the catalog marks
 * deterministic; a weaker hit stays a candidate and never flags on its own.
 */

import { fixFor, normalizeTicIds, ticById } from './tics.js'

/**
 * Is this candidate a high-confidence hit on a tic that is enforced directly?
 * @param {{strength?: string, tic?: string}} [candidate]
 * @returns {boolean}
 */
export function isStrictCandidate(candidate) {
  return candidate?.strength === 'high' && ticById(candidate.tic)?.deterministic === true
}

/**
 * Build a strict verdict from high-confidence candidates. The register rules
 * are mechanical, so their hits need no second opinion.
 * @param {Array<object>} candidates
 * @returns {object|undefined}
 */
export function strictVerdict(candidates) {
  const hits = (candidates ?? []).filter(isStrictCandidate)
  if (hits.length === 0) return undefined
  const ids = normalizeTicIds([...new Set(hits.map((candidate) => candidate.tic))])
  if (ids.length === 0) return undefined
  const evidence = [
    ...new Set(
      hits
        .map((candidate) => {
          const sentence = String(candidate?.sentence ?? candidate?.quote ?? '')
            .replace(/^[.!?\s]+/, '')
            .trim()
          if (sentence.length <= 160) return sentence
          return `${sentence.slice(0, 160).replace(/\s+\S*$/, '')}...`
        })
        .filter(Boolean),
    ),
  ].slice(0, 3)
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
