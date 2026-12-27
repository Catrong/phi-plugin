/** @typedef {Record<string, Record<string, Record<string, [number, number]>>>} Averages */

/** @param {Uint8Array} bytes @returns {Averages} */
export function decodeAvgBinary(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const utf8 = new TextDecoder('utf-8', { fatal: true })
    if (bytes.length < 8 || utf8.decode(bytes.subarray(0, 4)) !== 'AVG2') throw Error('均值二进制文件头无效')
    const offset = 8 + view.getUint32(4, true)
    const rows = (bytes.length - offset) / 14
    if (rows < 0 || !Number.isInteger(rows)) throw Error('均值二进制长度无效')
    const header = JSON.parse(utf8.decode(bytes.subarray(8, offset)))
    if (!Array.isArray(header) || header.length !== 2) throw Error('均值索引无效')
    const [charts, ranges] = header
    if (!Array.isArray(charts) || charts.length > 65536 || !Array.isArray(ranges) || !ranges.length) throw Error('均值字典无效')
    const seen = new Set()
    for (const chart of charts) {
        if (!Array.isArray(chart) || chart.length !== 2 || typeof chart[0] !== 'string' || !chart[0].endsWith('.0') ||
            !['EZ', 'HD', 'IN', 'AT'].includes(chart[1]) || seen.has(chart[0] + chart[1])) throw Error('均值谱面字典无效')
        seen.add(chart[0] + chart[1])
    }
    /** @type {Averages} */
    const windows = {}
    let row = 0
    for (const range of ranges) {
        if (!Array.isArray(range) || range.length !== 2) throw Error('均值索引项无效')
        const [key, count] = range
        if (typeof key !== 'string' || !/^\d{1,4},\d{1,4}$/.test(key) || Object.hasOwn(windows, key) ||
            !Number.isSafeInteger(count) || count < 0 || count > rows - row) throw Error('均值区间无效')
        const [low, high] = key.split(',').map(Number)
        if (low > high || high > 4000) throw Error('均值区间越界')
        windows[key] = {}
        const songs = windows[key]
        for (let i = 0; i < count; i++, row++) {
            const chart = charts[view.getUint16(offset + row * 2, true)]
            if (!chart) throw Error('均值谱面编号越界')
            const [id, rank] = chart
            const samples = view.getUint32(offset + rows * 2 + row * 4, true)
            const acc = view.getFloat64(offset + rows * 6 + row * 8, true)
            const levels = songs[id] ??= {}
            if (levels[rank] || !samples || !Number.isFinite(acc) || acc < 0 || acc > 100) throw Error('均值二进制记录无效')
            levels[rank] = [acc, samples]
        }
    }
    if (row !== rows) throw Error('均值记录数量不匹配')
    return windows
}
