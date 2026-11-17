/**
 * Essay detection and the pre-generation brief.
 *
 * The plugin normally checks an answer after it is written. For an essay
 * request that is too late: the model has already committed to its shapes.
 * install() watches `agent/pre-step`; when the claimed user messages ask for
 * long-form prose, it appends one user-role brief BEFORE the request is sent.
 * The brief tells the model to self-check its draft with the tics_check tool
 * and to fix the result before answering.
 */

const WRITE_VERB = /\b(write|draft|compose|produce|create|give me|prepare)\b/i

/** Exact nouns that almost always mean a written piece is wanted. */
const STRONG_NOUN = /\b(essay|blog post|op-ed|opinion piece|cover letter|long-form|longform)\b/i

/** Nouns that only count when a writing verb or a length/format word is near. */
const WEAK_NOUN = /\b(article|report|piece|review|thesis|argument|speech|column)\b/i

const FORMAT_WORD = /\b(paragraphs?|words?|pages?|academic|argumentative|persuasive|persuade|long-form|longform|thesis statement|introduction and conclusion)\b/i

/**
 * Does this user text ask for an essay or other long-form writing?
 * Deliberately conservative: a normal coding request never matches.
 * @param {string} text
 * @returns {boolean}
 */
export function isEssayRequest(text) {
  const value = String(text ?? '')
  if (value.trim() === '') return false
  if (STRONG_NOUN.test(value)) return true
  if (WEAK_NOUN.test(value) && WRITE_VERB.test(value)) return true
  if (WEAK_NOUN.test(value) && FORMAT_WORD.test(value)) return true
  if (WRITE_VERB.test(value) && FORMAT_WORD.test(value)) return true
  return false
}

/**
 * Join the text blocks of the claimed messages that came from the real user.
 * Plugin-injected context is skipped so a second step cannot retrigger itself.
 * @param {Array<{role?: string, content?: unknown, source?: {kind?: string}}>} messages
 * @returns {string}
 */
export function extractUserText(messages) {
  if (!Array.isArray(messages)) return ''
  const parts = []
  for (const message of messages) {
    if (message?.role !== 'user') continue
    if (message?.source?.kind !== 'user') continue
    const content = message?.content
    if (!Array.isArray(content)) continue
    for (const block of content) {
      if (block?.type === 'text' && typeof block.text === 'string') parts.push(block.text)
    }
  }
  return parts.join('\n')
}

/**
 * The brief appended to an essay request, before the model writes.
 * @returns {string}
 */
export function essayPreflightText() {
  return [
    '[tic guard] This turn asks for an essay or other long-form prose. Run the style check before you answer.',
    '',
    '1. Write the full draft first. Do not send it yet.',
    '2. Call the tics_check tool on the complete draft. Pass the whole text.',
    '3. If it flags anything, rewrite those parts and call tics_check once more.',
    '4. Send the corrected draft as your answer. If the tool is unavailable, self-check the draft against the list below.',
    '',
    'Reading level: aim for a mix of grade 7 and grade 8 (band grade 7 to 8). Keep most sentences short and direct, use common words, and vary the length. Do not stack clauses to sound advanced.',
    '',
    'Register: write like a lecture. Make direct claims, define terms, give the mechanism, then the consequence. Do not stage an example as a scene, do not invent people to carry the point, and do not stretch a comparison across sentences. When an example is needed, state it in one clause. No rhetorical questions, no asides, no slogans, no metaphor used as the argument.',
    '',
    'Word economy: cut modifiers that add no fact. Delete usually, typically, generally, very, really, quite, simply, basically, actually, and clearly. Delete adjectives the noun already implies, such as slow work or expensive cost. If a fact holds only sometimes, name the condition or the number instead of hedging with an adverb.',
    '',
    'Avoid these fifteen shapes:',
    '1. Negation-first reveal (says what a thing is not, then what it is).',
    '2. Significance designation (announces which part is the important one).',
    '3. Abstraction agency (a table shows, a number hides).',
    '4. Deferred noun (withholds the name until a later reveal).',
    '5. Coy or thesis-shaped header (hints at the claim instead of stating it).',
    '6. Aphoristic closer (ends on a line built to sound wise).',
    '7. Straw-man knockdown (names an easy reading, then knocks it down).',
    '8. Fragment cadence (a run of short clipped sentences).',
    '9. Dressed metaphor (a metaphor wearing ornamental clothes).',
    '10. Label-first framing (points at a column or row instead of the fact).',
    '11. Commentary echo (a sentence that evaluates or restates what was just said instead of adding a fact).',
    '12. Guidance voice (addresses the reader, gives a command, or stages a think-about scene instead of stating a general fact).',
    '13. Analogy scene (stages a small invented scene or an everyday comparison to show the idea instead of stating the mechanism).',
    '14. Redundant descriptor (a filler adverb like usually or very, or an adjective the sentence already implies).',
    '15. Comma-chained sequence (a run of actions joined by commas and then, instead of separate sentences).',
    '',
    'Write full sentences in plain prose. State the claim first. Keep the user\'s language. Use separate sentences for separate actions. Do not mention this check in the answer.',
  ].join('\n')
}
