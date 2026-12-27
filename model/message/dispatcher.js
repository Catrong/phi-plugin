import { deliverReply } from '../../components/command/context.js'
import Config from '../../components/Config.js'
import { segment } from '../../components/index.js'
import send from '../render/send.js'
import { resolveShortcuts } from './capabilities.js'
import { composeMessage, DEFAULT_MESSAGE_ORDER, isEmpty, addBoundaryNewline } from './composer.js'

/** @import { MessageParts, SendMessageOptions, SendResult, MessageElementKind } from './types.js' */

/** @param {unknown} receipt @returns {string[]} */
function messageIds(receipt) {
    if (Array.isArray(receipt)) return receipt.flatMap(messageIds)
    if (typeof receipt === 'string' || typeof receipt === 'number') return [String(receipt)]
    if (!receipt || typeof receipt !== 'object') return []
    if ('message_id' in receipt) return messageIds(receipt.message_id)
    if ('messageId' in receipt) return messageIds(receipt.messageId)
    if ('id' in receipt) return messageIds(receipt.id)
    return []
}

/** @param {unknown} error */
function asError(error) {
    return error instanceof Error ? error : new Error('消息发送失败', { cause: error })
}

class DeliveryRejected extends Error {
    /** @param {unknown} receipt @param {unknown} [cause] */
    constructor(receipt, cause) {
        super('平台拒绝发送消息', { cause })
        this.receipt = receipt
    }
}

/** @param {() => Promise<unknown>} deliver */
async function transmit(deliver) {
    return deliverReply(async () => {
        const receipt = await deliver()
        const ids = messageIds(receipt)
        if (receipt === false || receipt === '' || receipt == null || (Array.isArray(receipt) && !receipt.length)) throw new DeliveryRejected(receipt)
        if (receipt && typeof receipt === 'object' && 'error' in receipt && Array.isArray(receipt.error) && receipt.error.length) {
            if (ids.length) return { receipt, ids, error: asError(receipt.error[0]) }
            throw new DeliveryRejected(receipt, receipt.error[0])
        }
        return { receipt, ids }
    })
}

/** @param {object} e @param {MessageParts} parts @param {SendMessageOptions} [options] @returns {Promise<SendResult>} */
export async function dispatchMessage(e, parts, options = {}) {
    try {
        const { image, text, button } = parts
        return await dispatch(e, {
            ...parts,
            image: await (typeof image === 'function' ? image() : image),
            text: await (typeof text === 'function' ? text() : text),
            button: await (typeof button === 'function' ? button() : button),
        }, { ...parts.options, ...options })
    } catch (error) {
        if (error instanceof DeliveryRejected) return { status: 'failed', error, receipt: error.receipt }
        return { status: 'failed', error: asError(error) }
    }
}

/** @param {object} e @param {MessageParts} parts @param {SendMessageOptions} options @returns {Promise<SendResult>} */
async function dispatch(e, parts, options) {
    const {
        recallMsg,
        data = {},
        order = DEFAULT_MESSAGE_ORDER,
        requireOfficialBot = true,
        compose = composeMessage,
    } = options
    let at = options.at ?? false
    let quote = options.quote ?? false

    /** @type {Record<string, unknown>} */
    const resolved = {}
    if ('image' in parts) resolved.image = Buffer.isBuffer(parts.image) ? segment.image(parts.image) : parts.image
    if ('text' in parts) resolved.text = parts.text

    const shortcut = resolveShortcuts(e, parts, requireOfficialBot)
    const markdownData = shortcut.data ?? {}
    if (shortcut.markdown) resolved.markdown = shortcut.markdown
    if (shortcut.button) resolved.button = shortcut.button
    if (shortcut.reason === 'unsupported' && isEmpty(resolved.text) && parts.fallback?.text.trim()) {
        resolved.text = parts.fallback.text
    }
    if (resolved.markdown || resolved.button) {
        at = true
        quote = false
    }

    if (compose === composeMessage && markdownData.keyboard && resolved.markdown) {
        resolved.markdown = addBoundaryNewline(resolved.markdown, false) ?? resolved.markdown
    }
    const message = compose(resolved, order, { e, parts, order })
    if (!message.length) {
        if (shortcut.reason) return { status: 'skipped', reason: shortcut.reason }
        throw new TypeError('消息没有有效内容')
    }

    /** @type {Record<string, unknown>} */
    const replyData = { ...data, ...markdownData }
    if (recallMsg !== undefined) replyData.recallMsg = recallMsg
    const separate = options.layout === 'separate'
    const merge = options.layout === 'merged' || (!separate && Config.getUserCfg('config', 'MergeImageWithText'))
    const split = compose === composeMessage && order[0] === 'image' && !merge && !isEmpty(resolved.image)
        && (resolved.markdown || resolved.button || (separate && !isEmpty(resolved.text)))
    const rest = split ? compose({ ...resolved, image: undefined }, order, { e, parts, order }) : message
    const payload = rest.length === 1 ? rest[0] : rest
    const deliver = () => at ? send.send_with_At(e, payload, quote, replyData) : send.reply(e, payload, quote, replyData)
    if (!split || !rest.length) {
        const result = await transmit(deliver)
        if (result.error) return { status: 'partial', ...result, failedParts: [], error: result.error }
        return { status: 'sent', ...result }
    }

    const imageData = recallMsg === undefined ? data : { ...data, recallMsg }
    let first
    try {
        first = await transmit(() => send.reply(e, resolved.image, false, imageData))
    } catch (error) {
        try {
            const last = await transmit(deliver)
            const reason = last.error ? new AggregateError([error, last.error]) : asError(error)
            return { status: 'partial', ...last, failedParts: ['image'], error: reason }
        } catch (second) {
            throw new AggregateError([error, second], '图片和后续消息均发送失败')
        }
    }
    try {
        const last = await transmit(deliver)
        const ids = [...first.ids, ...last.ids]
        if (first.error || last.error) {
            const errors = [first.error, last.error].filter(Boolean)
            return { status: 'partial', receipt: last.receipt, ids, failedParts: [], error: new AggregateError(errors) }
        }
        return { status: 'sent', receipt: last.receipt, ids }
    } catch (error) {
        const failedParts = order.filter(kind => kind !== 'image' && !isEmpty(resolved[kind]))
        const reason = first.error ? new AggregateError([first.error, error]) : asError(error)
        return { status: 'partial', ...first, failedParts, error: reason }
    }
}

/** @param {object} e @param {MessageParts} message @param {SendMessageOptions} [options] */
export async function sendPrompt(e, message, options) {
    const result = await dispatchMessage(e, message, options)
    if (result.status === 'failed' || result.status === 'partial') throw result.error
    if (result.status === 'skipped') throw new Error('未取得交互提示的发送回执')
}
