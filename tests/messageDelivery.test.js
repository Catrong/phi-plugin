import { readdirSync } from 'node:fs'
import { pickAppClass } from '../components/appExports.js'
import { menus } from '../model/message/menus.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import Config from '../components/Config.js'
import { phisstk } from '../apps/session.js'
import { executeCommand } from '../components/command/executeCommand.js'
import { commands } from '../components/command/context.js'
import { actionCommand } from '../components/platform/commandAction.js'
import send from '../model/render/send.js'
import { commandAction, dispatchMessage, sendMessage } from '../model/render/message.js'

const event = /** @type {const} */ ({ user_id: 'alice', msg: '/phi clean', isGroup: false, isPrivate: true })

/** @param {import('node:test').TestContext} t @param {string} mode @param {string} [head] */
function configure(t, mode, head = 'phi') {
    const get = Config.getUserCfg.bind(Config)
    t.mock.method(Config, 'getUserCfg', (/** @type {'config'} */ section, /** @type {configName} */ key) =>
        key === 'cmdhead' ? head : key === 'LetterMarkdown' ? mode : get(section, key))
}

test('调用参数覆盖消息默认值，合并发送时保留平台的所有消息编号', async t => {
    const reply = t.mock.method(send, 'reply', async () => [{ message_id: 7 }, { messageId: '8' }])
    const result = await dispatchMessage(event, {
        image: async () => 'image', text: () => 'text', options: { layout: 'separate', at: true, quote: true },
    }, { at: false, layout: 'merged' })
    assert.equal(result.status, 'sent')
    assert.deepEqual(result.ids, ['7', '8'])
    assert.equal(reply.mock.callCount(), 1)
    assert.equal(reply.mock.calls[0].arguments[2], true)
})

for (const failed of ['image', 'text']) {
    test('分条发送仅记录失败部分 ' + failed, async t => {
        const reply = t.mock.method(send, 'reply', async (/** @type {object} */ _e, /** @type {string} */ part) =>
            part === failed ? { error: [new Error('拒绝')] } : { id: 'ok' })
        const result = await dispatchMessage(event, { image: 'image', text: 'text' }, { layout: 'separate' })
        assert.equal(result.status, 'partial')
        assert.deepEqual(result.failedParts, [failed])
        assert.deepEqual(result.ids, ['ok'])
        assert.equal(reply.mock.callCount(), 2)
    })
}

test('两次失败都可追踪，空消息在发送前被拒绝', async t => {
    const reply = t.mock.method(send, 'reply', async () => false)
    assert.equal((await dispatchMessage(event, {})).status, 'failed')
    const result = await dispatchMessage(event, { image: 'image', text: 'text' }, { layout: 'separate' })
    assert.equal(result.status, 'failed')
    assert.ok(result.error instanceof AggregateError)
    assert.equal(result.error.errors.length, 2)
    assert.equal(reply.mock.callCount(), 2)
    assert.equal(await sendMessage(event, { text: 'text' }), false)
})

test('平台不支持时使用指定文本，频道私聊禁止发送快捷操作', async t => {
    configure(t, 'markdown')
    const reply = t.mock.method(send, 'reply', async () => true)
    const direct = { ...event, user_id: 'qg_user', bot: { adapter: 'qqbot' } }
    const parts = { markdown: 'link' }
    assert.deepEqual(await dispatchMessage(direct, parts, { requireOfficialBot: false }), { status: 'skipped', reason: 'unsupported' })
    const result = await dispatchMessage(direct, { ...parts, fallback: { text: '普通文本' } })
    assert.equal(result.status, 'sent')
    assert.equal(reply.mock.calls[0].arguments[1], '普通文本')
})

