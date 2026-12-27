import { commands, deliverReply, sessionKey } from './command/context.js'
import { executeCommand, replyTo } from './command/executeCommand.js'
import Config from './Config.js'
import getInfo from '../model/game/getInfo.js';
import logger from './Logger.js';
import platform from './platform/index.js';
import { sendMessage, sendPrompt } from '../model/render/message.js'
import { baseClassMessages } from '../model/render/messages.js'


/** @import {PlatformEvent, PlatformMessageInput, PlatformPluginConfig, PlatformUserId} from './platform/types.js' */

const HostPlugin = platform.PluginBase
const wrappedHandlerSymbol = Symbol('phi.wrappedHandler')


/**
 * @typedef {object} botEventObj
 * @property {string} msg 消息内容
 * @property {PlatformUserId} user_id 发送者ID
 * @property {boolean} isGroup 是否群消息
 * @property {boolean} isPrivate 是否私聊消息 
 */

/**
 * @typedef {object} botEventGroup
 * @property {true} isGroup 是否群消息
 * @property {PlatformUserId} group_id 群ID
 */

/**
 * @typedef {object} botEventPrivate
 * @property {true} isPrivate 是否私聊消息
 */

/**@typedef {PlatformEvent & botEventObj & (botEventGroup | botEventPrivate) & Object.<string, any>} botEvent */

/** 
 * @template {any} T
 * @typedef {Object} waitToChoseSong
 * @property {idString[]} ids 待选择的曲目列表
 * @property {T} options 其他选项
 * @property {mutiNickCallback<T>} callback 选择后的回调函数
 * @property {NodeJS.Timeout | undefined} timer 超时清理定时器
 **/
/** @type {Record<string, waitToChoseSong<any>>} */
const wait_to_chose_song = {}

/**
 * 归一化定时任务声明：允许单个对象或数组，统一按数组返回。
 * @param {import('./platform/types.js').PlatformTask | import('./platform/types.js').PlatformTask[] | undefined | null} task
 * @returns {import('./platform/types.js').PlatformTask[]}
 */
function normalizeTaskList(task) {
  if (!task) return []
  return (Array.isArray(task) ? task : [task]).filter(Boolean)
}

/** @param {string} userId */
function clearMutiNickState(userId) {
  const state = wait_to_chose_song[userId]
  if (state?.timer) clearTimeout(state.timer)
  delete wait_to_chose_song[userId]
}

/**
 * @template {any} T
 * @typedef {(e: botEvent, id: idString, options: T) => void} mutiNickCallback
 **/

/**
 * @typedef {object} getMicInfoFromMsgOptionsMap
 * @property {levelKind} rank 难度
 */


export default class phiPluginBase extends HostPlugin {
  /** @type {botEvent} */
  e


  /**
   * @param {PlatformPluginConfig} config 配置项
   */
  constructor({
    name = "your-plugin",
    dsc = "无",
    handler,
    namespace,
    event = "message",
    priority = 5000,
    task = [],
    rule = []
  }) {
    const taskList = normalizeTaskList(task)
    /** Yunzai 宿主只接受单个 task，这里取第一个；Koishi 适配层按数组注册全部任务 */
    const hostTask = platform.name === 'koishi' ? taskList : taskList[0]
    super({
      name, dsc, handler, namespace, event, priority,
      task: hostTask,
      // @ts-ignore
      rule
    });

    /** 声明的全部定时任务（数组形式） */
    this.taskList = taskList

    /** @type {botEvent} */
    this.e = platform.wrapEvent({ msg: '', user_id: '', isGroup: false, isPrivate: true }) // 占位用;
    /** @type {botEvent} */
    let fallback = this.e
    Object.defineProperty(this, 'e', {
      get: () => {
        const current = commands.getStore()
        return current?.owner === this ? current.event : fallback
      },
      set: (/** @type {botEvent} */ event) => {
        const current = commands.getStore()
        if (current?.owner === this) current.event = event
        else fallback = event
      },
    })
    this.wrapPlatformHandlers()

  }

