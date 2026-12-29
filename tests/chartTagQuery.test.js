import assert from 'node:assert/strict'
import test from 'node:test'
import { phihelp as ChartApp } from '../apps/chart.js'
import Config from '../components/Config.js'
import makeRequest from '../model/api/makeRequest.js'
import autoSeekApi from '../model/api/autoSeekApi.js'
import { findTag, parseTagQuery, representativeCharts, tagTreeSchema } from '../model/game/chartTagQuery.js'
import { chartMessages } from '../model/message/chart.js'
import { buildQuickCommandKeyboard, buildQuickCommandMarkdown } from '../model/render/message.js'
import send from '../model/render/send.js'
import getBanGroup from '../model/user/getBanGroup.js'
import { UserCredentials } from '../model/user/userCredentials.js'

const leaf = { name: '脑裂', description: '双手处理不同节奏', children: [] }
const tree = tagTreeSchema.parse([
    { name: '读谱', children: [leaf] },
    { name: '定位', children: [leaf] },
    { name: '硬抗', children: [{ name: '长纵连', children: [] }, { name: '快交互', children: [] }] },
])

test('标签强制查询、难度消歧和页码边界', () => {
    assert.deepEqual(parseTagQuery(''), { name: '', page: 1, forced: false })
    assert.deepEqual(parseTagQuery(' +脑裂 -p 2'), { name: '脑裂', page: 2, forced: true })
    assert.equal(parseTagQuery('脑裂 in'), 'song')
    assert.deepEqual(parseTagQuery('+IN'), { name: 'IN', page: 1, forced: true })
    for (const input of ['+', '+脑裂 -p', '脑裂 -p 0', '脑裂 -p 1.5', '-p 2', '脑裂 -p -1']) {
        assert.equal(parseTagQuery(input), 'invalid')
    }
    assert.throws(() => tagTreeSchema.parse([{ name: 'A\nB', children: [] }]))
})

test('多分类保留所有归属，未同步时保留解释，旧分类名可用', () => {
    const tag = findTag(tree, '脑裂')
    assert.ok(tag)
    assert.deepEqual(tag.parents, ['读谱', '定位'])
    const message = chartMessages.tag.detail(tag)
    assert.match(message.text, /双手处理不同节奏/)
    assert.match(message.text, /未同步/)
    assert.equal(findTag(tree, '底力')?.name, '硬抗')
    assert.equal(findTag(tree, '脑'), undefined)
})

test('代表谱面按人数和支持率排序，过滤本地缺失谱面后再分页', () => {
    const tag = findTag(tree, '底力')
    assert.ok(tag)
    /** @type {import('../model/game/chartTagQuery.js').Charts} */
    const charts = [8, 6, 7, 5, 4, 3, 2].map((count, i) =>
        ['song' + i + '.0', 'IN', i === 1 ? 10 : 8, [['长纵连', count, count], ['快交互', 1, 1]]])
    charts[3][3][0] = ['长纵连', 6, 6]
    const songs = Object.fromEntries(charts.slice(1).map(([id]) => [id, { song: id, chart: { IN: { difficulty: 14.8 } } }]))
    const first = representativeCharts(charts, tag, 1, songs)
    assert.equal(first.total, 6)
    assert.equal(first.items.length, 5)
    assert.deepEqual(first.items.slice(0, 3).map(item => item.id), ['song2.0', 'song3.0', 'song1.0'])
    assert.equal(first.items[0].support, 7)
    const message = chartMessages.tag.detail(tag, first)
    assert.match(message.markdown, /查看谱面标签/)
    assert.match(message.markdown, /command=.*song2.0%20IN/)
    assert.match(message.text, /IN 14\.8/)
    assert.match(message.text, /7\/8 票/)
    assert.ok(message.actions.flat().some(item => item.command.endsWith('tag +硬抗 -p 2')))
    assert.ok(message.actions.flat().some(item => item.command.endsWith('tag song2.0 IN')))
    assert.equal(representativeCharts(charts, tag, 2, songs).items.length, 1)
    assert.match(chartMessages.tag.detail(tag, representativeCharts(charts, tag, 3, songs)).text, /页码超出范围/)
})

test('投票按钮与 Markdown 使用会话编号和取消，避免再次触发指令', () => {
    const menu = chartMessages.settag.childMenu(tree[2])
    const keyboard = buildQuickCommandKeyboard(menu.actions)
    assert.deepEqual(keyboard?.content.rows[0].buttons.map(item => item.action.data), ['1', '2', '取消'])
    assert.match(buildQuickCommandMarkdown(menu.actions), /command=1&enter=false/)
    assert.match(menu.text, /空格分隔/)
})

test('实际指令按标签和曲名分流，禁用 API 后不请求标签树', async t => {
    const original = autoSeekApi.openPhiPluginApi
    t.after(() => { autoSeekApi.openPhiPluginApi = original })
    autoSeekApi.openPhiPluginApi = true
    const get = Config.getUserCfg.bind(Config)
    t.mock.method(Config, 'getUserCfg', (/** @type {'config'} */ section, /** @type {configName} */ key) =>
        key === 'cmdhead' ? 'phi' : key === 'LetterMarkdown' ? 'off' : get(section, key))
    t.mock.method(UserCredentials.prototype, 'getUserLoaclBanStatus', async () => false)
    t.mock.method(getBanGroup, 'redis', async () => false)
    const lookup = t.mock.method(makeRequest, 'getChartsTagsTree', async () => tree)
    const reply = t.mock.method(send, 'send_with_At', async () => true)
    const app = new ChartApp()
    const song = t.mock.fn(async () => {})
    app.getMicInfoFromMsg = song
    const run = (/** @type {string} */ args) => app.tag({ msg: '/phi tag' + args, user_id: 'test', isGroup: false, isPrivate: true })
    await run('')
    await run(' 脑裂')
    await run('+不存在')
    assert.match(String(reply.mock.calls[0].arguments[1]), /标签目录/)
    assert.match(String(reply.mock.calls[1].arguments[1]), /双手处理不同节奏/)
    assert.match(String(reply.mock.calls[2].arguments[1]), /没有找到/)
    assert.equal(song.mock.callCount(), 0)
    await run(' 脑裂 IN')
    assert.equal(lookup.mock.callCount(), 3)
    await run(' 其他曲名')
    assert.equal(song.mock.callCount(), 2)
    autoSeekApi.openPhiPluginApi = false
    await run('+脑裂')
    assert.equal(lookup.mock.callCount(), 4)
})
