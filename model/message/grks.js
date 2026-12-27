/** @import { MessageParts } from './types.js' */
/** @import { grksKnownData, grksGuessEntry } from '../../apps/grks/grks.js' */
/** @import { gameScoreRankingPage } from '../game/gameScore/index.js' */
/** @import { gameScoreRow, gameScoreRankKind } from '../game/gameScore/ranking.js' */
import { menus } from './menus.js'
/** @import { wordsClass } from './catalog.js' */

/**
 * @description apps/grks.js
 */
export const grksMessages = {
    rankList: {
        unavailable: (/** @type {string} */ text) => ({ text, button: menus.grksHome() }),
    },
    start: {
        matching: (/** @type {string} */ prefix) => ({ text: `你正在排队或参与匹配房间，先发送 ${prefix} cancel 退出再开单机吧！`, button: menus.grksQueue() }),
    },
    hint: {
        /** @param {string} prefix @param {grksMatchMenuOptions | 'queue'} [state] */
        format: (prefix, state) =>
            ({ text: `格式：${prefix} hint B7（等价于 hint 1 B7）／${prefix} hint 3 [histogram|range]／${prefix} hint 4`, button: grksMatchButtons(state) }),
    },
    guess: {
        /** @param {string} prefix @param {grksMatchMenuOptions | 'queue'} [state] */
        format: (prefix, state) => ({ text: `格式：${prefix} 15.25`, button: state ? grksMatchButtons(state) : menus.grksSolo() }),
    },
}

/**
 * @typedef {object} grksRankingRow
 * @property {number} rank 全榜名次
 * @property {string} name Phigros 玩家名称
 * @property {string} avatar 本地游戏头像文件名
 * @property {boolean} me 是否为查询者
 * @property {string} metric 主要排名数值
 * @property {string} detail 对局统计
 *
 * @typedef {object} grksRankingView
 * @property {string} title 榜单标题
 * @property {string} pageText 页码与人数
 * @property {string} metricTitle 排名指标
 * @property {grksRankingRow[]} rows 本页玩家
 * @property {string} emptyText 空榜提示
 * @property {string} footer 查询者排名
 */

export const grksRankingWords = {
    page: (/** @type {gameScoreRankingPage} */ page) => `第 ${page.page} / ${page.pages} 页 · 共 ${page.total} 位玩家`,
    /** @param {gameScoreRow} row @param {gameScoreRankKind} kind @param {number | null} average @param {number} rate @returns {string} */
    metric(row, kind, average, rate) {
        if (kind === 'accuracy') return `${average === null ? '--' : average.toFixed(2)} 条提示`
        if (kind === 'winRate') return `${(rate * 100).toFixed(1)}%`
        return `${row.score.toFixed(2)} 分`
    },
    /** @param {gameScoreRow} row @param {gameScoreRankKind} kind @returns {string} */
    detail(row, kind) {
        if (kind === 'winRate') return `${row.wins} 胜 · ${row.losses} 负 · ${row.draws} 平 · 积分 ${row.score.toFixed(2)}`
        if (kind === 'accuracy') return `${row.hintPlays} 局统计 · 积分 ${row.score.toFixed(2)}`
        return `${row.plays} 局 · 单局最高 ${row.best.toFixed(2)} 分`
    },
    me: (/** @type {gameScoreRankingPage} */ page) => page.meRank !== null
        ? `我的排名：#${page.meRank} · ${page.me?.profile?.name || '匿名用户'}` : '我的排名：未上榜',
}

