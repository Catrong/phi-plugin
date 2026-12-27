import { commandAction, messageHead } from './action.js'
/** @import { MessageParts } from './types.js' */
import { menus } from './menus.js'
import { commonMessages } from './common.js'
/** @import { messagesClass } from './catalog.js' */

/**
 * @description apps/setting.js
 * @satisfies {messagesClass}
 */
export const settingMessages = {
    set: {
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.config() }),
    },
    showUserSetting: {
        banned: commonMessages.banned,
        usage: () => {
            const head = messageHead();
            return ({
                text: [
                    '用法示例：',
                    `/${head} 用户设置`,
                    `/${head} 用户设置 主题 star`,
                    `/${head} 用户设置 主题 3`,
                    `/${head} 用户设置 均值范围 b30`,
                    `/${head} 用户设置 配色 gold`,
                    `/${head} 用户设置 API开关 关闭`,
                    `/${head} 用户设置 B30分析 关闭`,
                ].join('\n'),
                button: menus.userSetting()
            });
        },
        missingArgs: (/** @type {string} */ usage) => ({ text: `参数不足，请提供“设置项 + 目标值”。\n${usage}` }),
        unknownSetting: (/** @type {string} */ key, /** @type {string} */ usage) =>
            ({ text: `未知设置项：${key}\n支持：主题 / 均值范围 / 配色 / API开关 / B30分析\n${usage}` }),
        themeBanned: { text: '这里被管理员禁止使用这个功能了呐QAQ！' },
        themeApiDisabled: { text: '该主题尚未下载，自动下载依赖联合查分 API，请联系 Bot 主人启用。' },
        preparingTheme: (/** @type {string} */ value) => ({ text: `正在校验并准备主题 ${value}，请稍候。` }),
        invalidValue: (/** @type {string} */ value, /** @type {string} */ title, /** @type {string} */ optionalValues) =>
            ({ text: `无效值：${value}\n${title} 可选：${optionalValues}` }),
        saveFailed: { text: '主题或用户设置已准备完成，但保存失败，请稍后重试。' },
        success: (/** @type {string} */ title, /** @type {string} */ option) => ({ text: `设置成功：${title} -> ${option}` }),
        themeError: (/** @type {string} */ message) => ({ text: message }),
    },
}

/**
 * @description apps/market.js
 * @satisfies {messagesClass}
 */
export const marketMessages = {
    themeError: (/** @type {string} */ message) => ({ text: message }),
    catalog: {
        unavailable: { text: '主题市场目录暂时不可用，请稍后重试。' },
    },
    marketPage: {
        banned: commonMessages.banned,
        openFirst: () => {
            const head = messageHead();
            return ({
                text: (`请先使用 /${head} market 打开主题市场。`),
                button: [[commandAction('market.market', '打开主题市场')]]
            });
        },
        firstPage: ({ text: '已经是主题市场第一页了。' }),
        lastPage: ({ text: '已经是主题市场最后一页了。' }),
    },
    market: {
        banned: commonMessages.banned,
        detailUsage: () => { const head = messageHead(); return ({ text: (`用法：/${head} market detail <主题slug>`) }); },
        detailNotFound: { text: '未找到该主题，或主题市场暂时不可用。' },
        usage: () => { const head = messageHead(); return ({ text: (`用法：/${head} market [list [关键词] [页码] | detail <主题slug> | <主题slug>]`) }); },
        invalidSlug: { text: '主题 slug 格式无效。' },
        offline: { text: '当前为本地离线模式，该主题尚未下载，暂时无法使用。' },
        preparingLocal: (/** @type {string} */ id) => { return ({ text: `正在启用本地主题 ${id}，请稍候。` }); },
        preparing: (/** @type {string} */ id) => { return ({ text: `正在校验并启用主题 ${id}，首次使用时会自动下载，请稍候。` }); },
        saveFailed: { text: '主题已准备完成，但你的主题设置保存失败，请稍后重试。' },
        /**
         * @param {object} result 
         * @param {boolean} result.cached
         * @param {boolean} result.local
         * @param {boolean} result.offline
         * @param {string} result.version
         * @param {object} result.theme
         * @param {string} result.theme.id
         * @param {string} result.theme.name
         * @param {string} result.detail
         * @returns 
         */
        enabled: (result) => {
            const actionText = result.local ? '已使用本地主题' : result.cached ? '已使用本地安全缓存' : '已自动下载并完成安全校验'
            return { text: `主题已启用：${result.theme.name}${result.version ?? ''}（${actionText}）` }
        }
    },
}
