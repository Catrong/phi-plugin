import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import axios from 'axios'
import SaveManager from '../lib/SaveManager.js'
import Config from '../components/Config.js'
import { BotApiAuth } from '../model/api/botApiAuth.js'
import {
    PhiApiError,
    classifyApiConnectionError,
    getPhiApiUserMessage,
    hasPhiApiUserMessage,
    isApiConnectionError,
    isFatalBotIdentityError,
} from '../model/api/phiApiErrors.js'
import { setApiVersionBlocked } from '../model/api/apiVersion.js'

test('API connection failures retain a specific stable error code', () => {
    const cases = [
        ['ECONNABORTED', 'api_timeout'],
        ['ETIMEDOUT', 'api_timeout'],
        ['ENOTFOUND', 'api_dns_error'],
        ['EAI_AGAIN', 'api_dns_error'],
        ['ECONNREFUSED', 'api_connection_refused'],
        ['CERT_HAS_EXPIRED', 'api_tls_error'],
        ['ECONNRESET', 'api_network_error'],
    ]

    for (const [nativeCode, expected] of cases) {
        const error = classifyApiConnectionError(Object.assign(new Error(nativeCode), { code: nativeCode }))
        assert.equal(error.code, expected)
        assert.equal(isApiConnectionError(error), true)
    }
})

test('BotApiAuth exposes only Bot identity and direct API transport responsibilities', () => {
    const auth = new BotApiAuth()
    for (const method of ['bind', 'ensureBinding', 'invalidateBinding', 'readCachedBinding', 'saveBinding', 'requestHeaders']) {
        assert.equal(typeof /** @type {any} */ (auth)[method], 'undefined')
    }
    assert.equal(typeof auth.getClientId, 'function')
    assert.equal(typeof auth.signedRequest, 'function')
})

test('Bot authentication requests are stopped after an incompatible API version is detected', async () => {
    const auth = new BotApiAuth()
    setApiVersionBlocked(true)
    try {
        await assert.rejects(
            auth.initialize(),
            (/** @type {any} */ error) => error.code === 'api_version_incompatible',
        )
        await assert.rejects(
            auth.signedRequest('/bot-clients/self', undefined, 'GET'),
            (/** @type {any} */ error) => error.code === 'api_version_incompatible',
        )
    } finally {
        setApiVersionBlocked(false)
    }
})

test('user-facing API errors explain the actual failure and next action', () => {
    assert.match(getPhiApiUserMessage(new PhiApiError('', 0, 'api_timeout')), /超时/)
    assert.match(getPhiApiUserMessage(new PhiApiError('', 0, 'api_dns_error')), /解析API地址/)
    assert.match(getPhiApiUserMessage(new PhiApiError('', 401, 'bot_client_unknown')), /重置API Bot身份/)
    assert.match(getPhiApiUserMessage(new PhiApiError('', 404, 'binding_not_found')), /sessionToken绑定/)
    const privateBindingMessage = getPhiApiUserMessage(new PhiApiError('', 403, 'user_id_binding_disabled'))
    assert.match(privateBindingMessage, /bind <sessionToken>/)
    assert.match(privateBindingMessage, /bind qrcode/)
    assert.equal(hasPhiApiUserMessage(new PhiApiError('', 500, 'internal_error')), false)
})

test('temporary identity verification failures are retried instead of cached forever', async () => {
    const originalGetUserCfg = Config.getUserCfg
    Config.getUserCfg = /** @type {any} */ ((/** @type {any} */ _name, /** @type {string} */ style) => /** @type {Record<string, any>} */ ({
        apiBotClientId: 'issued-client-id',
        apiBotClientSecret: 'issued-secret',
        apiBotSecretVersion: 1,
    })[style])

    const auth = new BotApiAuth()
    let requests = 0
    auth.signedRequest = async () => {
        requests += 1
        if (requests === 1) throw new PhiApiError('timeout', 0, 'api_timeout')
        return { clientId: 'issued-client-id' }
    }

    try {
        await assert.rejects(auth.initialize(), (/** @type {any} */ error) => error.code === 'api_timeout')
        const identity = await auth.initialize()
        assert.equal(identity.clientId, 'issued-client-id')
        assert.equal(requests, 2)
    } finally {
        Config.getUserCfg = originalGetUserCfg
    }
})

