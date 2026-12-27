import { commandAction, messageHead } from './action.js'
/** @import { MessageParts } from './types.js' */
import { menus } from './menus.js'
import { commonMessages } from './common.js'
/** @import { messagesClass, wordsClass } from './catalog.js' */

export const phisongWords = {
    /** @param {number} count @param {number} page @param {number} maxPage */
    commentGuide(count, page, maxPage) {
        const command = commandAction('phisong.comment', '评论', '', 'cmt').command
        return `当前共有${count}条评论，第${Math.min(page, maxPage)}页，共${maxPage}页，发送${command} <曲名> <定级?>(换行)<内容> 进行评论，-p <页码> 选择页数`
    },
}

/**
 * @description apps/phisong.js
 * @satisfies {messagesClass}
 */
export const phisongMessages = {
    notice: {
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
    },
    song: {
        banned: commonMessages.banned,
        /** @param {MessageParts['image']} image @param {{id: idString, ranks: string[]}} [chart] */
        image: (image, chart) => ({ image, button: chart ? menus.singleScore(chart.id, chart.ranks) : undefined }),
        specifySong: () => { const head = messageHead(); return ({ text: (`请指定曲名哦！\n格式：/${head} song <曲名>`) }); },
        notFound: (/** @type {string} */ msg) => ({ text: `未找到${msg}的相关曲目信息QAQ\n如果想要提供别名的话请访问 /phihelp 中的别名投稿链接嗷！` }),
    },
    search: {
        banned: commonMessages.banned,
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        title: { text: '曲目检索' },
        empty: { text: '未找到符合条件的曲目QAQ' },
        summary: (/** @type {{ key: string, label: string }[]} */ filters) => {
            if (!filters.length) return { text: '当前筛选：无（全部曲目）' }
            /** @type {Record<string, string>} */
            const labels = { bpm: 'BPM', difficulty: '定级', combo: '物量' }
            return { text: `当前筛选：${filters.map(filter => `${labels[filter.key] || filter.key} ${filter.label}`).join('  ')}` }
        },
        truncated: (/** @type {number} */ total, /** @type {number} */ shown) =>
            ({ text: `共找到 ${total} 首曲目，仅展示前 ${shown} 首，请增加 bpm / 定级 / 物量条件缩小范围。` }),
        footer: (/** @type {number} */ total) => ({ text: `共 ${total} 首曲目` }),
    },
    setnick: {
        adminOnly: { text: '只有管理员可以设置别名哦！' },
        songNotFound: (/** @type {string} */ input) => ({ text: `输入有误哦！没有找到“${input}”这首曲子呢！` }),
        aliasExists: (/** @type {string} */ id, /** @type {string} */ alias) => ({ text: `${id} 已经有 ${alias} 这个别名了哦！` }),
        done: { text: '设置完成！' },
        formatError: { text: '输入有误哦！请按照\n原名（或已有别名） ---> 别名\n的格式发送哦！' },
    },
    ill: {
        banned: commonMessages.banned,
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        specifySong: () => { const head = messageHead(); return ({ text: (`请指定曲名哦！\n格式：/${head} ill <曲名>`) }); },
        notFound: (/** @type {string} */ msg) => ({ text: `未找到${msg}的相关曲目信息QAQ` }),
    },
    randmic: {
        banned: commonMessages.banned,
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        plusRangeUnsupported: () => { const head = messageHead(); return ({ text: (`含有 '+' 的难度不支持指定范围哦！\n/${head} rand <定数>+ <难度(可多选)>`) }); },
        invalidBelow: (/** @type {string} */ rank) => { const head = messageHead(); return ({ text: (`${rank} 不是一个定级哦\n#/${head} rand <定数>- <难度(可多选)>`) }); },
        invalidRange: (/** @type {string} */ from, /** @type {string} */ to) => { const head = messageHead(); return ({ text: (`${from} - ${to} 不是一个定级范围哦\n/${head} rand <定数1> - <定数2> <难度(可多选)>`) }); },
        invalidValue: (/** @type {string} */ rank) => { const head = messageHead(); return ({ text: (`${rank} 不是一个定级哦\n#/${head} rand <定数> <难度(可多选)>`) }); },
        notFound: (/** @type {number} */ bottom, /** @type {number} */ top, /** @type {string} */ levels) =>
            ({ text: `未找到 ${bottom} - ${top} 的 ${levels}谱面QAQ!` }),
    },
    alias: {
        banned: commonMessages.banned,
        /**
         * @param {any} image
         * @param {string} id 
         * @param {string|undefined} song 
         * @param {string[]} nicks 
         * @returns 
         */
        info: (image, id, song, nicks) =>
            ({ image, text: `\nname: ${song}\nid: ${id}\n${nicks.join('\n')}` }),
        notFound: (/** @type {string} */ msg) =>
            ({ text: `未找到${msg}的相关曲目信息QAQ！如果想要提供别名的话请访问 /phihelp 中的别名投稿链接嗷！` }),
    },
    comrks: {
        banned: commonMessages.banned,
        result: (/** @type {number} */ difficulty, /** @type {number} */ acc, /** @type {number} */ rks) =>
            ({ text: `dif: ${difficulty} acc: ${acc}\n计算结果：${rks}` }),
        formatError: () => { const head = messageHead(); return ({ text: (`格式错误QAQ！\n格式：${head} com <定数> <acc>`) }); },
    },
    tips: {
        banned: commonMessages.banned,
        text: (/** @type {string} */ tip) => ({ text: tip }),
    },
    randClg: {
        banned: commonMessages.banned,
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        notFound: { text: '未找到符合条件的谱面QAQ！' },
    },
    newSong: {
        banned: commonMessages.banned,
        /**
         * @param {any} image 
         * @param {string | undefined} version 
         * @param {string | undefined} updateInfo 
         * @param {string} fileVersion 
         * @returns 
         */
        content: (image, version, updateInfo, fileVersion) => {
            const text = [];
            if (version) text.push(`最新版本：${version}`);
            if (updateInfo) text.push(`更新信息：\n${updateInfo}`);
            if (fileVersion) text.push(`信息文件版本：${fileVersion}`);
            return {
                image,
                text: text.join('\n')
            }
        },
    },
    table: {
        banned: commonMessages.banned,
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        specifyDifficulty: () => { const head = messageHead(); return ({ text: (`请输入定数嗷！\n/格式：${head} table <定数>`) }); },
        difficultyTooHigh: (/** @type {number} */ max) => ({ text: `定数已经超过最高的定数${max}了QAQ！` }),
        versionNotFound: (/** @type {string} */ version) => ({ text: `未找到版本 ${version} 的相关信息QAQ！` }),
        unknownError: { text: '发生未知错误QAQ！请回报管理员！' },
    },
    difHis: {
        banned: commonMessages.banned,
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        notFound: (/** @type {string} */ song) => ({ text: `未找到 ${song} 的相关历史定数信息QAQ！` }),
    },
    comment: {
        banned: commonMessages.banned,
        needToken: { text: '请先绑定sessionToken哦！' },
        specifySong: () => { const head = messageHead(); return ({ text: (`请指定曲名哦！\n格式：\n/${head} cmt <曲名> <难度?>(换行)\n<内容>`) }); },
        notFound: (/** @type {string} */ nickname) =>
            ({ text: `未找到${nickname}的相关曲目信息QAQ\n如果想要提供别名的话请访问 /phihelp 中的别名投稿链接嗷！` }),
        unknownError: { text: '发生未知错误QAQ！请回报管理员' },
        invalidRank: (/** @type {string} */ rank) => ({ text: `${rank} 不是一个难度QAQ！` }),
        noDifficulty: (/** @type {string} */ id, /** @type {string} */ rank) => ({ text: `${id} 没有 ${rank} 这个难度QAQ！` }),
        empty: { text: '不可发送空白内容w(ﾟДﾟ)w！' },
        tooLong: { text: '太长了吧！你想干嘛w(ﾟДﾟ)w！' },
        onlineSuccess: { text: '在线评论成功！φ(゜▽゜*)♪' },
        success: { text: '评论成功！φ(゜▽゜*)♪' },
        failed: { text: '遇到未知错误QAQ！' },
    },
    recallComment: {
        banned: commonMessages.banned,
        needToken: { text: '请先绑定sessionToken哦！' },
        specifyId: () => { const head = messageHead(); return ({ text: (`请输入评论ID嗷！\n格式：/${head} recmt <评论ID>`) }); },
        onlineDeleted: { text: '删除在线评论成功！φ(゜▽゜*)♪' },
        notFound: (/** @type {string} */ id) => ({ text: `没有找到ID为${id}的评论QAQ！` }),
        noPermission: { text: '您没有权限操作这条评论捏(。﹏。)' },
        deleted: { text: '删除成功！' },
        deleteFailed: { text: '删除失败QAQ！' },
    },
    myComment: {
        banned: commonMessages.banned,
        empty: { text: '您还没有评论哦！' },
        content: (/** @type {{id:unknown,songId:unknown,rank:unknown,comment:unknown,time:unknown}[]} */ comments, /** @type {(...args:any[])=>string} */ formatDate) => {
            let msg = `您的评论列表：\nID | 曲目 | 难度 | 内容 | 时间\n`
            for (const comment of comments) {
                msg += `${comment.id} | ${comment.songId} | ${comment.rank} | ${comment.comment} | ${formatDate(comment.time)}\n`
            }
            return ({ text: msg })
        },
    },
}


