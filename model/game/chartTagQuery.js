import { z } from 'zod/v4'
import { getChartTagCategoryVoteNames } from './tagAnalysis/chartTagCategories.js'

const tag = z.object({
    name: z.string().trim().min(1).max(256).regex(/^[^\x00-\x1f\x7f]+$/),
    description: z.string().trim().nullish(),
})
export const tagTreeSchema = z.array(tag.extend({
    children: z.array(tag.extend({ children: z.array(z.never()) })),
})).min(1)

/** @typedef {z.infer<typeof tagTreeSchema>} TagTree */
/** @typedef {import('./tagAnalysis/chartTagSnapshot.js').TagSnapshot['charts']} Charts */
/** @typedef {{name: string, description?: string | null, parents: string[], children: string[], votes: string[]}} TagDetail */

/** @param {string} input */
export function parseTagQuery(input) {
    const raw = input.trim()
    const forced = raw.startsWith('+')
    if (!forced && /\b(EZ|HD|IN|AT)\b/i.test(raw)) return 'song'
    const text = forced ? raw.slice(1).trim() : raw
    const suffix = text.match(/(?:^|\s)-p(?:\s+(.*))?$/i)
    const page = suffix ? Number(suffix[1]) : 1
    const name = text.slice(0, suffix?.index).trim()
    if ((suffix && (!/^[1-9]\d*$/.test(suffix[1] ?? '') || !Number.isSafeInteger(page))) || (!name && (forced || suffix))) return 'invalid'
    return { name, page, forced: forced || !!suffix }
}

/** @param {TagTree} tree @param {string} input @returns {TagDetail | undefined} */
export function findTag(tree, input) {
    const same = (/** @type {string} */ value) => value.toLowerCase() === input.toLowerCase()
    const root = tree.find(item => same(item.name))
    const parents = tree.filter(item => item.children.some(child => same(child.name)))
    const leaf = parents[0]?.children.find(item => same(item.name))
    if (!root && leaf) {
        return { name: leaf.name, description: leaf.description, parents: parents.map(item => item.name), children: [], votes: [leaf.name] }
    }
    const category = root ?? tree.find(item => getChartTagCategoryVoteNames(item.name).some(same))
    if (!category) return
    const children = category.children.map(child => child.name)
    return { name: category.name, description: category.description, parents: [], children,
        votes: [...getChartTagCategoryVoteNames(category.name), ...children] }
}

const pageSize = 5

/**
 * @param {Charts} charts
 * @param {TagDetail} detail
 * @param {number} page
 * @param {Record<idString, {song?: string, chart?: Partial<Record<Charts[number][1], {difficulty?: number}>>} | undefined>} songs
 */
export function representativeCharts(charts, detail, page, songs) {
    const names = new Set(detail.votes)
    const matches = []
    for (const [key, rank, ballots, votes] of charts) {
        const id = /** @type {idString} */ (key)
        const song = songs[id]
        const difficulty = song?.chart?.[rank]?.difficulty
        if (!song?.song || difficulty == null || !Number.isFinite(difficulty)) continue
        // 同一选票可包含多个子标签
        let support = 0
        let label = ''
        for (const [name, , count] of votes) {
            if (names.has(name) && count > support) {
                support = count
                label = name
            }
        }
        if (support) matches.push({ id, song: song.song, rank, difficulty, label, support, ballots })
    }
    matches.sort((a, b) => b.support - a.support || a.ballots - b.ballots ||
        a.id.localeCompare(b.id) || a.rank.localeCompare(b.rank))
    return { page, pages: Math.max(1, Math.ceil(matches.length / pageSize)), total: matches.length,
        items: matches.slice((page - 1) * pageSize, page * pageSize) }
}
