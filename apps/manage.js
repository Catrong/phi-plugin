import Config from '../components/Config.js';
import picmodle from '../model/render/picmodle.js';
import getBackup from '../model/save/getBackup.js';
import fs from 'node:fs';
import { backupPath } from '../model/filesystem/path.js';
import path from 'node:path';
import fCompute from '../model/game/fCompute.js';
import getRksRank from '../model/game/getRksRank.js';
import getSave from '../model/save/getSave.js';
import userCredentialStore from '../model/user/userCredentialStore.js';
import { redisPath } from '../model/game/constNum.js';
import phiPluginBase from '../components/baseClass.js';
import { sessionKey } from '../components/command/context.js'
import { redis } from '../components/platform/index.js';
import { sendMessage, sendPrompt } from '../model/render/message.js';
import { manageMessages } from '../model/render/messages.js';

/**@import {botEvent} from '../components/baseClass.js' */

let banSetting = ["help", "bind", "b19", "wb19", "song", "ranklist", "fnc", "tipgame", "guessgame", "ltrgame", "fribgame", "grksgame", "sign", "setting", "dan", "apiSetting"]

const confirmationSeconds = 30
/** @type {Map<string, string[]>} */
const backupChoices = new Map()

export class phiset extends phiPluginBase {
    constructor() {
        super({
            name: 'phi-manage',
            dsc: 'phigros屁股肉管理',
            event: 'message',
            priority: 1000,
            rule: [
                // {
                //     reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})(\\s*)(禁用|ban).*$`,
                //     fnc: 'ban'
                // },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})\\s*repu$`,
                    masterOnly: true,
                    fnc: 'restartpu'
                },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})\\s*backup(\\s*back)?$`,
                    masterOnly: true,
                    fnc: 'backup'
                },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})\\s*restore$`,
                    masterOnly: true,
                    fnc: 'restore'
                },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})\\s*get .*$`,
                    masterOnly: true,
                    fnc: 'get'
                },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})\\s*del .*$`,
                    masterOnly: true,
                    fnc: 'del'
                },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})\\s*allow .*$`,
                    masterOnly: true,
                    fnc: 'allow'
                },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})\\s*ban .*$`,
                    fnc: 'ban'
                },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})\\s*unban .*$`,
                    fnc: 'unban'
                }
            ]
        })

    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async restartpu(e) {
        try {
            await picmodle.restart()
            await sendMessage(e, manageMessages.restartpu.success, { at: true })
        } catch (/**@type {any} */err) {
            await sendMessage(e, manageMessages.restartpu.failed(err), { at: true })
        }
    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async backup(e) {
        await sendMessage(e, manageMessages.backup.starting, { at: true })
        await getBackup.backup(e)
        return true
    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async restore(e) {
        const files = fs.readdirSync(backupPath)
        const list = files.map((name, index) => '[' + index + ']' + name).join('\n')
        await sendPrompt(e, manageMessages.restore.chooseList(list), { at: true })
        const key = sessionKey(e)
        this.setContext('doRestore', false, confirmationSeconds, manageMessages.restore.timeout.text)
        backupChoices.set(key, files)
        setTimeout(() => {
            if (backupChoices.get(key) === files) backupChoices.delete(key)
        }, confirmationSeconds * 1000).unref()
        return true
    }

    async doRestore() {
        const e = this.e
        const key = sessionKey(e)
        const files = backupChoices.get(key)
        if (!files || !e.isMaster) return false
        backupChoices.delete(key)
        this.finish('doRestore', false)
        const input = e.msg.trim()
        if (input === '取消') {
            await sendMessage(e, manageMessages.cancelRestore, { at: true })
            return true
        }
        const name = /^\d+$/.test(input) && files[Number(input)]
        if (!name) {
            await sendMessage(e, manageMessages.get.invalidIndex, { at: true })
            return true
        }
        await getBackup.restore(path.join(backupPath, name))
        await sendMessage(e, manageMessages.doRestore.success(input, name), { at: true })
        return true
    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async get(e) {
        let msg = Number(e.msg.match(/[0-9]*$/)?.[0])
        if (!msg || msg < 1) {
            await sendMessage(e, manageMessages.get.invalidIndex, { at: true })
            return false
        }
        let token = await getRksRank.getRankUser(msg - 1, msg)
        await sendMessage(e, manageMessages.get.rankList(token), { at: true })
    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async del(e) {
        let msg = e.msg.match(/[0-9a-zA-Z]{25}$/)?.[0]
        if (!msg) {
            await sendMessage(e, manageMessages.del.invalidToken, { at: true })
            return false
        }
        /**@type {phigrosToken} */
        const sessionToken = /** @type {any} */ (msg);
        await getSave.deleteSaveBySessionToken(sessionToken)
        await userCredentialStore.banSessionToken(sessionToken)
        await sendMessage(e, manageMessages.del.success, { at: true })
    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async allow(e) {
        let msg = e.msg.match(/[0-9a-zA-Z]{25}$/)?.[0]
        if (!msg) {
            await sendMessage(e, manageMessages.allow.invalidToken, { at: true })
            return false
        }
        /**@type {phigrosToken} */
        const sessionToken = /** @type {any} */ (msg);
        await userCredentialStore.allowSessionToken(sessionToken)
        await sendMessage(e, manageMessages.allow.success, { at: true })
    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async ban(e) {
        if (!fCompute.is_admin(e) && !e.isMaster) {
            return false
        }
        if (!e.group_id) {
            await sendMessage(e, manageMessages.ban.groupOnly, { at: true })
            return false
        }

        let msg = e.msg.replace(/^.*ban\s*/, '');
        switch (msg) {
            case 'all': {
                for (let i in banSetting) {
                    // @ts-ignore
                    await redis.set(`${redisPath}:banGroup:${e.group_id}:${banSetting[i]}`, 1);
                }
                break
            }
            default: {
                for (let i in banSetting) {
                    if (banSetting[i] == msg) {
                        // @ts-ignore
                        await redis.set(`${redisPath}:banGroup:${e.group_id}:${banSetting[i]}`, 1);
                        break
                    }
                }
                break
            }
        }
        // console.info(await redis.keys(`${redisPath}:banGroup:*`))
        await sendMessage(e, manageMessages.ban.bannedList(e.group_id, (await redis.keys(`${redisPath}:banGroup:${e.group_id}:*`)).join('\n').replace(new RegExp(`${redisPath}:banGroup:${e.group_id}:`, 'g'), '')), { at: true })
    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async unban(e) {
        if (!e.isAdmin && !e.isMaster) {
            return false
        }
        if (!e.group_id) {
            await sendMessage(e, manageMessages.unban.groupOnly, { at: true })
            return false
        }
        let msg = e.msg.replace(/^.*unban\s*/, '');
        switch (msg) {
            case 'all': {
                for (let i in banSetting) {
                    // @ts-ignore
                    await redis.del(`${redisPath}:banGroup:${e.group_id}:${banSetting[i]}`);
                }
                break
            }
            default: {
                for (let i in banSetting) {
                    if (banSetting[i] == msg) {
                        // @ts-ignore
                        await redis.del(`${redisPath}:banGroup:${e.group_id}:${banSetting[i]}`);
                        break
                    }
                }
                break
            }
        }
        // console.info(await redis.keys(`${redisPath}:banGroup:*`))
        await sendMessage(e, manageMessages.unban.bannedList(e.group_id, (await redis.keys(`${redisPath}:banGroup:${e.group_id}:*`)).join('\n').replace(new RegExp(`${redisPath}:banGroup:${e.group_id}:`, 'g'), '')), { at: true })
    }
}
