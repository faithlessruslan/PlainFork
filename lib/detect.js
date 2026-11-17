/**
 * Lexical pre-filter for the tic scanner.
 *
 * Pure functions only: no I/O, no network. A candidate is a hint for the guide
 * model, never a verdict. Recall matters more than precision here, because
 * Qwen confirms every candidate before the plugin steers.
 */

import { TICS } from './tics.js'

const SHORT_WORDS = 6 // a clause with fewer words than this counts as short
const MIN_SHORT_RUN = 3 // consecutive short clauses needed for fragment cadence
const MAX_CANDIDATES = 40
const MAX_QUOTE_CHARS = 160
const MAX_SENTENCE_CHARS = 300

/**
 * Patterns that cover table-example variants the shared catalog does not spell
 * out. Kept here so lib/tics.js (lead-owned) stays untouched. Low strength
 * unless the shape is unambiguous.
 * @type {Record<string, {re: RegExp, strength: 'low'|'high'}[]>}
 */
const SUPPLEMENTAL = Object.freeze({
  'negation-first-reveal': [
    // "X is not noise. It is the signal."
    { re: /\b(?:is|are|was|were)\s+not\s+[A-Za-z][\w-]*\b[^.!?\n]{0,60}[.!?]\s*(?:It|That|This|They)\s+(?:is|are|was|were)\b/g, strength: 'low' },
  ],
  'significance-designation': [
    // "the one that answers the question"
    { re: /\bthe\s+one\s+that\s+(?:answers|decides|matters|counts|drives|changes|moves)\b/gi, strength: 'low' },
  ],
  'deferred-noun': [
    // "The last row is not noise." ordinal subject, noun withheld
    { re: /(?:^|[.!?]\s+)The\s+(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|other|next|remaining|rest)\s+[A-Za-z][\w-]*\s+(?:is|are|was|were|does|do|did|has|have|can|will)\s+(?:not|never|instead|different)\b/gi, strength: 'low' },
  ],
  'coy-header': [
    // What "fast" actually means ...
    { re: /["\u201c][a-z][\w -]{0,24}["\u201d]\s+(?:actually|really|truly)\s+means\b/gi, strength: 'high' },
  ],
  'dressed-metaphor': [
    // "wearing better clothes"
    { re: /\bwearing\s+(?:better|nicer|fancier|new|shabbier|plainer|cleaner)\s+(?:clothes|costume|uniform|mask|dress|outfit|robes)\b/gi, strength: 'high' },
  ],
})

/**
 * Blank out a range, keeping newlines so every later offset still lines up.
 * @param {string[]} chars
 * @param {number} start
 * @param {number} end
 */
function blankRange(chars, start, end) {
  for (let i = start; i < end && i < chars.length; i++) {
    if (chars[i] !== '\n') chars[i] = ' '
  }
}

/**
 * Replace fenced code, inline code, and HTML comments with spaces.
 * The returned string has the same length as the input so match offsets from
 * the prose map straight back onto the original answer.
 * @param {string} text
 * @returns {string}
 */
export function stripNonProse(text) {
  const source = String(text ?? '')
  if (source.length === 0) return ''
  const chars = source.split('')
  const ranges = []
  const collect = (re) => {
    re.lastIndex = 0
    let match
    while ((match = re.exec(source)) !== null) {
      ranges.push([match.index, match.index + match[0].length])
      if (match[0].length === 0) re.lastIndex++
    }
  }
  collect(/```[\s\S]*?(?:```|$)/g)
  collect(/~~~[\s\S]*?(?:~~~|$)/g)
  collect(/`[^`\n]*`/g)
  collect(/<!--[\s\S]*?-->/g)
  for (const [start, end] of ranges) blankRange(chars, start, end)
  return chars.join('')
}

/** @param {string} ch */
function isCloser(ch) {
  return ch === '"' || ch === "'" || ch === ')' || ch === ']' || ch === '\u201d' || ch === '\u2019'
}

/**
 * Does the newline at text[idx-1] start a new block (heading, bullet, list)?
 * Wrapped prose keeps one sentence; block starts do not.
 * @param {string} text
 * @param {number} idx
 */
function isBlockStart(text, idx) {
  let i = idx
  while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i++
  if (i >= text.length) return true
  const ch = text[i]
  if (ch === '\n' || ch === '#' || ch === '>' || ch === '-' || ch === '*' || ch === '+') return true
  if (/\d/.test(ch)) return /^\d+[.)]\s/.test(text.slice(i, i + 6))
  return false
}

/**
 * Approximate sentence split with offsets into the given prose.
 * @param {string} text
 * @returns {{start: number, end: number, text: string}[]}
 */
function splitSentences(text) {
  const out = []
  const n = text.length
  let start = 0
  let i = 0
  const push = (from, to) => {
    const raw = text.slice(from, to)
    const trimmed = raw.trim()
    if (!trimmed) return
    const leading = raw.length - raw.trimStart().length
    out.push({ start: from + leading, end: from + leading + trimmed.length, text: trimmed })
  }
  while (i < n) {
    const ch = text[i]
    let cut = -1
    if (ch === '.' || ch === '!' || ch === '?') {
      let after = i + 1
      while (after < n && isCloser(text[after])) after++
      // keep decimals and dotted names whole
      if (ch === '.' && after < n && /[0-9a-z]/.test(text[after])) {
        i++
        continue
      }
      if (after < n && !/\s/.test(text[after])) {
        i++
        continue
      }
      cut = after
    } else if (ch === '\n' && isBlockStart(text, i + 1)) {
      cut = i + 1
    } else {
      i++
      continue
    }
    push(start, cut)
    start = cut
    i = cut
  }
  push(start, n)
  return out
}

/**
 * Split sentences at commas, semicolons, and colons as well, so a comma-run
 * of short fragments can be measured. Offsets stay in the prose string.
 * @param {string} text
 * @param {{start: number, end: number}[]} sentences
 * @returns {{start: number, end: number, text: string, words: number}[]}
 */
function clauseUnits(text, sentences) {
  const units = []
  const push = (from, to) => {
    const raw = text.slice(from, to)
    const trimmed = raw.trim()
    if (!trimmed) return
    const leading = raw.length - raw.trimStart().length
    const words = trimmed.split(/\s+/).filter(Boolean).length
    units.push({ start: from + leading, end: from + leading + trimmed.length, text: trimmed, words })
  }
  for (const sentence of sentences) {
    let from = sentence.start
    for (let i = sentence.start; i < sentence.end; i++) {
      const ch = text[i]
      if (ch === ',' || ch === ';' || ch === ':') {
        push(from, i)
        from = i + 1
      }
    }
    push(from, sentence.end)
  }
  return units
}

/**
 * Runs of three or more consecutive short clauses. This covers both the
 * sentence rule (three short sentences) and comma-joined fragment lists.
 * @param {{start: number, end: number, words: number}[]} units
 * @returns {{start: number, end: number}[]}
 */
function shortRuns(units) {
  const runs = []
  let runStart = -1
  for (let i = 0; i <= units.length; i++) {
    const unit = units[i]
    const short = unit !== undefined && unit.words < SHORT_WORDS
    if (short) {
      if (runStart < 0) runStart = i
      continue
    }
    if (runStart >= 0 && i - runStart >= MIN_SHORT_RUN) {
      runs.push({ start: units[runStart].start, end: units[i - 1].end })
    }
    runStart = -1
  }
  return runs
}

/** Collapse whitespace and cap length for prompt-sized strings. */
function tidy(text, max) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

/** @param {{start: number, end: number, text: string}[]} sentences */
function sentenceAt(sentences, index) {
  for (const sentence of sentences) {
    if (index >= sentence.start && index < sentence.end) return sentence
  }
  return sentences.find((sentence) => sentence.start > index) ?? sentences[sentences.length - 1]
}

/**
 * Clone a RegExp so shared pattern objects never carry lastIndex state.
 * @param {RegExp} re
 */
function globalCopy(re) {
  const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`
  return new RegExp(re.source, flags)
}

