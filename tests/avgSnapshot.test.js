import { applyPhiAverages } from '../model/save/Save.js'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import test from 'node:test'
import { lookupAvgRange, readSnapshotBundle } from '../model/api/avgSnapshot.js'

/** @param {number} age @param {object} [bins] */
function bundle(age, bins) {
    const all = gzipSync(JSON.stringify({'3000,3020':{'song.0':{IN:[97.5,2]}}}))
    const b30 = gzipSync(JSON.stringify({'3000,3020':{'song.0':{IN:[99,1]}}}))
    /** @param {Buffer} bytes */
    const describe = bytes => ({bytes:bytes.length, sha256:createHash('sha256').update(bytes).digest('hex')})
    const phi = bins && gzipSync(JSON.stringify(bins))
    const manifest = {format:1, version:randomUUID(), generatedAt:new Date(Date.now()-age).toISOString(), files:{all:describe(all),b30:describe(b30),phi:phi && describe(phi)}}
    return Buffer.concat([Buffer.from(JSON.stringify(manifest)+'\n'),all,b30,...(phi ? [phi] : [])])
}

test('重启后从同一版本读取两种均值，保留无样本状态', async () => {
    const snapshot = await readSnapshotBundle(bundle(0))
    assert.ok(snapshot)
    const range = {minRks:15,maxRks:15.10}
    const all = lookupAvgRange(snapshot.data.all,range)
    assert.deepEqual(all?.['song.0'].IN,[97.5,2])
    assert.deepEqual(lookupAvgRange(snapshot.data.b30,range)?.['song.0'].IN,[99,1])
    assert.equal(all?.['song.0'].AT,undefined)
})

test('过期快照不可用，第二个文件截断时拒绝整套快照', async () => {
    assert.equal(await readSnapshotBundle(bundle(48*3600_000)),undefined)
    await assert.rejects(readSnapshotBundle(bundle(0).subarray(0,-1)),/校验失败/)
})

const bins = {
    2989: [{ 18: 100 }, {}, {}],
    2990: [{ 14: 1 }, { 13: 2 }, {}],
    3000: [{ 15: 2 }, { 14: 1 }, {}],
    3010: [{ 16: 1 }, {}, {}],
    3011: [{ 17: 2 }, {}, { 12: 1 }],
}

/** @returns {Parameters<typeof applyPhiAverages>[0]} */
function cards() {
    return [{difficulty: 15}, {difficulty: 14}, {difficulty: 13}]
}

test('P 位按区间人数加权，Top 包含同定数并列，缺失位置不补零', async () => {
    const snapshot = await readSnapshotBundle(bundle(0, bins))
    assert.ok(snapshot?.data.phi)
    const phi = cards()
    applyPhiAverages(phi, snapshot.data.phi, 15.01, {avgType:'top', color:'gold'})
    assert.deepEqual(phi.map(card => card?.accAvg), ['Top 75.00%', 'Top 33.33%', undefined])
    assert.equal(phi[0]?.accKind, 'Higher')
    const ordinary = cards()
    applyPhiAverages(ordinary, snapshot.data.phi, 15.01, {avgType:'all'})
    assert.deepEqual(ordinary.map(card => card?.accAvg), ['Avg: 15.0000', 'Avg: 13.3333', undefined])
    const mixed = cards()
    applyPhiAverages(mixed, snapshot.data.phi, 15.01, {avgType:'mixed'})
    assert.deepEqual(mixed.map(card => card?.accAvg), ['Avg: 15.0000 / 16.6667', 'Avg: 13.3333 / —', 'Avg: — / 12.0000'])
    const upper = cards()
    applyPhiAverages(upper, snapshot.data.phi, 15.01, {avgType:'all'}, true)
    assert.equal(upper[0]?.accAvg, 'Avg: 16.6667')
    assert.equal(upper[0]?.accKind, 'Hyper')
    const b30 = cards()
    applyPhiAverages(b30, snapshot.data.phi, 15.01, {avgType:'b30',color:'blue'})
    assert.equal(b30[0]?.accAvg, 'BAvg: 15.0000')
    assert.equal(b30[0]?.accKind, 'Finished')
    const hidden = cards()
    applyPhiAverages(hidden, snapshot.data.phi, 15.01, {avgType:'none'})
    const legacy = await readSnapshotBundle(bundle(0))
    applyPhiAverages(hidden, legacy?.data.phi, 15.01, {avgType:'top'})
    assert.deepEqual(hidden, cards())
})

test('拒绝截断、负人数、错误定数和缺少位置的分布', async () => {
    await assert.rejects(readSnapshotBundle(bundle(0, bins).subarray(0, -1)), /校验失败/)
    for (const slots of [[{14:-1},{},{}], [{bad:2},{},{}], [{},{}]]) {
        await assert.rejects(readSnapshotBundle(bundle(0, {3000:slots})))
    }
})

test('二进制均值包重启可读，拒绝被修改的压缩包', async () => {
    const header = Buffer.from(JSON.stringify([[['song.0', 'IN']], [['3000,3020', 1]]]))
    const raw = Buffer.alloc(8 + header.length + 14)
    raw.write('AVG2')
    raw.writeUInt32LE(header.length, 4)
    header.copy(raw, 8)
    raw.writeUInt32LE(2, raw.length - 12)
    raw.writeDoubleLE(97.123456789, raw.length - 8)
    const binary = brotliCompressSync(raw)
    const legacy = bundle(0)
    const offset = legacy.indexOf(10) + 1
    const manifest = JSON.parse(legacy.subarray(0, offset).toString())
    const b30 = legacy.subarray(offset + manifest.files.all.bytes)
    manifest.encoding = 'avg2-br'
    manifest.files.all = { bytes: binary.length, sha256: createHash('sha256').update(binary).digest('hex') }
    const bytes = Buffer.concat([Buffer.from(JSON.stringify(manifest) + '\n'), binary, b30])
    const result = await readSnapshotBundle(bytes)
    assert.deepEqual(result?.data.all['3000,3020']['song.0'].IN, [97.123456789, 2])
    bytes[bytes.length - b30.length - 1] ^= 1
    await assert.rejects(readSnapshotBundle(bytes), /校验失败/)
})
