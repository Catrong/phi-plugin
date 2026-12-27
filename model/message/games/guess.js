import { messageHead } from '../action.js'
/** @import { MessageParts } from '../types.js' */
import { commonMessages } from '../common.js'
/** @import { messagesClass, wordsClass } from '../catalog.js' */

/**
 * @description apps/guessGame.js
 * @satisfies {messagesClass}
 */
export const guessGameMessages = {
    start: {
        groupOnly: { text: '请在群聊中使用这个功能嗷！' },
        otherGameRunning: () => { const head = messageHead(); return ({ text: (`当前存在其他未结束的游戏嗷！如果想要开启新游戏请 /${head} ans 结束进行的游戏嗷！`) }); },
        banned: commonMessages.banned,
    },
    ans: {
        noneRunning: { text: '当前没有进行中的游戏嗷！' },
    },
    reveal: {
        groupOnly: { text: '请在群聊中使用这个功能嗷！' },
    },
}

/**
 * @description apps/guessGame/guessTips.js
 * @satisfies {messagesClass}
 */
export const guessTipsMessages = {
    start: {
        alreadyStarted: { text: '请不要重复发起哦！' },
        noIllustration: { text: '当前曲库暂无有曲绘的曲目哦！更改曲库后需要重启哦！' },
        unknownError: { text: '获取曲目信息发生未知错误QAQ！' },
        intro: (/** @type {number} */ cd, /** @type {number} */ tipNum, /** @type {number} */ ansTime) => { const head = messageHead(); return ({ text: (`下面开始进行提示猜歌哦！可以直接发送曲名进行回答哦！每过${cd}秒后可以请求下一条提示，共有${tipNum + 1}条提示嗷！所有提示发送完毕${ansTime}秒后会自动结束游戏嗷！发送 /${head} ans 也可以提前结束游戏呐！`) }); },
        tipList: (/** @type {string[]} */ tips, /** @type {number} */ tipNum) =>
            ({ text: tips.slice(0, tipNum).map((tip, index) => `${index + 1}.${tip}`).join('\n') }),
    },
    getTip: {
        cooldown: (/** @type {number} */ seconds) => ({ text: `提示的冷却时间还有${seconds}秒哦！` }),
        noMoreTips: { text: '已经没有提示了呐，再仔细想想吧！' },
        revealIntro: (/** @type {number} */ ansTime) =>
            ({ text: `接下来是曲绘提示哦！如果在${ansTime}秒内没有回答正确的话，将会自动公布答案哦！` }),
        progress: (/** @type {MessageParts['image']} */ image, /** @type {string[]} */ tips, /** @type {number} */ tipNum) => ({
            image,
            text: tips.slice(0, tipNum).map((tip, index) => `${index + 1}.${tip}`).join('\n')
        }),
    },
    guess: {
        correct: (/** @type {MessageParts['image']} */ image) => ({ image, text: '恭喜你，答对啦喵！ヾ(≧▽≦*)o' }),
        wrongRaw: (/** @type {string} */ input) => ({ text: `不是 ${input} 哦喵！≧ ﹏ ≦` }),
        wrongSong: (/** @type {string|undefined} */ song) => ({ text: `不是 ${song} 哦喵！≧ ﹏ ≦` }),
    },
    ans: {
        answer: (/** @type {MessageParts['image']} */ image, /** @type {string|undefined} */ song) => ({ image, text: `好吧，下面开始公布答案。正确答案是：${song}` }),
    },
    common: {
        noCorrect: (/** @type {MessageParts['image']} */ image, /** @type {string|undefined} */ song) => ({ image, text: `呜……很遗憾，没有人答对喵！正确答案是：${song}` }),
    },
}

/**
 * @description apps/guessGame/guessIll.js
 * @satisfies {wordsClass}
 */
