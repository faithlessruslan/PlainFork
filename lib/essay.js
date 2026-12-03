/**
 * The essay brief returned by the `get_essay_brief` MCP tool.
 *
 * It gives an agent the draft, check, fix, send loop for long-form requests,
 * plus the register, word economy, sentence flow, and reading band rules.
 * The catalog itself lives in `tics.js`; this text is the short version an
 * agent can follow in one pass.
 */

/**
 * The brief appended to an essay request, before the model writes.
 * @returns {string}
 */
export function essayPreflightText() {
  return [
    '[plainfork] This turn asks for an essay or other long-form prose. Run the style check before you answer.',
    '',
    '1. Write the full draft first. Do not send it yet.',
    '2. Call the check_prose tool on the complete draft. Pass the whole text.',
    '3. If it flags anything, rewrite those parts and call check_prose once more.',
    '4. Send only the corrected draft. The user sees the polished text, not the draft.',
    '5. Send one answer per turn. If a check flags text that already went out, replace it. Do not post the draft and the fix as two answers.',
    '',
    'Reading level: aim for a mix of grade 7 and grade 8 (band grade 7 to 8). Keep most sentences short and direct, use common words, and vary the length. Do not stack clauses to sound advanced.',
    '',
    'Register: write like a lecture. Make direct claims, define terms, give the mechanism, then the consequence. Do not stage an example as a scene, do not invent people to carry the point, and do not stretch a comparison across sentences. When an example is needed, state it in one clause. No rhetorical questions, no asides, no slogans, no metaphor used as the argument.',
    '',
    'Word economy: cut modifiers that add no fact. Delete usually, typically, generally, very, really, quite, simply, basically, actually, and clearly. Delete adjectives the noun already implies, such as slow work or expensive cost. If a fact holds only sometimes, name the condition or the number instead of hedging with an adverb.',
    '',
    'Sentence flow: link each sentence to the one before it. When the next sentence adds a contrast, a cause, an example, or a result, open it with the transition that names the relation (however, therefore, for example, as a result). When it continues the same subject, carry one key noun over from the previous sentence. Start a new paragraph when the subject really changes, and do not open a sentence on a new subject with no bridge.',
    '',
    'Avoid these sixteen shapes:',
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
    '16. Abrupt shift (a new subject with no transition and no word carried over from the sentence before).',
    '',
    "Write full sentences in plain prose. State the claim first. Keep the user's language. Use separate sentences for separate actions. Do not mention this check in the answer.",
  ].join('\n')
}