/**
 * @description apps/aliasProposal.js
 * @satisfies {wordsClass}
 */
export const aliasProposalWords = {
    status: {
        submitted: '等待初审',
        pre_approved: '预审通过待添加',
        special: '特殊情况',
        rejected_private: '私密拒绝',
        public_review_requested: '已申请公审',
        public_voting: '公开投票',
        vote_passed: '投票通过待终审',
        approved: '正式通过',
        public_review_denied: '公审申请被拒',
        rejected_final: '最终拒绝',
    },
    failure: {
        needToken: '请先绑定 sessionToken。',
        serviceUnavailable: '别名服务暂时不可用，请稍后重试。',
    },
    list: {
        empty: '暂无相关别名提案。',
        item: (/** @type {number} */ index, /** @type {{alias:string,songId:string,status:string,votesUp?:number,votesDown?:number,publicReviewReason?:string|null,id:string}} */ item, /** @type {boolean} */ includeVote, /** @type {Record<string,string>} */ statuses) => {
            const vote = includeVote ? `｜+${item.votesUp || 0}/-${item.votesDown || 0}` : ''
            const reason = includeVote && item.publicReviewReason ? `\n理由：${item.publicReviewReason}` : ''
            return `${index + 1}. ${item.alias} -> ${item.songId}\n${statuses[item.status] || item.status}${vote}${reason}\nID: ${item.id}`
        },
    },

}

