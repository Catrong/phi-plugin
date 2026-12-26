import { ownSave } from '../user/commandSave.js'
import Save from "../save/Save.js";
import logger from "../../components/Logger.js";
import platform from "../../components/platform/index.js";
import { sendMessages } from "./messages.js";
import { sendMessage } from './message.js'

class send {

    /**
     * 普通回复，统一经过平台接口。
     * @param {*} e
     * @param {*} msg
     * @param {boolean} [quote=false]
     * @param {{}} [data={}]
     */
    static async reply(e, msg, quote = false, data = {}) {
        e = platform.wrapEvent(e)
        return platform.reply(e, msg, { quote, ...data })
    }

    /**
     * 私聊省略@
     * @param {*} e 
     * @param {*} msg 
     * @param {boolean} [quote=false] 是否引用回复
     * @param {{}} [data={}] recallMsg等
     */
    static async send_with_At(e, msg, quote = false, data = {}) {
        e = platform.wrapEvent(e)
        return platform.sendWithAt(e, msg, quote, data)
    }

    /**
     * 检查存档部分
     * @param {*} e 
     * @param {Number} [ver] 存档版本
     * @param {boolean} [send=true] 是否发送提示
     * @returns {Promise<{save: Save, history: import("../save/saveHistory.js").default}|false>} 存档、历史或失败
     */
    static async getsave_result(e, ver = undefined, send = true) {

        const result = await ownSave(e, ver)
        if (result.ok) return { save: result.save, history: result.history }
        if (send) {
            const message = result.reason === 'UNBOUND' ? sendMessages.needSessionToken()
                : result.reason === 'NEED_UPDATE' ? sendMessages.needUpdate()
                    : { text: '云端存档暂时不可用，且本地没有可用的绑定。' }
            await sendMessage(e, message, { at: true })
        }
        return false
    }

    /**
     * 转发到私聊
     * @param {any} e 消息数组e
     * @param {any} msg 发送内容
     */
    static async pick_send(e, msg) {
        try {
            e = platform.wrapEvent(e)
            await platform.sendPrivate(e, msg)
            await platform.sleep(500)
        } catch (err) {
            logger.error(err)
            await sendMessage(e, sendMessages.forwardFailed, { at: true })
        }
    }

}

export default send
