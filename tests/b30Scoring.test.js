import assert from 'node:assert/strict'
import test from 'node:test'
import Save, { applyAllAverages } from '../model/save/Save.js'
import getInfo from '../model/game/getInfo.js'
import fCompute from '../model/game/fCompute.js'

/**
 * B30 评分口径契约测试（黑盒）。
 *
 * 期望值由本文件内的独立判据按契约重写，不 import 被测实现：
 * - 单曲 rks = difficulty * ((acc - 55) / 45)²，acc ∈ [70, 100]，满分即定数
 * - B30 = P3（acc === 100 的前 3 条）+ B27（全部成绩前 27 条），两池可重复，总分 /30
 * - 排名全序：rks 降序 → id 码点升序 → level 升序
 * - 推分建议：把显示总分推高 0.01 所需的最小 ACC，向上取整后必须真的够
 */

const BEST_SLOTS = 27
const PHI_SLOTS = 3
const DIVISOR = BEST_SLOTS + PHI_SLOTS
const RANKS = ['EZ', 'HD', 'IN', 'AT']

test('混合统计始终展示两阶段均值，全部统计仅在前 27 首达标后切换', () => {
    const groups = {
        '2990,3010': { song: { IN: /** @type {[number, number]} */ ([95, 10]) } },
        '3010,3040': { song: { IN: /** @type {[number, number]} */ ([98, 10]) } },
    }
    for (const acc of [94, 95, 98]) {
        for (const mixed of [true, false]) {
            /** @type {Parameters<typeof applyAllAverages>[0]} */
            const cards = Array.from({ length: 28 }, (_, i) => ({ id: 'song', rank: 'IN', acc: i === 27 ? 90 : acc }))
            applyAllAverages(cards, groups, 15.01, mixed)
            assert.equal(cards[0].accAvg, mixed ? 'Avg: 95.0000% / 98.0000%' : acc < 95 ? 'Avg: 95.0000%' : 'Avg: 98.0000%')
            assert.equal(cards[0].accKind, acc < 95 ? 'Lower' : acc < 98 ? 'Hyper' : 'Finished')
            assert.equal(cards[27].accAvg, cards[0].accAvg)
        }
    }
})

test('混合统计保留缺失阶段的位置，不为无数据谱面生成均值', () => {
    /** @type {Parameters<typeof applyAllAverages>[0]} */
    const cards = ['base', 'upper', 'missing'].map(id => ({ id, rank: 'IN', acc: 96 }))
    applyAllAverages(cards, {
        '2990,3010': { base: { IN: [95, 10] } },
        '3010,3040': { upper: { IN: [98, 10] } },
    }, 15.01, true)
    assert.deepEqual(cards.map(card => card.accAvg), ['Avg: 95.0000% / —', 'Avg: — / 98.0000%', undefined])
})

/** @param {number} acc @param {number} difficulty */
function rks(acc, difficulty) {
    if (!(acc >= 70 && acc <= 100 && difficulty > 0)) return 0
    return difficulty * ((acc - 55) / 45) ** 2
}

/** @param {number} target @param {number} difficulty @param {number} [digits] */
function requiredAcc(target, difficulty, digits) {
    if (!(target >= 0 && target <= difficulty && difficulty > 0)) return null
    const acc = Math.max(70, 55 + 45 * Math.sqrt(target / difficulty))
    if (digits === undefined) return acc
    const scale = 10 ** digits
    const ticks = Math.floor(acc * scale)
    return rks(ticks / scale, difficulty) + 1e-13 >= target ? ticks / scale : (ticks + 1) / scale
}

/** @param {number} total 显示值再涨 0.01 所需的最小 rks 增益 */
function minUpRks(total) {
    return (Math.floor(total * 100 + 0.5 + 1e-10) + 0.5) / 100 - total
}

/**
 * @typedef {object} Chart 测试成绩（只含计分所需字段，其余业务字段按需附加）
 * @property {string} id
 * @property {number} level
 * @property {number} acc
 * @property {number} difficulty
 * @property {number} [score]
 * @property {boolean} [fc]
 */

