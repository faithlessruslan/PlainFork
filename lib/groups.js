/**
 * Grouped verification: one guide call per tic kind.
 *
 * A whole-text call gets only the first few candidate sentences, so a long
 * essay loses later tics. Grouping candidates by tic and calling the guide
 * once per kind covers more of the document at the cost of one local model
 * call per tic kind that appears.
 */

const DEFAULT_MAX_GROUPS = 5
const DEFAULT_MAX_PER_GROUP = 3

/**
 * Rank tic groups: high-strength groups first, then the largest.
 * @param {Array<{tic: string, strength?: string}>} candidates
 * @param {number} maxGroups
 * @returns {{tic: string, list: object[], strong: number, count: number}[]}
 */
export function groupCandidates(candidates, maxGroups = DEFAULT_MAX_GROUPS) {
  const grouped = new Map()
  for (const candidate of candidates ?? []) {
    if (candidate === null || typeof candidate !== 'object' || typeof candidate.tic !== 'string') continue
    if (!grouped.has(candidate.tic)) grouped.set(candidate.tic, [])
    grouped.get(candidate.tic).push(candidate)
  }
  return [...grouped.entries()]
    .map(([tic, list]) => ({
      tic,
      list,
      strong: list.some((candidate) => candidate.strength === 'high') ? 1 : 0,
      count: list.length,
    }))
    .sort((a, b) => b.strong - a.strong || b.count - a.count)
    .slice(0, Math.max(1, Math.floor(maxGroups)))
}

/**
 * Run one guide call per tic group and fold the results into one verdict.
 * Never throws: a failed group is marked ok:false and the rest continue.
 * @param {{verify: Function}} qwen
 * @param {{text: string, candidates: object[], maxGroups?: number,
 *   maxPerGroup?: number, signal?: AbortSignal}} input
 * @returns {Promise<{verdict: object, groups: object[]}>}
 */
export async function verifyGroups(qwen, {
  text,
  candidates,
  maxGroups = DEFAULT_MAX_GROUPS,
  maxPerGroup = DEFAULT_MAX_PER_GROUP,
  signal,
} = {}) {
  const startedAt = Date.now()
  const ranked = groupCandidates(candidates, maxGroups)
  const groups = []
  for (const group of ranked) {
    if (signal?.aborted === true) break
    let verdict
    try {
      verdict = await qwen.verify({ text, candidates: group.list.slice(0, maxPerGroup), signal })
    } catch {
      verdict = undefined
    }
    groups.push({
      tic: group.tic,
      ok: verdict?.ok === true,
      flag: verdict?.ok === true && verdict.flag === true,
      tics: Array.isArray(verdict?.tics) ? verdict.tics : [],
      evidence: Array.isArray(verdict?.evidence) ? verdict.evidence : [],
      fix: typeof verdict?.fix === 'string' ? verdict.fix : '',
      ms: Number.isFinite(verdict?.ms) ? verdict.ms : 0,
    })
  }
  const flagged = groups.filter((group) => group.flag)
  const tics = [...new Set(flagged.flatMap((group) => group.tics))]
  const evidence = [...new Set(flagged.flatMap((group) => group.evidence))].slice(0, 6)
  const fixes = [...new Set(flagged.map((group) => group.fix).filter((fix) => fix !== ''))].slice(0, 2)
  return {
    verdict: {
      ok: groups.some((group) => group.ok),
      flag: flagged.length > 0,
      tics: tics.length > 0 ? tics : [...new Set(groups.flatMap((group) => group.tics))],
      evidence,
      fix: fixes.join(' '),
      source: 'qwen',
      ms: Date.now() - startedAt,
      model: '',
    },
    groups,
  }
}
