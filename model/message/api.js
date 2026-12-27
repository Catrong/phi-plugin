import { messageHead } from './action.js'
/** @import { MessageParts } from './types.js' */
import { menus } from './menus.js'
import { commonMessages } from './common.js'
/** @import { messagesClass } from './catalog.js' */

const apiSettingWords = {
    apiset: {
        usage: () => {
            const head = messageHead();
            return {
                text: [
                    '用法：',
                    `/${head} apiset`,
                    `/${head} apiset 数据收集 开`,
                    `/${head} apiset allowLeaderboard false`,
                    '可设置项：allowDataCollection / allowLeaderboard / allowDataAggregation / allowPlayerIdSearch / allowUserIdSearch',
                    '可选值：true/false、on/off、开/关、允许/禁止',
                ].join('\n')
            }
        },
    }
}

/**
 * @description apps/apiSetting.js
 * @satisfies {messagesClass}
 */
export const apiSettingMessages = {
    access: {
        notConnected: { text: '这里没有连接查分平台哦！' },
        capabilityDisabled: { text: 'Bot 主人已关闭在线查分功能。' },
        userDisabled: { text: '你已在本地用户设置中禁用 API 功能，可在 /myset 中重新开启。' },
    },
    setApiToken: {
        banned: commonMessages.banned,
        noLocalTk: { text: '本地没有您的tk记录嗷！请先尝试使用tk绑定呐！' },
        specifyToken: () => { const head = messageHead(); return ({ text: (`请输入apiToken！\n格式：\n设置密码：/${head} setApiToken <新Token> `) }); },
        invalidToken: { text: 'API Token 包含非法字符，请检查后重试！\n格式：\n/setApiToken <新Token>' },
        success: (/** @type {string} */ token) => ({ text: `API Token 已设置为: \n${token}` }),
    },
    tokenList: {
        banned: commonMessages.banned,
        noLocalTk: { text: '本地没有您的tk记录嗷！请先尝试使用tk绑定呐！' },
        list: (/** @type {any[]} */ platformData, /** @type {{platform:unknown,platform_id:unknown}} */ currentPlatform) => {
            let resMsg = `已绑定${platformData.length}个平台账号\n`
            platformData.forEach((item, index) => {
                if (currentPlatform.platform == item.platform_name && currentPlatform.platform_id == item.platform_id) {
                    resMsg += `${index + 1}.（当前）\n`
                } else {
                    resMsg += `${index + 1}.\n`
                }
                resMsg += `平台: ${item.platform_name}\n`
                resMsg += `平台ID: ${item.platform_id}\n`
                resMsg += `创建时间: ${item.create_at}\n`
                resMsg += `更新时间: ${item.update_at}\n`
                if (item.binding_type === 'bot') {
                    resMsg += `认证状态: ${item.authentication_label || (item.authentication >= 2 ? '已认证' : '未认证')}\n`
                    if (item.bot_display_name) resMsg += `Bot: ${item.bot_display_name}\n`
                } else if (item.binding_type === 'legacy') {
                    resMsg += `认证状态: 旧绑定\n`
                    resMsg += `提示: ${item.migration_notice || '请及时使用新版插件更新绑定状态。'}\n`
                } else {
                    resMsg += `权限: ${item.authentication}\n`
                }
            })
            return ({ text: resMsg })
        },
    },
    auth: {
        banned: commonMessages.banned,
        invalidToken: { text: 'API Token 包含非法字符，请检查后重试！' },
        noApiId: { text: '本地没有您的apiId记录嗷！请尝试重新绑定呐！' },
        success: (/** @type {string} */ token) => ({ text: `验证成功！\n您的用户Token为：\n${token}\n请妥善保管您的Token哦~` }),
    },
    clearApiData: {
        banned: commonMessages.banned,
        needSstk: { text: '注销 phi-api 账号需要 Phigros SSTK 权限，请先使用 SSTK 绑定。' },
        timeout: { text: '超时已取消，请注意 @Bot 进行回复哦！' },
        confirm: { text: '注销 phi-api 账号将永久清除云端账号及全部数据，且无法恢复！真的要这么做吗？（确认/取消）' },
    },
    confirmClearApiData: {
        cancelled: { text: '已取消' },
        needSstk: { text: '注销 phi-api 账号需要 Phigros SSTK 权限，请先使用 SSTK 绑定。' },
        cleared: { text: 'phi-api 账号已注销，云端数据已清除' },
    },
    updateUserToken: {
        noPermission: { text: '无权限' },
        extracting: { text: '开始提取user_token，请稍等...' },
        batchUpload: (/** @type {number} */ seconds) => ({ text: `数据量过大，开始分批上传，预计${seconds}秒...` }),
        success: { text: '上传用户Token成功' },
    },
    updateComment: {
        noPermission: { text: '无权限' },
        uploading: { text: '开始上传评论数据，请稍等...' },
    },
    apiset: {
        noLocalTk: { text: '本地没有您的tk记录嗷！请先尝试使用tk绑定呐！' },
        missingArgs: () => ({ text: `参数不足，请提供“设置项 + 目标值”。\n${apiSettingWords.apiset.usage()}` }),
        unknownSetting: (/** @type {string} */ key) => ({ text: `未知设置项：${key}\n${apiSettingWords.apiset.usage()}` }),
        invalidValue: (/** @type {string} */ value) => ({ text: `无效值：${value}\n${apiSettingWords.apiset.usage()}` }),
        success: (/** @type {string} */ title, /** @type {boolean} */ enabled) => ({ text: `设置成功：${title} -> ${enabled ? '开启' : '关闭'}` }),
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.apiSetting() }),
    },
}

export const apiWords = {
    saveNotFound: '当前TapTap账号下未找到存档，请检查是否登录了错误的TapTap账号，并且在游戏内手动同步后再次尝试呐~'
}

/**
 * @description model/api/makeRequest.js
 * @satisfies {messagesClass}
 */
export const apiMessages = {
    forbidden: (/** @type {string} */ detail) => ({ text: `API访问被拒绝。${detail || '请检查你的设置是否正确启用了API访问权限。'}` }),
    serverError: (/** @type {string} */ detail) => ({ text: `API访问发生服务器错误。${detail || '请稍后再试，或联系管理员。'}` }),
    errorDetail: (/** @type {string} */ detail) => ({ text: `错误信息：${detail}` }),
}
