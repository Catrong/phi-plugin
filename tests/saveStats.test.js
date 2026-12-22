import assert from 'node:assert/strict'
import test from 'node:test'
import Save from '../model/save/Save.js'
import getInfo from '../model/game/getInfo.js'
import Chart from '../model/game/Chart.js'

const first = /** @type {idString} */ ('first.0')
const second = /** @type {idString} */ ('second.0')

test('getStats does not count Legacy placeholders as AT unlocks', async () => {
    const originalInfo = getInfo.ori_info
    getInfo.ori_info = {
        [first]: { chart: { AT: new Chart({ difficulty: 15 }) } },
        [second]: { chart: { LEGACY: new Chart({ difficulty: 15 }) } },
    }

    try {
        const stats = await Save.prototype.getStats.call({
            gameRecord: {
                [first]: [undefined, undefined, undefined, { score: 1000000, fc: true, rks: 15 }],
                [second]: [undefined, undefined, undefined, null, { score: 1000000 }],
            },
        })

        assert.equal(stats[3].tot, 1)
        assert.equal(stats[3].unlock, 1)
        assert.equal(stats[3].Rating, 'phi')
        assert.equal(stats[0].Rating, 'NEW')
    } finally {
        getInfo.ori_info = originalInfo
    }
})

test('各难度按全曲库评级，空占位不影响解锁数', t => {
    const originalInfo = getInfo.ori_info
    t.after(() => { getInfo.ori_info = originalInfo })
    const chart = {
        EZ: new Chart({ difficulty: 3 }),
        HD: new Chart({ difficulty: 6 }),
        IN: new Chart({ difficulty: 12 }),
        AT: new Chart({ difficulty: 15 }),
    }
    getInfo.ori_info = { [first]: { chart }, [second]: { chart } }
    const perfect = { score: 1000000, fc: true, rks: 12 }
    const fullCombo = { score: 970000, fc: true, rks: 5 }
    const gameRecord = {
        [first]: [, fullCombo, perfect, perfect],
        [second]: [, fullCombo, , perfect],
    }
    const stats = Save.prototype.getStats.call({ gameRecord })
    assert.deepEqual(Save.prototype.getStats.call({ gameRecord: JSON.parse(JSON.stringify(gameRecord)) }), stats)
    assert.deepEqual(stats.map(s => [s.title, s.unlock, s.real_score, s.tot_score, s.Rating]), [
        ['EZ', 0, 0, 2000000, 'NEW'],
        ['HD', 2, 1940000, 2000000, 'FC'],
        ['IN', 1, 1000000, 2000000, 'F'],
        ['AT', 2, 2000000, 2000000, 'phi'],
    ])
    const [ez] = Save.prototype.getStats.call({ gameRecord: { [first]: [{ score: 0, fc: false, rks: 0 }] } })
    assert.equal(ez.unlock, 1)
    assert.equal(ez.tot_score, 2000000)
})
