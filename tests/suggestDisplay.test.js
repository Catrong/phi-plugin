import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import art from 'art-template'
import Save from '../model/save/Save.js'

/**
 * 推分建议的展示契约。
 *
 * 统一 ACC 规则：给出的目标 ACC 必须是「向上取整到指定精度」的值，页面显示为 `≥ 目标`。
 * 因此展示层不能对裸数值再调用 `toFixed()`（四舍五入会给出实际达不到的 ACC），
 * 也不能把展示字段写回存档。
 */

const BEST_SLOTS = 27
const PHI_SLOTS = 3
const DIVISOR = BEST_SLOTS + PHI_SLOTS

/** @param {number} acc @param {number} difficulty */
function rks(acc, difficulty) {
    if (!(acc >= 70 && acc <= 100 && difficulty > 0)) return 0
    return difficulty * ((acc - 55) / 45) ** 2
}

/** @param {number} total */
function minUpRks(total) {
    return (Math.floor(total * 100 + 0.5 + 1e-10) + 0.5) / 100 - total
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

/** 30 条同定数成绩：其中 11 行的裸值与 4 位向上取整结果不同（旧 toFixed 会给出达不到的 ACC） */
const RECORDS = Array.from({ length: 30 }, (_, index) => ({
    id: `x${String(index).padStart(2, '0')}.0`,
    level: 2,
    acc: Number((98.6 + index * 0.01).toFixed(2)),
    difficulty: 15,
}))

/** @param {{ id: string, level: number, acc: number, difficulty: number }[]} records */
function makeSave(records) {
    /** @type {any} */
    const save = Object.create(Save.prototype)
    save.saveInfo = { summary: { rankingScore: 15 } }
    save.gameRecord = {}
    for (const record of records) {
        const levels = save.gameRecord[record.id] ?? (save.gameRecord[record.id] = [])
        levels[record.level] = { id: record.id, rank: 'IN', difficulty: record.difficulty, acc: record.acc, score: 990000, fc: false, rks: 0 }
    }
    return save
}

/**
 * 每条成绩的推分基准目标 rks（与 Save/phi-core 同口径：B27 与 P3 合计 +0.01）
 * @param {{ id: string, level: number, acc: number, difficulty: number }[]} records
 */
function targets(records) {
    const scored = records.map(record => ({ ...record, rks: rks(record.acc, record.difficulty) }))
    const ranked = scored.sort((a, b) => b.rks - a.rks || (a.id < b.id ? -1 : 1) || a.level - b.level)
    const best = ranked.slice(0, BEST_SLOTS)
    const phi = ranked.filter(record => record.acc === 100).slice(0, PHI_SLOTS)
    const total = [...phi, ...best].reduce((sum, record) => sum + record.rks, 0) / DIVISOR
    const bestFloor = best[BEST_SLOTS - 1]?.rks ?? 0
    const needed = minUpRks(total)
    return { ranked, bestFloor, needed, total }
}

test('展示值按核心精度向上取整，旧 toFixed(4) 的值确实达不到目标', () => {
    const save = makeSave(RECORDS)
    const { ranked, bestFloor, needed } = targets(RECORDS)

    /** @type {{ id: string, shown: string, floored: string, target: number }[]} */
    const divergent = []
    for (const row of ranked) {
        const target = Math.max(row.rks, bestFloor) + needed * DIVISOR
        const raw = requiredAcc(target, row.difficulty)
        const ceil = requiredAcc(target, row.difficulty, 4)
        if (raw === null || ceil === null) continue
        const shown = String(save.getSuggest(/** @type {any} */ (row.id), row.level, 4, row.difficulty))
        assert.equal(shown, `${ceil.toFixed(4)}%`, `${row.id} 展示值应为 4 位向上取整`)
        const parsed = Number.parseFloat(shown)
        assert.ok(parsed <= 100, `${row.id} 展示值不应超过 100`)
        assert.ok(rks(parsed, row.difficulty) + 1e-13 >= target, `${row.id} 按 ${shown} 达不到目标 rks`)
        if (Number(raw.toFixed(4)) < ceil - 1e-12) {
            divergent.push({ id: row.id, shown, floored: raw.toFixed(4), target })
        }
    }

    assert.ok(divergent.length >= 1, '用例应能复现「toFixed 向下取整」的差异')
    for (const item of divergent) {
        assert.ok(rks(Number(item.floored), 15) < item.target, `${item.id} 的旧显示值 ${item.floored} 不应达标`)
    }
    const pinned = divergent.find(item => item.id === 'x24.0')
    assert.ok(pinned, '用例应包含 x24.0')
    assert.equal(pinned.shown, '99.2405%')
    assert.equal(pinned.floored, '99.2404')
})

test('数值接口保持兼容：不传 count 仍返回裸数值，不可提升时返回 -1', () => {
    const save = makeSave(RECORDS)
    const raw = save.getSuggest(/** @type {any} */ ('x24.0'), 2, undefined, 15)
    assert.equal(typeof raw, 'number')
    assert.ok(Math.abs(raw - 99.24044077538129) < 1e-9)
    assert.equal(save.getSuggest(/** @type {any} */ ('x24.0'), 2, 4, 15), '99.2405%')

    /** P3 与 B27 都已被更高定数成绩占满时，低定数新曲无法推分 */
    const saturated = makeSave(Array.from({ length: 30 }, (_, index) => ({ id: `p${String(index).padStart(2, '0')}.0`, level: 2, acc: 100, difficulty: 15.9 })))
    assert.equal(saturated.getSuggest(/** @type {any} */ ('cand.0'), 2, 4, 14.5), '无法推分')
    assert.equal(saturated.getSuggest(/** @type {any} */ ('cand.0'), 2, undefined, 14.5), -1)
    assert.equal(saturated.getSuggest(/** @type {any} */ ('cand.0'), 2, 4, 16.2), '99.7912%')
})

/**
 * 模板带 `{{extend defaultLayout}}`，无法直接编译：这里只摘掉布局相关的 extend / block 标签，
 * 保留页面自身的全部渲染逻辑（含 each、if 与字段引用），再真实渲染一次。
 * @param {string} file
 */
function stripLayout(file) {
    return fs.readFileSync(new URL(`../resources/html/${file}`, import.meta.url), 'utf8')
        .replace(/^\s*\{\{extend [^}]*\}\}\s*$/m, '')
        .replace(/\{\{block '[^']+'\}\}/g, '')
        .replace(/\{\{\/block\}\}/g, '')
}

/** @param {string} suggestText @param {number} acc */
const suggestLine = (suggestText, acc) => ({
    song: 'Song', composer: 'Composer', rank: 'IN', level: 2, difficulty: '15.0',
    illustration: 'ill.png', acc, score: 1000000, Rating: 'phi', avg: 0, suggestText,
})

test('suggest 页面用 ≥ 渲染核心精度目标，不再对裸值 toFixed', () => {
    /** @type {any[][]} */
    const song = [[], [], [], [], [], []]
    song[5] = [suggestLine('99.5400%', 99.5), suggestLine('100.0000%', 99.6)]
    song[0] = [suggestLine('97.3200%', 97.1)]
    const html = art.compile(stripLayout('suggest/suggest.art'))({
        head_title: '推分建议', song, phisong: [], theme: 'star', PlayerId: 'P', Rks: '15.0000', Date: 'd',
        ChallengeMode: 1, ChallengeModeRank: 2, _res_path: '/resources/', _plugin: 'phi-plugin',
        Version: { ver: '1' }, themeInfo: {}, renderNoJs: true,
    })

    assert.ok(html.includes('&ge; 99.5400%'))
    assert.ok(html.includes('&ge; 100.0000%'))
    assert.ok(html.includes('&ge; 97.3200%'))
    assert.equal(html.match(/&ge; /g)?.length, 3)
    assert.ok(!html.includes('undefined'))
    assert.ok(!html.includes('NaN'))

    const source = stripLayout('suggest/suggest.art')
    assert.ok(!/suggest\.toFixed\(/.test(source), 'suggest 模板不应再对裸值 toFixed')
    assert.ok(!/&gt; \{\{line\.suggest/.test(source), 'suggest 模板不应再使用 > 前缀')
})

test('score 页面只在有数值建议时加 ≥，无法推分保持原文', () => {
    const source = stripLayout('score/score.art')
    assert.ok(source.includes('{{if rank.suggestType !== undefined}}&ge; {{/if}}{{rank.suggest}}'))
})

test('成绩筛选页面同样用 ≥ 渲染目标 ACC，无法推分不带符号', () => {
    /** @type {any[]} */
    const song = [
        { ...suggestLine('99.2405%', 99.1), suggest: '99.2405%' },
        { ...suggestLine('无法推分', 96.5), suggest: '无法推分', Rating: 'V' },
    ]
    const html = art.compile(stripLayout('list/list.art'))({
        head_title: '成绩筛选', song, background: 'b.png', theme: 'star', PlayerId: 'P', Rks: '15.0000',
        Date: 'd', ChallengeMode: 1, ChallengeModeRank: 2, _res_path: '/resources/', _plugin: 'phi-plugin',
        Version: { ver: '1' }, themeInfo: {}, renderNoJs: true, request: [],
    })

    assert.ok(html.includes('&ge; 99.2405%'))
    assert.ok(html.includes('无法推分'))
    assert.ok(!html.includes('&ge; 无法推分'))
    assert.equal(html.match(/&ge; /g)?.length, 1)
})

test('展示字段只写结果行，不写回存档', () => {
    const b19 = fs.readFileSync(new URL('../apps/b19.js', import.meta.url), 'utf8')
    const user = fs.readFileSync(new URL('../apps/user.js', import.meta.url), 'utf8')
    assert.ok(!/record\[lv\]\.suggest\s*=/.test(b19), 'b19 不应把 suggest 写回存档')
    assert.ok(!/x\.suggest\s*=\s*save\.getSuggest/.test(b19), 'b19 不应把 suggest 写回存档')
    assert.ok(!/suggest\.toFixed\(4\)/.test(b19), 'b19 不应再对裸值 toFixed，应取核心精度')
    assert.ok(b19.includes('suggestText: save.getSuggest(id, lv, 4, difficulty)'))
    assert.ok(!/record\[lv\]\.suggest\s*=/.test(user), 'user 列表不应把 suggest 写回存档')
    assert.ok(user.includes('suggest: save.getSuggest(id, lv, 4, difficulty)'))
})
