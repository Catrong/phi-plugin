import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import chokidar from 'chokidar'
import MemoryRedis from './memoryRedis.js'
import { dispatchToChat } from './sendTarget.js'

/** @import {PhiSegment, PlatformAdapter, PlatformEvent, PlatformForwardMessage, PlatformLogger, PlatformMessageInput, PlatformMessageOutput, PlatformPluginConfig, PlatformRendererConfig} from './types.js' */

const rawReplySymbol = Symbol('phi.rawReply')
const wrappedSymbol = Symbol('phi.platformWrapped')
const require = createRequire(import.meta.url)

/** @param {fs.Stats} stat */
const templateIdentity = stat => `${stat.dev}:${stat.ino}:${stat.mtimeMs}:${stat.ctimeMs}:${stat.size}`

/**
 * @param {string} specifier
 * @returns {Promise<any | null>}
 */
async function optionalImport(specifier) {
    try {
        return await import(specifier)
    } catch {
        return null
    }
}

/**
 * @param {Partial<PlatformLogger>} [hostLogger]
 * @returns {PlatformLogger}
 */
function createLogger(hostLogger = {}) {
    /**
     * @param {keyof PlatformLogger & string} name
     * @param {string} [fallbackName]
     */
    const pick = (name, fallbackName = name) => {
        const hostValue = hostLogger?.[name]
        const consoleValue = /** @type {Record<string, any>} */ (console)?.[fallbackName]
        if (typeof hostValue === 'function') return hostValue.bind(hostLogger)
        if (typeof consoleValue === 'function') return consoleValue.bind(console)
        return console.log.bind(console)
    }

    const normalized = {
        mark: pick('mark', 'log'),
        info: pick('info', 'info'),
        warn: pick('warn', 'warn'),
        error: pick('error', 'error'),
        debug: pick('debug', 'debug'),
        green: typeof hostLogger?.green === 'function' ? hostLogger.green.bind(hostLogger) : (/** @type {unknown} */ text) => text,
        red: typeof hostLogger?.red === 'function' ? hostLogger.red.bind(hostLogger) : (/** @type {unknown} */ text) => text,
    }

    return /** @type {PlatformLogger} */ (new Proxy(normalized, {
        get(target, prop) {
            if (typeof prop === 'symbol') return undefined
            if (prop in target) return /** @type {Record<string, any>} */ (target)[prop]
            const value = hostLogger?.[prop]
            return typeof value === 'function' ? value.bind(hostLogger) : value
        },
    }))
}

const yunzaiPluginModule = await optionalImport('../../../../lib/plugins/plugin.js')
const yunzaiRendererModule = await optionalImport('../../../../lib/renderer/Renderer.js')
const yunzaiCfgModule = await optionalImport('../../../../lib/config/config.js')

const nativeSegment = await (async () => {
    if (globalThis.segment) return globalThis.segment
    const icqq = await optionalImport('icqq')
    if (icqq?.segment) return icqq.segment
    const oicq = await optionalImport('oicq')
    if (oicq?.segment) return oicq.segment
    return null
})()

class FallbackPlugin {
    /** @type {PlatformEvent | undefined} */
    e

    /**
     * @param {PlatformPluginConfig} [config]
     */
    constructor({
        name = 'your-plugin',
        dsc = 'none',
        handler,
        namespace,
        event = 'message',
        priority = 5000,
        task = { name: '', fnc: '', cron: '' },
        rule = [],
    } = {}) {
        this.name = name
        this.dsc = dsc
        this.event = event
        this.priority = priority
        this.task = task
        this.rule = rule
        if (handler) {
            this.handler = handler
            this.namespace = namespace || ''
        }
    }

    /**
     * @param {PlatformMessageInput} [msg]
     * @param {boolean} [quote]
     * @param {Record<string, unknown>} [data]
     */
    reply(msg = '', quote = false, data = {}) {
        if (!this.e?.reply || !msg) return false
        return this.e.reply(msg, quote, data)
    }

    setContext() {
        return false
    }

    finish() {
        return false
    }
}