/**
 * @typedef {object} grksFinalMessage
 * @property {string} text 完整消息文本
 * @property {buttonCommandObject[][]} button 当前可用指令
 * @property {MessageParts['image']} [image] 可用的渲染图片
 *
 * @typedef {object} grksViewMessageOptions
 * @property {grksKnownData} data 已公开的题目数据
 * @property {boolean} [orderKnown] 是否公开成绩位置
 * @property {number} [hintCount] 已使用提示条数
 * @property {string} prefix 命令前缀
 * @property {number | null} [answerRks] 结算答案
 * @property {boolean} [revealAll] 是否已结算
 * @property {'ans' | 'cancel'} [exitCommand] 退出指令
 * @property {grksGuessEntry[]} [history] 当前视角的猜测记录
 * @property {string} [playerId] 标题玩家标识
 * @property {boolean} [giver] 是否为提示方视角
 * @property {import('../../apps/grks/soloRender.js').grksGiverKnown} [known] 提示方视角下对手已看到的部分
 * @property {{question: grksViewMessageOptions, hint: grksViewMessageOptions}} [matchPanels] 匹配模式的题目与提示面板
 *
 * @typedef {object} grksMatchQueueMessageOptions
 * @property {number} timeout 匹配池等待上限秒数
 *
 * @typedef {object} grksMatchMenuOptions
 * @property {'hint' | 'answer'} stage 当前阶段
 * @property {boolean} settled 是否结算
 * @property {boolean} hinted 本轮是否已选择提示
 * @property {boolean} guessed 本轮是否已回答
 * @property {boolean[]} knownRecords 已公开的自身成绩位置
 * @property {boolean} knownInfo 是否已公开自身统计与课题分
 * @property {'' | 'histogram' | 'range'} knownSheetType 已公开的自身统计图
 *
 * @typedef {object} grksMatchViewOptions
 * @property {string} id 房间编号
 * @property {'red' | 'blue'} team 当前玩家阵营
 * @property {string} opponent 对手名称
 * @property {number} turn 当前回合
 * @property {number} maxTurns 回合上限
 * @property {'hint' | 'answer'} stage 当前阶段
 * @property {boolean} settled 是否已结算
 * @property {string} notice 阶段通知
 * @property {boolean} hinted 本方是否选择提示
 * @property {boolean} guessed 本方是否回答
 * @property {boolean} opponentHinted 对方是否选择提示
 * @property {boolean} opponentGuessed 对方是否回答
 * @property {boolean} error 是否发生处理错误
 * @property {string[]} result 结算结果
 * @property {string} prefix 命令前缀
 * @property {number} seconds 阶段时限
 * @property {number} tolerance 答案容差
 *
 * @typedef {object} grksHintSummaryOptions
 * @property {'record' | 'info' | 'sheet'} type 提示类型
 * @property {number[]} indices 本次公开的成绩索引
 * @property {boolean} orderKnown 是否公开成绩位置
 * @property {'' | 'histogram' | 'range'} sheetKind 已公开的统计图
 * @property {boolean} orderRevealed 是否在本次公开成绩顺序
 *
 * @typedef {object} grksCorrectMessageOptions
 * @property {string} rks 正确答案
 * @property {string} guess 本次回答
 * @property {number} tolerance 容差
 * @property {string} points 本局积分
 * @property {number} hints 提示次数
 */

export const grksViewWords = {
    anonymous: '？？？',
    waitingHint: '等待提示',
    unanswered: '—',
    historyTitle: '猜测记录',
    /** @param {number} answered */
    historyMeta: (answered) => `已回答 ${answered} / 10 次`,
    /** @param {string} hint @param {boolean} [giver] */
    historyHint: (hint, giver = false) => `${giver ? '已给提示' : '提示'}：${hint}`,
    /** @param {string} answer @param {boolean} [giver] */
    historyAnswer: (answer, giver = false) => `${giver ? '对手答' : '答'} ${answer}`,
    giver: {
        title: '提示者视角',
        /** @param {string} slot */
        slotHidden: (slot) => `未向对手公开 · ${slot}`,
        hiddenStats: '统计与课题分尚未向对手公开',
        hiddenSheet: '直方图尚未向对手公开',
        sheetExclusive: '直方图与上下界仅可选择一种',
        historyTitle: '对手猜测记录',
        /** @param {number} answered */
        historyMeta: (answered) => `对手已回答 ${answered} / 10 次`,
    },
    guessResult: {
        pending: '待回答', correct: '正确', wrong: '错误',
        timeout: '超时放弃', abandoned: '已放弃', empty: '未开始',
    },
    slotName: (/** @type {number} */ index) => index < 3 ? `P${index + 1}` : `B${index - 2}`,
    date: (/** @type {number | undefined} */ timestamp) => {
        const date = typeof timestamp === 'number' && Number.isFinite(timestamp) ? new Date(timestamp) : new Date()
        const pad = (/** @type {number} */ value) => String(value).padStart(2, '0')
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    },
    answerRks: (/** @type {number | null | undefined} */ value) =>
        typeof value === 'number' && Number.isFinite(value) ? value.toFixed(4) : '----',
    recordRks: (/** @type {number | null} */ value) => value === null ? '???' : value.toFixed(2),
    tickRks: (/** @type {number} */ value) => value.toFixed(2),
    /** @param {number | null | undefined} value @returns {string} */
    answer(value) {
        return value === null || value === undefined ? grksViewWords.unanswered : String(value)
    },
}