/**
 * @typedef {object} Card 卡片行：存档成绩 + 展示字段
 * @property {string} id
 * @property {number} level
 * @property {number} acc
 * @property {number} difficulty
 * @property {number} rks
 * @property {number} score
 * @property {boolean} fc
 * @property {number} [num]
 * @property {string} [suggest]
 * @property {number} [suggestType]
 * @property {string} [illustration]
 */

/**
 * @typedef {object} Pool 独立判据算出的成绩池
 * @property {(Chart & { rks: number })[]} ranked
 * @property {(Chart & { rks: number })[]} phi
 * @property {(Chart & { rks: number })[]} best
 * @property {number} total
 * @property {number} bestFloor
 * @property {Map<string, Chart & { rks: number }>} byChart
 */

/** @param {Chart[]} records @returns {Pool} */
function buildPool(records) {
    const scored = records.map(record => ({ ...record, rks: rks(record.acc, record.difficulty) }))
    const ranked = scored.sort((a, b) => {
        if (b.rks !== a.rks) return b.rks - a.rks
        if (a.id !== b.id) return a.id < b.id ? -1 : 1
        return a.level - b.level
    })
    const best = ranked.slice(0, BEST_SLOTS)
    const phi = ranked.filter(record => record.acc === 100).slice(0, PHI_SLOTS)
    return {
        ranked,
        best,
        phi,
        total: [...phi, ...best].reduce((sum, record) => sum + record.rks, 0) / DIVISOR,
        bestFloor: best[BEST_SLOTS - 1]?.rks ?? 0,
        byChart: new Map(ranked.map(record => [`${record.id}:${record.level}`, record])),
    }
}

/**
 * 用某条成绩（新增或替换个人最佳）重算总分，用于独立复核推分建议是否真的达标。
 * @param {Chart[]} records
 * @param {Chart} chart
 * @param {number} acc
 * @returns {number}
 */
function totalAfter(records, chart, acc) {
    const key = `${chart.id}:${chart.level}`
    const exists = records.some(record => `${record.id}:${record.level}` === key)
    const next = exists
        ? records.map(record => `${record.id}:${record.level}` === key ? { ...chart, acc } : record)
        : [...records, { ...chart, acc }]
    return buildPool(next).total
}

/**
 * 构造只带存档数据的 Save 实例（绕过文件读取，与 b30Artwork 测试一致）。
 * @param {Chart[]} records
 * @param {number} [rankingScore] 存档自带的 rankingScore，仅用于展示
 */
function makeSave(records, rankingScore = 15) {
    /** @type {any} */
    const save = Object.create(Save.prototype)
    save.saveInfo = { summary: { rankingScore } }
    save.gameRecord = {}
    for (const record of records) {
        const levels = save.gameRecord[record.id] ?? (save.gameRecord[record.id] = [])
        levels[record.level] = {
            id: record.id,
            rank: RANKS[record.level],
            difficulty: record.difficulty,
            acc: record.acc,
            score: record.score ?? (record.acc === 100 ? 1000000 : 990000),
            fc: record.fc ?? false,
            rks: 0,
        }
    }
    return save
}

/** @param {import('node:test').TestContext} t */
function stubArtwork(t) {
    t.mock.method(getInfo, 'getill', (/** @type {string} */ id, /** @type {string} */ kind, /** @type {string} */ rank) => `${kind}/${rank}/${id}.png`)
}

/** @param {any} save @returns {Card[]} */
const cardsOf = save => /** @type {Card[]} */ (save.getRecord())

/**
 * @param {any} save
 * @param {number} num
 * @param {Record<string, unknown>} [option]
 */
function b30Of(save, num, option = {}) {
    return /** @type {Promise<{ com_rks: number, phi: (Card | undefined)[], b19_list: Card[] }>} */ (
        save.getB19(/** @type {any} */ ({}), num, { avgType: 'none', ...option })
    )
}

