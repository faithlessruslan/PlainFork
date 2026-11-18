/**
 * Rules-only checker for the hosted API.
 *
 * Pure JavaScript: no Node built-ins, no filesystem, no model. It runs the same
 * tic scanner as the local plugin and keeps only the deterministic hits, so a
 * verdict is cheap and repeatable.
 */

import { scan } from './detect.js'
import { buildSteerMessage } from './policy.js'
import { readingGrade } from './readability.js'
import { TICS, contractText, fixFor, normalizeTicIds, ticNames } from './tics.js'
import { essayPreflightText } from './essay.js'
import { isStrictCandidate, strictVerdict } from './verdict.js'

export const READING_TARGET = 7.5
export const READING_TOLERANCE = 0.5
export const MAX_TEXT_CHARS = 20000

/** The catalog as plain data, for the API and the MCP tools. */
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

export { contractText, essayPreflightText }

/**
 * Check one text. Deterministic rules only.
 * @param {string} text
 * @returns {object} verdict plus reading info
 */
export function checkText(text) {
  const startedAt = Date.now()
  const value = typeof text === 'string' ? text : ''
  const reading = readingGrade(value)
  const readingInfo = {
    grade: reading.grade,
    target: READING_TARGET,
    tolerance: READING_TOLERANCE,
    low: reading.grade < READING_TARGET - READING_TOLERANCE,
    high: reading.grade > READING_TARGET + READING_TOLERANCE,
    words: reading.words,
    sentences: reading.sentences,
  }

  const { candidates } = scan(value)
  const strict = strictVerdict(candidates)
  const ids = strict === undefined ? [] : normalizeTicIds(strict.tics)
  const names = ticNames(ids)
  const message = strict === undefined
    ? ''
    : buildSteerMessage({
      verdict: { ...strict, tics: ids },
      text: value,
      config: { maxEvidenceQuotes: 3, maxMessageChars: 1200 },
    })

  return {
    ok: true,
    flag: strict !== undefined,
    tics: ids,
    names,
    evidence: strict?.evidence ?? [],
    fix: strict === undefined ? '' : fixFor(ids),
    message,
    reading: readingInfo,
    source: 'lexical',
    guide: 'skipped',
    candidates: candidates.length,
    unverified: candidates.filter((candidate) => !isStrictCandidate(candidate)).length,
    partial: false,
    ms: Date.now() - startedAt,
  }
}
