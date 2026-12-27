import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import art from 'art-template'
import JSZip from 'jszip'
import Config from '../components/Config.js'
import { phiMarket } from '../apps/market.js'
import { buildMarketQuickMarkdown, marketQuickMarkdownPart, sendMarketQuickCommands } from '../model/game/markdown.js'
import getBanGroup from '../model/user/getBanGroup.js'
import getNotes from '../model/user/getNotes.js'
import send from '../model/render/send.js'
import picmodle from '../model/render/picmodle.js'
import themeManager from '../model/theme/manager.js'
import themePolicy from '../model/theme/policy.js'
import { themesDir } from '../model/theme/paths.js'
import themeUseService, { ThemeUseService } from '../model/theme/useService.js'
import makeRequest from '../model/api/makeRequest.js'
import autoSeekApi from '../model/api/autoSeekApi.js'
import {
    downloadThemeArchive,
    getAvailableMarketTheme,
    getAvailableMarketThemes,
    ThemeMarketClientError,
} from '../model/theme/marketClient.js'
import {
    fetchThemeCatalog,
    fetchThemeDetail,
    getLocalThemeCatalog,
    getLocalThemeDetail,
    normalizeMarketTheme,
    THEME_MARKET_PAGE_SIZE,
} from '../model/theme/catalog.js'
import {
    installMarketArchive,
    isMarketThemeCached,
    marketWorkPath,
    recoverMarketInstall,
    withMarketInstallLock,
} from '../model/theme/installer.js'
import { marketInstallLockPath } from '../model/theme/installLock.js'

const sha256 = 'b'.repeat(64)

/** @param {string} themeId @param {{topLevel?:boolean, unsafePath?:boolean}} [options] */
async function makeArchive(themeId, options = {}) {
    await recoverMarketInstall(themeId)
    const zip = new JSZip()
    const prefix = options.topLevel ? `${themeId}/` : ''
    zip.file(`${prefix}info.yaml`, `id: ${themeId}\nname: Market ${themeId}\ndescription: test\n`)
    zip.file(`${prefix}b19.css`, 'body { color: #fff; }\n')
    if (options.unsafePath) zip.file('../outside.txt', 'unsafe')
    const data = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
    const archivePath = marketWorkPath(`test-${themeId}-${crypto.randomUUID()}.zip`)
    await fs.promises.writeFile(archivePath, data, { mode: 0o600 })
    return archivePath
}

test('verified downloader sends no credentials and enforces size and SHA-256', async () => {
    const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'phi-market-download-'))
    const target = path.join(tempDir, 'theme.zip')
    const bytes = Buffer.from('verified zip bytes')
    const download = {
        downloadId: 'download-test',
        themeId: 'download-test',
        version: '1.0.0',
        fileName: 'download-test.zip',
        contentType: 'application/zip',
        size: bytes.length,
        sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        downloadUrl: 'https://lyh.org.cn:18473/api/integrations/phi-plugin/download/opaque',
    }
    /** @type {typeof fetch} */
    const fetchImpl = async (_url, init) => {
        assert.deepEqual(init?.headers, { Accept: 'application/zip' })
        assert.equal('Authorization' in /** @type {any} */ (init?.headers), false)
        return new Response(bytes, {
            status: 200,
            headers: { 'Content-Type': 'application/zip', 'Content-Length': String(bytes.length) },
        })
    }
    try {
        await downloadThemeArchive(download, target, { fetchImpl })
        assert.deepEqual(await fs.promises.readFile(target), bytes)

        await assert.rejects(
            downloadThemeArchive({ ...download, sha256: '0'.repeat(64) }, target, { fetchImpl }),
            error => error instanceof ThemeMarketClientError && error.code === 'theme_package_integrity_failed',
        )
        assert.equal(fs.existsSync(target), false)

        let networkAttempts = 0
        await assert.rejects(
            downloadThemeArchive(download, target, {
                fetchImpl: async () => {
                    networkAttempts++
                    throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })
                },
            }),
            error => /** @type {any} */ (error)?.code === 'api_network_error',
        )
        assert.equal(networkAttempts, 2)
    } finally {
        await fs.promises.rm(tempDir, { recursive: true, force: true })
    }
})

