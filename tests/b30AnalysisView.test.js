import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import template from 'art-template'
import { buildB30AnalysisView } from '../model/game/b30AnalysisView.js'

/** @param {string} name @param {number} samples @param {number} rks @param {number} [ceiling] */
function tag(name, samples, rks, ceiling = 16) {
    return { name, rks, ceiling, sampleCount: samples, eligible: samples >= 3 && ceiling >= 14.5,
        contributions: [{ songId: 'song.0', rank: 'IN', rks, difficulty: 16 }] }
}
/** @param {ReturnType<typeof tag>[]} tags */
function response(tags) {
    const coveredSlots = Math.min(5, tags.filter(t => t.eligible).length)
    return { analysisVersion: 'v3', valueUnit: 'rks', totalVotes: 12486, insufficient: false,
        categories: [{ name: '读谱', rks: 15, b30Peak: 16, normalizedRks: 15.5, hasVotes: coveredSlots > 0, coveredSlots, totalSlots: 5 }],
        tagGroups: [{ name: '读谱', tags }],
        radar: { grids: ['100,78.3 113.1,87.8 108.1,103.1 91.9,103.1 86.9,87.8'],
            axes: [{ x: 100, y: 37 }, { x: 152.3, y: 75 }, { x: 132.3, y: 136.5 }, { x: 67.7, y: 136.5 }, { x: 47.7, y: 75 }],
            points: '100,66 120,85 118,115 80,118 73,83',
            b30Points: '100,65 121,85 119,115 80,118 73,83', missingPeak: false,
            normalizedPoints: '100,60 124,85 120,115 80,118 73,83',
            categories: ['读谱', '硬抗', '拆谱', '定位', '多指'].map(name => ({ name })) } }
}
const image = () => 'test.png'

test('雷达数值按两位小数合并，保留每种颜色并区分缺样和零分', () => {
    const data = response([tag('差速', 3, 15)])
    /** @param {number | null} b30Peak @param {number} normalizedRks */
    const labels = (b30Peak, normalizedRks) => buildB30AnalysisView({
        ...data, categories: [{ ...data.categories[0], b30Peak, normalizedRks }],
    }, 15, image).panels[0].labels
    assert.deepEqual(labels(16, 15.5).map(item => item.value), ['15.00', '16.00', '15.50'])
    assert.deepEqual(labels(16, 15.004)[0].lines, ['rks', 'normalizedRks'])
    assert.deepEqual(labels(16, 16)[1].lines, ['b30Peak', 'normalizedRks'])
    assert.deepEqual(labels(15, 15), [{ value: '15.00', lines: ['rks', 'b30Peak', 'normalizedRks'] }])
    assert.equal(labels(null, 15)[1].value, '—')
    assert.equal(labels(0, 15)[1].value, '0.00')
    assert.throws(() => labels(NaN, 15), /数值无效/)
})

test('总票数沿用接口统计，零票有效，缺失或非整数不参与渲染', () => {
    const data = response([])
    assert.equal(buildB30AnalysisView({ ...data, totalVotes: 0 }, 15, image).totalVotes, 0)
    for (const totalVotes of [undefined, -1, 1.5, '34']) {
        assert.throws(() => buildB30AnalysisView({ ...data, totalVotes }, 15, image), /数值无效|数量无效/)
    }
})

test('有效词条按分数排序，前三项展示最高贡献谱面', () => {
    const data = response([tag('少样本', 2, 20), tag('定数不足', 10, 10, 14.49), tag('甲', 10, 5), tag('乙', 8, 8), tag('丙', 6, 6), tag('丁', 3, 3, 14.5)])
    data.tagGroups[0].tags[3].contributions.unshift({ songId: 'lower.0', rank: 'IN', rks: 7, difficulty: 15 })
    const view = buildB30AnalysisView(data, 15, id => id)
    assert.deepEqual(view.panels[0].cards.map(card => card.name), ['乙', '丙', '甲'])
    assert.equal(view.panels[0].cards[0].illustration, 'song.0')
    assert.equal(view.panels[0].cards[2].sampleCount, 10)
    assert.equal(view.panels[0].coverage, '4/5')
    const rest = view.panels[0].rows.flatMap(row => row.tags)
    assert.equal(rest.find(t => t.name === '丁')?.valid, true)
    assert.equal(rest.find(t => t.name === '少样本')?.valid, false)
    assert.equal(rest.find(t => t.name === '定数不足')?.valid, false)
})

test('无数据保留五个维度并明确显示样本不足', () => {
    const view = buildB30AnalysisView(response([]), 15, image)
    assert.equal(view.panels.length, 5)
    assert.ok(view.panels.every(panel => panel.value === '样本不足' && !panel.cards.length))
    assert.equal(view.complete, false)
})

