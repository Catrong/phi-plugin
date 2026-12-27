import { buildQuickCommandMarkdown, normalizeButtonRows, buildQuickCommandKeyboard } from './action.js'
import { segment } from '../../components/index.js'
import Config from '../../components/Config.js'
import platform from '../../components/platform/index.js'

/**
 * 判断当前事件是否来自 QQ 官方机器人。
 * QQ 官方机器人使用 QQBot 适配器，支持指令链接和 Markdown。
 * @param {any} e
 */
export function isOfficialBot(e) {
    const adapter = platform.getAdapterName(e)
    return typeof adapter === 'string' && /^(qqbot|qq[-_ ]?official[-_ ]?bot)$/i.test(adapter.trim())
}

/**
 * 判断是否为 QQ 频道的私聊会话：用户 ID 带 qg_ 前缀且不是群聊。
 * 频道私聊接口只收基础消息，Markdown 与按钮都不生效。
 * @param {any} e
 */
export function isGuildDirect(e) {
    if (!e || e.isGroup) return false
    return String(e.user_id ?? e.userId ?? '').startsWith('qg_')
}

/**
 * 当前快捷操作发送方式。
 * 兼容旧布尔配置：true -> markdown，false -> off。
 * 频道私聊不支持 Markdown 与按钮，一律按 off 处理。
 * @param {any} [e]
 * @returns {'off' | 'markdown' | 'button'}
 */
export function getShortcutMode(e) {
    if (isGuildDirect(e)) return 'off'
    const value = Config.getUserCfg('config', 'LetterMarkdown')
    if (value === false || value === 'off') return 'off'
    if (value === 'button') return 'button'
    return 'markdown'
}

/**
 * 构建 Yunzai `segment.button` 按钮行。
 * 每个输入行的列数超过 3 时自动换行，行与行之间不会接续排列。
 * @param {import('./types.js').Actions} rows 二维按钮列表
 */
export function buildQuickCommandButtons(rows) {
    const normalizedRows = normalizeButtonRows(rows)
    if (!normalizedRows.length) return undefined
    const buttonRows = []
    for (const inputRow of normalizedRows) {
        for (let offset = 0; offset < inputRow.length && buttonRows.length < 5; offset += 3) {
            buttonRows.push(inputRow.slice(offset, offset + 3).map(item => ({
                text: Array.from(item.label).slice(0, 10).join(''),
                input: item.command,
                send: false,
                reply: false,
            })))
        }
    }
    return buttonRows.length ? segment.button(...buttonRows) : undefined
}

/** @param {any} e @param {import('./types.js').Actions} buttons */
export function quickCommandReplyData(e, buttons) {
    if (!isOfficialBot(e)) return {}
    const keyboard = buildQuickCommandKeyboard(buttons)
    return keyboard ? { keyboard } : {}
}

/** @param {object} event @param {import('./types.js').MessageParts} parts @param {boolean} requireOfficial */
export function resolveShortcuts(event, parts, requireOfficial) {
    if (parts.button && parts.actions) throw new TypeError('快捷操作重复定义')
    const buttons = parts.actions ?? (Array.isArray(parts.button) ? parts.button : [])
    if (!parts.markdown && !buttons.length) return {}
    const mode = getShortcutMode()
    if (mode === 'off') return { reason: /** @type {const} */ ('disabled') }
    if (isGuildDirect(event) || (requireOfficial && !isOfficialBot(event))) {
        return { reason: /** @type {const} */ ('unsupported') }
    }
    if (mode === 'button' && platform.hasButtonSegment?.() !== false) {
        const button = buildQuickCommandButtons(buttons)
        if (button) return { button }
    }
    const text = parts.markdown || buildQuickCommandMarkdown(buttons)
    if (!text) throw new TypeError('快捷操作缺少有效指令')
    return {
        markdown: segment.markdown(text),
        data: mode === 'markdown' ? quickCommandReplyData(event, buttons) : {},
    }
}
