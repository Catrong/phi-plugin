import { Readable } from 'node:stream'
import JSZip from 'jszip'
import { z } from 'zod'

export class TapTapSaveError extends Error {
    constructor() {
        super('TapTap 上游返回错误，请稍后重试。')
    }
}

const message = z.string().trim().min(1)
const errorResponse = z.union([
    z.object({ error: z.union([message, z.object({ message })]) }),
    z.object({ code: z.union([z.int().min(400).max(599), z.string().regex(/^[45]\d{2}$/)]), message }),
])

/** @param {ArrayBuffer} bytes */
function isUpstreamError(bytes) {
    const buffer = Buffer.from(bytes)
    const prefix = buffer.toString('utf8', 0, 1024).trimStart()
    if (/^(?:<!doctype\s+html\b|<html\b|(?:<\?xml[^>]*>\s*)?<Error\b)/i.test(prefix)) return true
    if (!prefix.startsWith('{')) return false
    try {
        return errorResponse.safeParse(JSON.parse(buffer.toString('utf8').trimStart())).success
    } catch (error) {
        if (error instanceof SyntaxError) return false
        throw error
    }
}

/** @param {import('node-fetch').Response} response */
export async function readSaveArchive(response) {
    if (!response.ok) {
        if (response.body instanceof Readable) response.body.destroy()
        throw new TapTapSaveError()
    }
    const bytes = await response.arrayBuffer()
    try {
        return await JSZip.loadAsync(bytes)
    } catch (error) {
        if (isUpstreamError(bytes)) throw new TapTapSaveError()
        throw new Error('解压zip文件失败！ ' + error, { cause: error })
    }
}
