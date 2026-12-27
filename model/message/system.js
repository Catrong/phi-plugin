import { commandAction, messageHead } from './action.js'
import { menus } from './menus.js'
/** @import { messagesClass } from './catalog.js' */

/**
 * @description components/baseClass.js
 * @satisfies {messagesClass}
 */
export const baseClassMessages = {
    selectionTimeout: { text: '操作超时已取消，请注意@BOT进行回复呐！' },
    cancelSelection: { text: '已取消选曲。' },
    choseMutiNick: {
        notFound: { text: '未找到相关曲目信息QAQ！如果想要提供别名的话请访问 /phihelp 中的别名投稿链接嗷！' },
        inputNumber: { text: '请输入正确的序号哦！' },
        numberNotFound: (/** @type {number} */ num) => ({ text: `未找到${num}所对应的曲目哦！` }),
        list: (/** @type {string} */ nicks) => ({ text: nicks }),
    },
    getMicInfoFromMsg: {
        missingSong: { text: '请在命令后添加曲目名称或别名哦~' },
        notFound: (/** @type {string} */ msg) => ({ text: `未找到${msg}的相关曲目信息QAQ！如果想要提供别名的话请访问 /phihelp 中的别名投稿链接嗷！` }),
        infoMissing: (/** @type {string} */ id) => ({ text: `未找到${id}的曲目信息QAQ！请回报管理员！` }),
        noDifficulty: (/** @type {string} */ song, /** @type {unknown} */ rank) => ({ text: `${song} 没有 ${rank} 这个难度QAQ！` }),
    },
}

/**
 * @description model/user/getBanGroup.js
 * @satisfies {messagesClass}
 */
export const banGroupMessages = {
    bannedPrimary: { text: '当前账户被加入黑名单，详情请联系管理员(1)。' },
    bannedSecondary: { text: '当前账户被加入黑名单，详情请联系管理员(2)。' },
}

/**
 * @description model/save/getBackup.js
 * @satisfies {messagesClass}
 */
export const backupMessages = {
    tooManySaves: { text: '存档数量过多，请手动备份 /data/saveData/ 目录！' },
    startingSaves: { text: '开始备份存档，请稍等...' },
    tooManyPluginData: { text: '插件数据数量过多，请手动备份 /data/pluginData/ 目录！' },
    startingPluginData: { text: '开始备份插件数据，请稍等...' },
    startingTokens: { text: '开始备份user_token，请稍等...' },
    compressing: { text: '开始压缩备份数据，请稍等...' },
    themesAdded: (/** @type {number} */ count) => ({ text: `已加入 ${count} 个主题到备份` }),
    success: (/** @type {string} */ name) => ({ text: `${name} 成功备份到 ./backup 目录下` }),
}

/**
 * @description model/render/send.js
 * @satisfies {messagesClass}
 */
export const sendMessages = {
    needSessionToken: () => {
        const head = messageHead();
        return {
            text: `请先绑定sessionToken哦！如果不知道自己的sessionToken可以尝试扫码绑定嗷！\n帮助：/${head} tk help\n获取二维码：/${head} bind qrcode\n普通绑定：/${head} bind <sessionToken>`,
            button: menus.bind()
        };
    },
    needUpdate: () => {
        const head = messageHead();
        return {
            text: `请先更新数据哦！\n格式：/${head} update`,
            button: [[commandAction('session.update', '更新数据')]]
        };
    },
    forwardFailed: { text: '转发失败QAQ！请尝试在私聊触发命令！' },
}

/**
 * @description model/game/fCompute.js
 * @satisfies {messagesClass}
 */
export const fileMessages = {
    uploadError: (/** @type {unknown} */ stack) => ({ text: `文件上传错误：${stack}` }),
}