/**
 * @param {any} save
 * @param {number} num
 * @param {any[]} limit
 * @param {boolean} [withPhi]
 */
function limitedOf(save, num, limit, withPhi = true) {
    return /** @type {Promise<{ phi?: (Card | undefined)[], b19_list: Card[], com_rks: number }>} */ (
        save.getBestWithLimit(num, limit, withPhi)
    )
}

/** @param {any} save @param {string} id @param {number} level @returns {Card} */
const storedRecord = (save, id, level) => save.gameRecord[id][level]

/** @param {number} count @param {number} [offset] @returns {Chart[]} */
function spreadRecords(count, offset = 0) {
    /** @type {Chart[]} */
    const records = []
    for (let index = 0; index < count; ++index) {
        records.push({
            id: `s${String(index + offset).padStart(2, '0')}.0`,
            level: 2,
            acc: 100 - index * 0.3,
            difficulty: 15 + (index % 3) / 10,
        })
    }
    return records
}

test('B30 全序按 rks 降序、id 码点、level 排列，并剔除 LEGACY 与 0 分记录', () => {
    const records = [
        { id: 'b.0', level: 0, acc: 100, difficulty: 15 },
        { id: 'a.0', level: 2, acc: 100, difficulty: 15 },
        { id: 'a.0', level: 0, acc: 100, difficulty: 15 },
        { id: 'c.0', level: 0, acc: 96.5, difficulty: 16.2 },
    ]
    const save = makeSave(records)
    save.gameRecord['lg.0'] = [null, null, null, null, { id: 'lg.0', rank: 'LEGACY', difficulty: 15, acc: 100, score: 1000000, fc: true, rks: 15 }]
    save.gameRecord['zero.0'] = [null, null, { id: 'zero.0', rank: 'IN', difficulty: 15, acc: 0, score: 0, fc: false, rks: 0 }, null]

    const pool = buildPool(records)
    const got = cardsOf(save)
    assert.deepEqual(got.map(record => `${record.id}:${record.level}`), ['a.0:0', 'a.0:2', 'b.0:0', 'c.0:0'])
    assert.deepEqual(got.map(record => `${record.id}:${record.level}`), pool.ranked.map(record => `${record.id}:${record.level}`))
    assert.deepEqual(got.map(record => record.rks), pool.ranked.map(record => record.rks))
})

test('存档里的陈旧 rks 字段不参与计算，一律按 acc 与定数重算', () => {
    const save = makeSave([
        { id: 'stale.0', level: 2, acc: 98, difficulty: 15 },
        { id: 'fresh.0', level: 2, acc: 99, difficulty: 15 },
    ])
    storedRecord(save, 'stale.0', 2).rks = 99

    const pool = buildPool([
        { id: 'stale.0', level: 2, acc: 98, difficulty: 15 },
        { id: 'fresh.0', level: 2, acc: 99, difficulty: 15 },
    ])
    assert.deepEqual(cardsOf(save).map(record => record.id), ['fresh.0', 'stale.0'])
    assert.ok(Math.abs(save.getComputedRks() - pool.total) < 1e-12)
})

test('B30 总分为 (ΣP3 + ΣB27) / 30，com_rks 与 getComputedRks 同源，minUpRks 以重算总分为基准', async t => {
    stubArtwork(t)
    const records = spreadRecords(40)
    const save = makeSave(records)
    const pool = buildPool(records)

    const { com_rks, phi, b19_list } = await b30Of(save, 33)
    assert.ok(Math.abs(com_rks - pool.total) < 1e-12)
    assert.equal(com_rks, save.getComputedRks())
    assert.equal(phi.length, 3)
    assert.deepEqual(phi.slice(0, pool.phi.length).map(record => record?.id), pool.phi.map(record => record.id))
    assert.ok(phi.slice(pool.phi.length).every(record => record === undefined))
    assert.equal(b19_list.length, 33)
    assert.deepEqual(b19_list.map(record => `${record.id}:${record.level}`), pool.ranked.slice(0, 33).map(record => `${record.id}:${record.level}`))
    assert.deepEqual(b19_list.map(record => record.num), Array.from({ length: 33 }, (_, index) => index + 1))
    assert.ok(Math.abs(save.minUpRks() - minUpRks(pool.total)) < 1e-12)
})

