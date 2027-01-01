import assert from 'node:assert/strict'
import test from 'node:test'
import { Response } from 'node-fetch'
import JSZip from 'jszip'
import { readSaveArchive } from '../lib/saveArchive.js'

test('HTTP 失败和伪装成成功的上游错误只返回固定提示', async () => {
    for (const response of [
        new Response('private', { status: 503 }),
        new Response('{"code":403,"error":"private"}'),
        new Response('{"code":500,"message":"private"}'),
        new Response('  <?xml version="1.0"?>\n<Error><Code>AccessDenied</Code></Error>'),
        new Response('<!DOCTYPE html><html>private</html>'),
    ]) {
        await assert.rejects(readSaveArchive(response), { message: 'TapTap 上游返回错误，请稍后重试。' })
    }
})

test('损坏的 ZIP 和不明确的正文保留解压错误', async () => {
    for (const body of ['PK\x03\x04broken', '{"error":', '{"code":200,"message":"ok"}', '']) {
        await assert.rejects(readSaveArchive(new Response(body)), /解压zip文件失败/)
    }
})

test('正常存档即使响应类型错误也能读取', async () => {
    const bytes = await new JSZip().file('gameRecord', 'record').generateAsync({ type: 'nodebuffer' })
    const archive = await readSaveArchive(new Response(bytes, { headers: { 'Content-Type': 'text/html' } }))
    assert.equal(await archive.file('gameRecord')?.async('string'), 'record')
})