/** @param {grksMatchMenuOptions | 'queue'} [state] @returns {buttonCommandObject[][]} */
function grksMatchButtons(state) {
    return state === 'queue' ? menus.grksQueue() : state ? menus.grksMatch(state) : menus.grksHome()
}


/**
 * @description apps/grks/match.js
 */
export const grksMatchMessages = {
    join: {
        incomplete: (/** @type {number} */ min) => ({ text: `匹配需要完整 P3 和 B27，且至少有 ${min} 条有效成绩，请更新存档后重试。`, button: menus.grksHome() }),
        /** @param {string} prefix @param {grksMatchMenuOptions | 'queue'} [state] */
        alreadyInMatch: (prefix, state) => ({ text: `你已在对局中，发送 ${prefix} cancel 可退出`, button: grksMatchButtons(state) }),
        noSession: () => ({ text: '无法识别当前会话，请稍后重试', button: menus.grksHome() }),
        noPuzzle: () => ({ text: '题库无法为双方各分配一份不同的 B30 并避开对方存档，本次匹配已取消。', button: menus.grksHome() }),
        soloGame: (/** @type {string} */ prefix) => ({ text: `当前会话还有进行中的单机对局，先发送 ${prefix} ans 结束再匹配吧！`, button: menus.grksSolo() }),
        /** @param {number} count @param {grksMatchQueueMessageOptions} rules @param {string} prefix */
        joined: (count, rules, prefix) =>
            ({ text: `正在匹配（当前排队 ${count} 人）\n优先选择匹配场次差最小的跨会话对手，再比较答题正确率差；正确率为答对次数 ÷ 已结算回答轮次，回答超时计错。无样本时不计算正确率差，同条件按等待先后配对。无差值门槛，入池等待 ${rules.timeout}s 后自动退出。\n匹配成功后通知双方进入提示回合；发送 ${prefix} cancel 可取消。`, button: menus.grksQueue() }),
        timedOut: (/** @type {number} */ seconds) => ({ text: `本次匹配等待已满 ${seconds}s，已自动退出匹配池，可重新开始单机或匹配。`, button: menus.grksHome() }),
    },
    hint: {
        wrongStage: (/** @type {grksMatchMenuOptions | 'queue'} */ state) => ({ text: '当前是回答回合，不能再选择提示。', button: grksMatchButtons(state) }),
        invalidHint: (/** @type {grksMatchMenuOptions | 'queue'} */ state) => ({ text: '提示参数不合法或已公开。可选 P1-P3、B1-B27；统计和课题信息各只能提示一次。', button: grksMatchButtons(state) }),
        noMatch: (/** @type {string} */ prefix) => ({ text: `当前没有匹配对局，发送 ${prefix} match 加入匹配池`, button: menus.grksHome() }),
        alreadyHinted: (/** @type {grksMatchMenuOptions | 'queue'} */ state) => ({ text: '本轮提示已锁定，等待双方选择完毕后统一公布。', button: grksMatchButtons(state) }),
        /**
         * 提示锁定后的文字确认。
         *
         * 提示方视角的图片已经随“进入提示回合”的那条消息一起发出，这里不再重复发图，
         * 只告诉提示者本轮提示已经生效、正在等对手选择。
         * @param {grksMatchViewOptions} data @param {grksMatchMenuOptions} state
         */
        locked: (data, state) => ({
            text: [
                grksMatchWords.giver(data.team),
                grksMatchWords.room(data.id, data.team, data.opponent, data.turn, data.maxTurns),
                data.notice,
                grksMatchWords.progress(data.hinted, data.guessed, data.opponentHinted, data.opponentGuessed),
            ].filter(Boolean).join('\n'),
            button: menus.grksMatch(state),
        }),
    },
    guess: {
        wrongStage: (/** @type {grksMatchMenuOptions | 'queue'} */ state) => ({ text: '当前是提示回合，双方选择完毕并公布提示后才能作答。', button: grksMatchButtons(state) }),
        staleTurn: (/** @type {grksMatchMenuOptions | 'queue'} */ state) => ({ text: '提交时该回合或阶段已结束，请根据最新状态重新操作。', button: grksMatchButtons(state) }),
        ended: () => ({ text: '对局已结束', button: menus.grksHome() }),
        /** @param {string} prefix @param {grksMatchMenuOptions | 'queue'} state */
        invalidValue: (prefix, state) => ({ text: `请输入 0~99 的数值，例如：${prefix} 15.25`, button: grksMatchButtons(state) }),
        alreadyGuessed: (/** @type {grksMatchMenuOptions | 'queue'} */ state) => ({ text: '本回合已经提交过猜测了，等待本回合结算', button: grksMatchButtons(state) }),
    },
    cancel: {
        leftQueue: () => ({ text: '已退出匹配池', button: menus.grksHome() }),
    },
    /** @param {grksViewMessageOptions} options @param {grksMatchViewOptions} data @param {grksMatchMenuOptions} state @returns {grksFinalMessage} */
    view(options, data, state) {
        const text = [
            options.giver ? grksMatchWords.giver(data.team) : '',
            grksMatchWords.room(data.id, data.team, data.opponent, data.turn, data.maxTurns),
            grksMatchWords.stage(data.stage, data.settled),
            data.settled ? '' : data.notice,
            grksMatchWords.progress(data.hinted, data.guessed, data.opponentHinted, data.opponentGuessed),
            data.error ? grksMatchWords.failed : data.result.join('\n'),
            grksMatchWords.commands(data.prefix, data.seconds, data.tolerance, data.maxTurns),
        ].filter(Boolean).join('\n')
        return { text, button: menus.grksMatch(state) }
    },
}

