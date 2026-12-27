/** @import { MessageParts } from './types.js' */
import { commonMessages } from './common.js'
/** @import { messagesClass, wordsClass } from './catalog.js' */

/**
 * @description apps/manage.js
 * @satisfies {messagesClass}
 */
export const manageMessages = {
    cancelRestore: { text: '已取消恢复备份。' },
    restartpu: {
        success: { text: '成功' },
        failed: (/** @type {any} */ error) => ({ text: error }),
    },
    backup: {
        starting: { text: '开始备份，请稍等...' },
        failed: (/** @type {any} */ error) => ({ text: error }),
    },
    restore: {
        chooseList: (/** @type {string} */ list) => ({ text: `请选择需要恢复的备份文件：\n${list}` }),
        timeout: { text: '超时已取消，请注意 @Bot 进行回复哦！' },
        failed: (/** @type {any} */ error) => ({ text: error }),
    },
    doRestore: {
        success: (/** @type {string} */ index, /** @type {string} */ name) => ({ text: `[${index}] ${name} 恢复成功` }),
        notFound: (/** @type {string} */ index) => ({ text: `第[${index}]项不存在QAQ！` }),
    },
    get: {
        invalidIndex: { text: '请输入正确的序号哦！' },
        rankList: (/** @type {string[]} */ tokens) => ({ text: tokens.join('\n') }),
    },
    del: {
        invalidToken: { text: '请输入正确的sessionToken哦！' },
        success: { text: '成功' },
    },
    allow: {
        invalidToken: { text: '请输入正确的sessionToken哦！' },
        success: { text: '成功' },
    },
    ban: {
        groupOnly: { text: '请在群聊中使用呐！' },
        bannedList: (/** @type {string} */ groupId, /** @type {string} */ list) => ({ text: `当前: ${groupId}\n已禁用:\n${list}` }),
    },
    unban: {
        groupOnly: { text: '请在群聊中使用呐！' },
        bannedList: (/** @type {string} */ groupId, /** @type {string} */ list) => ({ text: `当前: ${groupId}\n已禁用:\n${list}` }),
    },
}

/**
 * @description apps/botClient.js
 * @satisfies {wordsClass}
 */
export const botClientWords = {
    resetApiBot: {
        success: (/** @type {string} */ clientId, /** @type {string} */ claimUrl) =>
            `API Bot身份已重置。\nclientId: ${clientId}\n认领链接: ${claimUrl || '请重新获取'}`
    },
    claimLink: {
        success: (/** @type {string} */ url) => `Bot认领链接（15分钟有效）：\n${url}`,
    },
}

/**
 * @description apps/botClient.js
 * @satisfies {messagesClass}
 */
export const botClientMessages = {
    resetApiBot: {
        groupOnly: { text: 'API Bot身份已重置，clientId与认领链接仅在控制台输出。' },
        failed: (/** @type {string} */ error) => ({ text: `重置失败：${error}` }),
        details: (/** @type {string} */ message) => ({ text: message }),
    },
    claimLink: {
        groupOnly: { text: '认领链接仅在私聊或控制台输出。' },
        failed: (/** @type {string} */ error) => ({ text: `获取失败：${error}` }),
        details: (/** @type {string} */ message) => ({ text: message }),
    },
}

export const theoryTableWords = {
    theoryTable: {
        simulatedInfo: (/** @type {string} */ algorithm, /** @type {string} */ label, /** @type {boolean} */ isNewAlgo) => ([
            '模拟分表：理论模拟，非真实存档',
            `理论rks = ${algorithm}（${label}${isNewAlgo ? '' : '旧版'}算法）`,
        ]),
        playerName: (/** @type {string} */ label) => `v${label}理论分表`,
    }
}

/**
 * @description apps/theoryTable.js
 * @satisfies {messagesClass}
 */
export const theoryTableMessages = {
    theoryTable: {
        banned: commonMessages.banned,
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        versionNotFound: (/** @type {string} */ version) => ({ text: `未找到版本 ${version} 的相关信息QAQ！` }),
        unknownError: { text: '发生未知错误QAQ！请回报管理员！' },
        chartTableUnavailable: (/** @type {string} */ label) => ({ text: `未能获取版本 ${label} 的定数表QAQ！` }),
        generating: commonMessages.generating,

    },
}

/**
 * @description apps/update.js
 * @satisfies {wordsClass}
 */
export const updateWords = {
    time: {
        failed: '获取时间失败',
    },
    update: {
        failed: (/** @type {unknown} */ err) => `phi-plugin更新失败QAQ!${err}`,
        illFailed: (/** @type {unknown} */ err) => `曲绘文件更新失败QAQ!${err}`,
        upToDate: (/** @type {string} */ time) => `phi-plugin已经是最新版本\n最后更新时间：${time}`,
    },
    ill: {
        upToDate: (/** @type {string} */ time) => `曲绘文件已经是最新版本\n最后更新时间：${time}`,
    },
    gitErr: {
        timeout: (/** @type {string} */ remote) => `更新失败QAQ！\n连接超时：${remote}`,
        connectFailed: (/** @type {string} */ remote) => `更新失败QAQ！\n连接失败：${remote}`,
        conflict: (/** @type {string} */ errMsg) => `更新失败QAQ！存在冲突：\n${errMsg}\n请解决冲突后再更新，或者执行#phi强制更新，放弃本地修改`,
        conflictWithOutput: (/** @type {string} */ errMsg, /** @type {string} */ stdout) => [
            '更新失败QAQ！存在冲突\n',
            errMsg,
            stdout,
            '\n请解决冲突后再更新，或者执行#phi强制更新，放弃本地修改',
        ].join('\n'),
    },
}

/**
 * @description apps/update.js
 * @satisfies {messagesClass}
 */
export const updateMessages = {
    update: {
        noPermission: { text: '无权限' },
        updating: { text: '已有命令更新中..请勿重复操作' },
        failed: (/** @type {unknown} */ err) => ({ text: updateWords.update.failed(err) }),
        illFailed: (/** @type {unknown} */ err) => ({ text: updateWords.update.illFailed(err) }),
        upToDate: (/** @type {string} */ time) => ({ text: updateWords.update.upToDate(time) }),
    },
    ill_update: {
        noPermission: { text: '无权限' },
        updating: { text: '已有命令更新中..请勿重复操作' },
    },
    ill: {
        upToDate: (/** @type {string} */ time) => ({ text: updateWords.ill.upToDate(time) }),
    },
    log: {
        text: (/** @type {string[]} */ lines) => ({ text: lines.join('\n') }),
    },
    gitErr: {
        header: { text: '更新失败QAQ！' },
        timeout: (/** @type {string} */ remote) => ({ text: updateWords.gitErr.timeout(remote) }),
        connectFailed: (/** @type {string} */ remote) => ({ text: updateWords.gitErr.connectFailed(remote) }),
        conflict: (/** @type {string} */ errMsg) => ({ text: updateWords.gitErr.conflict(errMsg) }),
        conflictWithOutput: (/** @type {string} */ errMsg, /** @type {string} */ stdout) => ({
            text: updateWords.gitErr.conflictWithOutput(errMsg, stdout)
        }),
        output: (/** @type {string} */ errMsg, /** @type {string} */ stdout) => ({ text: [errMsg, stdout].join('\n') }),
    },
    checkGit: {
        gitMissing: { text: '请先安装git' },
    },
}