/**
 * @description apps/aliasProposal.js
 * @satisfies {messagesClass}
 */
export const aliasProposalMessages = {
    propose: {
        privateOnly: { text: '别名提案仅允许在私聊中提交。' },
        format: () => { const head = messageHead(); return ({ text: (`格式：/${head} alias submit 曲目 | 别名 | 私密备注（可选）`) }); },
        lengthLimit: { text: '别名最多 64 字，备注最多 500 字。' },
        ambiguous: (/** @type {string} */ candidates) => ({ text: `曲目不唯一，请使用更精确的名称：\n${candidates}` }),
        songNotFound: ({ text: '未找到对应曲目。' }),
        submitted: (/** @type {{alias:string,songId:string,id:string}} */ proposal) =>
            ({ text: `提案已提交。\n${proposal.alias} -> ${proposal.songId}\nID: ${proposal.id}` }),
    },
    appeal: {
        privateOnly: { text: '公审申请仅允许在私聊中提交。' },
        format: () => { const head = messageHead(); return ({ text: (`格式：/${head} alias appeal 提案ID | 10-500字理由`) }); },
        reasonLength: { text: '公审理由必须为 10-500 字。' },
        submitted: (/** @type {{id:string}} */ proposal) => ({ text: `公审申请已提交。\nID: ${proposal.id}` }),
    },
    vote: {
        format: () => { const head = messageHead(); return ({ text: (`格式：/${head} alias vote 提案ID 赞成|反对`) }); },
        recorded: (/** @type {1|-1} */ value) => ({ text: `投票已记录：${value === 1 ? '赞成' : '反对'}。` }),
    },
    unvote: {
        format: () => { const head = messageHead(); return ({ text: (`格式：/${head} alias unvote 提案ID`) }); },
        withdrawn: { text: '投票已撤回。' },
    },
    list: {
        content: (/** @type {any[]} */ items, /** @type {boolean} */ includeVote = false) => ({
            text: items.length
                ? items.slice(0, 15)
                    .map((item, index) => aliasProposalWords.list.item(index, item, includeVote, aliasProposalWords.status))
                    .join('\n\n')
                : aliasProposalWords.list.empty,
        }),
    },
    failure: (/** @type {string} */ message) => ({ text: message }),
}