test('market installer visibility follows the Bot blacklist and whitelist policy', async () => {
    const themeId = `markettest${Date.now()}`
    const target = path.join(themesDir, themeId)
    const previousPolicy = themePolicy.snapshot()
    try {
        const archive = await makeArchive(themeId, { topLevel: true })
        const receipt = await withMarketInstallLock(() => installMarketArchive(themeId, {
            version: '1.2.3', sha256,
        }, archive))
        assert.equal(receipt.slug, themeId)
        assert.equal(await isMarketThemeCached(themeId, { version: '1.2.3', sha256 }), true)
        themeManager.scan()
        assert.equal(themeManager.getTheme(themeId)?.marketInstalled, true)
        themePolicy.apply({ mode: 'blacklist', entries: [] }, false)
        assert.equal(themeManager.getThemeList().some(theme => theme.id === themeId), true)
        assert.equal(Boolean(themeManager.getThemeOptions()[themeId]), true)
        themePolicy.apply({ mode: 'blacklist', entries: [themeId] }, false)
        assert.equal(themeManager.getThemeList().some(theme => theme.id === themeId), false)
        assert.equal(Boolean(themeManager.getThemeOptions(themeId)[themeId]), false)
        const blockedLocalTheme = getLocalThemeCatalog(themeId).themes[0]
        assert.equal(blockedLocalTheme?.slug, themeId)
        assert.equal(blockedLocalTheme?.botDownloadAllowed, false)
        await assert.rejects(
            new ThemeUseService({ marketEnabled: () => true }).use(themeId),
            error => /** @type {any} */(error)?.code === 'theme_not_allowed_by_bot',
        )
        themePolicy.apply({ mode: 'whitelist', entries: [themeId] }, false)
        assert.equal(themeManager.getThemeList().some(theme => theme.id === themeId), true)
        /** @type {string[]} */ const onlineCalls = []
        const updated = await new ThemeUseService({
            marketEnabled: () => true,
            getTheme: async slug => {
                onlineCalls.push(`detail:${slug}`)
                return /** @type {any} */ ({
                    slug, name: 'Updated theme', downloadPolicy: 'public', botDownloadAllowed: true,
                })
            },
            install: async slug => {
                onlineCalls.push(`install:${slug}`)
                return /** @type {any} */ ({
                    cached: false, version: '2.0.0', theme: themeManager.getTheme(slug),
                })
            },
        }).use(themeId)
        assert.deepEqual(onlineCalls, [`detail:${themeId}`, `install:${themeId}`])
        assert.equal(updated.cached, false)
        assert.equal(updated.version, '2.0.0')

        let installCalled = false
        const offline = await new ThemeUseService({
            marketEnabled: () => true,
            getTheme: async () => { throw Object.assign(new Error('offline'), { code: 'api_offline' }) },
            install: async () => { installCalled = true; return /** @type {any} */ ({}) },
        }).use(themeId)
        assert.equal(offline.cached, true)
        assert.equal(offline.local, false)
        assert.equal(offline.offline, true)
        assert.equal(offline.theme.id, themeId)
        assert.equal(installCalled, false)

        const authorizationOffline = await new ThemeUseService({
            marketEnabled: () => true,
            getTheme: async slug => /** @type {any} */ ({
                slug, name: 'Theme', downloadPolicy: 'public', botDownloadAllowed: true,
            }),
            install: async () => { throw Object.assign(new Error('timeout'), { code: 'api_timeout' }) },
        }).use(themeId)
        assert.equal(authorizationOffline.cached, true)
        assert.equal(authorizationOffline.detail?.slug, themeId)

        await assert.rejects(
            new ThemeUseService({
                marketEnabled: () => true,
                getTheme: async slug => /** @type {any} */ ({
                    slug, name: 'Theme', downloadPolicy: 'public', botDownloadAllowed: true,
                }),
                install: async () => { throw new ThemeMarketClientError('theme_store_bot_not_whitelisted', 403) },
            }).use(themeId),
            error => /** @type {any} */(error)?.code === 'theme_store_bot_not_whitelisted',
        )
    } finally {
        themePolicy.apply(previousPolicy, false)
        await fs.promises.rm(target, { recursive: true, force: true })
        themeManager.scan()
    }
})

test('market installer rejects traversal and preserves a same-name local theme', async () => {
    const unsafeId = `unsafe${Date.now()}`
    const localId = `local${Date.now()}`
    const localTarget = path.join(themesDir, localId)
    let unsafeArchive = ''
    let localArchive = ''
    try {
        unsafeArchive = await makeArchive(unsafeId, { unsafePath: true })
        await assert.rejects(
            withMarketInstallLock(() => installMarketArchive(unsafeId, { version: '1.0.0', sha256 }, unsafeArchive)),
            error => error instanceof ThemeMarketClientError && error.code === 'theme_package_unsafe_path',
        )
        assert.equal(fs.existsSync(path.resolve(themesDir, '..', 'outside.txt')), false)

        await fs.promises.mkdir(localTarget, { recursive: true })
        await fs.promises.writeFile(path.join(localTarget, 'info.yaml'), `id: ${localId}\nname: Local\n`)
        localArchive = await makeArchive(localId)
        await assert.rejects(
            withMarketInstallLock(() => installMarketArchive(localId, { version: '1.0.0', sha256 }, localArchive)),
            error => error instanceof ThemeMarketClientError && error.code === 'theme_conflicts_with_local_theme',
        )
        assert.match(await fs.promises.readFile(path.join(localTarget, 'info.yaml'), 'utf8'), /name: Local/)
    } finally {
        await fs.promises.rm(path.join(themesDir, unsafeId), { recursive: true, force: true })
        await fs.promises.rm(localTarget, { recursive: true, force: true })
        if (unsafeArchive) await fs.promises.rm(unsafeArchive, { force: true })
        if (localArchive) await fs.promises.rm(localArchive, { force: true })
        themeManager.scan()
    }
})

test('market install lock serializes concurrent operations', async () => {
    /** @type {string[]} */
    const order = []
    await Promise.all([
        withMarketInstallLock(async () => {
            order.push('first-start')
            await new Promise(resolve => setTimeout(resolve, 50))
            order.push('first-end')
        }),
        withMarketInstallLock(async () => {
            order.push('second-start')
            order.push('second-end')
        }),
    ])
    assert.deepEqual(order, ['first-start', 'first-end', 'second-start', 'second-end'])
})

