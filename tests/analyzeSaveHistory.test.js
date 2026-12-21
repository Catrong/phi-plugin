import assert from 'node:assert/strict'
import test from 'node:test'
import SaveHistory from '../model/save/saveHistory.js'
import analyzeSaveHistory from '../model/save/analyzeSaveHistory.js'

const prior = new Date(2024, 11, 31, 23, 59, 59).toISOString()
const start = new Date(2025, 0, 1).toISOString()
const end = new Date(2025, 11, 31, 23, 59, 59).toISOString()
const next = new Date(2026, 0, 1).toISOString()

const history = new SaveHistory({
    version: 3,
    scoreHistory: { [/** @type {idString} */ ('song.0')]: { EZ: [
        ['100', 1000000, prior, true],
        ['100', 1000000, start, true],
        ['100', 1000000, next, true],
    ] } },
    rks: [{ date: prior, value: 14 }, { date: start, value: 15 }, { date: next, value: 17 }],
    data: [{ date: prior, value: [0, 1, 0, 0, 0] }, { date: start, value: [0, 2, 0, 0, 0] }],
    challengeModeRank: [{ date: end, value: 301 }],
})

test('指定自然年仅统计年内事件，往年成绩和余额只作比较基准', () => {
    const report = analyzeSaveHistory(history, 2025)
    assert.equal(report.period, '2025 年')
    assert.equal(report.totalDays, 2)
    assert.equal(report.totalUpdates, 2)
    assert.equal(report.resTotalScoreRecords.count, '1')
    assert.deepEqual(report.rksMaxUpDay, { day: '2025-01-01', delta: '+1.0000' })
    assert.deepEqual(report.dataMaxUpDownDay.up, { day: '2025-01-01', deltaBytes: '1KiB' })
    assert.deepEqual(report.mostApDaysTop3, [])
    assert.deepEqual(report.mostNewRecordsDaysTop3, [])
})

test('不指定年份统计全部历史，空年份不会回退为全量', () => {
    assert.equal(analyzeSaveHistory(history, 2023).totalUpdates, 0)
    const report = analyzeSaveHistory(history)
    assert.equal(report.period, '全部历史记录')
    assert.equal(report.totalUpdates, 4)
    assert.equal(report.resTotalScoreRecords.count, '3')
    assert.equal(report.mostApDaysTop3[0].day, '2024-12-31')
    assert.equal(report.rksMaxUpDay.day, '2026-01-01')
})