  /** @param {string} name @param {botEvent} event */
  matchCommand(name, event) {
    const rule = this.rule?.find(item => item.fnc === name)
    if (!rule) throw new Error('未注册指令 ' + name)
    return new RegExp(rule.reg).exec(event.msg)
  }

  /** @param {string} name @param {botEvent} event */
  commandContext(name, event) {
    const current = commands.getStore()
    const reply = current?.owner === this && current.event === event ? current.reply : replyTo(event)
    return { event, args: this.commandArgs(name, event), reply }
  }

  /** @param {string} name @param {botEvent} event */
  commandArgs(name, event) {
    const groups = this.matchCommand(name, event)?.groups
    if (!groups) throw new Error('指令不符合已注册的参数格式')
    return groups
  }

  /** @returns {void} */
  wrapPlatformHandlers() {
    for (const item of this.rule || []) {
      if (item?.fnc) this.wrapPlatformHandler(item.fnc, item)
      if (item?.confirm) {
        this.wrapPlatformHandler(item.confirm, { ...item, fnc: item.confirm, writesUserData: true })
      }
    }
  }

  /**
   * @param {string} key
   * @param {import("./platform/types.js").PlatformRule} [rule]
   * @returns {void}
   */
  wrapPlatformHandler(key, rule = { fnc: key, reg: "" }) {
    const fn = this[key]
    if (typeof fn !== 'function') throw new Error('未实现指令处理函数 ' + key)
    const typedFn = /** @type {Function & Record<symbol, unknown>} */ (fn)
    if (typedFn[wrappedHandlerSymbol]) return
    const wrapped = async (/** @type {any[]} */ ...args) => {
      const supplied = args[0] && typeof args[0] === 'object'
      const event = platform.wrapEvent(supplied ? args[0] : this.e)
      if (supplied) args[0] = event
      const result = await executeCommand(this, event, rule, () => typedFn.apply(this, args))
      return result !== 'unmatched'
    }
    wrapped[wrappedHandlerSymbol] = true
    this[key] = wrapped
  }

  /**
   * @param {botEvent} e
   * @returns {botEvent}
   */
  wrapPlatformEvent(e) {
    this.e = platform.wrapEvent(e)
    return this.e
  }

  /**
   * @param {PlatformMessageInput} [msg]
   * @param {boolean} [quote]
   * @param {Record<string, unknown>} [data]
   */
  reply(msg = '', quote = false, data = {}) {
    return deliverReply(async () => platform.reply(this.e, msg, { quote, ...data }))
  }

  /**
   * @param {...any} args
   */
  setContext(...args) {
    if (this.e) this.e = platform.wrapEvent(this.e)
    if (typeof args[0] === 'string') this.wrapPlatformHandler(args[0])
    const registered = super.setContext?.(...args)
    const current = commands.getStore()
    if (current && registered !== false) current.pending = true
    return registered
  }

  /**
   * @param {...any} args
   */
  finish(...args) {
    return super.finish?.(...args)
  }

  /**
   * @template {object} T
   * @param {botEvent} e 事件对象
   * @param {idString[]} idList 
   * @param {T} options 
   * @param {mutiNickCallback<T>} callback 
   */
  async choseMutiNick(e, idList, options, callback) {
    e = this.wrapPlatformEvent(e)
    if (idList.length === 0) {
      await sendMessage(e, baseClassMessages.choseMutiNick.notFound, { at: true, quote: true })
      return;
    }
    if (idList.length === 1) {
      await callback(e, idList[0], options);
      return;
    }
    await sendPrompt(e, baseClassMessages.choseMutiNick.list(getInfo.mutiNick(idList)), { at: true });
    const userId = sessionKey(e)
    const timeoutSeconds = Number(Config.getUserCfg('config', 'mutiNickWaitTimeOut')) || 0
    clearMutiNickState(userId)
    const state = wait_to_chose_song[userId] = {
      ids: idList,
      options,
      callback,
      timer: /** @type {NodeJS.Timeout | undefined} */ (undefined),
    };
    if (timeoutSeconds > 0) {
      state.timer = setTimeout(() => {
        if (wait_to_chose_song[userId] === state) clearMutiNickState(userId)
      }, timeoutSeconds * 1000)
      state.timer?.unref?.()
    }
    this.setContext('mutiNick', false, timeoutSeconds, baseClassMessages.selectionTimeout.text)

  }