test('a stale lock whose pid was reused by another process is still reaped', async () => {
    // 进程启动标识依赖 /proc/<pid>/stat，非 Linux 平台退化为仅按 pid 判断，跳过该场景。
    if (!fs.existsSync('/proc/self/stat')) return
    fs.mkdirSync(themesDir, { recursive: true })
    const backdated = new Date(Date.now() - 10 * 60_000)
    await withMarketInstallLock(async () => {
        fs.writeFileSync(marketInstallLockPath, `${JSON.stringify({
            pid: process.pid,
            // 存活进程的 starttime 不可能为 0：模拟锁持有者崩溃后 pid 被复用的情形。
            identity: '0',
            token: crypto.randomUUID(),
            createdAt: new Date(backdated).toISOString(),
        })}\n`, { mode: 0o600 })
        fs.utimesSync(marketInstallLockPath, backdated, backdated)
    })
    let entered = false
    try {
        await withMarketInstallLock(async () => { entered = true })
        assert.equal(entered, true)
        assert.equal(fs.existsSync(marketInstallLockPath), false)
    } finally {
        await fs.promises.rm(marketInstallLockPath, { force: true })
    }
})

test('theme use validates Bot access before installing on demand', async () => {
    /** @type {string[]} */
    const calls = []
    const service = new ThemeUseService({
        getTheme: async slug => {
            calls.push(`validate:${slug}`)
            return /** @type {any} */ ({ slug, name: 'Ocean Salt', botDownloadAllowed: true })
        },
        install: async slug => {
            calls.push(`install:${slug}`)
            return /** @type {any} */ ({ cached: false, version: '1.0.0', theme: { id: slug, name: 'Ocean Salt' } })
        },
    })

    const result = await service.use('ocean-salt')
    assert.deepEqual(calls, ['validate:ocean-salt', 'install:ocean-salt'])
    assert.equal(result.cached, false)
    assert.equal(result.theme.id, 'ocean-salt')
    assert.equal(result.detail.slug, 'ocean-salt')
})

test('theme use rejects invalid slugs before contacting the market', async () => {
    let called = false
    const service = new ThemeUseService({
        getTheme: async () => { called = true; return /** @type {any} */ ({}) },
        install: async () => /** @type {any} */({}),
    })
    await assert.rejects(service.use('../unsafe'), error => /** @type {any} */(error)?.code === 'theme_slug_invalid')
    assert.equal(called, false)
})

test('theme use applies the Bot policy to slugs that are not installed yet', async () => {
    const previousPolicy = themePolicy.snapshot()
    /** @type {string[]} */
    const calls = []
    const service = new ThemeUseService({
        getTheme: async slug => { calls.push(`validate:${slug}`); return /** @type {any} */ ({}) },
        install: async slug => { calls.push(`install:${slug}`); return /** @type {any} */ ({}) },
    })
    try {
        themePolicy.apply({ mode: 'blacklist', entries: ['blocked-slug'] }, false)
        await assert.rejects(
            service.use('blocked-slug'),
            error => /** @type {any} */(error)?.code === 'theme_not_allowed_by_bot',
        )
        assert.deepEqual(calls, [])
        themePolicy.apply({ mode: 'whitelist', entries: ['other-theme'] }, false)
        await assert.rejects(
            service.use('blocked-slug'),
            error => /** @type {any} */(error)?.code === 'theme_not_allowed_by_bot',
        )
        assert.deepEqual(calls, [])
    } finally {
        themePolicy.apply(previousPolicy, false)
    }
})

test('market detail capability accepts both API layouts and rejects ambiguity', async () => {
    const originals = {
        list: makeRequest.getThemeMarketList,
        detail: makeRequest.getThemeMarketDetail,
    }
    const baseTheme = {
        slug: 'contract-theme',
        name: 'Contract Theme',
        downloadPolicy: 'public',
    }
    try {
        makeRequest.getThemeMarketDetail = async () => ({
            ok: true,
            theme: baseTheme,
            botDownloadAllowed: true,
        })
        assert.equal((await getAvailableMarketTheme('contract-theme')).botDownloadAllowed, true)

        makeRequest.getThemeMarketDetail = async () => ({
            ok: true,
            theme: { ...baseTheme, botDownloadAllowed: true },
        })
        assert.equal((await getAvailableMarketTheme('contract-theme')).botDownloadAllowed, true)

        makeRequest.getThemeMarketList = async () => ({
            ok: true,
            botDownloadAllowed: true,
            themes: [baseTheme],
        })
        assert.equal((await getAvailableMarketThemes())[0]?.botDownloadAllowed, true)

        makeRequest.getThemeMarketDetail = async () => ({
            ok: true,
            botDownloadAllowed: true,
            theme: { ...baseTheme, botDownloadAllowed: false },
        })
        await assert.rejects(
            getAvailableMarketTheme('contract-theme'),
            error => /** @type {any} */(error)?.code === 'theme_store_invalid_response',
        )

        makeRequest.getThemeMarketDetail = async () => ({
            ok: true,
            botDownloadAllowed: false,
            theme: baseTheme,
        })
        await assert.rejects(
            getAvailableMarketTheme('contract-theme'),
            error => /** @type {any} */(error)?.code === 'theme_not_allowed_by_bot',
        )
    } finally {
        makeRequest.getThemeMarketList = originals.list
        makeRequest.getThemeMarketDetail = originals.detail
    }
})

