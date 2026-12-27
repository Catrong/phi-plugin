/** @import { Action, Actions } from './types.js' */
import { literalCommandHead } from '../../components/platform/commandHead.js'
import { actionCommand } from '../../components/platform/commandAction.js'
import Config from '../../components/Config.js'

export function messageHead() {
    const head = literalCommandHead(Config.getUserCfg('config', 'cmdhead') || '')
    if (head === null) throw new Error('快捷指令需要可直接输入的指令头')
    return head
}

/** @param {import('../../components/platform/commandAction.js').CommandId} id @param {string} label @param {string} [args] @param {string} [alias] */
export function commandAction(id, label, args, alias) {
    const command = actionCommand(id, args, alias)
    return command.bare ? butCmd('/' + command.text, label, undefined, true) : butCmd(command.text, label)
}

/** @param {unknown} value */
export function escapeMarkdownText(value) {
    return String(value ?? '')
        .replace(/[\u0000-\u001f\u007f]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\\/g, '\\\\')
        .replace(/([|*_`~])/g, '\\$1')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
}

/** @param {unknown} value */
export function escapeCommandAttribute(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
}

/** @param {string} text @param {string} show */
export function mdCmd(text, show) {
    const command = encodeURIComponent(text).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    return `[${String(show ?? '')}](mqqapi://aio/inlinecmd?command=${command}&enter=false&reply=false)`
}

/** 
 * @param {string} command 省略命令头的指令文本
 * @param {string} label
 * @param {buttonStyle} [style] 按钮样式:1-蓝框蓝字,2-灰框黑字,3-灰框红字,4-蓝底白字,其他均为灰框黑字
 * @param {boolean} [withOutHead=false] 不填充指令头
 * @returns {buttonCommandObject}
 */
export function butCmd(command, label, style, withOutHead = false) {
    const head = withOutHead ? '' : messageHead()
    let cmdStr = '';
    if (!withOutHead) {
        cmdStr = '/';
        if (head) cmdStr += `${head} `;
    }
    cmdStr += command;
    return { command: cmdStr, label, style }
}

/**
 * 统一按钮定义，兼容 `{ button }` 与旧 `{ command, label }` 结构。
 * @param {Action[]} row
 */
function normalizeButtonRow(row) {
    const result = []
    for (const item of row || []) {
        const button = 'button' in item ? item.button : item
        if (!button?.command || !button?.label) continue
        const command = String(button.command).trim()
        const label = String(button.label).trim()
        const style = button.style
        if (!command || !label) continue
        result.push(style === undefined ? { command, label } : { command, label, style })
    }
    return result
}

/** @param {Actions} rows @returns {rows is Action[]} */
function isFlat(rows) {
    return !Array.isArray(rows[0])
}

/**
 * 规范化二维按钮列表：第一维代表行，第二维代表列。
 * 兼容旧的一维列表，按单行处理。
 * @param {Actions} rows
 */
export function normalizeButtonRows(rows) {
    const inputRows = isFlat(rows) ? [rows] : rows
    const seen = new Set()
    const result = []
    for (const row of inputRows) {
        const normalized = []
        for (const button of normalizeButtonRow(row)) {
            if (seen.has(button.command)) continue
            seen.add(button.command)
            normalized.push(button)
        }
        if (normalized.length) result.push(normalized)
    }
    return result
}

/**
 * 构建通用的快捷操作菜单：每个输入行输出一行，行内指令用 ` | ` 间隔。
 * @param {Actions} rows 二维按钮列表
 */
export function buildQuickCommandMarkdown(rows) {
    const normalizedRows = normalizeButtonRows(rows)
    if (!normalizedRows.length) return ''
    return normalizedRows.map(inputRow => inputRow.map(item => mdCmd(item.command, item.label)).join(' | ')).join('\n')
}

/**
 * 构建分组快捷操作：每段先输出标题行，再输出该段的指令行。
 * @param {{title?: string, buttons?: Actions, commands?: Actions}[]} sections
 */
export function buildQuickCommandSectionsMarkdown(sections) {
    const blocks = []
    for (const section of sections || []) {
        const block = buildQuickCommandMarkdown(section?.buttons || section?.commands || [])
        if (!block) continue
        const title = String(section?.title ?? '').trim()
        blocks.push(title ? `${title}\n${block}` : block)
    }
    return blocks.join('\n\n')
}

/**
 * 构建 QQ 官方消息接口的指令键盘。
 * @param {Actions} rows 二维按钮列表
 */
export function buildQuickCommandKeyboard(rows) {
    const normalizedRows = normalizeButtonRows(rows)
    if (!normalizedRows.length) return undefined
    const keyboardRows = []
    let index = 0
    for (const inputRow of normalizedRows) {
        for (let offset = 0; offset < inputRow.length && keyboardRows.length < 5; offset += 3) {
            const row = inputRow.slice(offset, offset + 3)
            keyboardRows.push({
                buttons: row.map(item => ({
                    id: `phi-quick-${index++}`,
                    render_data: { label: Array.from(item.label).slice(0, 10).join(''), style: item.style ?? 1 },
                    action: {
                        type: 2,
                        permission: { type: 2 },
                        data: item.command,
                        enter: false,
                        unsupport_tips: '当前 QQ 版本不支持指令按钮，请手动发送指令。',
                    },
                })),
            })
        }
    }
    return keyboardRows.length ? { content: { rows: keyboardRows } } : undefined
}