/**
 * Scan an answer for lexical tic candidates.
 * @param {string} text
 * @returns {{candidates: Array<{tic: string, start: number, end: number,
 *   quote: string, sentence: string, strength: 'low'|'high'}>}}
 */
export function scan(text) {
  const source = String(text ?? '')
  const prose = stripNonProse(source)
  if (prose.trim().length === 0) return { candidates: [] }

  const sentences = splitSentences(prose)
  /** @type {Array<{tic: string, start: number, end: number, quote: string, sentence: string, strength: 'low'|'high'}>} */
  const candidates = []

  const add = (tic, start, end, strength) => {
    // Boundary-guarded patterns include the previous sentence's closing
    // punctuation in the match. Drop it so the quote and its sentence map to
    // the sentence the match belongs to.
    while (start < end && /[.!?]/.test(prose[start])) start += 1
    while (start < end && /\s/.test(prose[start])) start += 1
    const quote = tidy(prose.slice(start, end), MAX_QUOTE_CHARS)
    if (!quote) return
    const overlaps = candidates.some(
      (c) => c.tic === tic && start < c.end + 1 && end > c.start - 1,
    )
    if (overlaps) return
    const sentence = sentenceAt(sentences, start)
    const sentenceText = sentence ? tidy(sentence.text, MAX_SENTENCE_CHARS) : quote
    candidates.push({
      tic,
      start,
      end,
      quote,
      sentence: sentenceText || quote,
      strength: strength === 'high' ? 'high' : 'low',
    })
  }

  for (const tic of TICS) {
    const patterns = [...tic.patterns, ...(SUPPLEMENTAL[tic.id] ?? [])]
    for (const pattern of patterns) {
      const re = globalCopy(pattern.re)
      let match
      while ((match = re.exec(prose)) !== null) {
        if (match[0].length === 0) {
          re.lastIndex++
          continue
        }
        const leading = match[0].length - match[0].trimStart().length
        const trimmed = match[0].trim()
        if (!trimmed) continue
        const start = match.index + leading
        add(tic.id, start, start + trimmed.length, pattern.strength)
      }
    }
  }

  for (const run of shortRuns(clauseUnits(prose, sentences))) {
    add('fragment-cadence', run.start, run.end, 'high')
  }

  candidates.sort((a, b) => a.start - b.start || a.tic.localeCompare(b.tic))
  return { candidates: candidates.slice(0, MAX_CANDIDATES) }
}

/**
 * Group candidates by tic id, strongest first, then by first occurrence.
 * @param {Array<{tic: string, start: number, strength: 'low'|'high'}>} candidates
 * @returns {string[]}
 */
export function candidateTicIds(candidates) {
  const groups = new Map()
  for (const candidate of candidates ?? []) {
    const id = candidate?.tic
    if (typeof id !== 'string' || id.length === 0) continue
    const group = groups.get(id)
    if (group === undefined) {
      groups.set(id, { tic: id, high: candidate.strength === 'high', start: candidate.start ?? 0 })
      continue
    }
    if (candidate.strength === 'high') group.high = true
    if ((candidate.start ?? 0) < group.start) group.start = candidate.start
  }
  return [...groups.values()]
    .sort((a, b) => Number(b.high) - Number(a.high) || a.start - b.start)
    .map((group) => group.tic)
}
