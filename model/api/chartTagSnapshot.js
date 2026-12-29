import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import axios from 'axios'
import logger from '../../components/Logger.js'
import { dataPath } from '../filesystem/path.js'
import { APIBASEURL } from '../game/constNum.js'
import { createTagAnalyzer, manifestSchema, snapshotSchema } from '../game/tagAnalysis/chartTagSnapshot.js'
import botApiAuth from './botApiAuth.js'

const unzip = promisify(gunzip)
const cacheFile = path.join(dataPath, 'chart-tag-snapshot.bin')
const maxAge = 48 * 3600_000
/** @typedef {import('../game/tagAnalysis/chartTagSnapshot.js').TagManifest} Manifest */
/** @type {Awaited<ReturnType<typeof readTagBundle>>} */
let current
/** @type {Promise<void> | undefined} */
let restored
let running = false

/** @param {Manifest} manifest */
function validTime(manifest) {
    const age = Date.now() - Date.parse(manifest.generatedAt)
    return age >= -60_000 && age < maxAge
}

/** @param {Buffer} bundle */
export async function readTagBundle(bundle) {
    const split = bundle.indexOf(10)
    if (split < 0 || split > 2048) throw Error('标签快照文件头无效')
    const manifest = manifestSchema.parse(JSON.parse(bundle.subarray(0, split).toString()))
    if (!validTime(manifest)) return
    const bytes = bundle.subarray(split + 1)
    if (bytes.length !== manifest.bytes || createHash('sha256').update(bytes).digest('hex') !== manifest.sha256) {
        throw Error('标签快照完整性校验失败')
    }
    const raw = await unzip(bytes, { maxOutputLength: 32 * 1024 * 1024 })
    const snapshot = snapshotSchema.parse(JSON.parse(raw.toString()))
    return { manifest, charts: snapshot.charts, analyze: createTagAnalyzer(snapshot, 'v3') }
}

export async function getTagCharts() {
    await (restored ??= restore())
    return current && validTime(current.manifest) ? current.charts : undefined
}

async function restore() {
    try {
        current = await readTagBundle(await fs.readFile(cacheFile))
    } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
            logger.warn('[phi-plugin] 标签快照缓存损坏', error)
        }
    }
}

/** @param {Manifest} input */
export async function refreshChartTagSnapshot(input) {
    if (running) return
    running = true
    try {
        await (restored ??= restore())
        const manifest = manifestSchema.parse(input)
        if (!validTime(manifest) || current?.manifest.version === manifest.version ||
            (current && Date.parse(manifest.generatedAt) <= Date.parse(current.manifest.generatedAt))) return
        const route = '/bot/chart-tag-snapshots/' + manifest.version
        const response = await axios.get(APIBASEURL + route, {
            headers: botApiAuth.sign('GET', route, ''), responseType: 'arraybuffer',
            maxRedirects: 0, maxContentLength: manifest.bytes, signal: AbortSignal.timeout(120_000),
        })
        const bundle = Buffer.concat([Buffer.from(JSON.stringify(manifest) + '\n'), response.data])
        const next = await readTagBundle(bundle)
        if (!next) throw Error('下载的标签快照已过期')
        await fs.mkdir(dataPath, { recursive: true })
        const temp = cacheFile + '.' + randomUUID()
        try {
            await fs.writeFile(temp, bundle, { flag: 'wx' })
            await fs.rename(temp, cacheFile)
            current = next
        } finally {
            await fs.rm(temp, { force: true })
        }
    } catch (error) {
        logger.warn('[phi-plugin] 标签快照更新失败', error instanceof Error ? error.message : String(error))
    } finally {
        running = false
    }
}

/** @param {ReturnType<import('../save/Save.js').default['getPool']>} pool */
export async function analyzeChartTags(pool) {
    await (restored ??= restore())
    if (!current || !validTime(current.manifest)) throw Error('谱面标签快照尚未就绪或已过期，请等待同步')
    const phiRanks = new Map(pool.phi.map((record, index) => [record, index + 1]))
    const bestRanks = new Map(pool.best.map((record, index) => [record, index + 1]))
    const scores = pool.ranked.flatMap(record => {
        if (record.rank === 'LEGACY' || !record.difficulty) return []
        return [{ id: record.id, level: record.rank, rks: record.rks, score: record.score,
            acc: record.acc, difficulty: record.difficulty, phiN: phiRanks.get(record), bestN: bestRanks.get(record) }]
    })
    return current.analyze(scores, pool.total)
}