export class FallbackRenderer {
    /**
     * @param {PlatformRendererConfig} [data]
     */
    constructor(data = {}) {
        this.id = data.id || 'renderer'
        this.type = data.type || 'image'
        this.render = /** @type {any} */ (this)[data.render || 'render']
        this.dir = './temp/html'
        /** @type {Record<string, string>} */
        this.html = {}
        /** @type {Record<string, string>} */
        this.htmlIdentity = {}
        /** @type {Record<string, import('chokidar').FSWatcher>} */
        this.watcher = {}
        this.createDir(this.dir)
    }

    /**
     * @param {string} dirname
     * @returns {boolean}
     */
    createDir(dirname) {
        if (fs.existsSync(dirname)) return true
        if (this.createDir(path.dirname(dirname))) {
            fs.mkdirSync(dirname)
            return true
        }
        return false
    }

    /**
     * @param {string} tpl
     * @param {Record<string, unknown>} data
     * @returns {Promise<string>}
     */
    async renderTemplate(tpl, data) {
        const mod = await optionalImport('art-template')
        if (!mod?.default?.render) throw new Error('art-template is not available')
        return mod.default.render(tpl, data)
    }

    /**
     * @param {string} name
     * @param {{tplFile: string, saveId?: string, resPath?: string, [key: string]: unknown}} data
     * @returns {string | false}
     */
    dealTpl(name, data) {
        let { tplFile, saveId = name } = data
        let savePath = `./temp/html/${name}/${saveId}.html`
        let identity
        try {
            const stat = fs.statSync(tplFile)
            if (!stat.isFile()) return false
            identity = templateIdentity(stat)
        } catch (error) {
            delete this.html[tplFile]
            delete this.htmlIdentity[tplFile]
            globalThis.logger?.error?.(`加载html错误：${tplFile}`)
            return false
        }
        if (!Object.hasOwn(this.html, tplFile) || this.htmlIdentity[tplFile] !== identity) {
            this.createDir(`./temp/html/${name}`)
            let handle
            try {
                handle = fs.openSync(tplFile, 'r')
                const stat = fs.fstatSync(handle)
                this.html[tplFile] = fs.readFileSync(handle, 'utf8')
                this.htmlIdentity[tplFile] = templateIdentity(stat)
            } catch (error) {
                globalThis.logger?.error?.(`加载html错误：${tplFile}`)
                return false
            } finally {
                if (handle !== undefined) fs.closeSync(handle)
            }
            this.watch(tplFile)
        }

        data.resPath = './resources/'
        let tmpHtml
        try {
            const template = require('art-template')
            tmpHtml = template.render(this.html[tplFile], data)
        } catch (error) {
            globalThis.logger?.error?.('[phi-plugin] render template failed', error)
            return false
        }
        fs.writeFileSync(savePath, tmpHtml)
        globalThis.logger?.debug?.(`[图片生成][使用模板] ${savePath}`)
        return savePath
    }

    /**
     * @param {string} tplFile
     * @returns {void}
     */
    watch(tplFile) {
        if (this.watcher[tplFile]) return
        const watcher = chokidar.watch(tplFile)
        const invalidate = () => {
            delete this.html[tplFile]
            delete this.htmlIdentity[tplFile]
            globalThis.logger?.mark?.(`[修改html模板] ${tplFile}`)
        }
        watcher.on('change', invalidate)
        watcher.on('add', invalidate)
        watcher.on('unlink', invalidate)
        this.watcher[tplFile] = watcher
    }
}

/**
 * Yunzai normally supplies its own Renderer. Add the same stat-based cache
 * validation around that host class so atomic theme swaps are visible there too.
 * @param {any} Base
 */
