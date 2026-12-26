import Config from '../../components/Config.js'
import logger from '../../components/Logger.js'
import Version from '../../components/Version.js'
import PhigrosUser from '../../lib/PhigrosUser.js'
import { canUseApi } from '../user/apiPermission.js'
import { Level, LevelNum } from '../game/constNum.js'
import { checkSaveRecord, checkSaveSummary, fallbackSongLimits } from '../game/songLimits.js'
import fCompute from '../game/fCompute.js'
import getInfo from '../game/getInfo.js'
import getRksRank from '../game/getRksRank.js'
import makeRequest from '../api/makeRequest.js'
import { localAvgSnapshot, lookupAvgRange, lookupPhiStats } from '../api/avgSnapshot.js'
import LevelRecordInfo from '../game/LevelRecordInfo.js'
import { buildPool, minUpRks as coreMinUpRks, suggest as coreSuggest } from '../game/phi-core/index.js'


/**
 * @param {{ id: string, rank: string, acc: number, accAvg?: string | number, accKind?: string }[]} cards
 * @param {Parameters<typeof lookupAvgRange>[0]} groups
 * @param {number} rks
 * @param {boolean} mixed
 * @param {boolean} [raw]
 */
export function applyAllAverages(cards, groups, rks, mixed, raw = false) {
    const { baseRange, upperRange } = averageRanges(rks)
    const first = lookupAvgRange(groups, baseRange)
    if (!first && !mixed) throw new Error('avg-getAllSongAccAvg failed')
    const passed = cards.slice(0, 27).every(card => {
        if (card.rank === 'LEGACY') return true
        const avg = first?.[card.id]?.[card.rank]?.[0]
        return avg == null || card.acc >= avg
    })
    const second = mixed || passed ? lookupAvgRange(groups, upperRange) : undefined
    if (!first && !second) throw new Error('avg-getAllSongAccAvg failed')

    /** @param {number | undefined} value */
    const format = value => value == null ? '—' : `${value.toFixed(4)}%`
    for (const [index, card] of cards.entries()) {
        if (card.rank === 'LEGACY') continue
        const base = first?.[card.id]?.[card.rank]?.[0]
        const upper = second?.[card.id]?.[card.rank]?.[0]
        const useUpper = upper != null && (passed || base == null)
        const avg = useUpper ? upper : base
        if (avg == null || (!mixed && passed && index >= 27 && !useUpper)) continue
        card.accKind = useUpper
            ? (card.acc < avg ? 'Hyper' : 'Finished')
            : (card.acc < avg ? 'Lower' : 'Higher')
        card.accAvg = raw ? avg : mixed
            ? `Avg: ${format(base)} / ${format(upper)}`
            : `Avg: ${format(avg)}`
    }
    return passed
}

/** @param {number} rks */
function averageRanges(rks) {
    const start = Math.floor((rks - 0.05) / 0.05)
    const end = (rks + 0.05) / 0.05
    return {
        baseRange: { minRks: start * 0.05, maxRks: Math.floor(end) * 0.05 },
        upperRange: { minRks: (start + 2) * 0.05, maxRks: (Math.ceil(end) + 2) * 0.05 },
    }
}

/** @param {'red'|'gold'|'blue'|'green'} [color] */
function topColor(color) {
    return color === 'red' ? 'Lower' : color === 'gold' ? 'Higher' : color === 'blue' ? 'Hyper' : 'Finished'
}

/**
 * @param {({difficulty:number, accAvg?:string|number, accKind?:string}|undefined)[]} cards
 * @param {Parameters<typeof lookupPhiStats>[0] | undefined} bins
 * @param {number} rks
 * @param {NonNullable<Parameters<Save['getB19']>[2]>} option
 * @param {boolean} [passed]
 */