test('关闭快捷操作时不发送替代菜单，保留正文', async t => {
    configure(t, 'off')
    const reply = t.mock.method(send, 'reply', async () => true)
    const parts = { actions: [commandAction('session.bind', '扫码绑定', 'qrcode')], fallback: { text: '菜单' } }
    assert.deepEqual(await dispatchMessage(event, parts), { status: 'skipped', reason: 'disabled' })
    await dispatchMessage(event, { ...parts, text: '正文' })
    assert.equal(reply.mock.callCount(), 1)
    assert.equal(reply.mock.calls[0].arguments[1], '正文')
})

test('菜单采用可输入的指令头，拒绝错误别名和多行参数', t => {
    configure(t, 'markdown', '(?:Phi_Bot|p)')
    assert.equal(commandAction('session.bind', '扫码', 'qrcode').command, '/Phi_Bot bind qrcode')
    assert.equal(commandAction('guessGame.reveal', '开字', 'a').command, '/open a')
    assert.throws(() => actionCommand('session.bind', '', 'clean'), /别名/)
    assert.throws(() => actionCommand('session.bind', 'a\nclean'), /控制字符/)
    assert.throws(() => Reflect.apply(actionCommand, null, ['missing.id']), /未知快捷指令/)
})

test('空指令头不引入空格', t => {
    configure(t, 'markdown', '')
    assert.equal(commandAction('help.help', '帮助').command, '/help')
})

test('清除提示未送达时不启用确认，也不发送第二次错误提示', async t => {
    configure(t, 'markdown')
    const reply = t.mock.method(send, 'send_with_At', async () => false)
    const app = new phisstk()
    const register = t.mock.fn(() => true)
    app.setContext = register
    await assert.rejects(app.clean(event), /平台拒绝/)
    assert.equal(register.mock.callCount(), 0)
    assert.equal(reply.mock.callCount(), 1)
})

test('并发回复各自绑定触发事件，返回 false 仍按已回复处理', async t => {
    const reply = t.mock.method(send, 'reply', async () => true)
    const results = await Promise.all(['alice', 'bob'].map(user_id =>
        executeCommand({}, { ...event, user_id }, { fnc: 'example', reg: '' }, async () => {
            await Promise.resolve()
            const ctx = commands.getStore()
            assert.ok(ctx)
            await ctx.reply({ text: user_id })
            return false
        })))
    assert.deepEqual(results, ['handled', 'handled'])
    assert.equal(reply.mock.callCount(), 2)
    for (const call of reply.mock.calls) assert.equal(call.arguments[0].user_id, call.arguments[1])
})

test('常用菜单生成的完整指令能匹配实际应用规则', async t => {
    configure(t, 'markdown', '(?:phi|p)')
    /** @type {RegExp[]} */
    const rules = []
    for (const file of readdirSync(new URL('../apps/', import.meta.url)).filter(file => file.endsWith('.js'))) {
        const App = pickAppClass(await import('../apps/' + file))
        if (!App) continue
        /** @type {import('../components/baseClass.js').default} */
        const app = new App()
        for (const rule of app.rule ?? []) {
            const pattern = new RegExp(rule.reg)
            if (pattern.source.startsWith('^[')) rules.push(pattern)
        }
    }
    const rows = [
        ...menus.help(), ...menus.b19(), ...menus.bind(), ...menus.history(), ...menus.grksHome(),
        ...menus.grksQueue(), ...menus.grksSolo(), ...menus.marketDetail('ocean-salt'), ...menus.achievement(),
        ...menus.apiSetting(), ...menus.userSetting(), ...menus.config(), ...menus.chapter(),
    ]
    const invalid = rows.flat().map(item => item.command).filter(command => !rules.some(rule => rule.test(command)))
    assert.deepEqual(invalid, [])
})

test('单次回执同时包含消息编号和错误时不重发', async t => {
    const reply = t.mock.method(send, 'reply', async () => ({ message_id: 12, error: [new Error('部分失败')] }))
    const result = await dispatchMessage(event, { text: '正文' })
    assert.equal(result.status, 'partial')
    assert.deepEqual(result.ids, ['12'])
    assert.deepEqual(result.failedParts, [])
    assert.equal(reply.mock.callCount(), 1)
})
