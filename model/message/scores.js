import { commandAction, messageHead } from './action.js'
/** @import { MessageParts } from './types.js' */
import { menus } from './menus.js'
import { commonMessages } from './common.js'
/** @import { messagesClass } from './catalog.js' */

/**
 * @description apps/b19.js
 * @satisfies {messagesClass}
 */
export const b19Messages = {
    remoteApiRequired: { text: '查询其他用户需要启用在线成绩 API 并允许使用。' },
    invalidUserId: { text: '请使用 -id 加一个数字用户 ID。' },
    analysisUnavailable: { text: '谱面分析暂时不可用，请稍后重试。' },
    analysisApiRequired: { text: '谱面分析需要启用成绩统计 API。' },
    banned: commonMessages.banned,
    generating: commonMessages.generating,
    b19: {
        otherSaveFailed: (/** @type {string} */ id) => ({ text: '获取用户 ' + id + ' 的存档失败，请确认该用户公开了存档且 ID 正确。' }),
        /**
         * @param {MessageParts['image']} image 
         * @param {idString[]} err 
         * @param {object} changed
         * @param {number} changed.comRKS
         * @param {number} changed.saveRKS
         * @param {string} changed.changedKind 'lower'|'higher'|''
         */
        finalMessage: (image, err, changed) => {
            const text = [];
            if (err?.length) {
                if (err.length > 5) {
                    text.push(`以下曲目无信息，可能导致b19显示错误\n${err.slice(0, 5).join('\n')}\n...等${err.length}条`);
                } else {
                    text.push(`以下曲目无信息，可能导致b19显示错误\n${err.join('\n')}`);
                }
            }
            if (changed.changedKind) {
                const { comRKS, saveRKS, changedKind } = changed;
                switch (changedKind) {
                    case 'lower':
                        text.push(`请注意，当前版本可能更改了定数\n计算rks: ${comRKS}\n存档rks: ${saveRKS}`);
                        break;
                    case 'higher':
                        text.push(`请注意，您的版本可能更改了定数或计算规则\n计算rks: ${comRKS}\n存档rks: ${saveRKS}`);
                        break;
                }
            }
            return {
                image,
                text: text.join('\n'),
                button: menus.b19()
            }
        },
    },
    p30: {
        finalMessage: (/** @type {MessageParts['image']} */ image, /** @type {number} */ comRKS, /** @type {number} */ saveRKS) => ({
            image,
            text: `计算rks: ${comRKS}\n存档rks: ${saveRKS}`,
            button: menus.b19()
        }),
    },
    lmtAcc: {
        invalidAcc: (/** @type {string} */ input) => {
            const head = messageHead();
            return ({
                text: (`我听不懂 ${input} 是多少喵！请指定大于 0 且不超过 100 的准确率。\n格式：/${head} lmtacc <准确率>`),
                button: [[commandAction('b19.lmtAcc', '示例：95.50%', '95.50', 'lmtAcc')]]
            });
        },
    },
    overLevelB30: {
        noOverLevel: (/** @type {boolean} */ withFlick) => ({
            text: withFlick
                ? '没有找到越级的成绩喵！(计入Flick时所有成绩的acc均不低于越级线)'
                : '没有找到越级的成绩喵！(不计Flick时所有成绩的acc均不低于越级线)'
        }),
        /**
         * @param {MessageParts['image']} image 
         * @param {string} avg 
         * @param {number} saveRks 
         */
        finalMessage: (image, avg, saveRks) => ({ image, text: `越级成绩均rks: ${avg}\n存档rks: ${saveRks}`, button: menus.b19() }),
    },
    bestn: {
        notNumber: (/** @type {string} */ input) => ({ text: `${input}不是个数字吧！` }),
        tooLong: { text: '消息过长，自动转为私聊发送喵～' },
        noPhiSong: { text: '你还没有满分的曲目哦！收掉一首歌可以让你的RKS大幅度增加的！' },
        finalMessage: (/** @type {{text?: string}} */ parts) => ({ ...parts, button: menus.b19() }),
    },
    singlescore: {
        specifySong: () => { const head = messageHead(); return ({ text: (`请指定曲名哦！\n格式：/${head} score <曲名>`) }); },
        songNotFound: (/** @type {string} */ song) => ({ text: `未找到 ${song} 的有关信息哦！` }),
    },
    suggest: {
        tooMany: (/** @type {number} */ count, /** @type {number} */ max) =>
            ({ text: `谱面数量过多(${count})大于设置的最大值(${max})，只显示前${max}条！` }),
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.suggest() }),
    },
    chap: {
        notFound: (/** @type {string} */ msg) => { const head = messageHead(); return ({ text: (`未找到${msg}章节QAQ！可以使用 /${head} chap help 来查询支持的名称嗷！`) }); },
        helpMessage: (/** @type {MessageParts['image']} */ image) => ({ image }),
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.chapter() }),
    },
    achievement: {
        specifyDifficulty: () => { const head = messageHead(); return ({ text: (`请输入定数嗷！\n/格式：/${head} table <定数>`) }); },
        difficultyTooHigh: (/** @type {number} */ max) => ({ text: `定数已经超过最高的定数${max}了QAQ！` }),
        versionNotFound: (/** @type {string} */ version) => ({ text: `未找到版本 ${version} 的相关信息QAQ！` }),
        unknownError: { text: '发生未知错误QAQ！请回报管理员！' },
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.achievement() }),
    },
    getScore: {
        infoNotFound: (/** @type {string} */ id) => ({ text: `未找到${id}的相关信息QAQ！` }),
        noRecord: (/** @type {string} */ song) => { const head = messageHead(); return ({ text: (`我不知道你关于[${song}]的成绩哦！可以试试更新成绩哦！\n格式：/${head} update`) }); },
        suggestUnavailable: ({ text: '无法推分' }),
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts, /** @type {{id: idString, ranks: string[]}} */ chart) => ({ ...parts, button: menus.singleScore(chart.id, chart.ranks) }),
    },
}

/**
 * @description apps/RankList.js
 * @satisfies {messagesClass}
 */
export const rankListMessages = {
    rankList: {
        banned: commonMessages.banned,
        finalMessage: (/** @type {MessageParts['image']} */ image, /** @type {number} */ total) => ({ image, text: `总数据量：${total}\n`, button: menus.rank() }),
    },
    rankfind: {
        banned: commonMessages.banned,
        specifyRks: () => { const head = messageHead(); return ({ text: (`请输入要查询的 rks！\n格式： /${head} rankfind <rks>`) }); },
        rankAbove: (/** @type {number} */ rank, /** @type {number} */ total, /** @type {number} */ rks) =>
            ({ text: `当前服务器记录中一共有 ${rank}/${total} 位玩家的 rks 大于 ${rks}！` }),
        rankAboveOrEqual: (/** @type {number} */ total, /** @type {number} */ rank, /** @type {number} */ rks) =>
            ({ text: `当前服务器记录中一共有 ${total - rank + 1}/${total} 位玩家的 rks 大于等于 ${rks}！` }),
    },
}
