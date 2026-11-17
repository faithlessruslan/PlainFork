/**
 * Client for the local Qwen3:4b guide.
 *
 * The guide gets a small prompt: the two strongest tic definitions the scanner
 * proposed, and at most three candidate sentences. It must return one line of
 * minified JSON. On this 8 GB M3 only this mode returns direct JSON instead of
 * a long visible reasoning trace: POST /api/chat with stream:false,
 * think:false, format:'json', options.num_ctx set, keep_alive set, and
 * "/no_think" appended to the last user message.
 *
 * Every failure path resolves to {ok:false} so the plugin can fail open.
 */

import { createHash } from 'node:crypto'
import { candidateTicIds } from './detect.js'
import { ticById } from './tics.js'

const DEFAULTS = Object.freeze({
  url: 'http://127.0.0.1:11434',
  model: 'qwen3:4b',
  timeoutMs: 45000,
  numCtx: 4096,
  numPredict: 96,
  think: false,
})

const KEEP_ALIVE = '10m'
const MAX_PROMPT_TICS = 2
const MAX_EVIDENCE_LINES = 3
const MAX_USER_CHARS = 1200
const MAX_SENTENCE_CHARS = 300
const MAX_VERDICT_TICS = 3
const MAX_EVIDENCE_QUOTES = 2
const MAX_FIX_WORDS = 20
const MAX_CACHE_ENTRIES = 256

const SYSTEM_PROMPT = [
  'You are a prose style judge.',
  'Check one assistant answer against the listed dull-writing tics.',
  'Reply with one line of minified JSON only.',
].join(' ')

/**
 * @typedef {object} Verdict
 * @property {boolean} ok a usable answer was produced
 * @property {boolean} flag rewrite needed
 * @property {string[]} tics ids from lib/tics.js
 * @property {string[]} evidence short exact quotes from the answer
 * @property {string} fix imperative correction
 * @property {'qwen'|'cache'|'lexical'} source
 * @property {number} ms wall time
 * @property {string} model model id
 * @property {number} [promptChars] size of the built user prompt
 * @property {number} [outputTokens] guide output tokens, when the server reports them
 */

/** @param {unknown} value @param {number} fallback */
function positiveNumber(value, fallback) {
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) && number > 0 ? number : fallback
}

/** Collapse whitespace and cap length. */
function tidy(text, max) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

/** @param {number} started @param {() => number} now */
function elapsed(started, now) {
  return Math.max(0, Math.round(now() - started))
}

/** @param {() => number} now */
function cleanVerdict(started, now, model) {
  return {
    ok: true,
    flag: false,
    tics: [],
    evidence: [],
    fix: '',
    source: 'lexical',
    ms: elapsed(started, now),
    model,
    promptChars: 0,
    outputTokens: 0,
  }
}

/**
 * @param {() => number} now
 * @param {number} [promptChars]
 */
function failureVerdict(started, now, model, promptChars = 0) {
  return {
    ok: false,
    flag: false,
    tics: [],
    evidence: [],
    fix: '',
    source: 'qwen',
    ms: elapsed(started, now),
    model,
    promptChars,
    outputTokens: 0,
  }
}

/** First well-formed JSON object in a raw model reply, or null. */
function extractJsonObject(raw) {
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) return raw
  const text = String(raw ?? '').trim()
  if (!text) return null
  const unfenced = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  const tryParse = (value) => {
    try {
      const parsed = JSON.parse(value)
      return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
    } catch {
      return null
    }
  }
  const direct = tryParse(unfenced)
  if (direct) return direct
  const start = unfenced.indexOf('{')
  if (start < 0) return null
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < unfenced.length; i++) {
    const ch = unfenced[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') {
      inString = true
    } else if (ch === '{') {
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0) return tryParse(unfenced.slice(start, i + 1))
    }
  }
  return null
}

/** Take the next sentence after the one starting at `from`, for prompt context. */
function nextSentenceAfter(text, from) {
  let i = from
  while (i < text.length && /\s/.test(text[i])) i++
  if (i >= text.length) return ''
  const start = i
  for (; i < text.length && i - start < 120; i++) {
    const ch = text[i]
    if (ch === '.' || ch === '!' || ch === '?') {
      i++
      break
    }
    if (ch === '\n' && text[i + 1] === '\n') break
  }
  return tidy(text.slice(start, i), 100)
}

/**
 * Parse one raw model reply into a verdict.
 * Accepts minified, pretty-printed, or fenced JSON. Unknown tic ids are
 * dropped and the output caps are enforced, so a chatty model cannot inflate
 * the steering message. Nothing here throws.
 * @param {unknown} raw
 * @param {Array<{tic: string}>} candidates
 * @returns {Verdict}
 */
