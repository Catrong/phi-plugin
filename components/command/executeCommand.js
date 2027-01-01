import { TapTapSaveError } from '../../lib/saveArchive.js'
import { commands } from './context.js'
import getBanGroup from '../../model/user/getBanGroup.js'
import { banGroupMessages, commonMessages } from '../../model/render/messages.js'
import { dispatchMessage, sendMessage } from '../../model/render/message.js'
import logger from '../Logger.js'

/** @param {botEvent} event @returns {import('./context.js').Reply} */
export function replyTo(event) {
    return (message, options) => dispatchMessage(event, message, options)
}

/** @type {Set<string>} */
const writing = new Set()

/** @import {botEvent} from '../baseClass.js' */
/** @import {PlatformRule} from '../platform/types.js' */

/** @param {botEvent} e @param {allFnc} feature @param {import('../../model/render/message.js').MessageParts} denied */
export async function denyAccess(e, feature, denied) {
    const reason = await getBanGroup.get(e, feature)
    if (!reason) return false
    await sendMessage(e, reason === 'user' ? banGroupMessages.bannedSecondary : denied, { at: true })
    return true
}

/**
 * @param {object} owner
 * @param {botEvent} event
 * @param {PlatformRule} rule
 * @param {() => unknown} invoke
 * @returns {Promise<'handled' | 'unmatched' | 'pending'>}
 */
export async function executeCommand(owner, event, rule, invoke) {
    const state = { owner, event, reply: replyTo(event), replied: false, pending: false, deliveryFailed: false }
    return commands.run(state, async () => {
        try {
            if (rule.masterOnly && !event.isMaster) {
                const message = rule.masterOnly === true ? commonMessages.masterOnly : rule.masterOnly
                await sendMessage(event, message, { at: true })
                return 'handled'
            }
            if (rule.privateOnly && (event.isGroup || !event.isPrivate)) {
                await sendMessage(event, rule.privateOnly, { at: true })
                return 'handled'
            }
            if (rule.access && await denyAccess(event, rule.access.feature, rule.access.denied)) return 'handled'
            const key = String(event.user_id)
            if (rule.writesUserData && writing.has(key)) {
                await sendMessage(event, commonMessages.busy, { at: true })
                return 'handled'
            }
            if (rule.writesUserData) writing.add(key)
            let result
            try {
                result = await invoke()
            } finally {
                if (rule.writesUserData) writing.delete(key)
            }
            if (state.pending) return 'pending'
            return result === false && !state.replied ? 'unmatched' : 'handled'
        } catch (error) {
            logCommandError(rule.fnc, error)
            if (state.deliveryFailed) throw error
            await sendMessage(event, error instanceof TapTapSaveError ? { text: error.message } : commonMessages.failed, { at: true })
            return 'handled'
        }
    })
}

/** @param {string} name @param {unknown} error */
export function logCommandError(name, error) {
    const frames = error instanceof Error ? error.stack?.split('\n').filter(line => /^\s+at /.test(line)).join('\n') : ''
    logger.error('[phi-plugin] 指令执行失败', name, frames)
}
