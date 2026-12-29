import { commandAction, escapeMarkdownText } from './action.js'
import { USER_SETTING_META, USER_SETTING_OPTIONS } from '../game/constNum.js'
/** @import { gameScoreRankingPage } from '../game/gameScore/index.js' */
/** @import { grksMatchMenuOptions } from './grks.js' */

/** @typedef {'theme' | 'b30AvgKind' | 'b30AvgColor' | 'allowApiUsage' | 'showB30Analysis'} UserSettingKey */

/** 用户设置页的分区顺序与指令名，选项文案统一取自 USER_SETTING_OPTIONS */
/** @type {{ key: UserSettingKey, command: string }[]} */
const USER_SETTING_SECTIONS = [
    { key: 'theme', command: 'theme' },
    { key: 'b30AvgKind', command: 'avgkind' },
    { key: 'b30AvgColor', command: 'avgcolor' },
    { key: 'allowApiUsage', command: 'api' },
    { key: 'showB30Analysis', command: 'B30分析' },
]

/**
 * 用户设置页：每个设置区域单独展示该区域的全部选项。
 * 已选项把序号 `[n]` 换成 已选·，便于一眼看出当前值。
 * @param {Partial<Record<UserSettingKey, string | boolean>>} [current]
 */
const userSettingSections = (current = {}) => USER_SETTING_SECTIONS.map(({ key, command }) => {
    const options = /** @type {Record<string, { title: string, description: string }>} */ (USER_SETTING_OPTIONS[key])
    const raw = current[key]
    const currentValue = raw === undefined ? '' : String(raw)
    return {
        title: USER_SETTING_META[key].title,
        buttons: Object.keys(options).map((value, index) => {
            const label = options[value].title
            return commandAction('setting.showUserSetting', value === currentValue
                ? label.replace(/^\[\d+\]/, '已选·')
                : label, `${command} ${index}`)
        }),
    }
})

/** @param {buttonCommandObject[]} items */
function tagRows(items) {
    const rows = []
    for (let i = 0; i < items.length; i += 3) rows.push(items.slice(i, i + 3))
    return rows
}

/** @param {string} label */
function tagLabel(label) {
    return escapeMarkdownText(label).replaceAll('[', '［').replaceAll(']', '］')
}

/** @param {string} name */
const lookupTag = name => commandAction('chart.tag', tagLabel(name), '+' + name)

