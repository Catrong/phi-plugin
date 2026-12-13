import Save from '../model/save/Save.js'
import fCompute from '../model/game/fCompute.js'
import getInfo from '../model/game/getInfo.js'
import getRksRank from '../model/game/getRksRank.js'
import getSave from '../model/save/getSave.js'
import send from '../model/render/send.js'
import picmodle from '../model/render/picmodle.js'
import Config from '../components/Config.js'
import getBanGroup from '../model/user/getBanGroup.js';
import makeRequest from '../model/api/makeRequest.js'
import saveHistory from '../model/save/saveHistory.js'
import phiPluginBase from '../components/baseClass.js'
import { canUseApi } from '../model/user/apiPermission.js';
import logger from '../components/Logger.js'
import platform from '../components/platform/index.js'
import { UserCredentials } from '../model/user/userCredentials.js'
import { sendMessage } from '../model/render/message.js'
import { rankListMessages } from '../model/render/messages.js'

/**@import {botEvent} from '../components/baseClass.js' */

export class phiRankList extends phiPluginBase {

    constructor() {
        super({
            name: 'phi-rankList',
            event: 'message',
            priority: 1000,
            dsc: 'phigros rks 排行榜',
            rule: [
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})(\\s*)(排行榜|ranklist).*$`,
                    fnc: 'rankList'
                },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})(\\s*)(查询排名|rankfind).*$`,
                    fnc: 'rankfind'
                }
                // {
                //     reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})(\\s*)(封神榜|godlist)$`,
                //     fnc: 'godList'
                // }
            ]

        })
    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async rankList(e) {

        if (await getBanGroup.get(e, 'rankList')) {
            sendMessage(e, rankListMessages.rankList.banned, { at: true })
            return false
        }



        if (await canUseApi(e)) {
            const credentials = UserCredentials.fromEvent(e)
            let data = {
                Title: "RankingScore排行榜",
                totDataNum: 0,
                BotNick: platform.getBotNickname(e),
                /** @type {rankingListObject[]} */
                users: [],
                me: {},
            }
            /**请求的排名 */
            let msg = e.msg.match(/\d+/)
            const api_ranklist = msg
                ? await makeRequest.getRanklistRank({ request_rank: Number(msg[0]) }, { event: e })
                : await credentials.getRanklistUser()
            if (api_ranklist) {
                data.totDataNum = api_ranklist.totDataNum;
                for (let item of api_ranklist.users) {
                    data.users.push({ ...await makeSmallLine(item), index: item.index, me: item.me })
                }
                data.me = await makeLargeLine(new Save(api_ranklist.me.save), new saveHistory(api_ranklist.me.history), e)
                sendMessage(e, rankListMessages.rankList.finalMessage(await picmodle.common(e, 'rankingList', data), data.totDataNum), { at: true })
                return true
            }
        }
        let data = {
            Title: "RankingScore排行榜",
            totDataNum: 0,
            BotNick: platform.getBotNickname(e),
            /** @type {rankingListObject[]} */
            users: [],
            me: {},
        }
        /**请求的排名 */
        let msg = e.msg.match(/\d+/)
        let rankNum = 0
        /** @type {Awaited<ReturnType<typeof send.getsave_result>>} */
        let currentSaveResult = false
        data.totDataNum = await getRksRank.getAllRank()

        if (msg) {
            rankNum = Math.max(Math.min(Number(msg[0]), data.totDataNum), 1) - 1
        } else {
            currentSaveResult = await send.getsave_result(e)
            const { save } = currentSaveResult || {}
            if (!save) {
                return true
            }
            let sessionToken = save.getSessionToken()
            rankNum = await getRksRank.getUserRank(sessionToken)
        }

        /**展示的用户数据 */
        let list = []
        let myTk = ''
        if (rankNum < 2) {
            list = await getRksRank.getRankUser(0, 5)
            myTk = list[rankNum]
        } else {
            list = await getRksRank.getRankUser(rankNum - 2, rankNum + 3)
            myTk = list[2]
        }


        for (let index = 0; index < Math.max(list.length, 5); index++) {
            if (index >= list.length) {
                data.users.push({ playerId: '无效用户', index: index + rankNum - 2 })
                continue
            }
            let item = list[index]
            let sessionToken = item
            const current = currentSaveResult && currentSaveResult.save.getSessionToken() === sessionToken ? currentSaveResult : null
            const save = current?.save ?? await getSave.getSaveBySessionToken(sessionToken)
            if (!save) {
                data.users.push({ playerId: '无效用户', index: index + rankNum - 2 })
                getRksRank.delUserRks(sessionToken)
            } else {
                data.users.push({ ...await makeSmallLine(save), index: Math.max(index + rankNum - 1, index + 1), me: myTk === save.getSessionToken() })
                if (myTk === sessionToken) {
                    const history = current?.history ?? await getSave.getHistoryBySessionToken(save.getSessionToken())
                    data.me = await makeLargeLine(save, history, e)
                }
            }
        }

        sendMessage(e, rankListMessages.rankList.finalMessage(await picmodle.common(e, 'rankingList', data), data.totDataNum), { at: true })
    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async rankfind(e) {
        if (await getBanGroup.get(e, 'rankList')) {
            sendMessage(e, rankListMessages.rankfind.banned, { at: true })
            return false
        }

        let rks = Number(e.msg.replace(/^[#/]?.*?rankfind/, '').match(/\d+(.\d+)?/)?.[0])
        if (!rks) {
            sendMessage(e, rankListMessages.rankfind.specifyRks(), { at: true })
            return false
        }

        if (await canUseApi(e, 'scoreStatistics')) {
            const res = await makeRequest.getRanklistRks({ request_rks: rks }, { event: e })
            if (res) {
                sendMessage(e, rankListMessages.rankfind.rankAbove(res.rksRank, res.totNum, rks), { at: true })
                return true
            }
        }

        let totDataNum = await getRksRank.getAllRank()

        let rank = await getRksRank.getRankByRks(rks)

        sendMessage(e, rankListMessages.rankfind.rankAboveOrEqual(totDataNum, rank, rks), { at: true })

        return true
    }


    // /**
    //  * 
    //  * @param {botEvent} e 
    //  * @returns 
    //  */
    // async godList(e) {

    //     if (await getBanGroup.get(e, 'godList')) {
    //         send.send_with_At(e, '这里被管理员禁止使用这个功能了呐QAQ！')
    //         return false
    //     }

    //     let plugin_data = await getNotes.getPluginData(e.user_id)
    //     let data = {
    //         Title: "封神榜",
    //         totDataNum: 0,
    //         BotNick: Bot.nickname,
    //         users: [],
    //         background: getInfo.getill(getInfo.illlist[Number((Math.random() * (getInfo.illlist.length - 1)).toFixed(0))], 'blur'),
    //         theme: plugin_data?.plugin_data?.theme || 'star',
    //     }

    //     if (!list) {
    //         data.totDataNum = 0
    //         send.send_with_At(e, await picmodle.common(e, 'rankingList', data))
    //         return true
    //     }

    //     data.totDataNum = list.length

    //     for (let i = 0; i < list.length; i++) {
    //         try {
    //             let godRecord = new PhigrosUser(list[i].match(/[a-zA-Z0-9]{25}/)[0])
    //             await godRecord.buildRecord()
    //             let god = new Save(godRecord, true)
    //             await god.init()
    //             data.users.push(await makeLargeLine(god))
    //             data.users[data.users.length].index = i
    //         } catch (e) { }
    //     }
    //     send.send_with_At(e, await picmodle.common(e, 'rankingList', data))
    // }
}

/**
 * 创建一个详细对象
 * @param {Save} save 
 * @param {saveHistory} history
 * @param {botEvent} e
 */
async function makeLargeLine(save, history, e) {
    if (!save) {
        return {
            playerId: "无效用户"
        }
    }


    let lineData = history.getRksAndDataLine()
    lineData.rks_date.forEach((item, index) => {
        // @ts-ignore
        item = fCompute.formatDateToNow(item)
        lineData.rks_date[index] = item
    });
    /**
     * @type {{ ChallengeMode: number; ChallengeModeRank: number; date: string; }[]}
     */
    let clgHistory = []
    /**v4 历史：dateValue 实例 */
    const challengeModeHistory = Array.isArray(history.challengeModeRank?.data) ? history.challengeModeRank.data : []
    challengeModeHistory.forEach((item, index, array) => {
        const value = item[1]
        if (!index || value != array[index - 1][1]) {
            clgHistory.push({
                ChallengeMode: Math.floor(value / 100),
                ChallengeModeRank: value % 100,
                date: fCompute.formatDateToNow(item[0])
            })
        }
    })
    let b30Data = await save.getB19(e, 33)
    let b30list = {
        P3: {
            title: 'Perfect 3',
            list: b30Data.phi
        },
        B3: {
            title: 'Best 3',
            list: b30Data.b19_list.slice(0, 3)
        },
        F3: {
            title: 'Floor 3',
            list: b30Data.b19_list.slice(24, 27)
        },
        L3: {
            title: 'Overflow 3',
            list: b30Data.b19_list.slice(27, 30)
        }
    }
    let money = save.gameProgress.money
    return {
        backgroundurl: getInfo.getBackground(save?.gameuser?.background),
        avatar: getInfo.idgetavatar(save.saveInfo.summary.avatar) || 'Introduction',
        playerId: fCompute.convertRichText(save.saveInfo.PlayerId),
        rks: save.saveInfo.summary.rankingScore || 0,
        ChallengeMode: Math.floor(save.saveInfo.summary.challengeModeRank / 100),
        ChallengeModeRank: save.saveInfo.summary.challengeModeRank % 100,
        updated: fCompute.formatDate(save.saveInfo.modifiedAt.iso),
        selfIntro: fCompute.convertRichText(save?.gameuser?.selfIntro),
        rks_history: lineData.rks_history,
        rks_range: lineData.rks_range,
        created: fCompute.formatDate(save.saveInfo.createdAt),
        data: `${money[4] ? `${money[4]}PiB ` : ''}${money[3] ? `${money[3]}TiB ` : ''}${money[2] ? `${money[2]}GiB ` : ''}${money[1] ? `${money[1]}MiB ` : ''}${money[0] ? `${money[0]}KiB ` : ''}`,
        rks_date: lineData.rks_date,
        b30list: b30list,
        clg_list: clgHistory,
    }
}

/**
 * @typedef {Object} rankingListObject
 * @property {string} playerId
 * @property {string} [backgroundurl]
 * @property {string} [avatar]
 * @property {number} [rks]
 * @property {number} [ChallengeMode]
 * @property {number} [ChallengeModeRank]
 * @property {string} [updated] 存档更新日期，API 返回的用户可能没有该字段
 * @property {boolean} [me]
 * @property {number} index
 */

/**
 * 创建一个简略对象
 * @param {Save | import('../model/api/makeRequest.js').UserItem} save 
 */
async function makeSmallLine(save) {
    if (!save) {
        return {
            playerId: "无效用户",
        }
    }
    /* 存档更新时间：只有本地存档带 updatedAt，API 返回的用户列表没有 */
    const updatedAt = save.saveInfo.summary.updatedAt
    return {
        backgroundurl: getInfo.getBackground(save?.gameuser?.background),
        avatar: getInfo.idgetavatar(save.saveInfo.summary.avatar || ''),
        playerId: fCompute.convertRichText(save.saveInfo.PlayerId),
        rks: save.saveInfo.summary.rankingScore,
        ChallengeMode: Math.floor(save.saveInfo.summary.challengeModeRank / 100),
        ChallengeModeRank: save.saveInfo.summary.challengeModeRank % 100,
        updated: updatedAt ? fCompute.formatDate(updatedAt, 'YYYY/MM/DD') : '',
    }
}
