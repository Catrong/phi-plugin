import type { PlatformMessageInput } from '../../components/platform/types.js'

export type MessageElementKind = 'image' | 'text' | 'markdown' | 'button' | 'file' | 'forward'
type Lazy<T> = T | Promise<T> | (() => T | Promise<T>)
export type Action = buttonCommandObject | { button: buttonCommandObject }
export type Actions = Action[][] | Action[]
export interface MessageParts {
    image?: Lazy<PlatformMessageInput | Buffer | object>
    text?: Lazy<PlatformMessageInput | object>
    title?: string
    markdown?: string
    button?: Lazy<Actions>
    actions?: Actions
    fallback?: { text: string }
    options?: SendMessageOptions
}
export interface SendMessageOptions {
    at?: boolean
    quote?: boolean
    recallMsg?: number
    layout?: 'auto' | 'merged' | 'separate'
    data?: Record<string, unknown>
    order?: MessageElementKind[]
    requireOfficialBot?: boolean
    compose?: (parts: Record<string, unknown>, order: MessageElementKind[], context: { e: object, parts: MessageParts, order: MessageElementKind[] }) => unknown[]
}
export type SendResult =
    | { status: 'sent', ids: string[], receipt: unknown }
    | { status: 'partial', ids: string[], receipt: unknown, failedParts: MessageElementKind[], error: Error }
    | { status: 'skipped', reason: 'disabled' | 'unsupported' }
    | { status: 'failed', error: Error, receipt?: unknown }
