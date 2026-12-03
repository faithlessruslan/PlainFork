/**
 * Lexical pre-filter for the tic scanner.
 *
 * Pure functions only: no I/O, no network. A candidate is a hint, never a
 * verdict. Recall matters more than precision here, because the strict verdict
 * in `verdict.js` keeps only the high-confidence hits.
 */

import { TICS } from './tics.js'

const SHORT_WORDS = 6 // a clause with fewer words than this counts as short
const MIN_SHORT_RUN = 3 // consecutive short clauses needed for fragment cadence
const MAX_CANDIDATES = 40
const MAX_QUOTE_CHARS = 160
const MAX_SENTENCE_CHARS = 300

/** A sentence under this length is too small to judge for topic flow. */
const MIN_FLOW_WORDS = 5

/**
 * Words that carry no topic. Two sentences that only share one of these have
 * not linked their subjects.
 */
const LINK_STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'but',
  'nor',
  'so',
  'if',
  'then',
  'than',
  'that',
  'this',
  'these',
  'those',
  'there',
  'here',
  'when',
  'where',
  'while',
  'because',
  'since',
  'as',
  'at',
  'by',
  'for',
  'from',
  'in',
  'into',
  'of',
  'on',
  'onto',
  'over',
  'to',
  'up',
  'with',
  'within',
  'without',
  'about',
  'after',
  'before',
  'between',
  'during',
  'through',
  'under',
  'until',
  'upon',
  'against',
  'among',
  'around',
  'i',
  'you',
  'he',
  'she',
  'it',
  'we',
  'they',
  'me',
  'him',
  'her',
  'us',
  'them',
  'my',
  'your',
  'his',
  'its',
  'our',
  'their',
  'mine',
  'yours',
  'ours',
  'theirs',
  'am',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'have',
  'has',
  'had',
  'do',
  'does',
  'did',
  'will',
  'would',
  'can',
  'could',
  'may',
  'might',
  'must',
  'shall',
  'should',
  'not',
  'no',
  'none',
  'nothing',
  'never',
  'very',
  'really',
  'quite',
  'just',
  'also',
  'only',
  'even',
  'still',
  'already',
  'yet',
  'again',
  'each',
  'every',
  'all',
  'both',
  'either',
  'neither',
  'some',
  'any',
  'many',
  'much',
  'more',
  'most',
  'few',
  'several',
  'other',
  'another',
  'others',
  'such',
  'same',
  'own',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'first',
  'second',
  'third',
  'make',
  'makes',
  'made',
  'get',
  'gets',
  'got',
  'put',
  'puts',
  'say',
  'says',
  'said',
  'use',
  'uses',
  'used',
  'like',
  'likes',
  'want',
  'wants',
  'need',
  'needs',
  'know',
  'knows',
  'think',
  'thinks',
  'see',
  'sees',
  'take',
  'takes',
  'took',
  'give',
  'gives',
  'gave',
  'go',
  'goes',
  'went',
  'come',
  'comes',
  'came',
  'time',
  'thing',
  'things',
  'part',
  'parts',
  'way',
  'ways',
  'kind',
  'sort',
  'lot',
  'lots',
  'don',
  'doesn',
  'didn',
  'won',
  'isn',
  'aren',
  'wasn',
  'weren',
  'hasn',
  'haven',
  'hadn',
  'couldn',
  'shouldn',
  'wouldn',
])

/** Single words that open a sentence by naming its link to the one before. */
const TRANSITION_WORDS = new Set([
  'however',
  'therefore',
  'thus',
  'hence',
  'consequently',
  'accordingly',
  'meanwhile',
  'instead',
  'otherwise',
  'likewise',
  'similarly',
  'equally',
  'also',
  'moreover',
  'furthermore',
  'additionally',
  'besides',
  'finally',
  'lastly',
  'next',
  'then',
  'afterward',
  'afterwards',
  'later',
  'still',
  'yet',
  'but',
  'and',
  'or',
  'nor',
  'so',
  'because',
  'since',
  'although',
  'though',
  'unless',
  'whereas',
  'while',
  'when',
  'if',
  'once',
  'before',
  'after',
  'despite',
  'given',
  'unlike',
  'notably',
  'indeed',
  'overall',
  'ultimately',
  'specifically',
  'first',
  'second',
  'third',
  'firstly',
  'secondly',
  'thirdly',
  'conversely',
  'alternatively',
  'simultaneously',
  'previously',
  'subsequently',
  'initially',
])

/** Multi-word transitions, matched on the start of the sentence. */
const TRANSITION_PHRASES = [
  'in contrast',
  'by contrast',
  'in addition',
  'in short',
  'in fact',
  'in practice',
  'in turn',
  'in other words',
  'in the same way',
  'in sum',
  'on the other hand',
  'on balance',
  'for example',
  'for instance',
  'for now',
  'as a result',
  'as such',
  'as a consequence',
  'after that',
  'after this',
  'before that',
  'before this',
  'since then',
  'from there',
  'at the same time',
  'at that point',
  'that said',
  'even so',
  'all the same',
  'above all',
  'of course',
  'so far',
  'to be sure',
  'by then',
  'by now',
  'more importantly',
  'most importantly',
  'to begin with',
  'to start',
]

