import type { MessageParts } from './types.js'

type Message = MessageParts | ((...args: never[]) => MessageParts)
export type messagesClass = Record<string, Message | Record<string, Message>>
export type wordsClass = Record<string, Record<string, string | ((...args: never[]) => string)>>