export function applyPhiAverages(cards, bins, rks, option, passed = false) {
    if (!bins || option.avgType === 'none') return
    const { baseRange, upperRange } = averageRanges(rks)
    const mixed = option.avgType === 'mixed'
    /** @param {number | undefined} value */
    const format = value => value == null ? '—' : value.toFixed(4)
    for (const [index, card] of cards.slice(0, 3).entries()) {
        if (!card) continue
        const base = lookupPhiStats(bins, baseRange, index, card.difficulty)
        if (option.avgType === 'top') {
            if (base) {
                card.accAvg = `Top ${base.top.toFixed(2)}%`
                card.accKind = topColor(option.color)
            }
            continue
        }
        const upper = mixed || passed ? lookupPhiStats(bins, upperRange, index, card.difficulty) : undefined
        const useUpper = upper != null && (passed || !base)
        const avg = (useUpper ? upper : base)?.average
        if (avg == null) continue
        const b30 = option.avgType === 'b30'
        const highPair = b30 ? option.color !== 'red' && option.color !== 'gold' : useUpper
        card.accKind = highPair
            ? (card.difficulty < avg ? 'Hyper' : 'Finished')
            : (card.difficulty < avg ? 'Lower' : 'Higher')
        card.accAvg = option.avgValue ? avg : mixed
            ? `Avg: ${format(base?.average)} / ${format(upper?.average)}`
            : `${b30 ? 'BAvg' : 'Avg'}: ${format(avg)}`
    }
}

export default class Save {

    /**
     * @param {oriSave | PhigrosUser} data 
     * @param {boolean} ignore 跳过存档检查
     */
    constructor(data, ignore = false) {
        this.session = data.session
        /**是否是国际版 */
        this.global = data.global
        if ('apiId' in data) {
            this.apiId = data.apiId
        } else {
            this.apiId = undefined
        }
        /**@type {playerInfo} */
        this.playerInfo = data.playerInfo
        /**@type {saveInfo} */
        this.saveInfo = data.saveInfo
        this.saveInfo.modifiedAt.iso = new Date(this.saveInfo.modifiedAt.iso)
        /**官方存档版本号 */
        this.Recordver = data.Recordver
        this.gameProgress = data.gameProgress ? {
            /**首次运行 */
            isFirstRun: data.gameProgress.isFirstRun,
            /**过去的章节已完成 */
            legacyChapterFinished: data.gameProgress.legacyChapterFinished,
            /**已展示收藏品Tip */
            alreadyShowCollectionTip: data.gameProgress.alreadyShowCollectionTip,
            /**已展示自动解锁IN Tip */
            alreadyShowAutoUnlockINTip: data.gameProgress.alreadyShowAutoUnlockINTip,
            /**剧情完成(显示全部歌曲和课题模式入口) */
            completed: data.gameProgress.completed,
            /**？？？ */
            songUpdateInfo: data.gameProgress.songUpdateInfo,
            /**课题分 */
            challengeModeRank: data.gameProgress.challengeModeRank,
            /**data货币 */
            money: data.gameProgress.money,
            /**痉挛解锁 */
            unlockFlagOfSpasmodic: data.gameProgress.unlockFlagOfSpasmodic,
            /**Igallta解锁 */
            unlockFlagOfIgallta: data.gameProgress.unlockFlagOfIgallta,
            /**Rrhar'il解锁 */
            unlockFlagOfRrharil: data.gameProgress.unlockFlagOfRrharil,
            /**IN达到S(倒霉蛋,船,Shadow,心之所向,inferior,DESTRUCTION 3,2,1,Distorted Fate) */
            flagOfSongRecordKey: data.gameProgress.flagOfSongRecordKey,
            /**Random切片解锁 */
            randomVersionUnlocked: data.gameProgress.randomVersionUnlocked,
            /**第八章入场 */
            chapter8UnlockBegin: data.gameProgress.chapter8UnlockBegin,
            /**第八章第二阶段 */
            chapter8UnlockSecondPhase: data.gameProgress.chapter8UnlockSecondPhase,
            /**第八章通过 */
            chapter8Passed: data.gameProgress.chapter8Passed,
            /**第八章各曲目解锁 */
            chapter8SongUnlocked: data.gameProgress.chapter8SongUnlocked
        } : {
            /**@type {[number, number, number, number, number]} */
            money: [0, 0, 0, 0, 0]
        }
        this.gameuser = {
            /**user */
            name: data.gameuser?.name || '',
            /**版本 */
            version: data.gameuser?.version || '',
            /**是否展示Id */
            showPlayerId: data.gameuser?.showPlayerId || false,
            /**简介 */
            selfIntro: data.gameuser?.selfIntro || '',
            /**头像 */
            avatar: data.gameuser?.avatar || '',
            /**背景 */
            background: data.gameuser?.background || '',
        }
        const saveProblem = checkIg(this)
        if (saveProblem) {
            getRksRank.delUserRks(this.session)
            logger.error(`封禁tk ${this.session} 存档异常：${saveProblem}`)
            throw new Error(`您的存档数据异常（${saveProblem}），该 token 已禁用，如有异议请联系机器人管理员。\n${this.session}`)
        }
        /**
         * @type {Record<idString, (LevelRecordInfo|null)[]>}
         */
        this.gameRecord = {}

        /**@type {idString[]} */
        const idList = /**@type {any} */ (Object.keys(data.gameRecord))

        for (const id of idList) {
            this.gameRecord[id] = []
            for (let i in data.gameRecord[id]) {
                let level = Number(i)
                if (!data.gameRecord[id][level]) {
                    this.gameRecord[id][level] = null
                    continue
                }
                // this.gameRecord[id][level] = new (import('./LevelRecordInfo')).default(data.gameRecord[id][level], id, level)

                if (!ignore) {
                    const rawRecord = data.gameRecord[id][level]
                    const recordProblem = checkSaveRecord(rawRecord)
                    if (!recordProblem.ok) {
                        /** Starduster.Quree EZ难度 远古存档BUG特判：acc 略微超过 100 属正常 */
                        const stardusterBug = id == "Starduster.Quree.0" && level == 0
                            && recordProblem.field == 'acc' && Number(rawRecord.acc) <= 102.57
                        if (stardusterBug) {
                            continue
                        }
                        logger.error(`封禁tk ${this.session} 成绩异常：${id} ${level} ${recordProblem.reason}`)
                        getRksRank.delUserRks(this.session)
                        throw new Error(`您的存档数据异常（${id} ${Level[level]} ${recordProblem.reason}），该 token 已禁用，如有异议请联系机器人管理员。\n${this.session}`)
                    }
                }
                this.gameRecord[id][level] = new LevelRecordInfo(data.gameRecord[id][level], id, level)
            }
        }
    }