test('installed custom themes can be listed, inspected, and used without the API', async () => {
    const catalog = getLocalThemeCatalog('milthm')
    assert.equal(catalog.localOnly, true)
    assert.equal(catalog.total, 1)
    assert.equal(catalog.themes[0]?.slug, 'milthm')
    assert.equal(catalog.themes[0]?.local, true)
    assert.equal(catalog.themes[0]?.botDownloadAllowed, true)

    const detail = getLocalThemeDetail('milthm')
    assert.equal(detail?.name, 'Milthm')
    assert.equal(detail?.compatibility, '本地已安装')

    let onlineCalls = 0
    const service = new ThemeUseService({
        getTheme: async () => { onlineCalls++; throw new Error('must stay offline') },
        install: async () => { onlineCalls++; throw new Error('must stay offline') },
    })
    const result = await service.use('milthm')
    assert.equal(result.cached, true)
    assert.equal(result.theme.id, 'milthm')
    assert.equal(onlineCalls, 0)
})

test('market slug command lets a regular user download and select the theme', async () => {
    const originals = {
        getUserCfg: Config.getUserCfg,
        getBan: getBanGroup.get,
        getNotesData: getNotes.getNotesData,
        putNotesData: getNotes.putNotesData,
        send: send.send_with_At,
        use: themeUseService.use,
    }
    const pluginData = { theme: 'default' }
    /** @type {string[]} */ const messages = []
    /** @type {string[]} */ const used = []
    /** @type {any[]} */ const useOptions = []
    Config.getUserCfg = /** @type {any} */ ((_name = '', key = '') => key === 'cmdhead' ? 'phi' : ['openPhiPluginApi', 'enableCustomThemeApi'].includes(key))
    /** 主题市场是否可用同时取决于 API 的运行时状态 */
    const originalApiState = autoSeekApi.openPhiPluginApi
    autoSeekApi.openPhiPluginApi = true
    getBanGroup.get = async () => false
    getNotes.getNotesData = async () => /** @type {any} */(pluginData)
    getNotes.putNotesData = (_userId, data) => data === pluginData
    send.send_with_At = async (_event, message) => { messages.push(String(message)) }
    themeUseService.use = async (slug, options) => {
        used.push(slug)
        useOptions.push(options)
        return /** @type {any} */ ({ cached: false, version: '1.0.0', theme: { id: slug, name: 'Ocean Salt' } })
    }
    try {
        const command = new phiMarket()
        const handled = await command.market(/** @type {any} */({
            msg: '/phi market ocean-salt', user_id: 'regular-user', isMaster: false,
        }))
        assert.equal(handled, true)
        assert.deepEqual(used, ['ocean-salt'])
        assert.match(useOptions[0]?.requesterId || '', /regular-user$/)
        assert.equal(pluginData.theme, 'ocean-salt')
        assert.match(messages.at(-1) || '', /主题已启用/)
    } finally {
        Config.getUserCfg = originals.getUserCfg
        getBanGroup.get = originals.getBan
        getNotes.getNotesData = originals.getNotesData
        getNotes.putNotesData = originals.putNotesData
        send.send_with_At = originals.send
        themeUseService.use = originals.use
        autoSeekApi.openPhiPluginApi = originalApiState
    }
})

