import { commandAction, butCmd, messageHead } from './action.js'
/** @import { MessageParts } from './types.js' */
import { menus } from './menus.js'
import { commonMessages } from './common.js'
/** @import { messagesClass } from './catalog.js' */

/**
 * @description apps/user.js
 * @satisfies {messagesClass}
 */
export const userMessages = {
    data: {
        banned: commonMessages.banned,
        dataAmount: (/** @type {string} */ text) => ({ text: `您的data数为：${text}` }),
        needUpdate: () => { const head = messageHead(); return ({ text: (`请先更新数据哦！\n/${head} update`) }); },
    },
    info: {
        banned: commonMessages.banned,
        backgroundNotFound: (/** @type {string} */ background) => ({ text: `ERROR: 未找到[${background}]的有关信息！` }),
        noHistory: { text: '没有找到可用的历史记录，请先更新存档。' },
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.b19() }),
    },
    lvscore: {
        banned: commonMessages.banned,
        backgroundNotFound: (/** @type {string} */ background) => ({ text: `ERROR: 未找到[${background}]背景的有关信息！` }),
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.b19() }),
    },
    list: {
        banned: commonMessages.banned,
        tooMany: (/** @type {number} */ count, /** @type {number} */ max) => {
            const head = messageHead();
            return {
                text: `谱面数量过多(${count})大于设置的最大值(${max})，请缩小搜索范围QAQ！\n示例/${head} list IN AT FC AP -acc 90+ -dif 15+`,
                button: [
                    [commandAction('user.list', '/list')],
                    [
                        butCmd(' -acc 90+', '添加ACC筛选', undefined, true),
                        butCmd(' -dif 15+', '添加难度筛选', undefined, true)
                    ],
                    [
                        butCmd(' AT', '只看AT', undefined, true),
                        butCmd(' IN', '只看IN', undefined, true)
                    ],
                    [
                        butCmd(' HD', '只看HD', undefined, true),
                        butCmd(' EZ', '只看EZ', undefined, true)
                    ],
                ]
            }
        },
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.userList() }),
    },
    analyze2025SaveHistory: {
        empty: (/** @type {string} */ period) => ({ text: `暂无推分记录（统计范围：${period}）。` }),
        banned: commonMessages.banned,
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.history() }),
    },
    hisb30: {
        banned: commonMessages.banned,
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.history() }),
    },
}

/**
 * @description apps/money.js
 * @satisfies {messagesClass}
 */
export const moneyMessages = {
    sign: {
        banned: commonMessages.banned,
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        success: (/** @type {MessageParts['image']} */ image, /** @type {string} */ tips, /** @type {number} */ getnum, /** @type {number} */ money) =>
            ({ image, text: `${tips}\n恭喜您获得了${getnum}个Note！当前 Note：${money}` }),
        alreadySigned: (/** @type {MessageParts['image']} */ image, /** @type {string} */ time, /** @type {number} */ money) =>
            ({ image, text: `你在今天${time}的时候已经签过到了哦！\n你现在的Note数量: ${money}` }),
    },
    retask: {
        banned: commonMessages.banned,
        notEnoughNotes: (/** @type {number} */ money) =>
            ({ text: `刷新任务需要 20 Notes，咱没有那么多Note哇QAQ！\n你当前的 Note 数目为：${money}` }),
        allPerfect: { text: '哇塞，您已经把所有曲目全部满分了呢！没有办法为您布置任务了呢！敬请期待其他玩法哦！' },
    },
    tasks: {
        banned: commonMessages.banned,
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
    },
    send: {
        banned: commonMessages.banned,
        formatTarget: (/** @type {string} */ tmp) => ({ text: `格式错误！请指定目标${tmp}` }),
        invalidAmount: (/** @type {string} */ tmp) => ({ text: `非法数量！转账数量只能是正整数${tmp}` }),
        targetNotFound: { text: '这个QQ号……好像没有见过呢……' },
        selfTarget: { text: '转账成……欸？这个目标……在拿我寻开心嘛！' },
        failedDeduct: { text: '转账失败！扣除 20 Notes！' },
        no20Notes: { text: 'a，你怎么连20 Note都没有哇' },
        forgive: { text: 'www，算了，我今天心情好，不和你计较了，哼！' },
        notEnough: (/** @type {number} */ money) => ({ text: `你当前的Note数量不够哦！\n当前Note: ${money}` }),
        success: (/** @type {number} */ senderOld, /** @type {number} */ num, /** @type {number} */ senderNow, /** @type {string} */ targetName, /** @type {number} */ targetOld, /** @type {number} */ received, /** @type {number} */ targetNow) =>
            ({ text: `转账成功！\n你当前的Note: ${senderOld} - ${num} = ${senderNow}\n${targetName}的Note: ${targetOld} + ${received} = ${targetNow}` }),
    },
    theme: {
        banned: commonMessages.banned,
        specifyTheme: (/** @type {number} */ max) => { const head = messageHead(); return ({ text: (`请输入主题数字嗷！\n格式/${head} theme 0-${max}`) }); },
        preparing: (/** @type {string} */ id) => ({ text: `正在校验并准备主题 ${id}，请稍候。` }),
        saveFailed: { text: '主题已准备完成，但你的主题设置保存失败，请稍后重试。' },
        success: (/** @type {string} */ src) => ({ text: `设置成功！\n你当前的主题是：${src}` }),
    },
    jrrp: {
        banned: commonMessages.banned,
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
    },
    createJrrp: {
        unknownError: { text: '发生未知错误QAQ，请联系管理员处理！' },
    },
}
