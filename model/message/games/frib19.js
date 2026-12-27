import { messageHead } from '../action.js'
/** @import { MessageParts } from '../types.js' */
/** @import { messagesClass, wordsClass } from '../catalog.js' */

/**
 * @description apps/guessGame/frib19.js
 * @satisfies {wordsClass}
 */
const frib19Words = {
    guess: {
        answerLine: (/** @type {string|undefined} */ song) => {
            const head = messageHead();
            return `正确答案是：${song}！发送 /${head} fib 可以再来一局喵！\nTip: 可以指定难度与定级范围哦~ 例如 /${head} fib AT 15+`
        },
    },
}

/**
 * @description apps/guessGame/frib19.js
 * @satisfies {messagesClass}
 */
export const frib19Messages = {
    start: {
        alreadyStarted: () => { const head = messageHead(); return ({ text: (`当前群还有未结束的弗一把哦！发送 /${head} ans 可以提前结束呐！`) }); },
        noSongs: (/** @type {string} */ levelText) => ({ text: `当前曲库没有符合「${levelText}」条件的曲目哦！换个难度或定数下限试试吧！` }),
        unknownError: { text: '获取曲目信息发生未知错误QAQ！' },
        intro: (/** @type {{levelText:string,initial:number,max:number,timeout:number,selfCd:number,groupCd:number}} */ data) => {
            const head = messageHead()
            return ({
                text: [
                    `下面开始进行弗一把哦！本局按「${data.levelText}」谱面对比，定数与物量均以该难度为准嗷！`,
                    `直接发送曲名进行猜测，参与的人越多本局可猜次数越多（初始 ${data.initial} 次，最多 ${data.max} 次）；猜中或次数用尽后公布答案，连续 ${data.timeout} 秒没有有效猜测会自动结束呐！`,
                    `发送 /${head} ans 获取答案，回答冷却：个人 ${data.selfCd}s、群聊 ${data.groupCd}s。`,
                ].join('\n')
            })
        },
    },
    guess: {
        finalMessage: (/** @type {MessageParts['image']} */ image, /** @type {string|undefined} */ song) => ({
            image,
            text: [
                '恭喜你，猜中啦喵！ヾ(≧▽≦*)o',
                frib19Words.guess.answerLine(song),
            ].join('\n'),
        }),
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        alreadyGuessed: (/** @type {string} */ name) => ({ text: `曲目[${name}]已经猜过啦，换一首试试吧uwu` }),
        cooldown: (/** @type {'self'|'group'|string} */ kind, /** @type {number} */ seconds) =>
            ({ text: `${kind === 'self' ? '你的' : '群里的'}回答冷却还有 ${seconds}s 呐，先耐心等下哇QAQ` }),
        answerLine: (/** @type {string|undefined} */ song) => ({ text: frib19Words.guess.answerLine(song) }),
        exhausted: (/** @type {MessageParts['image']} */ image, /** @type {string|undefined} */ song) => ({ image, text: `很遗憾，猜测次数用完了喵！正确答案是：${song}` }),
    },
    ans: {
        reveal: (/** @type {MessageParts['image']} */ image, /** @type {string|undefined} */ song) => ({ image, text: `好吧，下面开始公布答案。正确答案是：${song}` }),
    },
    timeout: {
        message: (/** @type {MessageParts['image']} */ image, /** @type {number} */ seconds, /** @type {string|undefined} */ song) =>
            ({ image, text: `呜……${seconds}秒内没有新的有效猜测，这一局就到这里啦！正确答案是：${song}` }),
    },
}