    async init() {
        // for (let id in this.gameRecord) {
        //     for (let i in this.gameRecord[id]) {
        //         let level = Number(i)
        //         if (!this.gameRecord[id][level]) {
        //             continue
        //         }
        //     }
        // }
    }

    checkNoInfo() {
        /**@type {idString[]} */
        let err = []

        /**@type {idString[]} */
        const ids = /**@type {any} */(Object.keys(this.gameRecord))

        ids.forEach(id => {
            if (!getInfo.idgetsong(id)) {
                err.push(id)
            }
        })
        return err
    }

    /**
     * 获取存档
     * @returns 按标准 B30 全序（rks 降序 → id 码点 → level）排序的成绩副本
     */
    getRecord() {
        if (this.sortedRecord) {
            return this.sortedRecord
        }
        const sortedRecord = this.getPool().ranked.map(record => ({ ...record }))
        this.sortedRecord = sortedRecord
        return sortedRecord
    }

    /**
     * 标准 B30 池（懒加载缓存）。
     *
     * 只喂 score > 0 且难度下标 0-3 的成绩；同分排序、去重、P3/B27 与总 rks 全部由
     * `model/game/phi-core/index.js` 决定，与 Web/API 端共享同一份口径。
     * 存档内容被外部修改后调用 `invalidateCache()` 重建。
     * @returns {import('../game/phi-core/index.js').Pool<LevelRecordInfo & { level: number }>}
     */
    getPool() {
        if (this.pool) {
            return this.pool
        }
        /** @type {(LevelRecordInfo & { level: number })[]} */
        const records = []
        for (const id of fCompute.objectKeys(this.gameRecord)) {
            const levels = this.gameRecord[id]
            if (!levels) continue
            for (let level = 0; level < 4; ++level) {
                const record = levels[level]
                if (!record?.score) continue
                records.push({ ...record, level })
            }
        }
        this.pool = buildPool(records)
        return this.pool
    }

    /** 存档内容变化后失效所有派生缓存（B30 池、排序列表、推分基准）。 */
    invalidateCache() {
        this.pool = undefined
        this.sortedRecord = undefined
        this.B19List = undefined
    }

    /**
     * 筛选满足ACC条件的成绩
     * @param {number} acc ≥acc
     * @param {boolean} [same=false] 是否筛选最高rks
     * @returns 按照rks排序的数组
     */
    findAccRecord(acc, same = false) {
        const record = this.getRecord().filter(item => item.acc >= acc)
        if (same) {
            for (let i = 0; i < record.length - 1; i++) {
                if (record[i].rks != record[i + 1]?.rks) {
                    return record.slice(0, i + 1)
                }
            }
        }
        return record
    }

