import fs from 'node:fs'
import { phiset } from '../apps/manage.js'
import getBackup from '../model/save/getBackup.js'
import { readdirSync } from 'node:fs'
import { pickAppClass } from '../components/appExports.js'
import { shortcutCommands } from '../components/platform/koishiCommandNames.js'
import { helpGroup } from '../components/command/help.js'
import { phimoney } from '../apps/money.js'
import PluginData from '../model/user/pluginData.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import Config from '../components/Config.js'
import Base from '../components/baseClass.js'
import { executeCommand } from '../components/command/executeCommand.js'
import { commands, sessionKey } from '../components/command/context.js'
import { phib19 } from '../apps/b19.js'
import { phiGames } from '../apps/guessGame.js'
import { phihelp } from '../apps/help.js'
import { phisstk } from '../apps/session.js'
import getBanGroup from '../model/user/getBanGroup.js'
import { UserCredentials } from '../model/user/userCredentials.js'
import autoSeekApi from '../model/api/autoSeekApi.js'
import getNotes from '../model/user/getNotes.js'
import send from '../model/render/send.js'
import { sendMessage } from '../model/render/message.js'
import { parseAccuracy, parseTarget, scorePatterns } from '../model/game/scoreCommand.js'

function deferred() {
    /** @type {() => void} */
    let resolve
    /** @type {(error: Error) => void} */
    let reject
    /** @type {Promise<void>} */
    const promise = new Promise((done, fail) => { resolve = done; reject = fail })
    return { promise, resolve: () => resolve(), reject: (/** @type {Error} */ error) => reject(error) }
}

/** @param {string} msg @param {string} [user] @param {string} [group] @returns {import('../components/baseClass.js').botEvent} */
function event(msg, user = 'alice', group = 'a') {
    return { msg, user_id: user, group_id: group, isGroup: true, isPrivate: false, self_id: 'bot' }
}

/** @param {import('node:test').TestContext} t */
function setup(t) {
    const original = Config.getUserCfg
    t.mock.method(Config, 'getUserCfg', (/** @type {string} */ name, /** @type {string} */ key) =>
        key === 'cmdhead' ? 'phi' : Reflect.apply(original, Config, [name, key]))
    t.mock.method(UserCredentials.prototype, 'getUserLoaclBanStatus', async () => false)
    t.mock.method(getBanGroup, 'redis', async () => false)
    return t.mock.method(send, 'send_with_At', async () => true)
}

test('权限拒绝只回复一次，bestn 不继续读档', async t => {
    const replies = setup(t)
    const read = t.mock.method(send, 'getsave_result', async () => false)
    t.mock.method(UserCredentials.prototype, 'getUserLoaclBanStatus', async () => true)
    assert.equal(await new phib19().bestn(event('/phi best')), true)
    assert.equal(replies.mock.callCount(), 1)
    assert.match(String(replies.mock.calls[0].arguments[1]), /黑名单/)
    assert.equal(read.mock.callCount(), 0)
})

test('群禁用先于参数与渲染，未命中的游戏监听放行', async t => {
    const replies = setup(t)
    t.mock.method(getBanGroup, 'redis', async () => true)
    assert.equal(await new phihelp().help(event('/phi help')), true)
    assert.equal(replies.mock.callCount(), 1)
    assert.equal(await new phiGames().guess(event('普通消息')), false)
})

test('准确率只接受有限十进制数，错误参数不读档', async t => {
    setup(t)
    const read = t.mock.method(send, 'getsave_result', async () => false)
    const app = new phib19()
    for (const input of ['', '0', '-1', '100.01', 'Infinity', '1e1', '0x10', '99%']) {
        assert.equal(parseAccuracy(input), null)
        assert.equal(await app.lmtAcc(event('/phi lmtacc ' + input)), true)
    }
    assert.equal(read.mock.callCount(), 0)
    assert.equal(parseAccuracy(' 98.50 '), 98.5)
    assert.equal(parseAccuracy('100'), 100)
    assert.equal(parseAccuracy('.5'), 0.5)
    assert.equal(await app.lmtAcc(event('/phi lmtAcc 100')), true)
    assert.equal(read.mock.callCount(), 1)
})

test('命令头不干扰数量、背景和查询目标', () => {
    for (const [head, prefix] of [['', ''], ['pgr', 'pgr'], ['(p|pg)', 'pg']]) {
        const match = new RegExp(scorePatterns(head).b19).exec('/' + prefix + ' B 45 my song -id 123')
        assert.equal(match?.groups?.count, '45')
        assert.deepEqual(parseTarget(match.groups.args), { id: '123', background: 'my song' })
    }
    for (const text of ['-id', '-id -1', '-id 1x', '-id 1 -id 2']) assert.equal(parseTarget(text), null)
})