export const grksMatchWords = {
    started: '匹配成功，双方进入提示回合，各选择一次提示喵！',
    hintsPublished: '提示公布！请猜测喵！',
    nextRound: (/** @type {number} */ turn) => `第 ${turn} 轮双方均未猜中，进入下一轮提示回合喵。`,
    failed: '房间处理失败，已停止对局；积分可能未完整保存，请联系管理员查看日志。',
    answerTimeout: '回答超时喵...未回答者视为放弃对局！',
    correct: '本回合猜测已结算喵',
    hintLimit: '已完成 10 次提示及回答，双方均未猜中，判为平局喵',
    quit: (/** @type {string} */ name) => `${name} 主动退出，判负喵`,
    settlement: (/** @type {string} */ reason) => `猜 RKS 匹配结束：${reason}`,
    room: (/** @type {string} */ id, /** @type {'red'|'blue'} */ team, /** @type {string} */ opponent, /** @type {number} */ turn, /** @type {number} */ maxTurns) =>
        `房间 ${id} · 第 ${turn}/${maxTurns} 轮\n你是${team === 'red' ? '红方' : '蓝方'}`,
    stage: (/** @type {'hint'|'answer'} */ stage, /** @type {boolean} */ settled) => settled ? '当前阶段：回合结束喵'
        : stage === 'hint' ? '提示回合：请选择你要给出的提示喵。'
            : '回答回合：提示已公布，等待你的猜测喵。',
    opponent: (/** @type {'red'|'blue'} */ team) => `${team === 'red' ? '红方视角 · 蓝方' : '蓝方视角 · 红方'} B30`,
    giver: (/** @type {'red'|'blue'} */ team) => `${team === 'red' ? '红方' : '蓝方'} · 提示者视角`,
    /** @param {string} hint 本次锁定的提示说明 */
    hintLocked: (hint) => `本方提示已锁定：${hint}。等待对手选择提示，双方选择完毕后统一公布并进入回答回合。`,
    progress: (/** @type {boolean} */ hinted, /** @type {boolean} */ guessed, /** @type {boolean} */ opponentHinted, /** @type {boolean} */ opponentGuessed) =>
        `本方：${hinted ? '已选提示' : '未选提示'} / ${guessed ? '已提交猜测' : '未提交猜测'}\n对方：${opponentHinted ? '已选提示' : '未选提示'} / ${opponentGuessed ? '已提交猜测' : '未提交猜测'}`,
    commands: (/** @type {string} */ prefix, /** @type {number} */ seconds, /** @type {number} */ tolerance, /** @type {number} */ maxTurns) =>
        `每阶段 ${seconds}s，容差 ±${tolerance}。提示：${prefix} hint B7 / hint 3 range / hint 4\n猜测：${prefix} 15.25；退出判负：${prefix} cancel\n最多 ${maxTurns} 次提示，最后一次回答后仍无人猜中则平局。回答超时即放弃；阶段结束时向双方最新会话各发送一次消息。`,
    result: (/** @type {'red'|'blue'} */ team, /** @type {string} */ name, /** @type {'win'|'loss'|'draw'} */ result, /** @type {string} */ points, /** @type {string} */ answer) =>
        `${team === 'red' ? '红方' : '蓝方'} ${name}：${result === 'win' ? '胜' : result === 'loss' ? '负' : '平'}，${points} 分，自己的答案 ${answer}`,
}