    /**计算rks+0.01的最低所需要提升的rks */
    minUpRks() {
        return coreMinUpRks(this.getComputedRks())
    }

    /**
     * 重算的 B30 rks（(P3 + B27) / 30），与存档自带的 rankingScore 区分。
     * 列表与推分统一以此为准，存档值仅用于展示。
     * @returns {number}
     */
    getComputedRks() {
        return this.getPool().total
    }

    /**简单检查存档是否存在问题 */
    checkRecord() {
        let error = ``
        const ids = fCompute.objectKeys(this.gameRecord)
        for (const id of ids) {
            if (!this.gameRecord[id]) continue;
            for (let level of [0, 1, 2, 3]) {

                let score = this.gameRecord[id][level]
                if (!score) continue;
                if (score.acc > 100 || score.acc < 0 || score.score > 1000000 || score.score < 0) {
                    error += `\n${id} ${Level[level]} ${score.fc} ${score.acc} ${score.score} 非法的成绩`
                }
                // if (!score.fc && (score.score >= 1000000 || score.acc >= 100)) {
                //     error += `\n${i} ${Level[j]} ${score.fc} ${score.acc} ${score.score} 不符合预期的值`
                // }
                if ((score.score >= 1000000 && score.acc < 100) || (score.score < 1000000 && score.acc >= 100)) {
                    error += `\n${id} ${Level[level]} ${score.fc} ${score.acc} ${score.score} 成绩不自洽`
                }
            }
        }
        return error
    }

    /**
     * 
     * @param {idString} id 曲目id
     * @returns {(LevelRecordInfo | null)[] | undefined} 曲目所有难度的成绩
     */
    getSongsRecord(id) {

        return this.gameRecord[id] ? [...(this.gameRecord[id])] : undefined
    }

    /**@import {botEvent} from '../../components/baseClass.js' */

