import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import test from 'node:test'
import { readTagBundle } from '../model/api/chartTagSnapshot.js'

/** @param {number} age @param {number} primary */
function bundle(age, primary) {
    const body = gzipSync(JSON.stringify({
        analysisVersion: 'v2',
        tree: [{ name: '硬抗', children: [{ name: '纵连', children: [] }] }],
        charts: [['song.0', 'IN', 4, [['纵连', 4, 4, primary]]]],
    }))
    const manifest = {
        format: 1, version: randomUUID(), generatedAt: new Date(Date.now() - age).toISOString(),
        bytes: body.length, sha256: createHash('sha256').update(body).digest('hex'),
    }
    return Buffer.concat([Buffer.from(JSON.stringify(manifest) + '\n'), body])
}

test('重启后仅凭本地标签快照计算，损坏更新不影响已加载数据', async () => {
    const current = await readTagBundle(bundle(0, 3))
    assert.ok(current)
    const bad = bundle(0, 3)
    bad[bad.length - 1] ^= 1
    await assert.rejects(readTagBundle(bad), /完整性/)
    await assert.rejects(readTagBundle(bundle(0, 5)), /投票统计/)
    const result = current.analyze([{
        id: /** @type {idString} */ ('song.0'), level: 'IN', score: 980000,
        acc: 98, rks: 14, difficulty: 15,
    }], 14)
    assert.equal(result.totalVotes, 4)
    assert.equal(result.tags[0].name, '纵连')
    assert.equal(result.tags[0].rks, 14)
})

test('拒绝过期、未来时间及截断的标签快照', async () => {
    assert.equal(await readTagBundle(bundle(48 * 3600_000, 3)), undefined)
    assert.equal(await readTagBundle(bundle(-120_000, 3)), undefined)
    await assert.rejects(readTagBundle(bundle(0, 3).subarray(0, -1)), /完整性/)
    await assert.rejects(readTagBundle(Buffer.from('broken')), /文件头/)
})