export function withReliableTemplateCache(Base) {
    // TRSS 把 dealTpl 绑定为宿主的静态方法，实例属性还会遮住插件子类的
    // dealTpl，绕过 pvis 与模板资源回收。该接口使用插件自己的模板实例，
    // 浏览器/Shotium 引擎仍按原路径由宿主管理。
    const TemplateBase = typeof Base.prototype.dealTpl === 'function' ? Base : FallbackRenderer
    return class extends TemplateBase {
        /** @param {...any} args */
        constructor(...args) {
            super(...args)
            /** @type {Record<string, string>} */
            this.phiTemplateIdentity = {}
            /** @type {Set<string>} */
            this.phiTemplateWatchers = new Set()
        }

        /** @param {string} name @param {{tplFile:string,[key:string]:unknown}} data */
        dealTpl(name, data) {
            const tplFile = data?.tplFile
            const clearCachedTemplate = () => {
                if (this.html) delete this.html[tplFile]
                delete this.phiTemplateIdentity[tplFile]
            }
            const readIdentity = () => {
                try {
                    const stat = fs.statSync(tplFile)
                    return stat.isFile() ? templateIdentity(stat) : ''
                } catch {
                    return ''
                }
            }

            for (let attempt = 0; attempt < 3; attempt++) {
                const before = readIdentity()
                if (!before) {
                    clearCachedTemplate()
                    return super.dealTpl(name, data)
                }
                if (this.phiTemplateIdentity[tplFile] !== before) clearCachedTemplate()

                const result = super.dealTpl(name, data)
                const after = readIdentity()
                if (before === after) {
                    if (result) this.phiTemplateIdentity[tplFile] = after
                    return result
                }
                clearCachedTemplate()
            }
            return false
        }

        /** @param {string} tplFile */
        watch(tplFile) {
            const result = super.watch?.(tplFile)
            const watcher = this.watcher?.[tplFile]
            if (watcher && !this.phiTemplateWatchers.has(tplFile)) {
                const invalidate = () => {
                    if (this.html) delete this.html[tplFile]
                    delete this.phiTemplateIdentity[tplFile]
                }
                watcher.on('add', invalidate)
                watcher.on('unlink', invalidate)
                this.phiTemplateWatchers.add(tplFile)
            }
            return result
        }
    }
}

export const YunzaiRenderer = withReliableTemplateCache(yunzaiRendererModule?.default || FallbackRenderer)

/**
 * @param {'image' | 'at' | 'markdown' | 'text' | 'button'} type
 * @param {Record<string, unknown>} [data]
 */
function createPhiSegment(type, data = {}) {
    return /** @type {PhiSegment} */ ({ __phiSegment: true, type, ...data })
}

/**
 * @template T
 * @param {T | T[]} message
 * @returns {T[]}
 */
function asArray(message) {
    return Array.isArray(message) ? message : [message]
}

const memoryRedis = new MemoryRedis()