    /**
     * @param {botEvent} e
     * @param {number} num B几
     * @param {object} option
     * @param {"all" | "mixed" | "b30" | "top" | "none"} [option.avgType]
     * @param {"red" | "gold" | "blue" | "green"} [option.color]
     * @param {boolean} [option.avgValue] 平均值是否直接返回
     * @param {boolean} [option.allPhi] 是否计算所有phi成绩而非仅限p3
     * @returns phi, b19_list
     */
    async getB19(e, num, option = { avgType: "all", color: "blue", avgValue: false, allPhi: false }) {

        /**标准 B30 池：排序、去重、P3/B27 与总分口径统一由 phi-core 决定 */
        const pool = this.getPool()

        /**
         * @typedef {object} otherLevelRecordInfo
         * @property {number|string} num B几
         * @property {string} suggest 推分建议
         * @property {number} suggestType 推分建议类型 0-5 分别对应 红橙黄绿青蓝六种建议等级
         * @property {string | number} accAvg 同rks玩家的平均准确率
         * @property {string} accKind 同rks玩家的平均准确率类型 'Higher' 'Lower' 'Hyper' 'Finished' 分别对应高于平均、低于平均、远高于平均、完成推分建议的玩家占比超过95%四种情况
         * @property {object} cpToOld 若为旧版本，则对比新定数与旧版本rks 'Higher' 'Lower'
         * @property {string} cpToOld.type 对比结果 'Higher' 'Lower'
         * @property {string} cpToOld.dif 与旧版本rks差值
         * @property {string} cpToOld.rks 与旧版本rks差值（保留两位小数）
         */

        /**满分成绩：allPhi 时给出全部满分，否则固定 3 个 P 槽位 */
        const phiSource = option.allPhi ? pool.ranked.filter(record => record.acc === 100) : pool.phi
        const phiNum = Math.max(option.allPhi ? phiSource.length : 3, 3)

        /**
         * @type {((LevelRecordInfo & Partial<otherLevelRecordInfo>) | undefined)[]}
         */
        let phi = [];
        for (let i = 0; i < phiNum; ++i) {
            const record = phiSource[i]
            phi[i] = record
                ? { ...record, illustration: getInfo.getill(record.id, 'low', record.rank), suggest: "无法推分" }
                : undefined
        }

        /**
         * 所有成绩
         * @type {(LevelRecordInfo & { level: number } & Partial<otherLevelRecordInfo>)[]}
         */
        // 卡片曲绘与展示字段只写入本次结果，保留存档中单曲用途的原图。
        let rkslist = this.getRecord().map(record => ({ ...record }))

        /** @type {{songId: idString, rank: levelKind, acc: number}[]} */
        const b19Dual = []

        /**bestN 列表 */
        let b19_list = []
        for (let i = 0; i < num && i < rkslist.length; ++i) {
            const x = rkslist[i]
            /**是 Best 几 */
            x.num = i + 1
            /**推分建议：B27 与 P3 两池合计达标时同样给出目标 ACC */
            const suggestion = coreSuggest(pool, x, 2)
            if (suggestion) {
                x.suggest = suggestion.targetAcc.toFixed(2) + '%'
                x.suggestType = suggestLevel(suggestion.targetAcc)
            } else {
                x.suggest = "无法推分"
            }
            /**曲绘 */
            x.illustration = getInfo.getill(x.id, 'low', x.rank)
            /**b19列表 */
            b19_list.push(x)
            b19Dual.push({ songId: /**@type {idString} */(x.id), rank: /**@type {levelKind} */(x.rank), acc: x.acc })
        }

        const com_rks = pool.total

        if (option.avgType !== 'none' && await canUseApi(e, 'scoreStatistics')) {
            try {

                const snapshot = await localAvgSnapshot()
                const { baseRange } = averageRanges(com_rks)
                if (!option.avgType || option.avgType === "all" || option.avgType === "mixed") {
                    const passed = applyAllAverages(b19_list, snapshot?.all, com_rks, option.avgType === "mixed", option.avgValue)
                    applyPhiAverages(phi, snapshot?.phi, com_rks, option, passed)
                } else if (option.avgType === "b30") {
                    applyPhiAverages(phi, snapshot?.phi, com_rks, option)
                    const res = lookupAvgRange(snapshot?.b30, baseRange)
                    if (!res) {
                        throw new Error('avg-getAllSongAccAvgB30 failed')
                    }
                    const kind = option.color === "red" || option.color === "gold";
                    const low = kind ? "Lower" : "Hyper"
                    const high = kind ? "Higher" : "Finished"
                    for (let i = 0; i < b19_list.length; ++i) {
                        const x = b19_list[i];
                        if (x.rank == 'LEGACY') continue;
                        const accAvg = res[x.id]?.[x.rank]?.[0]
                        if (accAvg != null && !isNaN(accAvg)) {
                            b19_list[i].accAvg = option.avgValue ? accAvg : `BAvg: ${accAvg.toFixed(4)}%`;
                            if (x.acc < accAvg) {
                                b19_list[i].accKind = low
                            } else {
                                b19_list[i].accKind = high
                            }
                        }
                    }
                } else if (option.avgType === "top") {
                    applyPhiAverages(phi, snapshot?.phi, com_rks, option)
                    const res = await makeRequest.getAllSongAccRank({
                        queries: b19Dual,
                        dimension: ["all", "b30"],
                        ...baseRange
                    }, { event: e })
                    if (!res) {
                        throw new Error('avg-getAllSongAccRank failed')
                    }
                    const kind = topColor(option.color)
                    for (let i = 0; i < b19_list.length; ++i) {
                        const x = b19_list[i];
                        if (x.rank == 'LEGACY') continue;
                        const topAll = res.all?.[i].topPercent;
                        const topB30 = res.b30?.[i].topPercent;
                        b19_list[i].accKind = kind
                        if (topAll != null && !isNaN(topAll) && topB30 != null && !isNaN(topB30)) {
                            b19_list[i].accAvg = `Top ${topAll.toFixed(2)}% / ${topB30.toFixed(2)}%`
                        }
                    }
                }
            } catch (e) {
                logger.warn(`[phi-plugin][avg]均值数据获取失败`, e)
            }
        }

        /**如果版本低于插件对应pgr版本 */
        const saveVer = this.saveInfo.summary.gameVersion
        if (saveVer &&
            !isNaN(saveVer) &&
            saveVer < Number(Version.phigrosVerNum) &&
            getInfo.versionInfoByCode[saveVer]) {
            const oldGameRecord = buildGameRecord(this.gameRecord, saveVer);
            const addCp = (/**@type {(LevelRecordInfo & Partial<otherLevelRecordInfo>) | undefined} */record) => {
                if (!record) return;
                const oldRecord = oldGameRecord[record.id]?.[LevelNum[record.rank]]
                if (!oldRecord?.rks) return;
                if (record.difficulty == oldRecord.difficulty) return; //定数未变动不对比
                record.cpToOld = { type: '', dif: Math.abs(record.rks - oldRecord.rks).toFixed(1), rks: Math.abs(record.rks - oldRecord.rks).toFixed(2) }
                if (record.difficulty > oldRecord.difficulty) {
                    record.cpToOld.type = 'Higher'
                } else if (record.difficulty < oldRecord.difficulty) {
                    record.cpToOld.type = 'Lower'
                }
            }
            phi.forEach(addCp)
            b19_list.forEach(addCp)
        }


        this.B19List = { phi, b19_list }

        return { phi, b19_list, com_rks }
    }