test('指定 ID 无授权或请求失败均不回退到本人', async t => {
    const replies = setup(t)
    const original = autoSeekApi.openPhiPluginApi
    t.after(() => { autoSeekApi.openPhiPluginApi = original })
    t.mock.method(getNotes, 'getNotesData', async () => ({ allowApiUsage: true }))
    const read = t.mock.method(send, 'getsave_result', async () => false)
    const remote = t.mock.method(UserCredentials.prototype, 'getCloudSaveByApiId', async () => { throw new Error('secret') })
    const app = new phib19()
    autoSeekApi.openPhiPluginApi = false
    await app.b19(event('/phi b30 -id 23'))
    assert.equal(remote.mock.callCount(), 0)
    autoSeekApi.openPhiPluginApi = true
    await app.b19(event('/phi b30 -id 23'))
    assert.equal(remote.mock.callCount(), 1)
    assert.equal(read.mock.callCount(), 0)
    assert.equal(replies.mock.callCount(), 2)
    assert.doesNotMatch(String(replies.mock.calls[1].arguments[1]), /secret/)
})

test('同一实例并行请求不会串用事件', async () => {
    const gate = deferred()
    /** @type {string[]} */
    const seen = []
    class Probe extends Base {
        constructor() { super({ rule: [{ fnc: 'probe', reg: '^probe' }] }) }
        async probe() {
            if (this.e.user_id === 'alice') await gate.promise
            seen.push(String(this.e.user_id))
        }
    }
    const app = new Probe()
    const a = Reflect.apply(app.probe, app, [event('probe')])
    await Reflect.apply(app.probe, app, [event('probe', 'bob')])
    gate.resolve()
    await a
    assert.deepEqual(seen, ['bob', 'alice'])
})

test('同用户并发写入只放行一次，失败后释放锁', async t => {
    setup(t)
    const gate = deferred()
    const rule = { fnc: 'sign', reg: '^sign', writesUserData: true }
    const invoke = t.mock.fn(() => gate.promise)
    const first = executeCommand({}, event('sign'), rule, invoke)
    assert.equal(await executeCommand({}, event('sign'), rule, invoke), 'handled')
    assert.equal(invoke.mock.callCount(), 1)
    gate.reject(new Error('写入失败'))
    await first
    assert.equal(await executeCommand({}, event('sign'), rule, () => false), 'unmatched')
})

test('已回复、等待输入、未匹配三种状态分开，发送失败向上传递', async t => {
    const replies = setup(t)
    const e = event('test')
    const rule = { fnc: 'test', reg: '^test' }
    const invoke = async () => {
        await sendMessage(e, { text: '拒绝' }, { at: true })
        return false
    }
    assert.equal(await executeCommand({}, e, rule, invoke), 'handled')
    assert.equal(await executeCommand({}, e, rule, () => {
        const context = commands.getStore()
        assert.ok(context)
        context.pending = true
    }), 'pending')
    assert.equal(await executeCommand({}, e, rule, () => false), 'unmatched')
    replies.mock.mockImplementation(async () => { throw new Error('发送失败') })
    await assert.rejects(executeCommand({}, e, rule, invoke), /发送失败/)
    assert.equal(replies.mock.callCount(), 2)
})

test('会话按群、用户和机器人隔离，取消解绑不删除凭据', async t => {
    setup(t)
    const e = event('取消')
    for (const other of [event('', 'bob'), event('', 'alice', 'b'), { ...e, self_id: 'other' }]) {
        assert.notEqual(sessionKey(e), sessionKey(other))
    }
    const remove = t.mock.method(UserCredentials.prototype, 'unbindAndReport', async () => undefined)
    const app = new phisstk()
    const finish = t.mock.fn(() => true)
    app.finish = finish
    app.e = e
    await app.doUnbind()
    assert.equal(finish.mock.callCount(), 1)
    assert.equal(remove.mock.callCount(), 0)
})

test('所有启用的公开指令均有实现且与菜单一一对应', async () => {
    /** @type {string[]} */
    const ids = []
    for (const file of readdirSync(new URL('../apps/', import.meta.url)).filter(name => name.endsWith('.js'))) {
        const App = pickAppClass(await import('../apps/' + file))
        if (!App) continue
        /** @type {Base} */
        const app = new App()
        assert.ok(app instanceof Base)
        for (const rule of app.rule ?? []) {
            assert.equal(typeof app[rule.fnc], 'function')
            assert.ok(Object.hasOwn(app, rule.fnc), rule.fnc)
            if (rule.confirm) assert.equal(typeof app[rule.confirm], 'function')
            if (new RegExp(rule.reg).source.startsWith('^[')) ids.push(file.slice(0, -3) + '.' + rule.fnc)
        }
    }
    assert.deepEqual(ids.sort(), shortcutCommands.map(item => item.id).sort())
    const entries = helpGroup.flatMap(group => group.list)
    assert.ok(entries.some(item => item.command === 'b19.analysis' && item.title === '/analysis'))
    assert.ok(entries.every(item => !item.command || ids.includes(item.command)))
})

