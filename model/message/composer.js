/** @import {MessageParts, MessageElementKind} from './types.js' */
/**
 * 消息元素默认组装顺序：图片 → 文本 → Markdown → 按钮。
 * 调用方可以通过 `sendMessage(e, parts, { order })` 覆盖，或通过
 * `sendMessage(e, parts, { compose })` 完全接管组装过程。
 * @type {MessageElementKind[]}
 */
export const DEFAULT_MESSAGE_ORDER = ['image', 'text', 'markdown', 'button']

/** @param {unknown} value */
export function isEmpty(value) {
    return value === undefined || value === null || value === false || value === ''
}

/**
 * 按顺序把图片、文本、Markdown 等元素组装成一条消息数组。
 * 这是默认组装器，可通过 `sendMessage` 的 `compose` 选项替换。
 * @param {Record<string, unknown>} parts
 * @param {MessageElementKind[]} [order]
 * @param {{ e?: any, parts?: MessageParts }} [context]
 * @returns {unknown[]}
 */
export function composeMessage(parts, order = DEFAULT_MESSAGE_ORDER, context = {}) {
    /** @type {unknown[]} */
    const message = []
    let previousKind = ''
    for (const kind of order) {
        const value = parts?.[kind]
        if (isEmpty(value)) continue
        const items = (Array.isArray(value) ? value : [value]).filter(item => !isEmpty(item))
        if (!items.length) continue
        if (message.length && previousKind !== kind) {
            const last = message.length - 1
            if (!hasBoundaryNewline(message[last], false) && !hasBoundaryNewline(items[0], true)) {
                if (kind === 'text' || kind === 'markdown') {
                    const padded = addBoundaryNewline(items[0], true)
                    if (padded !== undefined) items[0] = padded
                    else message.push('\n')
                } else {
                    const padded = addBoundaryNewline(message[last], false)
                    if (padded !== undefined) message[last] = padded
                    else message.push('\n')
                }
            }
        }
        message.push(...items)
        previousKind = kind
    }
    return message
}

/** @param {unknown} value @returns {string | undefined} */
function boundaryText(value) {
    if (typeof value === 'string') return value
    if (value && typeof value === 'object') {
        if ('text' in value && typeof value.text === 'string') return value.text
        if ('content' in value && typeof value.content === 'string') return value.content
    }
}

/** @param {unknown} value @param {boolean} start */
function hasBoundaryNewline(value, start) {
    const text = boundaryText(value)
    return text !== undefined && (start ? text.startsWith('\n') : text.endsWith('\n'))
}

/** @param {unknown} value @param {boolean} start @returns {unknown} */
export function addBoundaryNewline(value, start) {
    const text = boundaryText(value)
    if (text === undefined) return undefined
    const padded = hasBoundaryNewline(value, start) ? text : start ? `\n${text}` : `${text}\n`
    if (typeof value === 'string') return padded
    if (value && typeof value === 'object') {
        return 'text' in value ? { ...value, text: padded } : { ...value, content: padded }
    }
}