    /**
     * 
     * @param {number} num B几
     * @param {(recordLimit | customRecordLimit)[]} limit
     * @param {boolean} [withPhi=true] 是否包含 phi 
     */
    async getBestWithLimit(num, limit, withPhi = true) {
        let getInfo = (await import('../game/getInfo.js')).default

        /**条件筛选后按标准 B30 全序构池；自定义条件仍以原始成绩判定 */
        const pool = buildPool(this.getRecord().filter(record => checkLimit(record, limit)))

        /**
         * @type {(LevelRecordInfo & {suggestType?: number, suggest?: string} | undefined)[] | undefined}
         */
        let phi = undefined;

        /**p3 */
        if (withPhi) {
            /**固定 3 个 P 槽位，不足的槽位交给模板显示占位卡 */
            phi = [0, 1, 2].map(index => {
                const record = pool.phi[index]
                return record
                    ? { ...record, illustration: getInfo.getill(record.id, 'low', record.rank), suggest: "无法推分" }
                    : undefined
            })
        }

        /**条件列表不展示 rks 为 0 的成绩，与条件 B30 的历史口径一致 */
        const rkslist = pool.ranked.filter(record => record.rks > 0)

        /**
         * 所有成绩（bestN 列表）
         * @type {(LevelRecordInfo & {suggestType?: number, suggest?: string, num?: number|string})[]}
         */
        let b19_list = []
        for (let i = 0; i < num && i < rkslist.length; ++i) {
            const record = rkslist[i]
            /**推分建议：B27 与 P3 两池合计达标时同样给出目标 ACC */
            const suggestion = coreSuggest(pool, record, 2)
            /**卡片副本，不改变存档中的曲绘与排序缓存 */
            b19_list.push({
                ...record,
                num: i + 1,
                suggest: suggestion ? suggestion.targetAcc.toFixed(2) + '%' : "无法推分",
                illustration: getInfo.getill(record.id, 'low', record.rank),
            })
        }

        /**无 P3 的条件列表只按前 30 条求和，与历史展示口径一致 */
        const com_rks = withPhi
            ? pool.total
            : rkslist.slice(0, 30).reduce((sum, record) => sum + record.rks, 0) / 30
        return { phi, b19_list, com_rks }

    }

    /**
     * @overload
     * @param {idString} id 
     * @param {number} lv 
     * @param {number} count 保留位数
     * @param {number} difficulty 
     * @returns {string}
     */
    /**
     * @overload
     * @param {idString} id 
     * @param {number} lv 
     * @param {undefined} count 保留位数
     * @param {number} difficulty 
     * @returns {number}
     */
    /**
     * 
     * @param {idString} id 
     * @param {number} lv 
     * @param {number | undefined} count 保留位数
     * @param {number} difficulty 
     * @returns 
     */
    getSuggest(id, lv, count, difficulty) {
        /**推分基准统一取重算后的 pool.total，两池（B27 与 P3）合计达标同样给出建议 */
        const suggestion = coreSuggest(this.getPool(), { id, level: lv, difficulty: Number(difficulty) }, count)
        if (!suggestion) {
            return count == undefined ? -1 : "无法推分"
        }
        return count == undefined ? suggestion.targetAcc : suggestion.targetAcc.toFixed(count) + '%'
    }

    /**
     * 获取存档RKS
     * @returns {number}
     */
    getRks() {
        return Number(this.saveInfo.summary.rankingScore)
    }