/**
 * @description apps/grks/solo.js
 */
export const grksSoloWords = {
    opened: (/** @type {{cd: number, prefix: string, limit: number}} */ data) => [
        '猜 RKS 开始！房间内所有人都可以猜，猜错时系统会自动给出下一条提示。',
        `全房间共 ${data.limit} 次猜测机会，最后一次猜错立即判负。`,
        `猜测：${data.prefix} <数值>　放弃：${data.prefix} ans`,
        `回答冷却 ${data.cd}s（按玩家独立计算），提示冷却 ${data.cd}s（按房间计算）`,
    ].join('\n'),
    wrong: (/** @type {{hintGiven: boolean, hintWait: number, hintCount: number, cd: number, prefix: string}} */ data) => [
        '不是这个值',
        data.hintGiven ? `系统已给出第 ${data.hintCount} 条提示`
            : data.hintWait > 0 ? `提示冷却中，剩余 ${data.hintWait}s，本次未给出新提示` : '本局提示已全部公开',
        `回答冷却 ${data.cd}s 后可再次回答：${data.prefix} <数值>`,
    ].join('\n'),
    correct: (/** @type {grksCorrectMessageOptions} */ data) =>
        `猜对了！答案 ${data.rks}，你猜 ${data.guess}（容差 ±${data.tolerance}）\n本局得分：${data.points} 分（提示 ${data.hints} 条）`,
    answer: (/** @type {string} */ reason, /** @type {grksViewMessageOptions} */ options) =>
        `${reason}\n正确答案：${grksViewWords.answerRks(options.answerRks)}\n本局提示 ${options.hintCount} 条`,
    timeout: (/** @type {number} */ seconds) => `超过 ${seconds}s 没有新的回答，本局结束`,
    abandoned: '本局已放弃',
    failed: (/** @type {number} */ limit) => `${limit} 次猜测均未猜中，本局判负`,
}

/**
 * @description apps/grks/grksClass.js
 * @satisfies {wordsClass}
 */
export const grksClassWords = {
    hint: {
        /** @param {grksHintSummaryOptions} data @returns {string} */
        summary(data) {
            let text
            if (data.type === 'record') {
                text = data.orderKnown
                    ? `公开 ${data.indices.map(grksViewWords.slotName).join(' / ')}`
                    : `公开随机成绩 ${data.indices.length} 条`
            } else if (data.type === 'info') {
                text = '存档统计与课题分'
            } else {
                text = data.sheetKind === 'histogram' ? '等效 RKS 直方图' : '等效 RKS 上下界'
            }
            return data.orderRevealed ? `${text}；公开成绩顺序` : text
        },
        append: (/** @type {string} */ previous, /** @type {string} */ hint) => `${previous}；${hint}`,
        noNew: '无新增提示',
        missingHistory: '猜测记录未创建',
    },
    hintRecord: {
        noUnKnown: '抽取未知的成绩失败',
    },
    getKnownData: {
        noAnswer: '没有已知的成绩',
    }
}


/**
 * @description apps/grks/solo.js
 */