test('列表推分与单曲推分给出的 ACC 真的能把总分推高 0.01', async t => {
    stubArtwork(t)
    /** @type {Chart[]} */
    const records = []
    for (let index = 0; index < 32; ++index) {
        records.push({ id: `r${String(index).padStart(2, '0')}.0`, level: 2, acc: 99.2 - index * 0.05, difficulty: 15.6 - (index % 5) / 10 })
    }
    const save = makeSave(records)
    const pool = buildPool(records)
    const needed = minUpRks(pool.total)

    const { b19_list } = await b30Of(save, 32)
    for (const row of b19_list) {
        const id = /** @type {any} */ (row.id)
        const difficulty = Number(row.difficulty)
        const target = Math.max(pool.byChart.get(`${row.id}:${row.level}`)?.rks ?? 0, pool.bestFloor) + needed * DIVISOR
        const twoDigits = requiredAcc(target, difficulty, 2) ?? 100
        assert.equal(row.suggest, `${twoDigits.toFixed(2)}%`, `${row.id}:${row.level} 推分建议应为 ${twoDigits.toFixed(2)}%`)
        if (row.suggest === '无法推分') continue

        const shown = Number.parseFloat(row.suggest)
        assert.ok(totalAfter(records, { id: row.id, level: row.level, acc: row.acc, difficulty: row.difficulty }, shown) - pool.total >= needed - 1e-12,
            `${row.id}:${row.level} 按 ${row.suggest} 未达到 +0.01`)
        assert.equal(row.suggestType, [98.5, 99, 99.5, 99.7, 99.85].filter(line => shown >= line).length)

        const fourDigits = requiredAcc(target, difficulty, 4) ?? 100
        assert.equal(save.getSuggest(id, row.level, 4, row.difficulty), `${fourDigits.toFixed(4)}%`)
        assert.ok(Math.abs(save.getSuggest(id, row.level, undefined, row.difficulty) - (requiredAcc(target, difficulty) ?? 100)) < 1e-9)
    }
})

test('已满分或无法提升时统一返回 -1 / 无法推分', async t => {
    stubArtwork(t)
    const save = makeSave(spreadRecords(30))
    const perfect = storedRecord(save, 's00.0', 2)
    assert.equal(perfect.acc, 100)
    assert.equal(save.getSuggest(/** @type {any} */ (perfect.id), 2, undefined, perfect.difficulty), -1)
    assert.equal(save.getSuggest(/** @type {any} */ (perfect.id), 2, 2, perfect.difficulty), '无法推分')

    const { b19_list } = await b30Of(save, 1)
    assert.equal(b19_list[0].suggest, '无法推分')
    assert.equal(b19_list[0].suggestType, undefined)
})

test('P3 单池可推时给出 100%，不会误报无法推分', async t => {
    stubArtwork(t)
    /** @type {Chart[]} */
    const records = []
    for (let index = 0; index < BEST_SLOTS; ++index) {
        records.push({ id: `phi${String(index).padStart(2, '0')}.0`, level: 2, acc: 100, difficulty: 14.9 })
    }
    const save = makeSave(records)
    const before = save.getComputedRks()
    assert.equal(save.getSuggest(/** @type {any} */ ('cand-p3.0'), 2, 4, 15), '100.0000%')

    const candidate = { id: 'cand-p3.0', level: 2, acc: 100, difficulty: 15 }
    assert.ok(totalAfter(records, candidate, 100) > before)
})

