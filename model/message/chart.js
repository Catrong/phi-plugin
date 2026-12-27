import { commandAction } from './action.js'
import { commonMessages } from './common.js'
/** @import { messagesClass } from './catalog.js' */

export const chartWords = {
    settag: {
        timeout: '操作超时已取消，请重新使用 /settag。',
    }
}

/**
 * @description apps/chart.js
 * @satisfies {messagesClass}
 */
export const chartMessages = {
    cancelTag: { text: '已取消设置标签。' },
    chart: {
        banned: commonMessages.banned,
    },
    tag: {
        banned: commonMessages.banned,
        apiDisabled: (/** @type {boolean} */ globalEnabled) => ({
            text: globalEnabled
                ? 'Bot 主人已关闭查分数据统计功能。'
                : '这里没有连接查分平台哦！'
        }),
    },
    settag: {
        banned: commonMessages.banned,
        apiDisabled: (/** @type {{globalEnabled:boolean,capabilityEnabled:boolean}} */ apiAccess) =>
        ({
            text: !apiAccess.globalEnabled
                ? '这里没有连接查分平台哦！'
                : !apiAccess.capabilityEnabled
                    ? 'Bot 主人已关闭在线查分功能。'
                    : '你已在本地用户设置中禁用 API 功能，可在 /myset 中重新开启。'
        }),
        permissionDenied: { text: '权限不足，请尝试扫码登录或使用sessionToken进行绑定哦~' },
        categoryMenu: (/** @type {{name:string,description?:string|null}[]} */ tagTree) => ({
            text: [
                '请选择标签分类：',
                ...tagTree.map((category, index) => `-${index + 1}. ${category.name}${category.description ? `：${category.description}` : ''}`),
                '示例：/settag <曲名> <难度> 读谱',
            ].join('\n')
        }),
        childMenu: (/** @type {{name:string,description?:string|null,children?:{name:string,description?:string|null}[]}} */ category) => ({
            text: [
                `请选择「${category.name}」下的细分标签：`,
                ...(category.children || []).map((tag, index) => `-${index + 1}. ${tag.name}${tag.description ? `：${tag.description}` : ''}`),
                `示例：/settag <曲名> <难度> ${category.name} 1`,
            ].join('\n')
        }),
    },
    getChartImg: {
        finalMessage: (/** @type {import('./types.js').MessageParts['image']} */ image, /** @type {idString} */ id, /** @type {string} */ rank, /** @type {string} */ song, /** @type {string} */ charter) => {
            return {
                image,
                text: `${song} - ${rank}\n谱师：${charter}`,
                button: [[
                    commandAction('chart.chart', '其他难度', `${id} ${rank}`),
                    commandAction('chart.tag', '查看标签', `${id} ${rank}`),
                    commandAction('help.help', '帮助'),
                ]],
            }
        },
    },
    getChartTags: {
        /**
         * 
         * @param {object} info
         * @param {string} info.song
         * @param {string} info.composer
         * @param {string} info.id
         * @param {string} info.rank
         * @param {number} info.difficulty
         * @param {string} info.charter
         * @param {{name: string, value: number, children?: {name: string, voteCount: number}[]}[]} words
         * @param {{tags?: string[]}[]} usersVote
         * @returns 
         */
        finalMessage: (info, words, usersVote) => {
            const lines = [
                info.song,
                `by ${info.composer}`,
                `${info.rank} - ${info.difficulty}`,
                `谱师：${info.charter}`,
                '标签：',
            ]
            words.forEach((category, index) => {
                lines.push(`-${index + 1}. ${category.name}：${category.value}`)
                    ; (category.children || []).forEach((tag, childIndex) => {
                        const voted = usersVote?.[0]?.tags?.includes(tag.name) ?? false
                        lines.push(`  ${index + 1}.${childIndex + 1} ${tag.name}：${tag.voteCount} ${voted ? '(✓)' : ''}`)
                    })
            })
            return {
                text: lines.join('\n'),
                button: [[
                    commandAction('chart.chart', '查看谱面', `${info.id} ${info.rank}`),
                    commandAction('chart.settag', '提交标签', `${info.id} ${info.rank}`),
                    commandAction('help.help', '帮助'),
                ]],
            }
        },
    },
}
