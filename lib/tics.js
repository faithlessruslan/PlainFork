/**
 * The tic catalog. This is the single source of truth for:
 * - the prompt contract returned by `get_style_contract`,
 * - the patterns scanned by `detect.js`,
 * - the fix text returned with a verdict.
 *
 * Every entry comes from the table in the source screenshot. Examples are
 * normalized: the label-first row drops the swear word, everything else is
 * kept as written.
 */

/**
 * @typedef {object} Tic
 * @property {string} id stable machine id
 * @property {string} name short display name
 * @property {string} definition one plain sentence
 * @property {string} example the example sentence from the table
 * @property {string} signal what the lexical filter looks for (plain words)
 * @property {string} fix the corrective instruction the writer must follow
 * @property {{re: RegExp, strength: 'low'|'high'}[]} patterns cheap candidate patterns
 * @property {boolean} [deterministic] true when a high-confidence lexical hit is
 *   trustworthy on its own and does not need the local guide's confirmation
 */

/** @type {readonly Tic[]} */
export const TICS = Object.freeze([
  {
    id: 'negation-first-reveal',
    name: 'Negation-first reveal',
    definition: 'Says what a thing is not, then reveals what it is.',
    example: 'It is not a wrong answer. It is a non-answer.',
    signal: 'a "not X" claim followed by an "it is Y" reveal',
    fix: 'State Y directly and delete the "not X" half. One positive claim only.',
    patterns: [
      {
        re: /\b(?:it|this|that|they|these|those|he|she)\s+(?:is|are|was|were|isn't|aren't|wasn't|weren't)\s+not\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:is|are|was|were)\s+not\s+(?:a|an|the|just|only|about|wrong|bad|real|simply)\b[^.!?\n]{0,60}[.!?]\s*(?:It|That|This|They|Those)\s+(?:is|are|was|were|does|do|did)\b/gi,
        strength: 'high',
      },
      {
        re: /\bnot\s+(?:because|that|the|a|an)\b[^.!?\n]{0,80}[.!?]\s*(?:but|it|this|that)\b/gi,
        strength: 'low',
      },
      {
        re: /\b(?:is|are|was|were)\s+(?:simple|easy|cheap|fast|obvious|clear|fine|good),?\s+but\s+(?:the|a|an)\s+[^.!?\n]{0,50}\s+(?:is|are|was|were)\s+not\b/gi,
        strength: 'low',
      },
    ],
  },
  {
    id: 'significance-designation',
    name: 'Significance designation',
    definition: 'Announces that one element is the important one instead of just using it.',
    example: 'It is the leg that answers the actual question.',
    signal: 'a noun named as the part that matters, counts, decides, or answers',
    fix: 'Use the element or state the result. Delete the sentence that labels it as the important part.',
    patterns: [
      {
        re: /\b(?:the|that|this)\s+(?:one\s+)?(?:part|piece|bit|row|column|leg|line|number|detail|figure|case|step|sentence)\s+(?:that|which)\s+(?:actually\s+)?(?:matters|counts|answers|decides|changes|moves|drives)\b/gi,
        strength: 'high',
      },
      {
        re: /\bthe\s+actual\s+(?:question|answer|point|issue|problem|reason|story|rule|number)\b/gi,
        strength: 'high',
      },
      { re: /\bwhat\s+(?:actually|really)\s+matters\b/gi, strength: 'low' },
      {
        re: /\b(?:is|are)\s+the\s+(?:whole|real|actual)\s+(?:point|story|game|answer)\b/gi,
        strength: 'low',
      },
    ],
  },
  {
    id: 'abstraction-agency',
    name: 'Abstraction agency',
    definition: 'An abstract noun does a human action: a table shows, a median hides.',
    example: 'Median hides it. / The table shows it.',
    signal:
      'abstract subject (table, data, median, number, list, gap) plus show/hide/tell/want/know',
    fix: 'Name the reader or the author as the actor, or state the fact without an actor.',
    patterns: [
      {
        re: /\b(?:the\s+)?(?:table|chart|graph|data|number|numbers|median|mean|average|list|column|row|gap|pattern|figure|text|sentence|word|label|result|results|evidence|silence|math|formula)\s+(?:shows|hides|tells|says|wants|knows|reveals|proves|decides|answers|speaks|lies|refuses)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:the\s+)?(?:table|chart|graph|data|number|median|list|gap|pattern|figure|text|label)\s+(?:is\s+)?(?:lying|hiding|keeping)\b/gi,
        strength: 'low',
      },
    ],
  },
  {
    id: 'deferred-noun',
    name: 'Deferred noun',
    definition: 'Withholds the name of the thing until later, forcing a reveal.',
    example: 'Five of those six rows are one cluster. The sixth is not.',
    signal:
      'a rank or ordinal subject (the sixth, the last one, the other two) with the noun withheld',
    fix: 'Name the thing in the same sentence you talk about it. No late reveal.',
    patterns: [
      {
        re: /(?:^|[.!?]\s+)The\s+(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|other|next|remaining|rest|one|two|three|four|five|six)\s+(?:is|are|was|were|does|do|did|has|have|can|will)\b[^.!?\n]{0,40}(?:not|never|instead|different)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:one|two|three|four|five|six)\s+of\s+(?:those|these|the)\s+\w+\s+(?:is|are)\s+\w+\.?\s+The\s+(?:other|rest|remaining|sixth|seventh)\b/gi,
        strength: 'high',
      },
    ],
  },
  {
    id: 'coy-header',
    name: 'Coy or thesis-shaped header',
    definition: 'A heading or opener that hints at the claim without stating it.',
    example: 'What "exhausted" means. / The one gap that does clear the bar.',
    signal:
      'a short heading with a quoted word, a "what X means" opener, or a "the one X that Y" opener',
    fix: 'Replace the coy heading with the claim itself, stated as a plain sentence.',
    patterns: [
      { re: /^#{1,6}\s+.*["\u201c].{1,40}["\u201d].*$/m, strength: 'high' },
      {
        re: /(?:^|\n)\s*(?:What|How)\s+["\u201c]?[a-z][\w-]*["\u201d]?\s+(?:really\s+)?means\b/gi,
        strength: 'high',
      },
      {
        re: /(?:^|\n)\s*The\s+one\s+\w+\s+that\s+(?:does|actually|still|really|would)\b/gi,
        strength: 'high',
      },
      {
        re: /(?:^|\n)\s*(?:Why|When|Where)\s+(?:the|a|an)\s+\w+\s+(?:is|was|does)\b[^\n.!?]{0,40}$/gim,
        strength: 'low',
      },
    ],
  },
  {
    id: 'aphoristic-closer',
    name: 'Aphoristic closer',
    definition: 'Ends on a line built to sound wise instead of on the fact.',
    example: 'It is the kind of number that looks like evidence and is not.',
    signal: 'a last line with "the kind of X that Y", "looks like", "is and is not"',
    fix: 'Delete the closing line or replace it with the plain fact it was dressing up.',
    patterns: [
      {
        re: /\b(?:it|that|this|they)\s+(?:is|are|was|were)\s+the\s+kind\s+of\s+\w+\s+that\b/gi,
        strength: 'high',
      },
      { re: /\blooks?\s+like\s+\w+\s+and\s+(?:is|does|was)\s+not\b/gi, strength: 'high' },
      {
        re: /\bsounds?\s+like\s+\w+\s+(?:but|and)\b[^.!?\n]{0,40}(?:not|never|isn't|wasn't)\b/gi,
        strength: 'low',
      },
      { re: /\bthe\s+kind\s+of\s+\w+\s+that\s+(?:looks|sounds|feels|seems)\b/gi, strength: 'low' },
      {
        re: /\bis\s+not\s+evidence\b|\bthat\s+is\s+not\s+a\s+\w+,?\s+it\s+is\s+a\b/gi,
        strength: 'low',
      },
    ],
  },
  {
    id: 'straw-man-knockdown',
    name: 'Straw-man knockdown',
    definition: 'Names an obvious reading, then knocks it down to look sharp.',
    example: '"It thinks twice as long" is the obvious reading, and it is wrong.',
    signal: 'obvious reading, easy interpretation, you might think, and it is wrong',
    fix: 'Drop the invented reader position. State the correct claim only.',
    patterns: [
      {
        re: /\b(?:the\s+)?(?:obvious|easy|natural|simplest|cursory|surface)\s+(?:reading|interpretation|conclusion|assumption|answer|view)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:you|one|readers?)\s+(?:might|would|may|will)\s+(?:think|assume|expect|guess|believe)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:and\s+)?(?:it|that|this)\s+is\s+(?:wrong|false|not\s+what\s+happened|backwards)\b/gi,
        strength: 'low',
      },
      {
        re: /\b(?:sounds?|seems?)\s+(?:right|plausible|reasonable),?\s+(?:but|and)\b/gi,
        strength: 'low',
      },
    ],
  },
  {
    id: 'fragment-cadence',
    name: 'Fragment cadence',
    definition: 'A run of short clipped sentences used for rhythm.',
    example: 'Six legs. One GPU, one server build, one sampler, one question set.',
    signal: 'three or more consecutive sentences under six words',
    fix: 'Merge the fragments into full sentences and keep one rhythm only.',
    patterns: [], // handled by a sentence-shape rule in detect.js, not a regex
  },
  {
    id: 'dressed-metaphor',
    name: 'Dressed metaphor',
    definition: 'A metaphor wearing ornamental clothes instead of a plain comparison.',
    example: 'That is information loss wearing the costume of a style fix.',
    signal: 'a metaphor with wearing, costume, dressed, uniform, mask',
    fix: 'Delete the costume language. Say what the thing literally does.',
    patterns: [
      {
        re: /\bwearing\s+the\s+(?:costume|clothes|uniform|mask|dress|outfit|robes)\s+of\b/gi,
        strength: 'high',
      },
      { re: /\b(?:dressed|dressing)\s+(?:up\s+)?as\b/gi, strength: 'low' },
      {
        re: /\b(?:is|are)\s+(?:just|only)\s+\w+\s+(?:with|in)\s+(?:better|nicer|fancier|new)\s+(?:manners|clothes|packaging|lighting)\b/gi,
        strength: 'low',
      },
      { re: /\bthe\s+costume\s+of\b/gi, strength: 'low' },
    ],
  },
  {
    id: 'label-first-framing',
    name: 'Label-first framing',
    definition: 'Points at where a thing sits or what it is called instead of saying what it does.',
    example: 'The left column of this table.',
    signal: 'a pointer at a column, row, cell, box, or label as the subject',
    fix: 'Name the thing itself and say what it means. Do not point at the layout.',
    patterns: [
      {
        re: /(?:^|[.!?]\s+)(?:The|That|This)\s+(?:left|right|top|bottom|middle|first|last|second|third|upper|lower)\s+(?:column|row|line|cell|box|panel|section|block|table|item)\s+(?:of|in)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:the|that|this)\s+(?:column|row|cell|label|heading|header)\s+(?:on|of|in)\s+(?:the|this|that)\s+(?:table|chart|grid|list|page)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:the|that|this)\s+(?:word|label|name)\s+["\u201c].{1,30}["\u201d]\s+(?:is|means|does|doesn't)\b/gi,
        strength: 'low',
      },
    ],
  },
  {
    id: 'commentary-echo',
    name: 'Commentary echo',
    definition:
      'Adds a sentence that evaluates or restates the previous point in general terms instead of adding a fact.',
    example: 'That works well when the pattern of use is stable.',
    signal:
      'a sentence starting with that/this/it that judges the previous claim (works well, matters, applies, is where, is the hard part) and adds no new fact',
    fix: 'Delete the sentence. If the point needs support, put the concrete fact or example in its place.',
    patterns: [
      {
        re: /(?:^|[.!?]\s+)(?:That|This|It|These|Those)\s+(?:also\s+)?(?:works?|matters?|applies|holds|helps?|means?|shows?|tells?|sounds?)\b[^.!?\n]{0,90}\b(?:when|if|because|here|too|as well|in practice|in general|by design|for most|either way)\b/gi,
        strength: 'high',
      },
      {
        re: /(?:^|[.!?]\s+)(?:That|This)\s+(?:is|was)\s+(?:where|why|how|the\s+(?:part|tricky|hard|hardest|interesting|key|real|main|whole|catch))\b/gi,
        strength: 'high',
      },
      {
        re: /(?:^|[.!?]\s+)(?:The same|This same|That same)\s+(?:applies|holds|is true|goes for)\b/gi,
        strength: 'high',
      },
      {
        re: /(?:^|[.!?]\s+)(?:That|This|It)\s+(?:also\s+)?(?:works|matters|applies|holds|helps)\b[^.!?\n]{0,40}[.!?]/gi,
        strength: 'low',
      },
      {
        re: /\b(?:is|are|was|were)\s+(?:the\s+)?(?:hardest|trickiest|most important|most interesting|least obvious)\s+(?:part|bit|piece|thing|question|problem)\b/gi,
        strength: 'low',
      },
      {
        re: /\bthe\s+(?:trade-?off|rule|idea|point|approach|pattern|result|choice|behavior|behaviour)\s+(?:is|was)\s+(?:expected|fine|normal|common|reasonable|sound|the point)\b/gi,
        strength: 'low',
      },
      {
        re: /\b(?:follows?|shares?|obeys?|uses?)\s+the\s+same\s+(?:rules?|laws?|pattern|logic|idea|structure)\b/gi,
        strength: 'low',
      },
      {
        re: /\bneeds?\s+(?:a|its|their)\s+(?:own\s+)?(?:rule|answer|plan|strategy|approach|policy)\b/gi,
        strength: 'low',
      },
      {
        re: /(?:^|[.!?]\s+)(?:What|Which)\s+[^.!?\n]{0,60}\b(?:matters|counts|decides|determines)\b/gi,
        strength: 'low',
      },
      {
        re: /(?:^|[.!?]\s+)(?:The|This)\s+(?:failure|risk|problem|lesson|point)\s+(?:to\s+(?:watch|remember|avoid)|is)\b/gi,
        strength: 'low',
      },
    ],
  },
  {
    id: 'guidance-voice',
    name: 'Guidance voice',
    definition:
      'Addresses the reader or gives instructions as if advising a person, instead of stating a general fact.',
    example: "Get the key wrong and one person sees another person's data.",
    signal:
      'second person (you, your), a sentence that starts with an imperative verb, or a chatty opener like think about, imagine, here, so',
    fix: "Rewrite it as a third-person general statement: name the actor and the outcome, and delete 'you' and the command.",
    deterministic: true,
    patterns: [
      { re: /\b(?:you|your|you're|you'll|you've|yourself)\b/gi, strength: 'high' },
      {
        re: /(?:^|[.!?]\s+)(?:Get|Think|Imagine|Consider|Remember|Note|Don'?t|Never|Always|Picture|Suppose)\b[^.!?\n]{0,90}/gi,
        strength: 'high',
      },
      {
        re: /\b(?:let'?s|let us|here'?s|think about|imagine|picture this|so imagine)\b/gi,
        strength: 'high',
      },
      { re: /(?:^|[.!?]\s+)(?:So|Now|Next|Then|Here)\b/gi, strength: 'low' },
      {
        re: /(?:^|[.!?]\s+)(?:None of this|All of this|This whole|The whole thing)\b/gi,
        strength: 'low',
      },
      {
        re: /\b(?:obviously|of course|pretty much|kind of|sort of|just|really|a lot of)\b/gi,
        strength: 'low',
      },
    ],
  },
  {
    id: 'analogy-scene',
    name: 'Analogy scene',
    definition:
      'Explains the idea by staging a small invented scene or an extended everyday comparison instead of stating the mechanism.',
    example: 'A cook who keeps salt and pepper on the counter shows the idea.',
    signal:
      'an invented person or scene offered to show the idea, or a long "X is like Y" comparison',
    fix: 'Delete the scene. State the mechanism in one direct sentence. Keep at most one short example, stated in a single clause.',
    deterministic: true,
    patterns: [
      {
        re: /(?:^|[.!?]\s+)(?:A|An)\s+(?:[a-z]+\s+){1,3}(?:who|that)\s+[^.!?\n]{0,90}\b(?:shows?|illustrates?|proves?|demonstrates?)\b[^.!?\n]{0,60}/gi,
        strength: 'high',
      },
      {
        re: /\b(?:shows?|illustrates?|demonstrates?|captures?)\s+(?:the|this)\s+(?:idea|point|pattern|principle|concept)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:think\s+(?:of|about)|picture|imagine)\s+(?:it|this|that|a|an|the|yourself)\b[^.!?\n]{0,90}/gi,
        strength: 'high',
      },
      {
        re: /\b(?:is|are|works?|behaves?|functions?)\s+(?:much\s+|a\s+lot\s+)?like\s+(?:a|an|the)\s+[a-z]+/gi,
        strength: 'low',
      },
      {
        re: /\b(?:the|this|that)\s+(?:everyday|homely|familiar)\s+(?:scene|analogy|comparison|story)\b/gi,
        strength: 'low',
      },
      {
        re: /\b(?:is|are)\s+(?:a|an)\s+(?:bet|gamble|game|story|dance|recipe|bridge|lens|map|journey)\b/gi,
        strength: 'low',
      },
    ],
  },
  {
    id: 'redundant-descriptor',
    name: 'Redundant descriptor',
    definition:
      'Adds an adverb or adjective that carries no fact: a hedge like usually, a puff like very, or a descriptor the sentence already implies.',
    example: 'The system usually caches a copy for the next request.',
    signal:
      'a filler adverb (usually, typically, very, really, simply, actually, clearly) or an adjective the noun already implies',
    fix: 'Delete the modifier. If the fact holds only sometimes, name the condition or the number. If it holds always, state it without the qualifier.',
    deterministic: true,
    patterns: [
      {
        re: /\b(?:very|really|quite|extremely|incredibly|remarkably|surprisingly)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:simply|basically|essentially|literally|actually|practically|virtually)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:obviously|clearly|definitely|certainly|surely|truly|frankly|honestly|arguably)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:usually|typically|generally|commonly|normally|ordinarily|frequently)\b/gi,
        strength: 'high',
      },
      {
        re: /\bfar\s+(?:less|more|fewer|better|worse|faster|slower|greater|smaller|higher|lower|too)\b/gi,
        strength: 'high',
      },
      {
        re: /\b(?:often|rarely|seldom|mostly|largely|somewhat|rather|fairly|relatively|particularly|especially|precisely|exactly|approximately)\b/gi,
        strength: 'low',
      },
      {
        re: /\b(?:in\s+general|for\s+the\s+most\s+part|to\s+some\s+extent|more\s+or\s+less)\b/gi,
        strength: 'low',
      },
      {
        re: /\b(?:slow\s+work|slow\s+process|fast\s+speed|small\s+in\s+size|large\s+in\s+size|expensive\s+cost|end\s+result|past\s+history)\b/gi,
        strength: 'low',
      },
    ],
  },
  {
    id: 'comma-chained-sequence',
    name: 'Comma-chained sequence',
    definition:
      'Chains several actions into one sentence with commas and then, instead of giving each action a sentence of its own.',
    example:
      'She said the word meningitis once, then said she needed cerebrospinal fluid to rule it out.',
    signal: 'a comma followed by then, and then, after which, or whereupon and another action',
    fix: 'Split the chain. Give each action a short sentence of its own, or make the second action a subordinate clause.',
    deterministic: true,
    patterns: [
      // A sentence that starts with a full clause, then chains a second action
      // with ", then". Conditional sentences ("If X, then Y") are skipped.
      {
        re: /(?:^|[.!?]\s+)(?!(?:If|When|Unless|Whether|Suppose|Assuming|Given|Once)\b)[^.!?\n]{10,140},\s+(?:and\s+)?then\s+(?!the\b|a\b|an\b|this\b|that\b|these\b|those\b|it\b|they\b|we\b|he\b|she\b|there\b|its\b)[a-z]+\b/gi,
        strength: 'high',
      },
      {
        re: /(?:^|[.!?]\s+)(?!(?:If|When|Unless|Whether|Suppose|Assuming|Given|Once)\b)[^.!?\n]{10,140},\s+(?:and\s+)?then\s+(?:the|a|an|this|that|these|those|it|they|we|he|she|there)\b/gi,
        strength: 'low',
      },
      { re: /,\s+(?:after which|after that|at which point|whereupon)\s+[a-z]+/gi, strength: 'low' },
      { re: /\band then\s+[a-z]+\b/gi, strength: 'low' },
    ],
  },
  {
    id: 'abrupt-shift',
    name: 'Abrupt shift',
    definition:
      'Opens a sentence on a new subject with no transition and no word carried over from the sentence before.',
    example: 'The cache stores the copy. Billing runs on a separate server.',
    signal:
      'two neighboring sentences in one paragraph that share no content word, where the second starts without a transition',
    fix: 'Tie the sentence to the one before it. Open with the transition that names the relation (however, therefore, for example, as a result), or repeat the key noun from the previous sentence. Start a new paragraph when the subject really changes.',
    deterministic: true,
    patterns: [], // handled by the sentence-link rule in detect.js, not a regex
  },
])