test('allPhi 时返回全部满分成绩，默认只给 3 个 P 槽位', async t => {
    stubArtwork(t)
    /** @type {Chart[]} */
    const records = []
    for (let index = 0; index < 5; ++index) {
        records.push({ id: `q${index}.0`, level: 2, acc: 100, difficulty: 15 + index / 10 })
    }
    for (let index = 0; index < 5; ++index) {
        records.push({ id: `n${index}.0`, level: 2, acc: 99, difficulty: 15 })
    }
    const save = makeSave(records)
    const pool = buildPool(records)

    const all = await b30Of(save, 10, { allPhi: true })
    assert.equal(all.phi.length, 5)
    assert.deepEqual(all.phi.map(record => record?.id), pool.ranked.filter(record => record.acc === 100).map(record => record.id))

    const standard = await b30Of(save, 10)
    assert.equal(standard.phi.length, 3)
    assert.deepEqual(standard.phi.map(record => record?.id), pool.phi.map(record => record.id))

    const few = makeSave([{ id: 'only.0', level: 2, acc: 100, difficulty: 15 }])
    const fewPhi = await b30Of(few, 3, { allPhi: true })
    assert.equal(fewPhi.phi.length, 3)
    assert.deepEqual(fewPhi.phi.map(record => record?.id ?? null), ['only.0', null, null])
})

test('getSuggest 可选 count：不传返回数字，传值返回百分数字符串，未游玩曲目同样可推', () => {
    const save = makeSave(spreadRecords(30))
    const record = storedRecord(save, 's05.0', 2)
    const id = /** @type {any} */ (record.id)

    const number = save.getSuggest(id, 2, undefined, record.difficulty)
    assert.equal(typeof number, 'number')
    assert.ok(number > 70)
    assert.equal(save.getSuggest(id, 2, 2, record.difficulty), `${number.toFixed(2)}%`)
    assert.equal(save.getSuggest(id, 2, 0, record.difficulty), `${Math.ceil(number)}%`)

    const unplayed = save.getSuggest(/** @type {any} */ ('new-song.0'), 2, undefined, 16.1)
    assert.equal(typeof unplayed, 'number')
    const unplayedText = save.getSuggest(/** @type {any} */ ('new-song.0'), 2, 4, 16.1)
    assert.match(String(unplayedText), /^\d+\.\d{4}%$/)
    assert.equal(Number.parseFloat(String(unplayedText)), Number(unplayed.toFixed(4)))
})

test('fCompute 的 rks 与 suggest 保持原口径，count 不传时仍返回裸数值', () => {
    for (const acc of [0, 69.99, 70, 85, 95, 100]) {
        assert.ok(Math.abs(fCompute.rks(acc, 15.7) - rks(acc, 15.7)) < 1e-12, `acc ${acc} 的 rks 口径不一致`)
    }
    assert.equal(fCompute.rks(100, 15.6), 15.6)
    assert.equal(fCompute.rks(69.99, 15.6), 0)

    assert.equal(typeof fCompute.suggest(15.2, 15.6), 'number')
    assert.ok(Math.abs(/** @type {number} */ (fCompute.suggest(15.2, 15.6)) - /** @type {number} */ (requiredAcc(15.2, 15.6))) < 1e-12)
    assert.equal(fCompute.suggest(15.2, 15.6, 2), '99.42%')
    assert.equal(fCompute.suggest(15.2, 15.6, 0), '100%')
    assert.equal(fCompute.suggest(16, 15.6), -1)
    assert.equal(fCompute.suggest(16, 15.6, 2), '无法推分')
    assert.equal(fCompute.suggest(15.2, 0), -1)
    assert.equal(fCompute.suggest(15.2, 0, 2), '无法推分')
})