/**
 * Sentence openers that already point at the sentence before. A pronoun or a
 * quantifier is a link, so that pair is not an abrupt shift.
 */
const ANAPHORA_OPENERS = new Set([
  'it',
  'this',
  'that',
  'these',
  'those',
  'they',
  'them',
  'he',
  'she',
  'we',
  'us',
  'i',
  'there',
  'such',
  'its',
  'their',
  'his',
  'her',
  'our',
  'my',
  'your',
  'both',
  'neither',
  'either',
  'all',
  'none',
  'some',
  'many',
  'most',
  'few',
  'several',
  'every',
  'each',
  'another',
  'other',
  'others',
  'no',
  'not',
  'nothing',
  'never',
  'only',
  'just',
  'even',
  'any',
])

/**
 * Patterns that cover table-example variants the shared catalog does not spell
 * out. Kept here so lib/tics.js (lead-owned) stays untouched. Low strength
 * unless the shape is unambiguous.
 * @type {Record<string, {re: RegExp, strength: 'low'|'high'}[]>}
 */
const SUPPLEMENTAL = Object.freeze({
  'negation-first-reveal': [
    // "X is not noise. It is the signal."
    {
      re: /\b(?:is|are|was|were)\s+not\s+[A-Za-z][\w-]*\b[^.!?\n]{0,60}[.!?]\s*(?:It|That|This|They)\s+(?:is|are|was|were)\b/g,
      strength: 'low',
    },
  ],
  'significance-designation': [
    // "the one that answers the question"
    {
      re: /\bthe\s+one\s+that\s+(?:answers|decides|matters|counts|drives|changes|moves)\b/gi,
      strength: 'low',
    },
  ],
  'deferred-noun': [
    // "The last row is not noise." ordinal subject, noun withheld
    {
      re: /(?:^|[.!?]\s+)The\s+(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|other|next|remaining|rest)\s+[A-Za-z][\w-]*\s+(?:is|are|was|were|does|do|did|has|have|can|will)\s+(?:not|never|instead|different)\b/gi,
      strength: 'low',
    },
  ],
  'coy-header': [
    // What "fast" actually means ...
    {
      re: /["\u201c][a-z][\w -]{0,24}["\u201d]\s+(?:actually|really|truly)\s+means\b/gi,
      strength: 'high',
    },
  ],
  'dressed-metaphor': [
    // "wearing better clothes"
    {
      re: /\bwearing\s+(?:better|nicer|fancier|new|shabbier|plainer|cleaner)\s+(?:clothes|costume|uniform|mask|dress|outfit|robes)\b/gi,
      strength: 'high',
    },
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
 * Blank out the given patterns, keeping newlines so every later offset still
 * lines up.
 * @param {string} source
 * @param {RegExp[]} patterns
 * @returns {string}
 */
function blankPatterns(source, patterns) {
  const chars = source.split('')
  const ranges = []
  for (const re of patterns) {
    re.lastIndex = 0
    let match
    while ((match = re.exec(source)) !== null) {
      ranges.push([match.index, match.index + match[0].length])
      if (match[0].length === 0) re.lastIndex++
    }
  }
  for (const [start, end] of ranges) blankRange(chars, start, end)
  return chars.join('')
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
  return blankPatterns(source, [
    /```[\s\S]*?(?:```|$)/g,
    /~~~[\s\S]*?(?:~~~|$)/g,
    /`[^`\n]*`/g,
    /<!--[\s\S]*?-->/g,
  ])
}

/**
 * Keep inline code because field and product names carry the topic, and a
 * sentence that names one is easier to judge for flow. Fenced blocks still go.
 * @param {string} text
 * @returns {string}
 */
function stripBlockProse(text) {
  const source = String(text ?? '')
  if (source.length === 0) return ''
  return blankPatterns(source, [
    /```[\s\S]*?(?:```|$)/g,
    /~~~[\s\S]*?(?:~~~|$)/g,
    /<!--[\s\S]*?-->/g,
  ])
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
    let cut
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
    units.push({
      start: from + leading,
      end: from + leading + trimmed.length,
      text: trimmed,
      words,
    })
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
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

/** Lowercase words of a sentence, punctuation dropped. @param {string} text */
function words(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
}

/** Topic-bearing words of a sentence. @param {string} text @returns {string[]} */
function contentKeys(text) {
  return words(text).filter((word) => word.length >= 4 && !LINK_STOPWORDS.has(word))
}

/**
 * Do two words name the same topic? A shared five-letter start or a short
 * prefix covers plurals and simple inflections without a stemmer.
 * @param {string} a
 * @param {string} b
 */
function sameStem(a, b) {
  if (a === b) return true
  if (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)) return true
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  return short.length >= 4 && long.startsWith(short)
}

/** @param {string[]} a @param {string[]} b */
function sharesKey(a, b) {
  return a.some((left) => b.some((right) => sameStem(left, right)))
}

/** A contrast or result marker in the middle of the second sentence. */
const INNER_TRANSITION =
  /[,;]\s+(?:however|therefore|thus|instead|meanwhile|still|yet|though|rather|consequently)\b/i

/**
 * Does this sentence open by naming its link to the one before, or carry a
 * mid-sentence marker that does?
 * @param {string} text
 */
function opensWithTransition(text) {
  if (INNER_TRANSITION.test(text)) return true
  const plain = words(text).join(' ')
  if (plain === '') return false
  const first = plain.split(' ')[0]
  if (TRANSITION_WORDS.has(first)) return true
  return TRANSITION_PHRASES.some((phrase) => plain.startsWith(`${phrase} `))
}

/** Is the sentence a list item or a heading rather than prose? */
function isBlockLine(text) {
  const line = String(text ?? '').trim()
  return /^[-*+#>]/.test(line) || /^\d+[.)]\s/.test(line)
}

/**
 * Is this sentence part of a list item or a heading? Numbered items split into
 * "8." plus the sentence, so the marker sits on the line, not in the sentence.
 * @param {string} prose
 * @param {number} index
 */
function onBlockLine(prose, index) {
  const lineStart = prose.lastIndexOf('\n', index - 1) + 1
  return /^\s*(?:[-*+#>]|\d+[.)])\s+/.test(prose.slice(lineStart, index + 40))
}

/** Index where the paragraph holding sentence[index] begins. */
function paragraphStart(prose, sentences, index) {
  let start = index
  while (start > 0) {
    const gap = prose.slice(sentences[start - 1].end, sentences[start].start)
    if (/\r?\n[ \t]*\r?\n/.test(gap)) break
    start--
  }
  return start
}

/**
 * Adjacent sentences in one paragraph that start a new subject with no
 * transition and no word carried over from the sentence before.
 * @param {string} prose
 * @param {{start: number, end: number, text: string}[]} sentences
 * @returns {{start: number, end: number, text: string}[]}
 */
function abruptShifts(prose, sentences) {
  const shifts = []
  for (let i = 1; i < sentences.length; i++) {
    const first = sentences[i - 1]
    const second = sentences[i]
    if (/\r?\n[ \t]*\r?\n/.test(prose.slice(first.end, second.start))) continue
    const firstWords = words(first.text)
    const secondWords = words(second.text)
    if (firstWords.length < MIN_FLOW_WORDS || secondWords.length < MIN_FLOW_WORDS) continue
    if (/\?$|:$/.test(first.text.trim())) continue
    if (/:$/.test(second.text.trim())) continue
    if (isBlockLine(first.text) || isBlockLine(second.text)) continue
    if (onBlockLine(prose, first.start) || onBlockLine(prose, second.start)) continue
    if (/^[("'\u201c\u2018]/.test(second.text.trim())) continue
    if (/^[a-z]/.test(second.text.trim())) continue
    if (opensWithTransition(second.text)) continue
    const opener = secondWords[0]
    if (ANAPHORA_OPENERS.has(opener)) continue
    const firstKeys = contentKeys(first.text)
    const secondKeys = contentKeys(second.text)
    if (firstKeys.length === 0 || secondKeys.length === 0) continue
    if (sharesKey(firstKeys, secondKeys)) continue

    const from = paragraphStart(prose, sentences, i - 1)
    const earlier = sentences.slice(from, i).flatMap((sentence) => contentKeys(sentence.text))
    // "The" and "A" point back, so one of the first two nouns must already be
    // in the paragraph. A bare noun opener points forward, so its own noun
    // must be new.
    const determiner = opener === 'the' || opener === 'a' || opener === 'an'
    const probes = determiner ? secondKeys.slice(0, 2) : secondKeys.slice(0, 1)
    if (probes.some((key) => earlier.some((earlierKey) => sameStem(key, earlierKey)))) continue

    shifts.push({ start: second.start, end: second.end, text: second.text })
  }
  return shifts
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
    const overlaps = candidates.some((c) => c.tic === tic && start < c.end + 1 && end > c.start - 1)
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

  const flowProse = stripBlockProse(source)
  for (const shift of abruptShifts(flowProse, splitSentences(flowProse))) {
    const quote = tidy(shift.text, MAX_QUOTE_CHARS)
    if (!quote) continue
    candidates.push({
      tic: 'abrupt-shift',
      start: shift.start,
      end: shift.end,
      quote,
      sentence: tidy(shift.text, MAX_SENTENCE_CHARS) || quote,
      strength: 'high',
    })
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