export const guessIllWords = {
    tip: {
        areaIncrease: '[区域扩增!]',
        blurDown: '[清晰度上升!]',
        added: '[追加提示!]',
        globalView: '[全局视野!]',
        interferenceReduced: (/** @type {string} */ name) => `[${name}干扰减弱!]`,
        interferenceHeader: '\n当前干扰类型：',
        blur: '模糊 ',
        saturate: '饱和 ',
        invert: '反相 ',
        hueRotate: '色相 ',
        lineMode: '线稿 ',
        noInterference: '\n当前没有任何干扰了哦！',
        chapter: (/** @type {string} */ value) => `\n该曲目隶属于 ${value}`,
        bpm: (/** @type {string|number} */ value) => `\n该曲目的 BPM 值为 ${value}`,
        composer: (/** @type {string} */ value) => `\n该曲目的作者为 ${value}`,
        length: (/** @type {string} */ value) => `\n该曲目的时长为 ${value}`,
        illustrator: (/** @type {string} */ value) => `\n该曲目曲绘的作者为 ${value}`,
    },
}

/**
 * @description apps/guessGame/guessIll.js
 * @satisfies {messagesClass}
 */
export const guessIllMessages = {
    start: {
        alreadyStarted: { text: '请不要重复发起哦！' },
        noIllustration: { text: '当前曲库暂无有曲绘的曲目哦！更改曲库后需要重启哦！' },
        drawFailed: { text: '[phi guess]抽取曲目失败，请检查曲库设置' },
        intro: (/** @type {number} */ cd, /** @type {string|number} */ level, /** @type {string} */ interferences) => {
            const head = messageHead(); return ({
                text: ([
                    `下面开始进行猜曲绘哦！回答可以直接发送哦！每过${cd}秒后将会给出进一步提示。`,
                    `发送 /${head} ans 结束游戏`,
                    `本局难度：${level}，当前干扰类型：${interferences || '无干扰'}`,
                ].join('\n'))
            });
        },
        recallHint: (/** @type {number} */ cd) => ({ text: `每过${cd}秒后将会给出进一步提示。` }),
    },
    guess: {
        correct: (/** @type {MessageParts['image']} */ image) => ({ image, text: '恭喜你，答对啦喵！ヾ(≧▽≦*)o' }),
        wrongRaw: (/** @type {string} */ input) => ({ text: `不是 ${input} 哦喵！≧ ﹏ ≦` }),
        wrongSong: (/** @type {string|undefined} */ song) => ({ text: `不是 ${song} 哦喵！≧ ﹏ ≦` }),
    },
    tip: {
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        update: (/** @type {MessageParts['image']} */ image, /** @type {string} */ text) => ({ image, text }),
    },
    timeout: {
        nobodyCorrect: (/** @type {MessageParts['image']} */ image) => ({ image, text: '呜，怎么还没有人答对啊QAQ！只能说答案了喵……' }),
    },
    ans: {
        reveal: (/** @type {MessageParts['image']} */ image) => ({ image, text: '好吧，下面开始公布答案。' }),
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
    },
    mix: {
        running: { text: '当前有正在进行的游戏，请等待游戏结束再执行该指令' },
        shuffled: { text: '洗牌成功了www' },
    },
}

/**
 * @description apps/guessGame/guessLetter.js
 * @satisfies {wordsClass}
 */
export const guessLetterWords = {
    puzzle: {
        puzzleHeader: '开字母进行中：',
        allGuessedHeader: '所有曲目均已被猜出，答案如下：',
        range: (/** @type {string[]} */ list) => `曲库范围：${list.join('、')}\n`,
        songLine: (/** @type {number} */ index, /** @type {string} */ song) => `${index + 1}. ${song}`,
        guessedMark: ' 已选·',
        winner: (/** @type {string} */ card) => ` @${card}`,
        clickTip: '\n*点击蓝色字体可以快速填写指令哦~',
        open: '开个字母',
        tip: '看看提示',
        answer: '公布答案',
        restart: '再来一局',
        guess: '猜个曲绘',
        tipGame: '提示猜歌',
    },
    guess: {
        openedList: (/** @type {string} */ letters) => `\n所有翻开的字母[ ${letters}]\n`,
    },
}

/**
 * @description apps/guessGame/guessLetter.js
 * @satisfies {messagesClass}
 */
