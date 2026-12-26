import { UserDataWriteError } from './getNotes.js'
import { UserCredentials } from './userCredentials.js'
import { canUseApi } from './apiPermission.js'
import logger from '../../components/Logger.js'

/** @import {botEvent} from '../../components/baseClass.js' */
/** @import Save from '../save/Save.js' */
/** @typedef {{save: Save, added_rks_notes: number[], history: import('../save/saveHistory.js').default}} Snapshot */

/** @param {Snapshot | null} snapshot @param {number} [version] */
function checked(snapshot, version) {
    if (!snapshot || (version && (!snapshot.save.Recordver || snapshot.save.Recordver < version))) {
        return /** @type {const} */ ({ ok: false, reason: 'NEED_UPDATE' })
    }
    if (!snapshot.save || !snapshot.history) throw new Error('存档同步结果不完整')
    return /** @type {const} */ ({ ok: true, save: snapshot.save, history: snapshot.history, added_rks_notes: snapshot.added_rks_notes })
}

/** @param {botEvent} e @param {number} [version] */
export async function ownSave(e, version) {
    const credentials = UserCredentials.fromEvent(e)
    let unavailable = false
    if (await canUseApi(e)) {
        let snapshot
        try {
            snapshot = await credentials.getUpdatedSaveFromApi()
        } catch (error) {
            if (error instanceof SyntaxError || error instanceof TypeError || error instanceof UserDataWriteError) throw error
            unavailable = true
            logger.warn('[phi-plugin] 云端同步失败，尝试读取本人本地存档')
        }
        if (snapshot) return checked(snapshot, version)
    }
    const token = await credentials.getSessionToken()
    if (!token) return /** @type {const} */ ({ ok: false, reason: unavailable ? 'API_UNAVAILABLE' : 'UNBOUND' })
    return checked(await credentials.getUpdatedSaveFromLocal(token), version)
}

/** @param {botEvent} e @param {apiUserId} id */
export async function publicSave(e, id) {
    if (!await canUseApi(e)) return /** @type {const} */ ({ ok: false, reason: 'API_DENIED' })
    try {
        const save = await UserCredentials.fromEvent(e).getCloudSaveByApiId(id)
        if (save) return /** @type {const} */ ({ ok: true, save })
    } catch (error) {
        if (error instanceof SyntaxError || error instanceof TypeError) throw error
        logger.warn('[phi-plugin] 目标用户存档查询失败')
    }
    return /** @type {const} */ ({ ok: false, reason: 'API_UNAVAILABLE' })
}
