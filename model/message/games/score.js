

/** model/game/gameScore/index.js & ranking.js */
export const gameScoreMessages = {
    noBoard: '暂无可查询的游戏积分榜',
    kind: {
        accuracy: '准确率榜',
        winRate: '胜率榜',
        score: '积分榜',
    },
    title: (/** @type {string} */ gameName, /** @type {string} */ modeLabel, /** @type {string} */ kindLabel) =>
        `${gameName} · ${modeLabel} ${kindLabel}`,
    boardTitle: (/** @type {string} */ title, /** @type {number} */ total) => `${title}（共 ${total} 人）`,
    page: (/** @type {number} */ page, /** @type {number} */ pages) => `第 ${page}/${pages} 页`,
    rankLine: (/** @type {number} */ rank, /** @type {string} */ description) => `#${rank} ${description}`,
    myRank: (/** @type {number} */ rank, /** @type {string} */ description) => `我的排名：#${rank} ${description}`,
    empty: {
        accuracy: (/** @type {number} */ threshold) => `暂无符合条件的玩家（至少完成 ${threshold} 局）`,
        winRate: (/** @type {number} */ threshold) => `暂无符合条件的玩家（至少 ${threshold} 场匹配对局）`,
        score: '暂无数据，快去玩一局吧！',
    },
    me: {
        accuracy: (/** @type {number} */ threshold) => `我的排名：未上榜（需要至少完成 ${threshold} 局）`,
        winRate: (/** @type {number} */ threshold) => `我的排名：未上榜（需要至少 ${threshold} 场匹配对局）`,
        score: '我的排名：暂无记录',
    },
    describe: {
        accuracy: (/** @type {string} */ name, /** @type {string} */ averageText, /** @type {number} */ plays, /** @type {string} */ score) =>
            `${name}　平均 ${averageText} 条提示　${plays} 局　积分 ${score}`,
        winRate: (/** @type {string} */ name, /** @type {string} */ rate, /** @type {number} */ wins, /** @type {number} */ losses, /** @type {number} */ draws, /** @type {number} */ total, /** @type {string} */ score) =>
            `${name}　胜率 ${rate}%　${wins}胜 ${losses}负 ${draws}平（${total} 场）　积分 ${score}`,
        score: (/** @type {string} */ name, /** @type {string} */ score, /** @type {number} */ plays, /** @type {string} */ best) =>
            `${name}　${score} 分　${plays} 局　最高 ${best}`,
    },
}
