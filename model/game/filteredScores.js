import fCompute from './fCompute.js'
import getInfo from './getInfo.js'

/** @param {import('../save/Save.js').default} save @param {number} nnum @param {string} mode */
export async function filteredScores(save, nnum, mode) {
    let scores;
    let spInfo = [];

    const type = mode.toLowerCase()
    switch (type) {
        case 'p': {
            scores = await save.getBestWithLimit(nnum, [{ type: 'acc', value: [100, 100] }])
            spInfo.push("All Perfect Mode");
            break;
        }
        case 'fc': {
            scores = await save.getBestWithLimit(nnum, [{ type: 'custom', value: (record) => ((record.fc === true) && (record.score != 1e6)) }], false)
            spInfo.push("Full Combo Mode");
            break;
        }
        case 'x': {
            scores = await save.getBestWithLimit(nnum, [{
                type: 'custom',
                value: (record) => {
                    return fCompute.comJust1Good(record.score, getInfo.ori_info[record.id]?.chart?.[record.rank]?.combo || 1e9)
                }
            }], false)
            spInfo.push("1 Good Mode");
            break;
        }
        default: throw new Error('不支持的成绩筛选模式')
    }
    return { scores, spInfo }
}
