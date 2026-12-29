import { menus } from './menus.js'
import { buildQuickCommandSectionsMarkdown, commandAction } from './action.js'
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
        invalid: () => ({ text: '请提供标签名和正整数页码，例如 ' + commandAction('chart.tag', '示例', '+脑裂 -p 2').command + '。' }),
        unavailable: { text: '标签目录暂时无法获取，请稍后重试。' },
        missing: () => ({ text: '没有找到该标签，请查看标签目录。', actions: [[commandAction('chart.tag', '标签目录')]] }),
        /** @param {import('../game/chartTagQuery.js').TagTree} tree */
        index(tree) {
            return {
                text: ['谱面标签目录', ...tree.map(item => item.name + ' · ' + item.children.length + ' 个细分标签'),
                    '查解释和代表谱面：' + commandAction('chart.tag', '示例', '+脑裂').command,
                    '查指定谱面：' + commandAction('chart.tag', '示例', '曲名 IN').command].join('\n'),
                actions: menus.tagIndex(tree.map(item => item.name)),
            }
        },
        /** @param {import('../game/chartTagQuery.js').TagDetail} detail @param {ReturnType<typeof import('../game/chartTagQuery.js').representativeCharts>} [result] */
        detail(detail, result) {
            const lines = ['「' + detail.name + '」', detail.description || '该标签暂无说明。']
            if (detail.parents.length) lines.push('所属分类：' + detail.parents.join('、'))
            if (detail.children.length) lines.push('细分标签：' + detail.children.join('、'))
            if (!result) lines.push('投票快照尚未同步或已过期，暂时无法列出代表谱面。')
            else if (result.page > result.pages) lines.push('页码超出范围，共 ' + result.pages + ' 页。')
            else if (!result.total) lines.push('当前快照中没有可展示的代表谱面。')
            else {
                lines.push('代表谱面 · ' + result.page + '/' + result.pages + ' 页 · 共 ' + result.total + ' 张')
                if (detail.children.length) lines.push('每张谱面只展示支持人数最多的匹配标签。')
                result.items.forEach((item, index) => {
                    const rate = (100 * item.support / item.ballots).toFixed(1)
                    lines.push((index + 1) + '. ' + item.song + ' [' + item.rank + ' ' + item.difficulty + ']',
                        item.label + ' · ' + item.support + '/' + item.ballots + ' 票 (' + rate + '%)')
                })
                if (result.page < result.pages) lines.push('下一页：' + commandAction('chart.tag', '下一页', '+' + detail.name + ' -p ' + (result.page + 1)).command)
            }
            const sections = menus.tagDetail(detail, result)
            return {
                text: lines.join('\n'),
                markdown: buildQuickCommandSectionsMarkdown(sections),
                actions: sections.flatMap(section => section.buttons),
            }
        },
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
                '回复分类名称或编号，回复“取消”退出。',
                ...tagTree.map((category, index) => `-${index + 1}. ${category.name}${category.description ? `：${category.description}` : ''}`),
            ].join('\n'),
            actions: menus.tagChoices(tagTree.map(item => item.name))
        }),
        childMenu: (/** @type {{name:string,description?:string|null,children?:{name:string,description?:string|null}[]}} */ category) => ({
            text: [
                `请选择「${category.name}」下的细分标签：`,
                ...(category.children || []).map((tag, index) => `-${index + 1}. ${tag.name}${tag.description ? `：${tag.description}` : ''}`),
                '回复名称或编号，可用空格分隔多项。回复“取消”退出。',
            ].join('\n'),
            actions: menus.tagChoices((category.children ?? []).map(item => item.name))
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
                lines.push(`${index + 1}. ${category.name}：${category.value} 票`)
                for (const tag of category.children ?? []) {
                    const voted = usersVote?.[0]?.tags?.includes(tag.name)
                    lines.push('  ' + tag.name + '：' + tag.voteCount + ' 票' + (voted ? '（已投）' : ''))
                }
            })
            return {
                text: lines.join('\n'),
                button: [[
                    commandAction('chart.chart', '查看谱面', `${info.id} ${info.rank}`),
                    commandAction('chart.settag', '提交标签', info.id + ' ' + info.rank),
                    commandAction('chart.tag', '标签目录'),
                ], ...menus.tagIndex([...new Set(words.flatMap(category => category.children ?? [])
                    .filter(tag => tag.voteCount > 0).sort((a, b) => b.voteCount - a.voteCount).map(tag => tag.name))])],
            }
        },
    },
}
