import { dispatchMessage } from '../message/dispatcher.js'
import logger from '../../components/Logger.js'
export * from '../message/action.js'
export * from '../message/capabilities.js'
export { composeMessage, DEFAULT_MESSAGE_ORDER } from '../message/composer.js'
export { dispatchMessage, sendPrompt } from '../message/dispatcher.js'

/** @typedef {import('../message/types.js').MessageParts} MessageParts */
/** @typedef {import('../message/types.js').SendMessageOptions} SendMessageOptions */
/** @typedef {import('../message/types.js').MessageElementKind} MessageElementKind */

/** @param {object} e @param {MessageParts} parts @param {SendMessageOptions} [options] */
export async function sendMessage(e, parts, options) {
    const result = await dispatchMessage(e, parts, options)
    if (result.status === 'failed') {
        if ('receipt' in result) return result.receipt
        throw result.error
    }
    if (result.status === 'skipped') return undefined
    if (result.status === 'partial') logger.warn('[phi-plugin] 部分消息未送达', result.failedParts)
    return result.receipt
}

export default sendMessage