/** Lookup by id. @param {string} id @returns {Tic|undefined} */
export function ticById(id) {
  return TICS.find((tic) => tic.id === id)
}

/** Names for a set of ids. @param {string[]} ids @returns {string[]} */
export function ticNames(ids) {
  const wanted = new Set(ids)
  return TICS.filter((tic) => wanted.has(tic.id)).map((tic) => tic.name)
}

/** Canned corrective instructions for a set of ids. @param {string[]} ids @returns {string} */
export function fixFor(ids) {
  const wanted = new Set(ids)
  return TICS.filter((tic) => wanted.has(tic.id))
    .map((tic) => `${tic.name}: ${tic.fix}`)
    .join(' ')
}

/**
 * Compact contract injected into the main model's system prompt.
 * Kept short: it is present on every request of every turn.
 * @returns {string}
 */
export function contractText() {
  const rows = TICS.map((tic) => `${tic.name}: ${tic.definition} Example: ${tic.example}`).join(
    '\n',
  )
  return [
    'PROSE STYLE CONTRACT',
    'A verifier checks your final answer against this list of dull writing tics. If it flags one, you will be asked to rewrite the answer before the turn can end. Avoid them from the start.',
    '',
    rows,
    '',
    'Write plain prose. State the claim first. Use full sentences. No rhetorical shape, no quoted-label headings, no wise closing line.',
    "When a correction arrives, keep every fact, keep the user's language, and return only the rewritten answer. Never mention the verifier or the check.",
  ].join('\n')
}

/**
 * Candidate tic ids, sorted for a stable prompt.
 * @param {string[]} ids
 * @returns {string[]}
 */
export function normalizeTicIds(ids) {
  const wanted = new Set(ids)
  return TICS.filter((tic) => wanted.has(tic.id)).map((tic) => tic.id)
}