    /**
     * 获取存档sessionToken
     * @returns {phigrosToken}
     */
    getSessionToken() {
        return this.session
    }

    /**
     * 获取存档成绩总览
     * @returns 
     */
    getStats() {
        /**'EZ', 'HD', 'IN', 'AT' */
        let tot = [0, 0, 0, 0]

        const Record = this.gameRecord
        const Level = getInfo.allLevel

        let stats_ = {
            title: '',
            Rating: '',
            unlock: 0,
            tot: 0,
            cleared: 0,
            fc: 0,
            phi: 0,
            real_score: 0,
            tot_score: 0,
            highest: 0,
            lowest: 18,
        }

        let stats = [{ ...stats_ }, { ...stats_ }, { ...stats_ }, { ...stats_ }]

        const idsFromRecord = fCompute.objectKeys(Record)
        const idsFromInfo = fCompute.objectKeys(getInfo.ori_info)
        for (let id of idsFromInfo) {
            let info = getInfo.ori_info[id]
            if (!info?.chart) continue
            if (info.chart['AT'] && Number(info.chart['AT'].difficulty)) {
                ++tot[3]
            }
            if (info.chart['IN'] && Number(info.chart['IN'].difficulty)) {
                ++tot[2]
            }
            if (info.chart['HD'] && Number(info.chart['HD'].difficulty)) {
                ++tot[1]
            }
            if (info.chart['EZ'] && Number(info.chart['EZ'].difficulty)) {
                ++tot[0]
            }
        }

        stats[0].tot = tot[0]
        stats[0].title = Level[0]

        stats[1].tot = tot[1]
        stats[1].title = Level[1]

        stats[2].tot = tot[2]
        stats[2].title = Level[2]

        stats[3].tot = tot[3]
        stats[3].title = Level[3]

        for (let id of idsFromRecord) {
            // 记录数组会为 Legacy 槽位保留下标 3 的 null 占位，必须以当前曲库谱面为准。
            const info = getInfo.ori_info[id]
            if (!info?.chart) continue
            let record = Record[id]
            for (let lv of [0, 1, 2, 3]) {
                const chart = info.chart[Level[lv]]
                if (!chart || !Number(chart.difficulty)) continue
                if (record[lv] == null) continue

                ++stats[lv].unlock

                if (record[lv].score >= 700000) {
                    ++stats[lv].cleared
                }
                if (record[lv].fc || record[lv].score == 1000000) {
                    ++stats[lv].fc
                }
                if (record[lv].score == 1000000) {
                    ++stats[lv].phi
                }


                stats[lv].real_score += record[lv].score

                stats[lv].highest = Math.max(record[lv].rks, stats[lv].highest)
                stats[lv].lowest = Math.min(record[lv].rks, stats[lv].lowest)
            }
        }

        for (let lv of [0, 1, 2, 3]) {
            const stat = stats[lv]
            stat.tot_score = stat.tot * 1000000
            stat.Rating = stat.unlock === 0
                ? 'NEW'
                : fCompute.rate(stat.real_score, stat.fc === stat.tot, stat.tot_score)
            if (stats[lv].lowest == 18) {
                stats[lv].lowest = 0
            }
        }

        return stats
    }

    /**
     * 获取指定歌曲和难度等级的成绩
     * @param {idString} id 
     * @param {levelKind} lv 
     * @returns 
     */
    getScore(id, lv) {
        return this.gameRecord[id]?.[LevelNum[lv]]
    }

    getPlayerInfo() {
        const money = this.gameProgress.money
        return {
            avatar: getInfo.idgetavatar(this.gameuser.avatar),
            ChallengeMode: Math.floor(this.saveInfo.summary.challengeModeRank / 100),
            ChallengeModeRank: this.saveInfo.summary.challengeModeRank % 100,
            rks: this.saveInfo.summary.rankingScore,
            data: `${money[4] ? `${money[4]}PiB ` : ''}${money[3] ? `${money[3]}TiB ` : ''}${money[2] ? `${money[2]}GiB ` : ''}${money[1] ? `${money[1]}MiB ` : ''}${money[0] ? `${money[0]}KiB ` : ''}`,
            selfIntro: this.gameuser.selfIntro,
            backgroundUrl: getInfo.getBackground(this.gameuser.background),
            PlayerId: fCompute.convertRichText(this.saveInfo.PlayerId),
            date: fCompute.formatDate(this.saveInfo.summary.updatedAt)
        }
    }