/** @type {PlatformAdapter & { checkUploadRet(ret: unknown): unknown }} */
const adapter = {
    name: 'yunzai',
    PluginBase: yunzaiPluginModule?.default || FallbackPlugin,
    RendererBase: YunzaiRenderer,
    redis: globalThis.redis || memoryRedis,
    rootPath: process.cwd(),

    logger: createLogger(globalThis.logger),

    getActiveRendererName() {
        return String(yunzaiCfgModule?.default?.renderer?.name || 'puppeteer').trim().toLowerCase()
    },

    hasButtonSegment() {
        return Boolean(nativeSegment?.button)
    },

    async getHostRenderer(name) {
        // 按需加载，普通 Puppeteer 模式与非 Yunzai 环境不加载宿主渲染后端。
        const module = await optionalImport('../../../../lib/renderer/loader.js')
        return module?.default?.getRenderer?.(name) || null
    },

    segment: {
        image(data) {
            return nativeSegment?.image ? nativeSegment.image(data) : createPhiSegment('image', { data })
        },
        at(userId) {
            return nativeSegment?.at ? nativeSegment.at(userId) : createPhiSegment('at', { userId })
        },
        markdown(text) {
            if (nativeSegment?.markdown) return nativeSegment.markdown(text)
            return createPhiSegment('markdown', { text })
        },
        text(text) {
            return createPhiSegment('text', { text })
        },
        button(...rows) {
            if (nativeSegment?.button) return nativeSegment.button(...rows)
            return createPhiSegment('button', { rows })
        },
    },

    getBotConfig() {
        return yunzaiCfgModule?.default?.bot || {}
    },

    getPackageVersion() {
        return yunzaiCfgModule?.default?.package?.version || 'unknown'
    },

    getBotNickname(e) {
        return globalThis.Bot?.nickname || e?.bot?.nickname || 'Bot'
    },

    getAdapterName(e) {
        const adapter = e?.bot?.adapter
        return (typeof adapter === 'object' ? adapter.name : adapter) || this.name
    },

    isBotReady() {
        return typeof globalThis.Bot !== 'undefined'
    },

    /**
     * @param {PlatformMessageInput} message
     * @returns {PlatformMessageOutput}
     */
    toPlatformMessage(message) {
        if (Array.isArray(message)) {
            return message
                .filter(item => item !== false && item !== null && item !== undefined)
                .map(item => this.toPlatformMessage(item))
        }
        if (!message || typeof message !== 'object' || !('__phiSegment' in message)) return message
        const phiSegment = /** @type {PhiSegment} */ (message)
        if (phiSegment.type === 'image') return nativeSegment?.image ? nativeSegment.image(phiSegment.data) : phiSegment
        if (phiSegment.type === 'at') return nativeSegment?.at ? nativeSegment.at(phiSegment.userId) : phiSegment
        if (phiSegment.type === 'markdown') return nativeSegment?.markdown ? nativeSegment.markdown(phiSegment.text) : phiSegment.text
        if (phiSegment.type === 'text') return phiSegment.text
        if (phiSegment.type === 'button') return nativeSegment?.button ? nativeSegment.button(...phiSegment.rows) : phiSegment
        return phiSegment
    },

    /**
     * @template {PlatformEvent | null | undefined} T
     * @param {T} e
     * @returns {T extends PlatformEvent ? T & PlatformEvent : T}
     */
    wrapEvent(e) {
        const eventSymbols = /** @type {Record<symbol, unknown>} */ (/** @type {unknown} */ (e))
        if (!e || eventSymbols[wrappedSymbol]) return /** @type {T extends PlatformEvent ? T & PlatformEvent : T} */ (e)
        if (typeof e.reply === 'function') {
            Object.defineProperty(e, rawReplySymbol, {
                value: e.reply.bind(e),
                enumerable: false,
                configurable: true,
            })
            e.reply = (msg = '', quote = false, data = {}) => this.reply(e, msg, { quote, ...data })
        }

        e.platform = e.platform || this.getAdapterName(e)
        e.userId = e.userId || e.user_id
        e.chatId = e.chatId || e.group_id || e.user_id
        e.chatType = e.chatType || (e.isGroup ? 'group' : 'private')
        e.text = e.text || e.msg || ''

        Object.defineProperty(e, wrappedSymbol, {
            value: true,
            enumerable: false,
            configurable: true,
        })
        return /** @type {T extends PlatformEvent ? T & PlatformEvent : T} */ (e)
    },

    /**
     * @template {PlatformEvent} T
     * @param {T} e
     * @param {Partial<PlatformEvent>} [patch]
     * @returns {T & PlatformEvent}
     */
    cloneEvent(e, patch = {}) {
        const cloned = { ...e, ...patch }
        const eventSymbols = /** @type {Record<symbol, unknown>} */ (/** @type {unknown} */ (e))
        const rawReply = eventSymbols[rawReplySymbol] || (!eventSymbols[wrappedSymbol] && e?.reply?.bind(e))
        if (rawReply) {
            Object.defineProperty(cloned, rawReplySymbol, {
                value: rawReply,
                enumerable: false,
                configurable: true,
            })
            cloned.reply = (msg = '', quote = false, data = {}) => this.reply(cloned, msg, { quote, ...data })
            Object.defineProperty(cloned, wrappedSymbol, {
                value: true,
                enumerable: false,
                configurable: true,
            })
            return /** @type {T & PlatformEvent} */ (cloned)
        }
        return /** @type {T & PlatformEvent} */ (this.wrapEvent(cloned))
    },

    /**
     * @param {PlatformEvent} e
     * @param {PlatformMessageInput} [msg]
     * @param {import('./types.js').PlatformReplyOptions} [options]
     */
    async reply(e, msg = '', options = {}) {
        if (!e || !msg) return false
        const quote = Boolean(options.quote)
        const { quote: _quote, rawReply: _rawReply, ...data } = options
        const eventSymbols = /** @type {Record<symbol, unknown>} */ (/** @type {unknown} */ (e))
        const rawReply = /** @type {any} */ (_rawReply || eventSymbols[rawReplySymbol] || (!eventSymbols[wrappedSymbol] && e.reply?.bind(e)))
        if (!rawReply) return false
        return rawReply(this.toPlatformMessage(msg), quote, data)
    },

    /**
     * @param {PlatformEvent} e
     * @param {PlatformMessageInput} msg
     * @param {boolean} [quote]
     * @param {Record<string, unknown>} [data]
     */
    async sendWithAt(e, msg, quote = false, data = {}) {
        if (e?.isGroup) {
            const at = this.segment.at(e.user_id || e.userId || '')
            if (typeof msg === 'string') return this.reply(e, [at, ` ${msg}`], { quote, ...data })
            return this.reply(e, [at, ...asArray(msg)], { quote, ...data })
        }
        return this.reply(e, msg, { quote, ...data })
    },

    /**
     * @param {PlatformEvent} e
     * @param {import('./types.js').PlatformUserId} userId
     */
    async pickMember(e, userId) {
        if (!e?.group_id && !e?.groupId) return null
        if (globalThis.Bot?.pickMember) return globalThis.Bot.pickMember(e.group_id || e.groupId || '', userId)
        if (e.group?.pickMember) return e.group.pickMember(userId)
        return null
    },

    /**
     * @param {PlatformEvent} e
     * @param {PlatformMessageInput} msg
     */
    async sendPrivate(e, msg) {
        const userId = e?.user_id || e?.userId
        if (!userId) return false
        const member = await this.pickMember(e, userId).catch(() => null)
        if (member?.sendMsg) return member.sendMsg(this.toPlatformMessage(msg))
        if (globalThis.Bot?.sendFriendMsg) return globalThis.Bot.sendFriendMsg(e.self_id, userId, this.toPlatformMessage(msg))
        if (e?.friend?.sendMsg) return e.friend.sendMsg(this.toPlatformMessage(msg))
        return false
    },

    /**
     * @param {import('./types.js').PlatformUserId} userId
     * @param {PlatformMessageInput} msg
     * @param {import('./types.js').PlatformUserId} [botId]
     */
    relpyPrivate(userId, msg, botId) {
        if (globalThis.Bot?.sendFriendMsg) return globalThis.Bot.sendFriendMsg(botId, userId, this.toPlatformMessage(msg))
        return false
    },

    /**
     * 向任意已知会话主动发送消息。
     * 群聊优先 `Bot.pickGroup().sendMsg`，兼容 `Bot.sendGroupMsg`；私聊走 `Bot.sendFriendMsg` 或好友对象。
     * @param {import('./types.js').PlatformChatTarget} target
     * @param {PlatformMessageInput} msg
     * @returns {Promise<boolean>}
     */
    async sendToChat(target, msg) {
        const content = this.toPlatformMessage(msg)
        const bot = (target?.botId && /** @type {any} */ (globalThis.Bot)?.bots?.[target.botId]) || globalThis.Bot
        if (!bot) return false
        return dispatchToChat({
            pickGroup: typeof bot.pickGroup === 'function' ? groupId => bot.pickGroup(groupId) : undefined,
            sendGroupMsg: typeof bot.sendGroupMsg === 'function' ? (groupId, payload) => bot.sendGroupMsg(groupId, payload) : undefined,
            sendFriendMsg: typeof bot.sendFriendMsg === 'function' ? (botId, userId, payload) => bot.sendFriendMsg(botId, userId, payload) : undefined,
            pickFriend: typeof bot.pickFriend === 'function' ? userId => bot.pickFriend(userId) : undefined,
        }, target, content)
    },

    /**
     * @param {PlatformEvent} e
     * @param {unknown} sentMessage
     */
    async recall(e, sentMessage) {
        const messageId = /** @type {import('./types.js').PlatformMessageId | undefined} */ (typeof sentMessage === 'object' && sentMessage !== null
            ? /** @type {{message_id?: import('./types.js').PlatformMessageId}} */ (sentMessage).message_id
            : sentMessage)
        if (!messageId) return false
        if (e?.group?.recallMsg) return e.group.recallMsg(messageId)
        if (e?.friend?.recallMsg) return e.friend.recallMsg(messageId)
        return false
    },

    /**
     * @param {PlatformEvent} e
     * @param {PlatformMessageInput[]} [msg]
     * @param {string} [dec]
     */
    async makeForwardMsg(e, msg = [], dec) {
        /** @type {PlatformForwardMessage[]} */
        const forwardMsg = []
        if (dec) forwardMsg.push({ message: dec })
        for (const message of asArray(msg)) {
            forwardMsg.push({ message: this.toPlatformMessage(message) })
        }
        if (e?.group?.makeForwardMsg) return e.group.makeForwardMsg(forwardMsg)
        if (e?.friend?.makeForwardMsg) return e.friend.makeForwardMsg(forwardMsg)
        if (globalThis.Bot?.makeForwardMsg) return globalThis.Bot.makeForwardMsg(forwardMsg)
        return asArray(msg).join('\n')
    },

    /**
     * @param {number} ms
     * @returns {Promise<void>}
     */
    sleep(ms) {
        if (globalThis.Bot?.sleep) return globalThis.Bot.sleep(ms)
        return new Promise(resolve => setTimeout(resolve, ms))
    },

    /**
     * @param {string} url
     * @param {string} file
     * @param {unknown} [opts]
     */
    async downFile(url, file, opts) {
        if (globalThis.Bot?.download) return globalThis.Bot.download(url, file, opts)
        return false
    },

    /**
     * @param {string} dirname
     * @returns {boolean}
     */
    mkdirs(dirname) {
        if (fs.existsSync(dirname)) return true
        fs.mkdirSync(dirname, { recursive: true })
        return true
    },

    /**
     * @param {PlatformEvent} e
     * @param {string} file
     * @param {string} [filename]
     */
    async uploadFile(e, file, filename) {
        // 各适配器 sendFile 的第二参数均为展示文件名（lib/bot.js 兜底为 (file, name) => sendMsg(segment.file(file, name))），
        // 此前误将文件名放在第三参数导致被丢弃：QQBot 适配器端会展示为 SDK 自动生成的
        // “file_<时间戳>.zip”；OneBot 端仅靠磁盘 basename 兜底才显示正常
        if (e?.isGroup) {
            if (e.group?.sendFile) return this.checkUploadRet(await e.group.sendFile(file, filename))
            if (e.group?.fs?.upload) return this.checkUploadRet(await e.group.fs.upload(file, undefined, filename))
        }
        if (e?.friend?.sendFile) return this.checkUploadRet(await e.friend.sendFile(file, filename))
        return false
    },

    /**
     * 校验发送通道返回值：QQBot 官 Bot 适配器发送失败不抛错，错误收进返回值
     * rets.error（其余适配器返回 message_id 字符串/true，无 error 字段）。
     * 上传失败时抛出真实错误，避免调用方把失败当成功
     * @param {unknown} ret sendFile/fs.upload 的返回值
     * @returns {unknown} 原返回值
     */
    checkUploadRet(ret) {
        if (!ret || typeof ret !== 'object' || !('error' in ret)) return ret
        const ids = 'message_id' in ret ? ret.message_id : undefined
        const sent = (Array.isArray(ids) || typeof ids === 'string') && ids.length > 0
        if (Array.isArray(ret.error) && ret.error.length && !sent) {
            const err = ret.error[0]
            throw err instanceof Error ? err : new Error(err?.message || String(err))
        }
        return ret
    },

    /**
     * @param {PlatformEvent} [e]
     */
    async restartBot(e) {
        const restartModule = await optionalImport('../../../other/restart.js')
        if (restartModule?.Restart) {
            return new restartModule.Restart(e).restart()
        }
        if (globalThis.Bot?.restart) return globalThis.Bot.restart()
        return false
    },
}

export default adapter
