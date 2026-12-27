import { grksMessages as base, grksSoloMessages as solo, grksMatchMessages as match, grksRankingWords } from '../message/grks.js'
import { menus } from '../message/menus.js'
import { gameScoreMessages } from '../message/games/score.js'
import { isUsableImage } from '../game/grks/renderResult.js'
/** @import { botEvent } from '../../components/baseClass.js' */
/** @import { gameScoreRankingPage } from '../game/gameScore/index.js' */
/** @import { grksRankingView, grksFinalMessage, grksViewMessageOptions } from '../message/grks.js' */

export const grksMessages = {
    ...base,
    rankList: {
        ...base.rankList,
        /** @param {botEvent} e @param {gameScoreRankingPage} page @returns {Promise<grksFinalMessage>} */
        async result(e, page) {
            const { averageHints, winRate } = await import('../game/gameScore/ranking.js')
            const { ANONYMOUS_PLAYER_PROFILE, resolveRankingProfiles } = await import('../game/gameScore/profile.js')
            page = await resolveRankingProfiles(page)
            /** @type {grksRankingView} */
            const view = {
                title: page.title,
                pageText: grksRankingWords.page(page),
                metricTitle: gameScoreMessages.kind[page.kind],
                rows: page.items.map((row, index) => ({
                    rank: (page.page - 1) * page.pageSize + index + 1,
                    name: row.profile?.name || ANONYMOUS_PLAYER_PROFILE.name,
                    avatar: row.profile?.avatar || ANONYMOUS_PLAYER_PROFILE.avatar,
                    me: row.userId === page.meId,
                    metric: grksRankingWords.metric(row, page.kind, averageHints(row), winRate(row)),
                    detail: grksRankingWords.detail(row, page.kind),
                })),
                emptyText: page.kind === 'accuracy' ? gameScoreMessages.empty.accuracy(page.minPlays)
                    : page.kind === 'winRate' ? gameScoreMessages.empty.winRate(page.minPlays) : gameScoreMessages.empty.score,
                footer: grksRankingWords.me(page),
            }
            const button = menus.grksRanking(page)
            const { default: logger } = await import('../../components/Logger.js')
            /** @type {unknown} */
            let image = null
            try {
                const { default: picmodle } = await import('./picmodle.js')
                image = await picmodle.grksRanking(e, view)
            } catch (error) {
                logger.warn('[phi-plugin][grks] 积分榜渲染失败，改为文字', error)
            }
            if (isUsableImage(image)) return { image, text: [page.title, view.pageText].join('\n'), button }
            if (typeof image === 'string') logger.warn(`[phi-plugin][grks] 积分榜渲染失败：${image}`)
            return { text: page.text, button }
        },
    },
}

/** @param {botEvent} e @param {grksViewMessageOptions} options @param {string} footnote @returns {Promise<Pick<grksFinalMessage, 'text' | 'image'>>} */
async function renderGrksView(e, options, footnote) {
    const { grksSoloRender } = await import('../../apps/grks/soloRender.js')
    const giver = options.matchPanels?.hint ?? options
    const view = options.giver
        ? grksSoloRender.buildGiverView({
            data: giver.data, known: giver.known || { records: [], info: false, sheetKind: '' },
            footnote, answerRks: giver.answerRks, history: giver.history,
            playerId: giver.playerId, prefix: giver.prefix,
        })
        : grksSoloRender.buildView({
            data: options.data, orderKnown: options.orderKnown === true, footnote,
            answerRks: options.answerRks, revealAll: options.revealAll, history: options.history,
        })
    if (options.playerId && !options.giver) view.header.playerId = options.playerId
    if (options.matchPanels) {
        const question = grksSoloRender.buildView({
            data: options.matchPanels.question.data,
            orderKnown: options.matchPanels.question.orderKnown === true,
            footnote, answerRks: options.matchPanels.question.answerRks,
            revealAll: options.matchPanels.question.revealAll,
            history: options.matchPanels.question.history,
        })
        question.header.playerId = options.matchPanels.question.playerId || question.header.playerId
        const hint = grksSoloRender.buildGiverView({
            data: options.matchPanels.hint.data,
            known: options.matchPanels.hint.known || { records: [], info: false, sheetKind: '' },
            footnote, answerRks: options.matchPanels.hint.answerRks,
            history: options.matchPanels.hint.history,
            playerId: options.matchPanels.hint.playerId,
            prefix: options.matchPanels.hint.prefix,
        })
        view.panels = [
            { ...question, panelTitle: '题目部分 · 对方公布的提示' },
            { ...hint, panelTitle: '提示部分 · 自己可以公布的提示' },
        ]
        view.match = true
    }
    const { default: picmodle } = await import('./picmodle.js')
    return { image: await picmodle.grks(e, view), text: footnote }
}

/**
 * @template {Array<object | number>} Args
 * @param {(options: grksViewMessageOptions, ...args: Args) => grksFinalMessage} create
 */
function withView(create) {
    /** @param {botEvent} e @param {grksViewMessageOptions} options @param {Args} args */
    return async (e, options, ...args) => {
        const message = create(options, ...args)
        return { ...message, ...await renderGrksView(e, options, message.text) }
    }
}

export const grksMatchMessages = { ...match, view: withView(match.view) }
export const grksSoloMessages = {
    ...solo,
    start: { ...solo.start, opened: withView(solo.start.opened) },
    guess: { ...solo.guess, wrong: withView(solo.guess.wrong) },
    reveal: {
        correct: withView(solo.reveal.correct),
        timeout: withView(solo.reveal.timeout),
        abandoned: withView(solo.reveal.abandoned),
        failed: withView(solo.reveal.failed),
    },
}