    /**
     * @param {Save} save
     */
    equalRecord(save) {
        const record1 = this.gameRecord
        const record2 = save.gameRecord
        const ids = fCompute.objectKeys(record1)
        const ids2 = fCompute.objectKeys(record2)
        if (ids.length != ids2.length) return false
        for (let id of ids) {
            if (!record2[id]) return false
            const levels = record1[id]?.length
            const levels2 = record1[id]?.length
            if (levels != levels2) return false
            for (let level = 0; level < levels; level++) {
                const r1 = record1[id][level]
                const r2 = record2[id][level]
                if (!r1 && !r2) continue
                if (!r1) return false
                if (!r2) return false
                if (r1.acc != r2.acc) return false
                if (r1.score != r2.score) return false
                if (r1.fc != r2.fc) return false
            }
        }
        return true
    }
}

/**
 * @typedef recordLimit
 * @property {'acc'|'score'|'rks'} type 类型
 * @property {number[]} value 数值范围或自定义函数
 */

/**
 * @typedef customRecordLimit
 * @property {'custom'} type 类型
 * @property {(record: LevelRecordInfo)=>boolean} value 数值范围或自定义函数
 */

/**
 * 
 * @param {LevelRecordInfo} record 
 * @param {(recordLimit | customRecordLimit)[]} limit 
 * @returns 
 */
function checkLimit(record, limit) {
    for (let i in limit) {
        let l = limit[i]
        switch (l.type) {
            case 'acc':
                if (record.acc < l.value[0] || record.acc > l.value[1]) return false
                break
            case 'score':
                if (record.score < l.value[0] || record.score > l.value[1]) return false
                break
            case 'rks':
                if (record.rks < l.value[0] || record.rks > l.value[1]) return false
                break
            case 'custom':
                if (!l.value(record)) return false
                break
        }
    }
    return true
}

/**
 * 推分建议分档：0-5 依次对应红橙黄绿青蓝
 * @param {number} acc 目标 ACC
 * @returns {number}
 */
function suggestLevel(acc) {
    if (acc < 98.5) return 0
    if (acc < 99) return 1
    if (acc < 99.5) return 2
    if (acc < 99.7) return 3
    if (acc < 99.85) return 4
    return 5
}

/**
 * 反作弊使用的理论上限。
 *
 * rks 与课题分都可能因游戏版本变化而超过插件当前定数表算出的上限
 * （定数被削、或插件还没跟上新版本），所以只有在存档版本与插件
 * 当前版本号完全一致时才使用定数表上限，否则退回保守上限，避免误封。
 * @param {Save} save
 * @returns {import('../game/songLimits.js').songLimitsObject}
 */
function antiCheatLimits(save) {
    const limits = getInfo.getSongLimits()
    if (limits.fallback) return limits

    const saveVer = Number(save.saveInfo?.summary?.gameVersion)
    const knownVer = Number(Version.phigrosVerNum)
    if (!Number.isFinite(saveVer) || !Number.isFinite(knownVer) || !knownVer || saveVer != knownVer) {
        return fallbackSongLimits()
    }
    return limits
}

/**
 * 检查是否非法存档
 * @param {Save} save
 * @returns {string} 通过时返回空串，否则返回具体原因
 */
function checkIg(save) {
    const { ok, reason } = checkSaveSummary(save.saveInfo?.summary, antiCheatLimits(save))
    return ok ? '' : reason
}


/**
 * 
 * @param {Record<idString, (ori_record|null)[]>} data 
 * @param {number} ver verCode
 */
function buildGameRecord(data, ver) {

    /**
     * @type {Record<idString, (LevelRecordInfo|null)[]>}
     */
    const gameRecord = {};

    /**@type {idString[]} */
    const idList = fCompute.objectKeys(data)

    for (const id of idList) {
        gameRecord[id] = []
        for (let i in data[id]) {
            let level = Number(i)
            if (!data[id][level]) {
                gameRecord[id][level] = null
                continue
            }
            // this.gameRecord[id][level] = new (import('./LevelRecordInfo')).default(data.gameRecord[id][level], id, level)


            gameRecord[id][level] = new LevelRecordInfo(data[id][level], id, level, ver)
        }
    }
    return gameRecord
}