export const menus = {
    /** @param {string[]} names */
    tagIndex: names => tagRows(names.map(lookupTag)),

    /** @param {string[]} names */
    tagChoices: names => tagRows([
        ...names.map((label, index) => ({ command: String(index + 1), label: tagLabel(label) })),
        { command: '取消', label: '取消' },
    ]),

    /** @param {import('../game/chartTagQuery.js').TagDetail} detail @param {ReturnType<typeof import('../game/chartTagQuery.js').representativeCharts>} [result] */
    tagDetail(detail, result) {
        const navigation = [commandAction('chart.tag', '标签目录')]
        const query = '+' + detail.name + ' -p '
        if (result && result.page > 1) navigation.push(commandAction('chart.tag', '上一页', query + Math.min(result.page - 1, result.pages)))
        if (result && result.page < result.pages) navigation.push(commandAction('chart.tag', '下一页', query + (result.page + 1)))
        const charts = (result?.items ?? []).map((item, index) =>
            commandAction('chart.tag', (index + 1) + ' ' + tagLabel(item.song), item.id + ' ' + item.rank))
        return [
            { title: '浏览', buttons: [navigation] },
            { title: '查看谱面标签', buttons: tagRows(charts) },
            { title: detail.parents.length ? '所属分类' : '细分标签', buttons: menus.tagIndex([...detail.parents, ...detail.children]) },
        ]
    },

    /** @param {string} themeId */
    marketDetail: themeId => [[
        commandAction('market.market', '使用主题', themeId),
        commandAction('market.market', '查看详情', 'detail ' + themeId),
        commandAction('market.market', '返回列表'),
    ]],
    /** 帮助页 */
    help: () => [
        [commandAction('session.bind', '扫码绑定', 'qrcode')],
        [commandAction('b19.b19', 'B30成绩', '', 'pgr')],
        [
            commandAction('RankList.rankList', '排行榜'),
            commandAction('user.info', '个人信息'),
            commandAction('market.market', '主题市场'),
            commandAction('setting.showUserSetting', '用户设置'),
            commandAction('apiSetting.apiset', 'API设置'),
        ],
    ],
    /** 用户设置页：分组数据 */
    userSettingSections,
    /** 用户设置页 */
    userSetting: () => [
        [
            commandAction('setting.showUserSetting', '主题风格', 'theme 0'),
            commandAction('setting.showUserSetting', 'B30统计数据展示', 'avgkind 0'),
            commandAction('setting.showUserSetting', 'B30均值条配色', 'avgcolor 0'),
            commandAction('setting.showUserSetting', 'API功能开关', 'api 0'),
            commandAction('setting.showUserSetting', 'B30统计分析', 'B30分析 0'),
            commandAction('market.market', '主题市场')
        ],
    ],
    /** API 用户设置页 */
    apiSetting: () => [
        [
            commandAction('apiSetting.apiset', '数据收集', '数据收集 开'),
            commandAction('apiSetting.apiset', '排行榜', '排行榜 开'),
            commandAction('apiSetting.apiset', '数据聚合', '数据聚合 开'),
            commandAction('apiSetting.apiset', '玩家ID', '玩家id 开'),
            commandAction('apiSetting.apiset', '数据聚合', '用户id 开'),
        ]
    ],
    /** API 帮助页 */
    apiHelp: () => [
        [
            commandAction('apiSetting.tokenList', 'Token列表'),
            commandAction('apiSetting.apiset', 'API设置'),
            { ...commandAction('apiSetting.clearApiData', '清空数据'), style: /** @type {const} */ (3) },
        ]
    ],
    /** Bot 全局设置页 */
    config: () => [
        [
            commandAction('setting.set', '设置'),
        ]
    ],
    /** b30页通用入口 */
    b19: () => [
        [commandAction('b19.b19', 'B30成绩', '', 'pgr'), commandAction('b19.analysis', '标签分析')],
        [
            commandAction('b19.p30', 'P30成绩'),
            commandAction('b19.p30', 'X30成绩', '', 'x30'),
            commandAction('b19.overLevelB30', '越级30成绩', '', '越30')
        ],

    ],
    /** 绑定页通用入口 */
    bind: () => [
        [
            commandAction('session.bind', '扫码绑定', 'qrcode'),
            commandAction('session.bind', '普通绑定', '改为你的sessionToken'),
            commandAction('session.bind', 'API绑定', '改为你的查分API'),
            commandAction('help.tkhelp', '绑定帮助'),
        ]
    ],
    /** 更新存档结果页 */
    update: () => [
        [
            commandAction('b19.b19', 'B30成绩', '', 'pgr'),
            commandAction('b19.p30', 'P30成绩'),
            commandAction('user.info', '个人信息'),
        ]
    ],
    /** 成绩筛选页 */
    userList: () => [
        [
            commandAction('user.list', 'list'),
            commandAction('help.help', '帮助'),
        ]
    ],
    /** 存档历史页 */
    history: () => [
        [
            commandAction('user.analyze2025SaveHistory', '推分总结', '', 'history'),
            commandAction('user.hisb30', 'B30历史'),
            commandAction('b19.b19', 'B30成绩', '', 'pgr')
        ]
    ],
    /** B19 衍生分析页 */
    b19Analysis: () => [
        [
            commandAction('b19.b19', 'B30成绩', '', 'pgr'),
            commandAction('b19.p30', 'P30成绩'),
            commandAction('help.help', '帮助'),
        ]
    ],
    /** 单曲成绩页：与 /song 图鉴一致，直接给出该曲的谱面入口 */
    /** @param {idString} id @param {string[]} ranks */
    singleScore: (id, ranks = []) => songChartButtons(id, ranks),
    /** 推分建议页 */
    suggest: () => [
        [
            commandAction('user.list', '成绩筛选'),
            commandAction('b19.b19', 'B30成绩', '', 'pgr'),
            commandAction('help.help', '帮助'),
        ]
    ],
    /** 章节成绩页 */
    chapter: () => [
        [
            commandAction('b19.chap', '全部章节', 'ALL'),
            commandAction('b19.chap', '章节帮助', 'help'),
            commandAction('help.help', '帮助'),
        ]
    ],
    /** 定数成就页 */
    achievement: () => [
        [
            commandAction('b19.achievement', '其他定数', '15'),
            commandAction('b19.b19', 'B30成绩', '', 'pgr'),
            commandAction('user.list', '成绩筛选'),
            commandAction('b19.chap', '章节成绩', 'ALL'),
            commandAction('help.help', '帮助'),
        ]
    ],
    /** 绑定/更新页 */
    session: () => [
        [
            commandAction('session.update', '更新存档'),
            commandAction('session.unbind', '解绑'),
            commandAction('setting.showUserSetting', '用户设置'),
        ]
    ],
    /** 排行榜页 */
    rank: () => [
        [
            commandAction('RankList.rankList', '排行榜'),
            commandAction('b19.b19', 'B30成绩', '', 'pgr'),
            commandAction('user.info', '个人信息'),
            commandAction('help.help', '帮助'),
        ]
    ],
    grksHome: () => [
        [
            commandAction('grks.start', '猜RKS单机'),
            commandAction('grks.match', '猜RKS匹配'),
        ],
        [
            commandAction('grks.rankList', '单机积分榜'),
            commandAction('grks.rankList', '匹配积分榜', 'match'),
            commandAction('grks.rankList', '准确率榜', 'accuracy'),
        ],
        [
            commandAction('guessGame.start', '开字母', '', 'ltr'),
            commandAction('guessGame.start', '猜曲绘'),
        ],
        [
            commandAction('guessGame.start', '提示猜歌', '', 'tipgame'),
            commandAction('guessGame.start', '弗一把', '', 'friberg'),
        ]
    ],
    grksSolo: () => [[commandAction('grks.guess', '猜测', '0', 'grks'), commandAction('grks.ans', '放弃并公布答案')]],
    grksQueue: () => [[commandAction('grks.cancel', '取消匹配'), commandAction('grks.rankList', '匹配积分榜', 'match')]],
    /** @param {gameScoreRankingPage} page @returns {buttonCommandObject[][]} */
    grksRanking(page) {
        const command = `${page.gameId} ${page.mode} ${page.kind}`
        const navigation = []
        if (page.page > 1) navigation.push(commandAction('grks.rankList', '上一页', `${command} ${page.page - 1}`))
        if (page.page < page.pages) navigation.push(commandAction('grks.rankList', '下一页', `${command} ${page.page + 1}`))
        return [...(navigation.length ? [navigation] : []), ...menus.grksHome()]
    },
    /** @param {grksMatchMenuOptions} state @returns {buttonCommandObject[][]} */
    grksMatch(state) {
        if (state.settled) return menus.grksHome()
        const exit = commandAction('grks.cancel', '退出匹配（判负）')
        if (state.stage === 'answer') {
            return [state.guessed ? [exit] : [commandAction('grks.guess', '猜测', '0', 'grks'), exit]]
        }
        if (state.hinted) return [[exit]]
        /** @type {buttonCommandObject[][]} */
        const rows = []
        const p = state.knownRecords.findIndex((known, index) => index < 3 && !known)
        const b = state.knownRecords.findIndex((known, index) => index >= 3 && !known)
        if (p != -1 || b != -1) {
            const slot = [];
            if (p >= 0) slot.push(commandAction('grks.hint', '提示P位', `P${p + 1}`, 'grks hint'))
            if (b >= 0) slot.push(commandAction('grks.hint', '提示B位', `B${b - 2}`, 'grks hint'))
            rows.push(slot)
        }
        if (!state.knownSheetType) rows.push([
            commandAction('grks.hint', '提示直方图', '3 histogram', 'grks hint'), commandAction('grks.hint', '提示RKS区间', '3 range', 'grks hint'),
        ])
        if (!state.knownInfo) rows.push([commandAction('grks.hint', '提示统计与课题分', '4', 'grks hint')])
        rows.push([exit])
        return rows
    },

};

/**
 * 曲目图鉴的谱面快捷入口：第一行 AT（有该难度时）、IN，第二行 HD、EZ。
 * 只列出该曲目实际拥有的难度。
 * @param {idString} id
 * @param {string[]} ranks 曲目实际拥有的难度键
 */
function songChartButtons(id, ranks) {
    return [['AT', 'IN'], ['HD', 'EZ']]
        .map(row => row
            .filter(rank => ranks.includes(rank))
            .map(rank => commandAction('chart.chart', rank, `${id} ${rank}`)))
        .filter(row => row.length)
}