export function parseVerdict(raw, candidates) {
  const base = (ok, flag, tics, evidence, fix) => ({
    ok,
    flag,
    tics,
    evidence,
    fix,
    source: /** @type {'qwen'} */ ('qwen'),
    ms: 0,
    model: '',
  })
  const allowed = new Set(candidateTicIds(candidates ?? []))
  const object = extractJsonObject(raw)
  if (!object) return base(false, false, [], [], '')

  const flagRaw = object.flag
  const flagLike = flagRaw === true || flagRaw === false || flagRaw === 'true' || flagRaw === 'false'
  if (!flagLike) return base(false, false, [], [], '')
  const flag = flagRaw === true || flagRaw === 'true'

  const rawTics = Array.isArray(object.tics) ? object.tics : []
  const tics = []
  for (const rawTic of rawTics) {
    const id = String(rawTic ?? '').trim()
    if (allowed.has(id) && !tics.includes(id)) tics.push(id)
    if (tics.length >= MAX_VERDICT_TICS) break
  }

  const rawEvidence = Array.isArray(object.evidence)
    ? object.evidence
    : typeof object.evidence === 'string'
      ? [object.evidence]
      : []
  const evidence = []
  for (const rawQuote of rawEvidence) {
    const quote = tidy(rawQuote, 160)
    if (quote && !evidence.includes(quote)) evidence.push(quote)
    if (evidence.length >= MAX_EVIDENCE_QUOTES) break
  }

  const fixWords = tidy(object.fix, 400).split(/\s+/).filter(Boolean).slice(0, MAX_FIX_WORDS)
  return base(true, flag, tics, evidence, fixWords.join(' '))
}

/** One short guide line per proposed tic: id, definition, signal, example. */
function compactTicLine(id) {
  const tic = ticById(id)
  return `- ${tic.id}: ${tic.definition} Signal: ${tic.signal}. Example: ${tic.example}`
}

/**
 * Build the guide prompt. Returns null when there is nothing to check.
 * Only the two strongest candidate tics and at most three candidate sentences
 * are sent, and the user prompt is kept under MAX_USER_CHARS.
 * @param {string[]} ids
 * @param {Array<object>} candidates
 * @param {string} text
 */
function buildPrompt(ids, candidates, text) {
  if (ids.length === 0) return null
  const ticLines = ids.slice(0, MAX_PROMPT_TICS).map(compactTicLine)

  const unique = new Map()
  for (const candidate of candidates) {
    if (!candidate || typeof candidate.tic !== 'string') continue
    const sentence = tidy(candidate.sentence || candidate.quote, MAX_SENTENCE_CHARS)
    if (!sentence) continue
    const existing = unique.get(sentence)
    if (existing) {
      existing.tics.add(candidate.tic)
      continue
    }
    const start = Number.isFinite(candidate.start) ? candidate.start : 0
    unique.set(sentence, { sentence, start, tics: new Set([candidate.tic]) })
  }
  let entries = [...unique.values()].sort((a, b) => a.start - b.start).slice(0, MAX_EVIDENCE_LINES)
  if (entries.length === 0) return null

  const buildUser = (list, sentenceLimit, withContext) => {
    const evidenceLines = list.map((entry, index) => {
      const sentence = tidy(entry.sentence, sentenceLimit)
      let context = ''
      if (withContext && index === 0) {
        const at = text.indexOf(entry.sentence.slice(0, 60))
        const next = at >= 0 ? nextSentenceAfter(text, at + entry.sentence.length) : ''
        if (next) context = ` (next: "${next}")`
      }
      return `- "${sentence}"${context}`
    })
    return [
      'Tics to check:',
      ...ticLines,
      '',
      'Candidate sentences from the answer (context in brackets):',
      ...evidenceLines,
      '',
      'Return exactly one line of JSON (minified, no markdown):',
      '{"flag": true or false, "tics": ["tic id"], "evidence": ["short exact quote from the answer"], "fix": "one imperative sentence"}',
      'Set flag true only when at least one listed tic is clearly present.',
      '/no_think',
    ].join('\n')
  }

  let sentenceLimit = 220
  let withContext = true
  let user = buildUser(entries, sentenceLimit, withContext)
  for (let attempt = 0; attempt < 24 && user.length > MAX_USER_CHARS; attempt++) {
    if (withContext) {
      withContext = false
    } else if (sentenceLimit > 80) {
      sentenceLimit -= 40
    } else if (entries.length > 1) {
      entries = entries.slice(0, -1)
    } else {
      sentenceLimit = 60
    }
    user = buildUser(entries, sentenceLimit, withContext)
  }

  return {
    system: SYSTEM_PROMPT,
    user,
    evidenceKey: entries.map((entry) => entry.sentence).join('\n'),
  }
}

