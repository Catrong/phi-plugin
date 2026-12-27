import { AsyncLocalStorage } from 'node:async_hooks'

/** @import {botEvent} from '../baseClass.js' */
/** @import { MessageParts, SendMessageOptions, SendResult } from '../../model/message/types.js' */
/** @typedef {(message: MessageParts, options?: SendMessageOptions) => Promise<SendResult>} Reply */
/** @typedef {{ owner: object, event: botEvent, replied: boolean, pending: boolean, deliveryFailed: boolean, reply: Reply }} CommandContext */
/** @type {AsyncLocalStorage<CommandContext>} */
export const commands = new AsyncLocalStorage()

/** @param {import('../platform/types.js').PlatformEvent} e @param {boolean} [group] */
export function sessionKey(e, group = false) {
    const chat = e.group_id ?? e.groupId ?? e.chatId ?? e.user_id
    return JSON.stringify([e.platform, String(e.self_id ?? ''), e.isGroup, String(chat), group ? null : String(e.user_id)])
}

/** @param {import('../platform/types.js').PlatformEvent} event */
export function gameKey(event) {
    return sessionKey(event, true)
}

/**
 * @template T
 * @param {() => Promise<T>} deliver
 */
export async function deliverReply(deliver) {
    const context = commands.getStore()
    try {
        const value = await deliver()
        if (context) context.replied = true
        return value
    } catch (error) {
        if (context) context.deliveryFailed = true
        throw error
    }
}
