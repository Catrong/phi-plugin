import getInfo from '../game/getInfo.js'
import fCompute from '../game/fCompute.js'
import picmodle from './picmodle.js'
import { b19Messages } from './messages.js'

/** @import Save from '../save/Save.js' */
/**
 * @param {import('../../components/baseClass.js').botEvent} e
 * @param {Save} save
 * @param {Awaited<ReturnType<Save['getBestWithLimit']>>} scores
 * @param {{nnum:number, theme:string, spInfo:string[], bksong?:string}} options
 */
export async function limitedScoreView(e, save, scores, { nnum, theme, spInfo, bksong }) {
    const stats = save.getStats()
    const money = save.gameProgress.money
    const gameuser = {
        avatar: getInfo.idgetavatar(save.gameuser.avatar),
        ChallengeMode: Math.floor(save.saveInfo.summary.challengeModeRank / 100),
        ChallengeModeRank: save.saveInfo.summary.challengeModeRank % 100,
        rks: scores.com_rks,
        data: `${money[4] ? `${money[4]}PiB ` : ''}${money[3] ? `${money[3]}TiB ` : ''}${money[2] ? `${money[2]}GiB ` : ''}${money[1] ? `${money[1]}MiB ` : ''}${money[0] ? `${money[0]}KiB ` : ''}`,
        selfIntro: save.gameuser.selfIntro,
        backgroundUrl: await getInfo.getBackground(save.gameuser.background),
        PlayerId: fCompute.convertRichText(save.saveInfo.PlayerId),
    }

    const data = {
        phi: scores.phi,
        b19_list: scores.b19_list,
        PlayerId: gameuser.PlayerId,
        Rks: scores.com_rks.toFixed(4),
        Date: save.saveInfo.summary.updatedAt,
        ChallengeMode: Math.floor(save.saveInfo.summary.challengeModeRank / 100),
        ChallengeModeRank: save.saveInfo.summary.challengeModeRank % 100,
        background: bksong || getInfo.getill(getInfo.illlist[Number((Math.random() * (getInfo.illlist.length - 1)).toFixed(0))], 'blur'),
        theme: theme || 'star',
        gameuser,
        nnum,
        stats,
        spInfo,
    }
    const image = await picmodle.b19(e, data)
    return b19Messages.p30.finalMessage(image, scores.com_rks, save.saveInfo.summary.rankingScore)
}
