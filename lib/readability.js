/**
 * Readability estimate for essay turns.
 *
 * A rough Flesch-Kincaid grade is enough to answer one question: is this essay
 * written below the requested grade level? The score is deterministic, cheap,
 * and does not call the local model. It is a heuristic, not a grade checker.
 */

/** Count vowel groups in one word, minus common silent endings. */
export function syllablesIn(word) {
  const clean = String(word ?? '')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
  if (clean.length === 0) return 0
  if (clean.length <= 3) return 1
  let groups = (clean.match(/[aeiouy]+/g) ?? []).length
  if (groups === 0) groups = 1
  if (clean.endsWith('e') && !clean.endsWith('le') && groups > 1) groups -= 1
  if (clean.endsWith('ed') && !/(?:ted|ded)/.test(clean) && groups > 1) groups -= 1
  if (clean.endsWith('es') && !/(?:ses|xes|zes|ches|shes)/.test(clean) && groups > 1) groups -= 1
  return Math.max(1, groups)
}

/** Strip fenced code, inline code, headings markers, and links. */
function proseOnly(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
}

/**
 * @param {string} text
 * @returns {{grade: number, words: number, sentences: number, syllables: number,
 *   avgSentenceLength: number, longWordShare: number}}
 */
export function readingGrade(text) {
  const prose = proseOnly(text)
  const wordList = prose.match(/[A-Za-z0-9][A-Za-z0-9'-]*/g) ?? []
  const words = wordList.length
  const sentenceParts = prose
    .split(/[.!?]+(?:["')\]]*(?:\s|$))/g)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
  const sentences = Math.max(1, sentenceParts.length || 1)
  let syllables = 0
  let longWords = 0
  for (const word of wordList) {
    const count = syllablesIn(word)
    syllables += count
    if (count >= 3) longWords += 1
  }
  if (words === 0)
    return {
      grade: 0,
      words: 0,
      sentences: 0,
      syllables: 0,
      avgSentenceLength: 0,
      longWordShare: 0,
    }
  const avgSentenceLength = words / sentences
  const grade = 0.39 * avgSentenceLength + 11.8 * (syllables / words) - 15.59
  return {
    grade: Math.round(grade * 10) / 10,
    words,
    sentences,
    syllables,
    avgSentenceLength: Math.round(avgSentenceLength * 10) / 10,
    longWordShare: Math.round((longWords / words) * 100) / 100,
  }
}
