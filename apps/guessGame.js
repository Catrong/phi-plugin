import { gameKey } from '../components/command/context.js'
import { denyAccess } from '../components/command/executeCommand.js'
import Config from '../components/Config.js';
import guessTips from './guessGame/guessTips.js';
import guessLetter from './guessGame/guessLetter.js';
import guessIll from './guessGame/guessIll.js';
import frib19 from './guessGame/frib19.js';
import phiPluginBase from '../components/baseClass.js';
import { sendMessage } from '../model/render/message.js';
import { guessGameMessages } from '../model/render/messages.js';

/**
 * 各游戏及其自身支持的参数，按游戏分组写在这里：
 * - 提示猜曲 / tipgame：无参数
 * - 开字母 / ltr：后续内容直接吞掉（由字母游戏自己解析）
 * - 猜曲绘 / guess：-l 指定干扰难度
 * - 弗一把 / fib：难度与定数下限，可与游戏名连写（如 IN 14+、14.1、fib14.3）
 * 每个游戏名都放在独立捕获组里，start 取第一个命中的捕获组作为游戏名，
 * 参数只作用于所属游戏，不会互相串味。
 */
const gamePatterns = [
    '(提示猜曲|tipgame)',
    '(ltr|letter|开字母).*',
    '(guess|猜曲绘)(?:\\s*\\-[lL]\\s*\\d+)?',
    '(弗一把|(?:[Ff][Rr][Ii][Bb][Ee][Rr][Gg])|(?:[Ff][Ii][Bb])|(?:[Ff][Rr][Ii]))(?:\\s*(?:(?:[Ee][Zz]|[Hh][Dd]|[Ii][Nn]|[Aa][Tt])(?:\\s*\\d+(?:\\.\\d+)?\\s*\\+?)?|\\d+(?:\\.\\d+)?\\s*\\+?))?',
]
const games = gamePatterns.join('|')

/**@import {botEvent} from '../components/baseClass.js' */

/**
 * @typedef {Record<string, {gameType: string}>} GameList
 */

/**
 * 进行中的游戏列表
 * @type {GameList}
 */
const gameList = {}
/** @type {Set<string>} */
const starting = new Set()

export class phiGames extends phiPluginBase {
    constructor() {
        super({
            name: 'phi-games',
            dsc: 'phi-plugin 猜曲游戏',
            event: 'message',
            priority: 1000,
            rule: [
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})(\\s*)(?:${games})$`,
                    fnc: 'start'
                },
                {
                    reg: `^.*$`,
                    fnc: 'guess',
                    log: false
                },
                {
                    reg: `^[#/](出|开|翻|揭|看|翻开|打开|揭开|open)(\\s*)[a-zA-Z\u4E00-\u9FFF\u3040-\u309F\u30A0-\u30FF\d\S]$`,
                    fnc: 'reveal'
                },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})(\\s*)(tip|提示)$`,
                    fnc: 'getTip'
                },
                {
                    reg: `^[#/](${Config.getUserCfg('config', 'cmdhead')})(\\s*)(ans|答案|结束)$`,
                    fnc: 'ans'
                }
            ]
        })
    }

    /**
     * 开始游戏
     * @param {botEvent} e 
     * @returns 
     */
    async start(e) {
        const matched = this.matchCommand('start', e)
        const msg = matched?.slice(-gamePatterns.length).find(value => value !== undefined) ?? ''
        if (!e.group_id) {
            await sendMessage(e, guessGameMessages.start.groupOnly, { at: true })
            return false
        }
        const key = gameKey(e)
        if (gameList[key] || starting.has(key)) {
            await sendMessage(e, guessGameMessages.start.otherGameRunning(), { at: true })
            return false
        }
        if (!msg) {
            return false
        }
        starting.add(key)
        try {
            return await this.startGame(e, msg.toLowerCase())
        } finally {
            starting.delete(key)
        }
    }

    /** @param {botEvent} e @param {string} gameName */
    async startGame(e, gameName) {
        switch (gameName) {
            case "tipgame":
            case "提示猜曲": {

                if (await denyAccess(e, 'tipgame', guessGameMessages.start.banned)) return true

                return await guessTips.start(e, gameList)
            }
            case "guess":
            case "猜曲绘": {

                if (await denyAccess(e, 'guessgame', guessGameMessages.start.banned)) return true

                return await guessIll.start(e, gameList)
            }
            case "弗一把":
            case "friberg":
            case "fib":
            case "fri": {

                if (await denyAccess(e, 'fribgame', guessGameMessages.start.banned)) return true

                return await frib19.start(e, gameList)
            }
            default: {
                if (gameName.startsWith("ltr") || gameName.startsWith("letter") || gameName.startsWith("开字母")) {

                    if (await denyAccess(e, 'ltrgame', guessGameMessages.start.banned)) return true

                    return await guessLetter.start(e, gameList)
                }
                return false
            }
        }
    }


    /**
     * 翻开字母
     * @param {botEvent} e 
     * @returns 
     */
    async reveal(e) {
        if (!e.isGroup || !e.group_id) {
            await sendMessage(e, guessGameMessages.reveal.groupOnly, { at: true })
            return false
        }
        switch (gameList[gameKey(e)]?.gameType) {
            case "guessLetter": {
                return await guessLetter.reveal(e, gameList)
            }
            default: {
                return false
            }
        }
    }


    /**
     * 猜测
     * @param {botEvent} e 
     * @returns 
     */
    async guess(e) {
        /**过滤特殊消息 */
        if (!e.msg) {
            return false;
        }
        if (!e.group_id) {
            return false
        }
        switch (gameList[gameKey(e)]?.gameType) {
            case "guessTips": {
                return await guessTips.guess(e, gameList)
            }
            case "guessLetter": {
                return await guessLetter.guess(e, gameList)
            }
            case "guessIll": {
                return await guessIll.guess(e, gameList)
            }
            case "frib19": {
                return await frib19.guess(e, gameList)
            }
            default: {
                return false
            }
        }
    }


    /**
     * 获取提示
     * @param {botEvent} e 
     * @returns 
     */
    async getTip(e) {
        if (!e.group_id) {
            return false
        }
        switch (gameList[gameKey(e)]?.gameType) {
            case "guessTips": {
                return await guessTips.getTip(e, gameList)
            }
            case "guessLetter": {
                return await guessLetter.getTip(e, gameList)
            }
            default: {
                return false
            }
        }
    }


    /**
     * 结束游戏
     * @param {botEvent} e 
     * @returns 
     */
    async ans(e) {
        if (!e.group_id) {
            return false
        }
        switch (gameList[gameKey(e)]?.gameType) {
            case "guessTips": {
                return await guessTips.ans(e, gameList)
            }
            case "guessLetter": {
                return await guessLetter.ans(e, gameList)
            }
            case "guessIll": {
                return await guessIll.ans(e, gameList)
            }
            case "frib19": {
                return await frib19.ans(e, gameList)
            }
            default: {
                await sendMessage(e, guessGameMessages.ans.noneRunning)
                return false
            }
        }
    }
}
