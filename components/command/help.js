import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { shortcutCommands } from '../platform/koishiCommandNames.js'

const groups = z.array(z.looseObject({
    group: z.string(),
    list: z.array(z.looseObject({
        command: z.string().optional(),
        title: z.string(),
        eg: z.string(),
        desc: z.string(),
    })),
}))

const source = new URL('../../resources/info/help.json', import.meta.url)
const catalog = new Map(shortcutCommands.map(item => [item.id, item]))
/** @type {Map<string, string>} */
const usages = new Map()

export const helpGroup = groups.parse(JSON.parse(readFileSync(source, 'utf8'))).map(group => ({
    ...group,
    list: group.list.map(item => {
        if (!item.command) return item
        const spec = catalog.get(item.command)
        if (!spec || usages.has(item.command)) throw new Error('帮助指令缺失或重复 ' + item.command)
        if (!item.eg.startsWith(item.title)) throw new Error('帮助示例与指令不一致 ' + item.command)
        const title = '/' + spec.text
        const args = item.eg.slice(item.title.length)
        usages.set(item.command, spec.text + args)
        return { ...item, title, eg: title + args }
    }),
}))

/** @param {string} key @param {string} fnc @param {string} text */
export function commandUsage(key, fnc, text) {
    const example = usages.get(key + '.' + fnc) ?? text
    return '用法 ' + example + '。args 仅填写参数，也可传入完整原始指令。'
}