test('invalid issued credentials remain stopped until the identity changes', async () => {
    const originalGetUserCfg = Config.getUserCfg
    Config.getUserCfg = /** @type {any} */ ((/** @type {any} */ _name, /** @type {string} */ style) => /** @type {Record<string, any>} */ ({
        apiBotClientId: 'revoked-client-id',
        apiBotClientSecret: 'revoked-secret',
        apiBotSecretVersion: 1,
    })[style])

    const auth = new BotApiAuth()
    let requests = 0
    auth.signedRequest = async () => {
        requests += 1
        throw new PhiApiError('revoked', 403, 'bot_client_revoked')
    }

    try {
        await assert.rejects(auth.initialize(), (/** @type {any} */ error) => isFatalBotIdentityError(error))
        await assert.rejects(auth.initialize(), (/** @type {any} */ error) => error.code === 'bot_client_revoked')
        assert.equal(requests, 1)
    } finally {
        Config.getUserCfg = originalGetUserCfg
    }
})

test('a missing Bot identity is registered on reconnect and concurrent recovery is single-flight', async () => {
    const originalGetUserCfg = Config.getUserCfg
    Config.getUserCfg = /** @type {any} */ ((/** @type {any} */ _name, /** @type {string} */ style) => /** @type {Record<string, any>} */ ({
        apiBotClientId: '',
        apiBotClientSecret: '',
        apiBotSecretVersion: 0,
    })[style])

    const auth = new BotApiAuth()
    let registrations = 0
    auth.register = async () => {
        registrations += 1
        await new Promise(resolve => setTimeout(resolve, 5))
        auth.ready = true
        return { clientId: 'new-client-id', secret: 'secret', secretVersion: 1, claimUrl: undefined, claimExpiresAt: undefined }
    }

    try {
        const [first, second] = await Promise.all([
            auth.recoverAfterReconnect('v1.0.0'),
            auth.recoverAfterReconnect('v1.0.0'),
        ])
        assert.equal(first.clientId, 'new-client-id')
        assert.equal(second.clientId, 'new-client-id')
        assert.equal(registrations, 1)
    } finally {
        Config.getUserCfg = originalGetUserCfg
    }
})

test('国服和国际服直接请求无尾斜杠的存档列表', async t => {
    const interceptor = axios.interceptors.request.use(config => {
        config.adapter = async request => {
            assert.ok(request.url)
            const url = new URL(request.url)
            assert.equal(url.pathname, '/1.1/gamesaves')
            assert.equal(url.searchParams.get('include'), 'cover,gameFile')
            return { data: { results: [] }, status: 200, statusText: 'OK', headers: {}, config: request }
        }
        return config
    })
    t.after(() => axios.interceptors.request.eject(interceptor))
    for (const global of [false, true]) {
        assert.deepEqual(await new SaveManager(global).saveArray('test', 'test'), [])
    }
})

test('认证和存档请求拒绝重定向，不转发凭据', async t => {
    let forwarded = 0
    const server = createServer((req, res) => {
        if (req.url === '/target') {
            forwarded++
            res.writeHead(403).end()
            return
        }
        res.writeHead(307, { Location: '/target' }).end()
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => { server.close() })
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const interceptor = axios.interceptors.request.use(config => {
        config.url = 'http://127.0.0.1:' + address.port + '/start'
        config.proxy = false
        return config
    })
    t.after(() => axios.interceptors.request.eject(interceptor))

    const auth = new BotApiAuth()
    const identity = { clientId: 'test', secret: 'test', secretVersion: 1 }
    await assert.rejects(auth.register(), { status: 307 })
    await assert.rejects(auth.signedRequest('/bot-clients/self', undefined, 'GET', identity), { status: 307 })
    const saves = new SaveManager(false)
    await assert.rejects(saves.getPlayerInfo('test'), { status: 307 })
    await assert.rejects(saves.saveArray('test', 'test'), { status: 307 })
    assert.equal(forwarded, 0)
})
