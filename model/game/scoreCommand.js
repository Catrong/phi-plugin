/** @param {string} head */
export function scorePatterns(head) {
    const prefix = '^[#/](?:' + head + ')\\s*'
    return {
        b19: prefix + '(?:[bB]\\s*(?<count>[0-9]+)|rks|pgr|RKS|PGR)(?<args>.*)$',
        p30: prefix + '(?<mode>p|x|fc|P|X|FC)\\s*(?<count>[0-9]+)(?<args>.*)$',
        lmtAcc: prefix + 'lmt[aA]cc(?<args>.*)$',
    }
}

/** @param {string} value */
export function parseAccuracy(value) {
    const text = value.trim()
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null
    const acc = Number(text)
    return acc > 0 && acc <= 100 ? acc : null
}

/** @param {string} value */
export function parseTarget(value) {
    const parts = value.trim().split(/\s+/)
    const options = parts.filter(part => /^-id/i.test(part))
    if (!options.length) return { background: value.trim() }
    const index = parts.indexOf(options[0])
    const id = parts[index + 1]
    if (options.length !== 1 || !/^-id$/i.test(options[0]) || !/^\d+$/.test(id)) return null
    parts.splice(index, 2)
    return { background: parts.join(' '), id: /** @type {apiUserId} */ (id) }
}

/** @param {import('../save/Save.js').default} save @param {number} acc */
export async function limitedScores(save, acc) {
    const nnum = 33
    const scores = await save.getBestWithLimit(nnum, [{ type: 'acc', value: [acc, 100] }])
    return { scores, nnum }
}