  async mutiNick() {
    this.e = this.wrapPlatformEvent(this.e)
    const { msg } = this.e;
    const num = Number(msg.trim().match(/^[0-9]+$/)?.[0]);
    const userId = sessionKey(this.e)
    const state = wait_to_chose_song[userId]
    if (!state) return false
    if (msg.trim() === '取消') {
      clearMutiNickState(userId)
      this.finish('mutiNick', false)
      await sendMessage(this.e, baseClassMessages.cancelSelection, { at: true })
      return true
    }
    const ids = state.ids
    if (!num) {
      await sendMessage(this.e, baseClassMessages.choseMutiNick.inputNumber, { at: true });
    } else if (!ids[num - 1]) {
      await sendMessage(this.e, baseClassMessages.choseMutiNick.numberNotFound(num), { at: true });
    } else {
      clearMutiNickState(userId)
      this.finish('mutiNick', false)
      await state?.callback(this.e, ids[num - 1], state.options);
      return true;
    }
  }

  /**
   * 提取消息中的曲目与其他信息
   * @template {keyof getMicInfoFromMsgOptionsMap} T
   * @template {object} T2
   * @param {botEvent} e 事件对象
   * @param {RegExp} fncName 要去掉的命令前缀
   * @param {T[]} params 需要解析的键集合
   * @param {T2} options 其他选项
   * @param {(e: botEvent, id: idString, params: Pick<getMicInfoFromMsgOptionsMap, T> & T2) => void} callback 仅包含声明过的键
   */
  async getMicInfoFromMsg(e, fncName, params = [], options, callback) {
    let msg = e.msg.replace(fncName, '');
    /** @type {Pick<getMicInfoFromMsgOptionsMap, T>} */
    const optObj = /** @type {Pick<getMicInfoFromMsgOptionsMap, T>} */ ({});
    for (let opt of params) {
      switch (opt) {
        case 'rank': {
          let rank = /** @type {levelKind} */((msg.match(/\b(EZ|HD|IN|AT)\b/i)?.[1] || 'IN').toUpperCase())
          optObj[opt] = rank;
          msg = msg.replace(/\b(EZ|HD|IN|AT)\b/i, '')
          break;
        }
      }
    }

    if (!msg) {
      await sendMessage(e, baseClassMessages.getMicInfoFromMsg.missingSong, { at: true, quote: true });
      return;
    }

    let ids = getInfo.fuzzysongsnick(msg, undefined, true)
    if (!ids.length) {
      await sendMessage(e, baseClassMessages.getMicInfoFromMsg.notFound(msg), { at: true, quote: true })
      return;
    }

    if (ids.length > 1) {
      await this.choseMutiNick(e, ids, { ...optObj, ...options }, async (e, id, optObj) => {

        let info = getInfo.info(id, true)
        if (!info) {
          await sendMessage(e, baseClassMessages.getMicInfoFromMsg.infoMissing(id), { at: true, quote: true })
          logger.error(`phi-plugin错误：未找到曲目ID为${id}的曲目信息！`)
          return;
        }
        if ('rank' in optObj) {
          const { rank } = optObj
          if (!info.chart[/** @type {levelKind} */(rank)]) {
            await sendMessage(e, baseClassMessages.getMicInfoFromMsg.noDifficulty(info.song, rank), { at: true })
            return;
          }
        }

        await callback(e, id, optObj)
      })
    } else {
      const id = ids[0];
      let info = getInfo.info(id, true)
      if (!info) {
        await sendMessage(e, baseClassMessages.getMicInfoFromMsg.infoMissing(id), { at: true, quote: true })
        logger.error(`phi-plugin错误：未找到曲目ID为${id}的曲目信息！`)
        return;
      }
      if ('rank' in optObj) {
        const { rank } = optObj
        if (!info.chart[/** @type {levelKind} */(rank)]) {
          await sendMessage(e, baseClassMessages.getMicInfoFromMsg.noDifficulty(info.song, rank), { at: true })
          return;
        }
      }
      await callback(e, id, { ...optObj, ...options })
    }
  }

}