export const guessLetterMessages = {
    start: {
        alreadyStarted: () => { const head = messageHead(); return ({ text: (`喂喂喂，已经有群友发起出字母猜歌啦，不要再重复发起了，赶快输入'/第X个XXXX'来猜曲名或者'/出X'来揭开字母吧！结束请发 /${head} ans 嗷！`) }); },
        tooFewSongs: { text: '曲库中曲目的数量小于开字母的条数哦！更改曲库后需要重启哦！' },
        drawFailed: { text: '抽取曲目失败，请检查曲库设置' },
        intro: () => { const head = messageHead(); return ({ text: (`开字母开启成功！回复'/nX. XXXX'命令猜歌，例如：/n1. Reimei;发送'/open X'来揭开字母(不区分大小写，不需要指令头)，如'/open A';发送'/${head} ans'结束并查看答案哦！`) }); },
    },
    puzzle: {
        image: (/** @type {MessageParts['image']} */ image) => ({ image }),
        plain: (/** @type {string} */ text) => ({ text }),
        markdown: (/** @type {string} */ markdown) => ({ markdown }),
    },
    timeout: {
        nobodyCorrect: { text: '呜，怎么还没有人答对啊QAQ！只能说答案了喵……' },
    },
    reveal: {
        notRunning: () => {
            const head = messageHead();
            return ({ text: (`现在还没有进行的开字母捏，赶快输入'/${head} ltr'开始新的一局吧！`) });
        },
        cooldown: (/** @type {number} */ seconds) => ({ text: `翻字符的全局冷却时间还有${seconds}s呐，先耐心等下哇QAQ` }),
        letterOpened: (/** @type {string} */ letter) => ({ text: `字符[ ${letter} ]已经被打开过了ww,不用需要再重复开啦！` }),
    },
    guess: {
        cooldown: (/** @type {number} */ seconds) => ({ text: `猜测的冷却时间还有${seconds}s呐，先耐心等下哇QAQ` }),
        invalidIndex: (/** @type {number} */ num) => ({ text: `没有第${num}个啦！看清楚再回答啊喂！￣へ￣` }),
        songNotFound: (/** @type {string} */ content) => ({ text: `没有找到[${content}]的曲目信息呐QAQ` }),
        alreadyGuessed: (/** @type {string} */ name) => ({ text: `曲目[${name}]已经猜过了，要不咱们换一个吧uwu` }),
        correct: (/** @type {number} */ index, /** @type {string|undefined} */ name) =>
            ({ text: `恭喜你ww，答对啦喵，第${index}首答案是[${name}]!ヾ(≧▽≦*)o ` }),
        wrongRaw: (/** @type {number} */ index, /** @type {string} */ content) => { const head = messageHead(); return ({ text: (`第${index}首不是[${content}]www，要不再想想捏？如果实在不会可以悄悄发个[/${head} tip]哦≧ ﹏ ≦`) }); },
        wrongSong: (/** @type {number} */ index, /** @type {string} */ name) => { const head = messageHead(); return ({ text: (`第${index}首不是[${name}]www，要不再想想捏？如果实在不会可以悄悄发个[/${head} tip]哦≧ ﹏ ≦`) }); },
    },
    ans: {
        notRunning: () => { const head = messageHead(); return ({ text: (`现在还没有进行的开字母捏，赶快输入'/${head} letter'开始新的一局吧！`) }); },
        reveal: { text: '好吧好吧，既然你执着要放弃，那就公布答案好啦。' },
    },
    getTip: {
        notRunning: () => {
            const head = messageHead();
            return ({ text: (`现在还没有进行的开字母捏，赶快输入'/${head} letter'开始新的一局吧！`) });
        },
        cooldown: (/** @type {number} */ seconds) => ({ text: `使用提示的全局冷却时间还有${seconds}s呐，还请先耐心等下哇QAQ` }),
        noCandidates: { text: '当前没有可以继续翻开的字符，请结束本局后重新开始。' },
    },
    mix: {
        running: { text: '当前有正在进行的游戏，请等待游戏结束再执行该指令' },
        shuffled: { text: '洗牌成功了www' },
    },
}