test('条件 Best 兼容：acc / custom / rks 条件按原始成绩判定，无 P3 时总分与 num 无关', async t => {
    stubArtwork(t)
    /** @type {Chart[]} */
    const records = []
    for (let index = 0; index < 34; ++index) {
        records.push({
            id: `fc${String(index).padStart(2, '0')}.0`,
            level: 2,
            acc: index % 7 === 0 ? 100 : 99,
            difficulty: 15.5,
            fc: index % 2 === 0,
            score: index % 2 === 0 ? 995000 : 990000,
        })
    }
    const save = makeSave(records)
    /** @param {any} record */
    const custom = record => record.fc && record.score !== 1e6
    const limit = [{ type: 'custom', value: custom }]
    const filtered = records.filter(custom)

    const short = await limitedOf(save, 10, limit, false)
    const full = await limitedOf(save, 30, limit, false)
    assert.equal(short.phi, undefined)
    assert.equal(short.b19_list.length, 10)
    assert.equal(full.b19_list.length, Math.min(30, filtered.length))
    assert.ok(full.b19_list.every(record => record.fc === true && record.score !== 1e6))
    const expected = buildPool(filtered).ranked.slice(0, 30).reduce((sum, record) => sum + record.rks, 0) / 30
    assert.ok(Math.abs(full.com_rks - expected) < 1e-12)
    assert.equal(short.com_rks, full.com_rks)

    const perfect = await limitedOf(save, 27, [{ type: 'acc', value: [100, 100] }])
    assert.equal(perfect.phi?.length, 3)
    assert.ok(perfect.b19_list.every(record => record.acc === 100))
    assert.ok(Math.abs(perfect.com_rks - buildPool(records.filter(record => record.acc === 100)).total) < 1e-12)

    const band = buildPool(records)
    const floor = band.ranked[3].rks
    const byRks = await limitedOf(save, 30, [{ type: 'rks', value: [floor, floor + 1] }], false)
    assert.ok(byRks.b19_list.length > 0)
    assert.ok(byRks.b19_list.every(record => record.rks >= floor && record.rks <= floor + 1))

    const unfiltered = await limitedOf(save, 27, [])
    assert.ok(Math.abs(unfiltered.com_rks - band.total) < 1e-12)
})

test('getRecord / getPool 缓存命中并返回副本，invalidateCache 后按新存档重建', async t => {
    stubArtwork(t)
    const save = makeSave([{ id: 'inv.0', level: 2, acc: 98, difficulty: 15 }])

    const first = cardsOf(save)
    assert.equal(save.getRecord(), first)
    assert.equal(save.getPool(), save.getPool())
    assert.notEqual(first[0], storedRecord(save, 'inv.0', 2))
    first[0].acc = 100
    assert.equal(storedRecord(save, 'inv.0', 2).acc, 98)

    const before = save.getComputedRks()
    storedRecord(save, 'inv.0', 2).acc = 100
    assert.equal(save.getComputedRks(), before)

    save.invalidateCache()
    assert.ok(save.getComputedRks() > before)
    assert.notEqual(save.getRecord(), first)
    const rebuilt = cardsOf(save)
    assert.equal(rebuilt.length, 1)
    assert.equal(rebuilt[0].acc, 100)

    const { com_rks } = await b30Of(save, 3)
    assert.equal(com_rks, save.getComputedRks())
})

test('getB19 与 getBestWithLimit 只写结果副本，不污染存档与排序缓存', async t => {
    stubArtwork(t)
    const save = makeSave(spreadRecords(30))
    const before = cardsOf(save)
    const snapshot = before.map(record => ({ ...record }))

    const result = await b30Of(save, 27)
    assert.ok(result.b19_list.every(record => record.suggest !== undefined && record.illustration?.startsWith('low/IN/')))
    assert.equal(save.getRecord(), before)
    assert.deepEqual(save.getRecord(), snapshot)
    assert.equal('suggest' in storedRecord(save, 's00.0', 2), false)
    assert.equal('num' in storedRecord(save, 's00.0', 2), false)

    const limited = await limitedOf(save, 30, [], false)
    assert.ok(limited.b19_list.every(record => record.num !== undefined && record.suggest !== undefined))
    assert.equal(save.getRecord(), before)
    assert.deepEqual(save.getRecord(), snapshot)
    assert.equal('num' in storedRecord(save, 's00.0', 2), false)
})
