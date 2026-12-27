import { shortcutCommands } from './koishiCommandNames.js'

/** @typedef {typeof import('./koishiCommandNames.cjs').commandFunctions} Functions */
/** @typedef {{[K in keyof Functions]: `${K}.${Functions[K][number]}`}[keyof Functions]} CommandId */

const commands = new Map(shortcutCommands.map(item => [item.id, item]))
/** @satisfies {Partial<Record<CommandId, string[]>>} */
const aliases = {
    'phisong.comment': ['cmt'],
    'market.marketPage': ['pr'],
    'b19.b19': ['pgr'],
    'b19.p30': ['x30'],
    'b19.overLevelB30': ['越30'],
    'b19.lmtAcc': ['lmtAcc'],
    'guessGame.start': ['ltr', 'tipgame', 'friberg'],
    'user.analyze2025SaveHistory': ['history'],
    'grks.hint': ['grks hint'],
    'grks.guess': ['grks'],
}

/** @param {CommandId} id @param {string} [args] @param {string} [alias] */
export function actionCommand(id, args = '', alias) {
    const spec = commands.get(id)
    if (!spec) throw new Error('未知快捷指令 ' + id)
    if (alias !== undefined && !Object.entries(aliases).some(([key, list]) => key === id && list.includes(alias))) {
        throw new Error('快捷指令别名不匹配 ' + id)
    }
    if (/[\r\n\0]/.test(args)) throw new Error('快捷参数含控制字符')
    return { text: [alias ?? spec.text, args].filter(Boolean).join(' '), bare: spec.bare }
}