test('并发签到仅写一次，写入失败不能报告奖励成功', async t => {
    const replies = setup(t)
    const entered = deferred()
    const gate = deferred()
    const read = t.mock.method(getNotes, 'getNotesData', async () => {
        entered.resolve()
        await gate.promise
        return new PluginData({})
    })
    const write = t.mock.method(getNotes, 'putNotesData', () => false)
    const first = new phimoney().sign(event('/phi sign'))
    await entered.promise
    await new phimoney().sign(event('/phi sign'))
    gate.resolve()
    await first
    assert.equal(read.mock.callCount(), 1)
    assert.equal(write.mock.callCount(), 1)
    assert.equal(replies.mock.callCount(), 2)
    assert.match(String(replies.mock.calls[0].arguments[1]), /稍后再试/)
    assert.match(String(replies.mock.calls[1].arguments[1]), /执行失败/)
})

test('错误绑定内容不会借用已有令牌，也不会回显凭据', async t => {
    const replies = setup(t)
    const read = t.mock.method(UserCredentials.prototype, 'getSessionToken', async () => 'existing')
    await new phisstk().bind(event('/phi bind abcdefghijklmnopqrstuvwxy extra'))
    assert.equal(read.mock.callCount(), 0)
    assert.equal(replies.mock.callCount(), 1)
    assert.doesNotMatch(String(replies.mock.calls[0].arguments[1]), /abcdefghijklmnopqrstuvwxy extra/)
})

test('损坏的云存档不会触发本地回退', async t => {
    setup(t)
    const original = autoSeekApi.openPhiPluginApi
    t.after(() => { autoSeekApi.openPhiPluginApi = original })
    autoSeekApi.openPhiPluginApi = true
    t.mock.method(getNotes, 'getNotesData', async () => ({ allowApiUsage: true }))
    t.mock.method(UserCredentials.prototype, 'getUpdatedSaveFromApi', async () => { throw new TypeError('损坏') })
    const local = t.mock.method(UserCredentials.prototype, 'getUpdatedSaveFromLocal', async () => null)
    await assert.rejects(send.getsave_result(event('test')), /损坏/)
    assert.equal(local.mock.callCount(), 0)
})

test('两条并发开局指令只能创建一个游戏', async t => {
    setup(t)
    const app = new phiGames()
    const gate = deferred()
    const start = t.mock.fn(async () => { await gate.promise; return true })
    app.startGame = start
    const first = app.start(event('/phi guess'))
    await app.start(event('/phi tipgame'))
    gate.resolve()
    await first
    assert.equal(start.mock.callCount(), 1)
})

test('私聊和管理员限制均在读取凭据前执行', async t => {
    const replies = setup(t)
    const read = t.mock.method(UserCredentials.prototype, 'getLocalCredentials', async () => ({}))
    const save = t.mock.method(send, 'getsave_result', async () => false)
    assert.equal(await new phisstk().getSstk(event('/phi sessionToken')), true)
    const invoke = t.mock.fn(() => true)
    const rule = { fnc: 'backup', reg: '^backup', masterOnly: /** @type {const} */ (true) }
    assert.equal(await executeCommand({}, event('backup'), rule, invoke), 'handled')
    assert.equal(invoke.mock.callCount(), 0)
    assert.equal(read.mock.callCount(), 0)
    assert.equal(save.mock.callCount(), 0)
    assert.equal(replies.mock.callCount(), 2)
})

test('恢复备份拒绝空输入，只接受同一会话列表中的编号', async t => {
    setup(t)
    const app = new phiset()
    app.setContext = () => true
    app.finish = () => true
    const files = t.mock.method(fs, 'readdirSync', () => ['first.zip', 'second.zip'])
    const restore = t.mock.method(getBackup, 'restore', async () => undefined)
    const admin = { ...event('/phi restore'), isMaster: true }
    await app.restore(admin)
    app.e = { ...admin, msg: ' ' }
    await app.doRestore()
    assert.equal(restore.mock.callCount(), 0)
    await app.restore(admin)
    files.mock.mockImplementation(() => ['other.zip'])
    app.e = { ...admin, msg: '1', group_id: 'other' }
    await app.doRestore()
    assert.equal(restore.mock.callCount(), 0)
    app.e = { ...admin, msg: '1' }
    await app.doRestore()
    await app.doRestore()
    assert.equal(restore.mock.callCount(), 1)
    assert.match(String(restore.mock.calls[0].arguments[0]), /second\.zip$/)
})
