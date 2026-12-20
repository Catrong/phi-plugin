import assert from 'node:assert/strict'
import test from 'node:test'
import { phiupdate } from '../apps/update.js'
import send from '../model/render/send.js'
import getInfo from '../model/game/getInfo.js'
import { fetchUpstream, fileChanges, updatePlan } from '../model/filesystem/updateDiff.js'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** @param {import('node:test').TestContext} t */
function fixture(t) {
    const app = new phiupdate()
    const messages = /** @type {string[]} */ ([])
    const reply = async (/** @type {object} */ e, /** @type {string[]} */ msg) => { messages.push(String(msg)) }
    t.mock.method(send, 'reply', reply)
    t.mock.method(send, 'send_with_At', reply)
    app.getcommitId = async () => app.oldCommitId ? 'new' : 'old'
    app.getTime = async () => '12:00'
    app.execSync = async () => ({ error: null, stdout: 'updated', stderr: '' })
    app.fetchUpstream = async () => 'abc1234'
    app.getLog = async () => ['fix: 修复曲库', 'docs: 更新说明']
    app.updateArtwork = async () => {}
    return { app, messages }
}

test('纯曲库和版本清单更新免重启，混合代码更新仍需重启', async t => {
    const { app } = fixture(t)
    const paths = ['resources/info/.phi-data.json', 'resources/info/oldInfo/版本.csv', 'resources/info/nicklist.yaml']
    app.fileChanges = async () => paths.map(path => ({ status: 'M', path }))
    assert.equal((await app.runUpdate(false))?.reload, true)
    paths.push('apps/update.js')
    assert.equal((await app.runUpdate(true))?.restart, true)
})

test('更新成功只发送提交标题', async t => {
    const { app, messages } = fixture(t)
    Object.assign(app.e, { isMaster: true, msg: '#phi更新' })
    app.checkGit = async () => true
    app.fileChanges = async () => [{ status: 'M', path: 'README.md' }]
    await app.update()
    assert.deepEqual(messages, ['fix: 修复曲库\ndocs: 更新说明'])
})

test('重载失败只报告错误，不发送完成通知', async t => {
    const { app, messages } = fixture(t)
    Object.assign(app.e, { isMaster: true, msg: '#phi更新' })
    app.checkGit = async () => true
    app.fileChanges = async () => [{ status: 'M', path: 'resources/info/info.csv' }]
    t.mock.method(getInfo, 'reloadInfoUnits', async () => { throw new Error('曲库校验失败') })
    await app.update()
    assert.match(messages.join(''), /曲库校验失败/)
    assert.doesNotMatch(messages.join(''), /更新完毕/)
})

test('空差异跳过合并与日志，提交说明不参与重启决策', async t => {
    const { app, messages } = fixture(t)
    app.execSync = async () => assert.fail('空差异不应合并')
    app.fileChanges = async () => []
    assert.equal((await app.runUpdate(false))?.total, 0)
    assert.match(messages.join(''), /最新版本/)
    app.execSync = async () => ({ error: null, stdout: 'Already up to date', stderr: '' })
    app.fileChanges = async () => [{ status: 'A', path: 'model/new.js' }]
    assert.equal((await app.runUpdate(false))?.restart, true)
})

test('静态文件无需刷新，重命名两端及依赖优先于曲库', () => {
    const files = ['README.md', 'tests/test.js', 'resources/info/.phi-data.json', 'resources/html/模板.css']
    const plan = updatePlan(files.map(path => ({ path, status: 'M' })))
    assert.equal(plan.reload || plan.restart, false)
    const mixed = updatePlan([
        { status: 'R', from: 'apps/旧 文件.js', path: 'docs/说明.md' },
        { status: 'A', path: 'pnpm-lock.yaml' },
        { status: 'M', path: 'resources/info/info.csv' },
    ])
    assert.deepEqual(mixed.reasons, ['依赖', '业务代码'])
    assert.equal(mixed.reload, false)
    assert.equal(updatePlan([{ status: 'D', path: 'unknown' }]).restart, true)
})

test('真实 Git 区分空提交、中文重命名和强制更新本地差异', async t => {
    const cwd = mkdtempSync(join(tmpdir(), 'phi-diff-'))
    t.after(() => rmSync(cwd, { recursive: true, force: true }))
    const git = (/** @type {string[]} */ ...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.org', ...args], { cwd })
    git('init', '-q', '-b', 'main')
    writeFileSync(join(cwd, '旧 文件.js'), 'code')
    git('add', '.')
    git('commit', '-qm', 'base')
    git('branch', 'upstream')
    git('config', 'branch.main.remote', '.')
    git('config', 'branch.main.merge', 'refs/heads/upstream')
    assert.equal(await fetchUpstream(cwd), git('rev-parse', 'upstream').toString().trim())
    git('commit', '--allow-empty', '-qm', 'empty')
    assert.deepEqual(await fileChanges(cwd, 'HEAD^..HEAD'), [])
    renameSync(join(cwd, '旧 文件.js'), join(cwd, '新 文件.js'))
    git('add', '-A')
    git('commit', '-qm', 'rename')
    assert.deepEqual(await fileChanges(cwd, 'HEAD^..HEAD'), [{ status: 'R', from: '旧 文件.js', path: '新 文件.js' }])
    writeFileSync(join(cwd, '新 文件.js'), 'local')
    writeFileSync(join(cwd, '未跟踪.txt'), 'extra')
    const plan = updatePlan(await fileChanges(cwd, 'HEAD', true))
    assert.equal(plan.deleted, 1)
    assert.equal(plan.modified, 1)
    assert.equal(plan.restart, true)
})