/** Stable cache key: model + proposed tic ids + candidate sentences. */
function cacheKey(model, ids, evidenceKey) {
  return createHash('sha256').update([model, ids.join(','), evidenceKey].join('\u0000')).digest('hex')
}

/**
 * Create the guide client.
 * @param {{url?: string, model?: string, timeoutMs?: number, numCtx?: number,
 *   numPredict?: number, think?: boolean, fetchImpl?: typeof fetch,
 *   now?: () => number, cache?: Map<string, Verdict>}} [options]
 * @returns {{verify: (input: {text: string, candidates: object[], signal?: AbortSignal}) => Promise<Verdict>, warmup: () => Promise<void>}}
 */
export function createQwen(options = {}) {
  const url = String(options.url ?? DEFAULTS.url).replace(/\/+$/, '')
  const model = String(options.model ?? DEFAULTS.model)
  const timeoutMs = positiveNumber(options.timeoutMs, DEFAULTS.timeoutMs)
  const numCtx = positiveNumber(options.numCtx, DEFAULTS.numCtx)
  const numPredict = positiveNumber(options.numPredict, DEFAULTS.numPredict)
  const think = options.think === true
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const now = typeof options.now === 'function' ? options.now : Date.now
  const cache = options.cache instanceof Map ? options.cache : new Map()

  function requestBody(messages, predict) {
    return JSON.stringify({
      model,
      messages,
      stream: false,
      think,
      format: 'json',
      keep_alive: KEEP_ALIVE,
      options: { num_ctx: numCtx, temperature: 0, num_predict: predict },
    })
  }

  /**
   * Warm the model once at startup so the first real check is not a cold load.
   * Best effort: never throws, never reports a verdict.
   * @returns {Promise<void>}
   */
  async function warmup() {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), Math.max(timeoutMs, 15000))
    try {
      await fetchImpl(`${url}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: requestBody([{ role: 'user', content: 'ping' }], 1),
        signal: controller.signal,
      })
    } catch {
      // warm-up is best effort
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Never rejects. Returns {ok:false} on timeout, network error, or bad reply.
   * @param {{text: string, candidates: object[], signal?: AbortSignal}} input
   * @returns {Promise<Verdict>}
   */
  async function verify(input = {}) {
    const started = now()
    const text = String(input.text ?? '')
    const candidates = Array.isArray(input.candidates) ? input.candidates : []
    const signal = input.signal
    const ids = candidateTicIds(candidates).filter((id) => ticById(id) !== undefined)
    const prompt = buildPrompt(ids, candidates, text)
    if (!prompt) return cleanVerdict(started, now, model)
    const promptChars = prompt.user.length

    const key = cacheKey(model, ids, prompt.evidenceKey)
    const cached = cache.get(key)
    if (cached) return { ...cached, source: 'cache', ms: elapsed(started, now) }
    if (signal?.aborted) return failureVerdict(started, now, model, promptChars)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new Error('tics-guard: guide timeout')), timeoutMs)
    const onAbort = () => controller.abort(signal?.reason)
    if (signal) {
      if (signal.aborted) controller.abort()
      else signal.addEventListener('abort', onAbort, { once: true })
    }

    // Guarantee the timeout even if a custom fetch ignores the abort signal.
    const aborted = new Promise((_, reject) => {
      const onControllerAbort = () => reject(controller.signal.reason ?? new Error('aborted'))
      if (controller.signal.aborted) onControllerAbort()
      else controller.signal.addEventListener('abort', onControllerAbort, { once: true })
    })

    try {
      const response = await Promise.race([
        fetchImpl(`${url}/api/chat`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: requestBody(
            [
              { role: 'system', content: prompt.system },
              { role: 'user', content: prompt.user },
            ],
            numPredict,
          ),
          signal: controller.signal,
        }),
        aborted,
      ])
      if (!response || response.ok === false) return failureVerdict(started, now, model, promptChars)
      const data = await response.json()
      const verdict = parseVerdict(data?.message?.content ?? '', candidates)
      verdict.ms = elapsed(started, now)
      verdict.model = model
      verdict.promptChars = promptChars
      verdict.outputTokens = Number.isFinite(Number(data?.eval_count)) ? Number(data.eval_count) : 0
      if (verdict.ok) {
        if (cache.size >= MAX_CACHE_ENTRIES) {
          const oldest = cache.keys().next()
          if (!oldest.done) cache.delete(oldest.value)
        }
        cache.set(key, verdict)
      }
      return verdict
    } catch {
      return failureVerdict(started, now, model, promptChars)
    } finally {
      clearTimeout(timer)
      if (signal) signal.removeEventListener('abort', onAbort)
    }
  }

  return { verify, warmup }
}