test('拒绝旧版、异常数值和缺少谱面的有效词条', () => {
    assert.throws(() => buildB30AnalysisView(null, 15, image), /格式错误/)
    assert.throws(() => buildB30AnalysisView({ valueUnit: 'rks', analysisVersion: 'v2' }, 15, image), /V3/)
    const broken = response([tag('坏数据', 3, 3)])
    broken.tagGroups[0].tags[0].rks = NaN
    assert.throws(() => buildB30AnalysisView(broken, 15, image), /数值无效/)
    broken.tagGroups[0].tags[0].rks = 15
    broken.tagGroups[0].tags[0].contributions = []
    assert.throws(() => buildB30AnalysisView(broken, 15, image), /缺少代表谱面/)
    assert.throws(() => buildB30AnalysisView(response([tag('坏数量', 3.5, 3)]), 15, image), /数量无效/)
})

test('词条增加时分析框扩展，行首沿斜边对齐', () => {
    const view = buildB30AnalysisView(response(Array.from({ length: 16 }, (_, i) => tag(`词条${i}`, 3, 3))), 15, image)
    const panel = view.panels[0]
    assert.ok(panel.height > 320)
    assert.equal(panel.coverage, '5/5')
    for (const row of panel.rows) {
        assert.ok(Math.abs(row.left + 9 - (panel.height - row.top) * .3 - 18) < .001)
        assert.ok(row.top + 30 < panel.height)
    }
})

test('模板编译成功，转义名称、不渲染无效数值和谱面推荐', () => {
    const analysis = buildB30AnalysisView(response([tag('<script>bad</script>', 2, 2)]), 15, image)
    const source = fs.readFileSync(new URL('../resources/html/b30Analysis/b30Analysis.art', import.meta.url), 'utf8')
    const html = template.compile(source)({ analysis, _res_path: '/resources/', sys: { scale: '' }, Date: '2026/11/11',
        gameuser: { avatar: 'avatar', PlayerId: '<img src=x>', rks: 15, ChallengeMode: 5, ChallengeModeRank: 4 } })
    assert.ok(html.includes('&#60;img src=x&#62;'))
    assert.ok(html.includes('<b>12,486</b> 票'))
    assert.match(html, /class="radar-key"><span>维度得分<\/span><span>B30 峰值<\/span><span>抹除样本缺失<\/span>/)
    assert.ok(html.indexOf('class="radar-key"') > html.indexOf('</svg>'))
    assert.ok(html.includes('计分 0/5'))
    assert.match(html, /helpHeader__ver"><p>BETA V3<\/p>/)
    assert.ok(!html.includes('词条分析 V3'))
    assert.ok(html.includes('30%、25%、20%、15%、10%'))
    assert.ok(html.includes('空位计零'))
    assert.ok(!html.includes('权重减半'))
    assert.ok(html.includes('&#60;script&#62;bad&#60;/script&#62;'))
    assert.ok(!html.includes('谱面推荐'))
    assert.ok(!html.includes('随机'))
    assert.ok(!html.includes('class="strength"'))
    assert.match(html, /points="100,65 [^"]+" fill="none" stroke="#ff983d"/)
    assert.match(html, /points="100,60 [^"]+" fill="none" stroke="#fff"/)
    assert.match(html, /invalid[^>]*>&#60;script&#62;bad&#60;\/script&#62;<\/span>/)
})

test('沿用 API 网格和坐标，不按本地上限重新计算', () => {
    const data = response([tag('有效', 3, 3)])
    const view = buildB30AnalysisView(data, 15, image)
    const { categories, ...radar } = data.radar
    assert.deepEqual(view.radar, radar)
    assert.throws(() => buildB30AnalysisView({ ...data, radar: { ...data.radar, b30Points: '100,NaN' } }, 15, image), /顶点|坐标/)
    data.radar.points = '100,70 110,80 120,100 90,110 80,85'
    assert.equal(buildB30AnalysisView(data, 15, image).radar.points, data.radar.points)
    data.radar.grids[0] = '100,NaN'
    assert.throws(() => buildB30AnalysisView(data, 15, image), /顶点|坐标/)
})

test('空雷达图不伪造刻度', () => {
    const data = response([])
    data.radar = { grids: [], axes: [], points: '', categories: [], b30Points: '', normalizedPoints: '', missingPeak: true }
    assert.deepEqual(buildB30AnalysisView(data, 15, image).radar, { grids: [], axes: [], points: '' })
})