export const grksSoloMessages = {
    start: {
        banned: () => ({ text: '这里被管理员禁止使用这个功能了呐QAQ！', button: menus.grksHome() }),
        existing: (/** @type {string} */ prefix) => ({ text: `当前会话已有进行中的猜 RKS，直接发送 ${prefix} <数值> 继续猜测吧！`, button: menus.grksSolo() }),
        noArchive: (/** @type {number} */ min) => ({ text: `暂无可出题的存档：需要本地存在有效成绩不少于 ${min} 条的绑定存档`, button: menus.grksHome() }),
        drawFailed: () => ({ text: '出题失败：存档的 B30 数据不完整，请稍后再试', button: menus.grksHome() }),
        /** @param {grksViewMessageOptions} options @param {{cd: number, limit: number}} data @returns {grksFinalMessage} */
        opened(options, data) {
            const text = grksSoloWords.opened({ ...data, prefix: options.prefix })
            return { text, button: menus.grksSolo() }
        },
    },
    guess: {
        notRunning: (/** @type {string} */ prefix) => ({ text: `当前没有进行中的猜 RKS，发送 ${prefix} 开始一局吧！`, button: menus.grksHome() }),
        invalidValue: (/** @type {string} */ prefix) => ({ text: `请输入 0~99 的数值，例如：${prefix} 15.25`, button: menus.grksSolo() }),
        cooldown: (/** @type {number} */ seconds) => ({ text: `你的回答冷却中，请 ${seconds}s 后再试`, button: menus.grksSolo() }),
        /** @param {grksViewMessageOptions} options @param {{hintGiven: boolean, hintWait: number, cd: number}} data @returns {grksFinalMessage} */
        wrong(options, data) {
            const text = grksSoloWords.wrong({ ...data, hintCount: options.hintCount ?? 0, prefix: options.prefix })
            return { text, button: menus.grksSolo() }
        },
    },
    reveal: {
        /** @param {grksViewMessageOptions} options @param {grksCorrectMessageOptions} data @returns {grksFinalMessage} */
        correct(options, data) {
            const text = [grksSoloWords.correct(data), grksSoloWords.answer('本局已结算', options)].join('\n')
            return { text, button: menus.grksHome() }
        },
        /** @param {grksViewMessageOptions} options @param {number} seconds @returns {grksFinalMessage} */
        timeout(options, seconds) {
            const text = grksSoloWords.answer(grksSoloWords.timeout(seconds), options)
            return { text, button: menus.grksHome() }
        },
        /** @param {grksViewMessageOptions} options @returns {grksFinalMessage} */
        abandoned(options) {
            const text = grksSoloWords.answer(grksSoloWords.abandoned, options)
            return { text, button: menus.grksHome() }
        },
        /** @param {grksViewMessageOptions} options @param {number} limit @returns {grksFinalMessage} */
        failed(options, limit) {
            const text = grksSoloWords.answer(grksSoloWords.failed(limit), options)
            return { text, button: menus.grksHome() }
        },
    },
}

/** model/game/grks/hints.js */
export const grksHintWords = {
    exhausted: 'B30 成绩已全部公开，可继续猜测或放弃。',
    recordsHeader: '本次公开的成绩：',
    positionHidden: '（位置尚未公开）',
    recordLine: (/** @type {string} */ position, /** @type {string} */ rank, /** @type {string} */ difficulty, /** @type {string} */ song, /** @type {number} */ score, /** @type {string} */ acc) =>
        `${position}${rank} ${difficulty} ${song} · ${score} · ${acc}%`,
    range: (/** @type {string} */ min, /** @type {string} */ max) => `B30 单曲等效 rks 区间：${min} ~ ${max}`,
    histogramHeader: 'B30 等效 rks 分布：',
    histogramRange: (/** @type {string} */ min, /** @type {string} */ max, /** @type {string} */ average) =>
        `区间 ${min} ~ ${max}，平均 ${average}`,
    challenge: (/** @type {string} */ name, /** @type {string|number} */ level, /** @type {string|number} */ score) =>
        `课题模式：${name} ${level}（${score} 分）`,
    completionHeader: '谱面完成度：',
    statsLine: (/** @type {string} */ title, /** @type {number} */ cleared, /** @type {number} */ tot, /** @type {number} */ fc, /** @type {number} */ phi) =>
        `${title}：通关 ${cleared}/${tot} · FC ${fc} · φ ${phi}`,
    totalLine: (/** @type {number} */ cleared, /** @type {number} */ tot, /** @type {number} */ fc, /** @type {number} */ phi) =>
        `合计：通关 ${cleared}/${tot} · FC ${fc} · φ ${phi}`,
    revealed: (/** @type {number} */ count, /** @type {number} */ total) => `已公开 ${count}/${total} 个槽位`,
}
