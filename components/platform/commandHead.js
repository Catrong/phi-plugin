/** @param {string} head */
export function literalCommandHead(head) {
    const first = head.replace(/^\((?:\?:)?(.*)\)$/, '$1').split('|')[0]
    if (/^[\p{L}\p{N}_-]*$/u.test(first)) return first
    return null
}