test('market command is scoped to the configured command head and myset has no custom-theme bypass', () => {
    const command = fs.readFileSync(new URL('../apps/market.js', import.meta.url), 'utf8')
    const settings = fs.readFileSync(new URL('../apps/setting.js', import.meta.url), 'utf8')
    assert.equal(command.includes("reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})(\\\\s*)market"), true)
    assert.doesNotMatch(command, /escapedCommandHead/)
    assert.doesNotMatch(command, /\^\[#\/\]market/)
    assert.doesNotMatch(command, /if \(!e\.isMaster\)/)
    assert.match(command, /themeUseService\.use\(themeId, \{ requesterId:/)
    assert.match(command, /pluginData\.theme = themeId/)
    assert.match(settings, /getThemeOptions\(pluginData\.theme\)/)
    assert.match(settings, /themeUseService\.use\(canonicalValue, \{ requesterId:/)
    assert.doesNotMatch(settings, /const custom = themeManager\.getTheme/)
})

test('market UI preserves Bot download capability and uses the phi-plugin-api proxy', async () => {
    assert.equal(normalizeMarketTheme({ slug: 'restricted-theme', name: 'Restricted', botDownloadAllowed: false }).botDownloadAllowed, false)
    assert.equal(normalizeMarketTheme({ slug: 'public-theme', name: 'Public', botDownloadAllowed: true }).botDownloadAllowed, true)
    assert.equal(normalizeMarketTheme({ slug: 'anonymous-theme', name: 'Anonymous' }).botDownloadAllowed, null)
    const marketTemplate = fs.readFileSync(new URL('../resources/html/market/market.art', import.meta.url), 'utf8')
    assert.match(marketTemplate, /botDownloadAllowed === true/)
    assert.match(marketTemplate, />可用</)
    assert.match(marketTemplate, />不可用</)

    const layoutData = {
        defaultLayout: path.resolve('resources/html/common/layout/default.art'),
        _res_path: '/resources/',
        theme: 'default',
        themeInfo: null,
        sys: { scale: '' },
        bodyClass: '',
    }
    const localTheme = getLocalThemeDetail('milthm')
    const localCatalogHtml = art.render(marketTemplate, {
        ...layoutData,
        ...getLocalThemeCatalog(),
        currentTheme: 'milthm',
        commandHead: 'phi',
    })
    assert.match(localCatalogHtml, /本地离线模式/)
    assert.match(localCatalogHtml, /policy-local/)
    const detailTemplate = fs.readFileSync(new URL('../resources/html/market/detail.art', import.meta.url), 'utf8')
    const localDetailHtml = art.render(detailTemplate, { ...layoutData, detail: localTheme })
    assert.match(localDetailHtml, /已安装，可离线使用/)

    const originals = {
        list: makeRequest.getThemeMarketList,
        detail: makeRequest.getThemeMarketDetail,
    }
    makeRequest.getThemeMarketList = async () => ({
        ok: true,
        themes: [
            { slug: 'proxy-theme', name: 'Proxy Theme', botDownloadAllowed: false },
            { slug: 'milthm', name: 'Remote Milthm', botDownloadAllowed: false },
        ],
    })
    makeRequest.getThemeMarketDetail = async themeId => ({
        ok: true,
        theme: { slug: themeId, name: 'Proxy Theme', downloadPolicy: 'bot_only' },
        botDownloadAllowed: false,
        releaseNotes: 'proxy response',
    })
    try {
        const catalog = await fetchThemeCatalog()
        assert.equal(catalog.themes[0].slug, 'milthm')
        assert.equal(catalog.themes[0].local, true)
        assert.equal(catalog.themes.filter(theme => theme.slug === 'milthm').length, 1)
        assert.equal(catalog.themes.find(theme => theme.slug === 'proxy-theme')?.botDownloadAllowed, false)
        const detail = await fetchThemeDetail('proxy-theme')
        assert.equal(detail.botDownloadAllowed, false)
        assert.equal(detail.releaseNotes, 'proxy response')
    } finally {
        makeRequest.getThemeMarketList = originals.list
        makeRequest.getThemeMarketDetail = originals.detail
    }
})

test('market command falls back to local custom themes when API is disabled or unavailable', async () => {
    const originals = {
        getUserCfg: Config.getUserCfg,
        getBan: getBanGroup.get,
        getNotesData: getNotes.getNotesData,
        list: makeRequest.getThemeMarketList,
        market: picmodle.market,
        marketDetail: picmodle.marketDetail,
        sendWithAt: send.send_with_At,
        reply: send.reply,
    }
    let apiEnabled = false
    let onlineCalls = 0
    /** @type {any[]} */ const catalogs = []
    /** @type {any[]} */ const details = []
    Config.getUserCfg = /** @type {any} */ ((_name = '', key = '') => {
        if (key === 'cmdhead') return 'phi'
        if (key === 'openPhiPluginApi') return apiEnabled
        if (key === 'enableCustomThemeApi') return true
        if (key === 'LetterMarkdown') return false
        return undefined
    })
    /** API 开关同时作用于配置值与运行时状态（主题市场读的是后者） */
    const originalApiState = autoSeekApi.openPhiPluginApi
    const setApiEnabled = (/** @type {boolean} */ value) => {
        apiEnabled = value
        autoSeekApi.openPhiPluginApi = value
    }
    setApiEnabled(false)
    getBanGroup.get = async () => false
    getNotes.getNotesData = async () => /** @type {any} */({ theme: 'default' })
    makeRequest.getThemeMarketList = async () => {
        onlineCalls++
        throw Object.assign(new Error('offline'), { code: 'api_offline' })
    }
    picmodle.market = /** @type {any} */ (async (/** @type {any} */ _event, /** @type {any} */ data) => { catalogs.push(data); return 'local-market' })
    picmodle.marketDetail = /** @type {any} */ (async (/** @type {any} */ _event, /** @type {any} */ data) => { details.push(data); return 'local-detail' })
    send.send_with_At = async () => undefined
    send.reply = async () => undefined

    try {
        const command = new phiMarket()
        const event = (/** @type {string} */ msg) => /** @type {any} */({ msg, user_id: 'offline-market-user' })
        assert.equal(await command.market(event('/phi market')), true)
        assert.equal(onlineCalls, 0)
        assert.equal(catalogs[0]?.localOnly, true)
        assert.equal(catalogs[0]?.themes.some((/** @type {any} */ theme) => theme.slug === 'milthm'), true)

        setApiEnabled(true)
        assert.equal(await command.market(event('/phi market')), true)
        assert.equal(onlineCalls, 1)
        assert.equal(catalogs[1]?.localOnly, true)

        makeRequest.getThemeMarketList = /** @type {any} */ (async () => {
            onlineCalls++
            return { ok: false, themes: [] }
        })
        assert.equal(await command.market(event('/phi market')), true)
        assert.equal(onlineCalls, 2)
        assert.equal(catalogs[2]?.localOnly, true)

        setApiEnabled(false)
        assert.equal(await command.market(event('/phi market detail milthm')), true)
        assert.equal(details[0]?.detail.local, true)
        assert.equal(details[0]?.detail.slug, 'milthm')
    } finally {
        Config.getUserCfg = originals.getUserCfg
        getBanGroup.get = originals.getBan
        getNotes.getNotesData = originals.getNotesData
        makeRequest.getThemeMarketList = originals.list
        picmodle.market = originals.market
        picmodle.marketDetail = originals.marketDetail
        send.send_with_At = originals.sendWithAt
        send.reply = originals.reply
        autoSeekApi.openPhiPluginApi = originalApiState
    }
})

test('market-installed detail is online-first and only connection errors use local detail', async () => {
    const themeId = `detailtest${Date.now()}`
    const target = path.join(themesDir, themeId)
    const originals = {
        getUserCfg: Config.getUserCfg,
        getBan: getBanGroup.get,
        getNotesData: getNotes.getNotesData,
        detail: makeRequest.getThemeMarketDetail,
        marketDetail: picmodle.marketDetail,
        sendWithAt: send.send_with_At,
    }
    /** @type {any[]} */ const rendered = []
    /** @type {any[]} */ const replies = []
    try {
        const archive = await makeArchive(themeId)
        await withMarketInstallLock(() => installMarketArchive(themeId, {
            version: '1.0.0', sha256,
        }, archive))
        themeManager.scan()

        Config.getUserCfg = /** @type {any} */ ((_name = '', key = '') => {
            if (key === 'cmdhead') return 'phi'
            if (key === 'openPhiPluginApi') return true
            if (key === 'enableCustomThemeApi') return true
            return false
        })
        getBanGroup.get = async () => false
        getNotes.getNotesData = async () => /** @type {any} */ ({ theme: 'default' })
        makeRequest.getThemeMarketDetail = async () => ({
            ok: true,
            botDownloadAllowed: true,
            theme: {
                slug: themeId,
                name: 'Remote Detail',
                version: '2.0.0',
                downloadPolicy: 'public',
            },
        })
        picmodle.marketDetail = /** @type {any} */ (async (/** @type {any} */ _event, /** @type {any} */ data) => {
            rendered.push(data.detail)
            return 'market-detail'
        })
        send.send_with_At = async (_event, message) => { replies.push(message); return undefined }

        const command = new phiMarket()
        const event = /** @type {any} */ ({ msg: `/phi market detail ${themeId}`, user_id: 'detail-user' })
        assert.equal(await command.market(event), true)
        assert.equal(rendered[0]?.name, 'Remote Detail')
        assert.equal(rendered[0]?.version, '2.0.0')
        assert.equal(rendered[0]?.local, false)

        makeRequest.getThemeMarketDetail = async () => {
            throw Object.assign(new Error('offline'), { code: 'api_offline' })
        }
        assert.equal(await command.market(event), true)
        assert.equal(rendered[1]?.slug, themeId)
        assert.equal(rendered[1]?.version, '1.0.0')
        assert.equal(rendered[1]?.local, true)

        makeRequest.getThemeMarketDetail = async () => {
            throw new ThemeMarketClientError('theme_store_invalid_response', 502)
        }
        assert.equal(await command.market(event), true)
        assert.equal(rendered.length, 2)
        assert.equal(replies.at(-1), '未找到该主题，或主题市场暂时不可用。')
    } finally {
        Config.getUserCfg = originals.getUserCfg
        getBanGroup.get = originals.getBan
        getNotes.getNotesData = originals.getNotesData
        makeRequest.getThemeMarketDetail = originals.detail
        picmodle.marketDetail = originals.marketDetail
        send.send_with_At = originals.sendWithAt
        await fs.promises.rm(target, { recursive: true, force: true })
        themeManager.scan()
    }
})

test('market page sends one safe Markdown action row for each displayed theme', async () => {
    const themes = [
        { slug: 'ocean-salt', name: 'Ocean "Salt"', botDownloadAllowed: true },
        { slug: 'restricted-theme', name: 'Restricted | Theme', botDownloadAllowed: false },
    ]
    const originalGetUserCfg = Config.getUserCfg
    const originalReply = send.reply
    const originalWithAt = send.send_with_At
    /** @type {any[]} */ const replies = []
    Config.getUserCfg = /** @type {any} */ ((_name = '', key = '') => key === 'cmdhead' ? 'custom' : key === 'LetterMarkdown')
    send.reply = send.send_with_At = async (_event, message) => { replies.push(message); return {} }
    try {
        const markdown = buildMarketQuickMarkdown(/** @type {any} */(themes), { page: 2, pageCount: 3 })
        assert.ok(markdown.includes('Ocean "Salt" | [查看详情](mqqapi://aio/inlinecmd?command=%2Fcustom%20market%20detail%20ocean-salt&enter=false&reply=false)'))
        assert.ok(markdown.includes('[使用主题](mqqapi://aio/inlinecmd?command=%2Fcustom%20market%20ocean-salt&enter=false&reply=false)'))
        assert.ok(markdown.includes('Restricted \\| Theme | [查看详情](mqqapi://aio/inlinecmd?command=%2Fcustom%20market%20detail%20restricted-theme&enter=false&reply=false)'))
        assert.ok(markdown.includes('[使用主题](mqqapi://aio/inlinecmd?command=%2Fcustom%20market%20restricted-theme&enter=false&reply=false)'))
        assert.ok(markdown.includes('[上一页](mqqapi://aio/inlinecmd?command=%2Fcustompr&enter=false&reply=false)'))
        assert.ok(markdown.includes('[下一页](mqqapi://aio/inlinecmd?command=%2Fcustomnx&enter=false&reply=false)'))
        assert.equal((markdown.match(/^\|/gm) || []).length, themes.length + 4)

        await sendMarketQuickCommands(/** @type {any} */({}), /** @type {any} */(themes))
        assert.equal(replies.length, 1)
        assert.equal(replies[0]?.type, 'markdown')
        assert.ok((replies[0]?.content ?? replies[0]?.text ?? '').includes('command=%2Fcustom%20market%20ocean-salt&enter=false&reply=false'))
    } finally {
        Config.getUserCfg = originalGetUserCfg
        send.reply = originalReply
        send.send_with_At = originalWithAt
    }
})

test('market page keeps the Markdown table when shortcut mode is button', async () => {
    const themes = [
        { slug: 'ocean-salt', name: 'Ocean Salt', botDownloadAllowed: true },
        { slug: 'ink', name: 'Ink', botDownloadAllowed: true },
    ]
    const originalGetUserCfg = Config.getUserCfg
    const originalReply = send.reply
    const originalWithAt = send.send_with_At
    /** @type {any[]} */ const replies = []
    Config.getUserCfg = /** @type {any} */ ((_name = '', key = '') => key === 'LetterMarkdown' ? 'button' : key === 'cmdhead' ? 'p' : undefined)
    send.reply = send.send_with_At = async (_event, message) => { replies.push(message); return {} }
    try {
        const part = marketQuickMarkdownPart(/** @type {any} */(themes), { page: 1, pageCount: 2 })
        assert.equal('button' in part, false)
        assert.ok(part.markdown.includes('| 名称 | 查看详情 | 使用主题 |'))

        await sendMarketQuickCommands(/** @type {any} */({}), /** @type {any} */(themes), { page: 1, pageCount: 2 })
        assert.equal(replies.length, 1)
        const segments = Array.isArray(replies[0]) ? replies[0] : [replies[0]]
        assert.ok(!segments.some(item => item?.type === 'button'))
        const markdown = segments.find(item => item?.type === 'markdown')
        const content = String(markdown?.text ?? markdown?.content ?? '')
        assert.ok(content.includes('| Ocean Salt |'))
        assert.ok(content.includes('| Ink |'))
    } finally {
        Config.getUserCfg = originalGetUserCfg
        send.reply = originalReply
        send.send_with_At = originalWithAt
    }
})

test('market page sends no quick-command text when Markdown is disabled or fails', async () => {
    const themes = /** @type {any} */ ([{ slug: 'ocean-salt', name: 'Ocean Salt', botDownloadAllowed: true }])
    const originalGetUserCfg = Config.getUserCfg
    const originalWithAt = send.send_with_At
    let calls = 0
    try {
        Config.getUserCfg = /** @type {any} */ (() => false)
        send.send_with_At = async () => { calls++; return {} }
        await sendMarketQuickCommands(/** @type {any} */({}), themes)
        assert.equal(calls, 0)

        Config.getUserCfg = /** @type {any} */ ((_name = '', key = '') => key === 'LetterMarkdown')
        send.send_with_At = async () => { calls++; throw new Error('markdown unavailable') }
        await sendMarketQuickCommands(/** @type {any} */({}), themes)
        assert.equal(calls, 1)

        send.send_with_At = async () => { calls++; return { error: [new Error('markdown rejected')] } }
        await sendMarketQuickCommands(/** @type {any} */({}), themes)
        assert.equal(calls, 2)

        const { createGuobaSchemas } = await import('../components/settings/guoba.js')
        const fields = createGuobaSchemas().map(item => item.field)
        assert.ok(fields.includes('LetterMarkdown'))
        assert.ok(!fields.includes('letterMarkdown'))
    } finally {
        Config.getUserCfg = originalGetUserCfg
        send.send_with_At = originalWithAt
    }
})

test('market shorthand navigation preserves the current query and page state', async () => {
    const originals = {
        getUserCfg: Config.getUserCfg,
        getBan: getBanGroup.get,
        getNotesData: getNotes.getNotesData,
        list: makeRequest.getThemeMarketList,
        market: picmodle.market,
        sendWithAt: send.send_with_At,
        reply: send.reply,
    }
    /** @type {{query:string,page:number,pageCount:number,commandHead:string}[]} */ const rendered = []
    Config.getUserCfg = /** @type {any} */ ((_name = '', key = '') => {
        if (key === 'cmdhead') return 'custom'
        if (key === 'openPhiPluginApi') return true
        if (key === 'LetterMarkdown') return false
        return undefined
    })
    /** 主题市场是否可用同时取决于 API 的运行时状态 */
    const originalApiState = autoSeekApi.openPhiPluginApi
    autoSeekApi.openPhiPluginApi = true
    getBanGroup.get = async () => false
    getNotes.getNotesData = async () => /** @type {any} */({ theme: 'default' })
    makeRequest.getThemeMarketList = async () => ({
        ok: true,
        themes: Array.from({ length: THEME_MARKET_PAGE_SIZE + 2 }, (_, index) => ({
            slug: `ocean-theme-${index}`,
            name: `Ocean Theme ${index}`,
            summary: 'ocean results',
            botDownloadAllowed: true,
        })),
    })
    picmodle.market = /** @type {any} */ (async (/** @type {any} */ _event, /** @type {any} */ data) => {
        rendered.push({ query: data.query, page: data.page, pageCount: data.pageCount, commandHead: data.commandHead })
        return `market-page-${data.page}`
    })
    send.send_with_At = async () => undefined
    send.reply = async () => undefined

    try {
        const command = new phiMarket()
        const event = (/** @type {string} */ msg) => /** @type {any} */({
            msg, user_id: 'market-nav-user', group_id: 'market-nav-group', platform: 'test', isGroup: true,
        })
        assert.equal(await command.market(event('/custom market list ocean 1')), true)
        assert.equal(await command.marketPage(event('/customnx')), true)
        assert.equal(await command.marketPage(event('/custom pr')), true)
        assert.deepEqual(rendered, [
            { query: 'ocean', page: 1, pageCount: 2, commandHead: 'custom' },
            { query: 'ocean', page: 2, pageCount: 2, commandHead: 'custom' },
            { query: 'ocean', page: 1, pageCount: 2, commandHead: 'custom' },
        ])
        assert.match(String(command.rule?.[1]?.reg || ''), /nx\|pr\|上一页\|下一页/)
    } finally {
        Config.getUserCfg = originals.getUserCfg
        getBanGroup.get = originals.getBan
        getNotes.getNotesData = originals.getNotesData
        makeRequest.getThemeMarketList = originals.list
        picmodle.market = originals.market
        send.send_with_At = originals.sendWithAt
        send.reply = originals.reply
        autoSeekApi.openPhiPluginApi = originalApiState
    }
})

test('market catalog filters before paginating and list-only requests do not alter user settings', async () => {
    const originalList = makeRequest.getThemeMarketList
    const themes = Array.from({ length: THEME_MARKET_PAGE_SIZE + 2 }, (_, index) => ({
        slug: `page-theme-${index}`,
        name: `Page Theme ${index}`,
        summary: 'pagination',
        updatedAt: `2026-08-${String(19 - Math.min(index, 18)).padStart(2, '0')}`,
        botDownloadAllowed: true,
    }))
    makeRequest.getThemeMarketList = async () => ({ ok: true, themes })
    try {
        const first = await fetchThemeCatalog('pagination', 1)
        assert.equal(first.page, 1)
        assert.equal(first.pageCount, 2)
        assert.equal(first.total, THEME_MARKET_PAGE_SIZE + 2)
        assert.equal(first.themes.length, THEME_MARKET_PAGE_SIZE)
        const second = await fetchThemeCatalog('pagination', 2)
        assert.equal(second.page, 2)
        assert.equal(second.themes.length, 2)
        assert.notEqual(first.themes[0].slug, second.themes[0].slug)
    } finally {
        makeRequest.getThemeMarketList = originalList
    }

    const command = fs.readFileSync(new URL('../apps/market.js', import.meta.url), 'utf8')
    assert.match(command, /fetchThemeCatalog/)
    assert.match(command, /marketDetail/)
    const listBranch = command.slice(command.indexOf('// 无参数'), command.indexOf('// detail/info'))
    assert.doesNotMatch(listBranch, /putNotesData\(/)
})

test('market catalog rejects malformed responses and deduplicates valid slugs', async () => {
    const originalList = makeRequest.getThemeMarketList
    const validTheme = {
        slug: 'duplicate-theme',
        name: 'Duplicate Theme',
        botDownloadAllowed: true,
    }
    try {
        for (const response of [
            { ok: false, themes: [] },
            { ok: true, themes: null },
            { ok: true, themes: Array.from({ length: 501 }, () => validTheme) },
            { ok: true, themes: [{ name: 'Missing slug', botDownloadAllowed: true }] },
            { ok: true, themes: [{ slug: 'missing-capability', name: 'Missing capability' }] },
        ]) {
            makeRequest.getThemeMarketList = /** @type {any} */ (async () => response)
            await assert.rejects(
                fetchThemeCatalog(),
                error => /** @type {any} */(error)?.code === 'theme_store_invalid_response',
            )
        }

        makeRequest.getThemeMarketList = async () => ({
            ok: true,
            themes: [validTheme, { ...validTheme, name: 'Duplicate Theme Again' }],
        })
        const catalog = await fetchThemeCatalog('duplicate')
        assert.equal(catalog.total, 1)
        assert.equal(catalog.themes[0]?.slug, 'duplicate-theme')
        assert.equal(catalog.themes[0]?.name, 'Duplicate Theme')
    } finally {
        makeRequest.getThemeMarketList = originalList
    }
})
