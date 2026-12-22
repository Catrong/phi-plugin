import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const git = promisify(execFile)

/** @param {string} cwd */
export async function fetchUpstream(cwd) {
    const read = async (/** @type {string[]} */ args) => (await git('git', ['-C', cwd, ...args])).stdout.trim()
    const branch = await read(['symbolic-ref', '--short', 'HEAD'])
    const remote = await read(['config', '--get', `branch.${branch}.remote`])
    const ref = await read(['config', '--get', `branch.${branch}.merge`])
    await git('git', ['-C', cwd, 'fetch', '--', remote, ref])
    return read(['rev-parse', '--verify', 'FETCH_HEAD^{commit}'])
}

/** @typedef {{status: string, path: string, from?: string}} Change */

/** @param {string} cwd @param {string[]} args */
async function fields(cwd, args) {
    const { stdout } = await git('git', args, { cwd, windowsHide: true, maxBuffer: 16 * 1024 * 1024 })
    return stdout.split(String.fromCharCode(0)).slice(0, -1)
}

/** @param {string} cwd @param {string} range @param {boolean} [reset] @returns {Promise<Change[]>} */
export async function fileChanges(cwd, range, reset = false) {
    const args = ['diff', '--name-status', '-z', '--find-renames']
    if (reset) args.push('-R')
    const parts = await fields(cwd, [...args, range, '--'])
    const changes = []
    for (let i = 0; i < parts.length;) {
        const status = parts[i++][0]
        const from = status === 'R' ? parts[i++] : undefined
        const path = parts[i++]
        if (!path) throw new Error('Git 文件差异输出不完整')
        changes.push({ status, path, from })
    }
    if (reset) {
        const extras = await fields(cwd, ['ls-files', '--others', '--exclude-standard', '-z'])
        const tracked = new Set(changes.map(change => change.path))
        for (const path of extras) {
            if (!tracked.has(path) && !path.startsWith('resources/themes/')) changes.push({ status: 'D', path, from: undefined })
        }
    }
    return changes
}

/** @param {string} path */
function category(path) {
    if (/^(package[.]json|package-lock[.]json|pnpm-lock[.]yaml|yarn[.]lock)$/.test(path)) return '依赖'
    if (/^(docs|tests|[.]github)[/]/.test(path) || /^(README[^/]*|LICENSE[^/]*|CHANGELOG[.]md)$/i.test(path)) return '文档或测试'
    if (path === 'resources/info/.phi-data.json') return '版本清单'
    if (path.startsWith('resources/info/') && /[.](csv|json|ya?ml|txt)$/i.test(path)) return '曲库'
    if (path.startsWith('resources/') && /[.](html|css|png|jpe?g|webp|gif|svg|woff2?|ttf|otf|art)$/i.test(path)) return '静态资源'
    if (path.startsWith('config/')) return '配置'
    if (/[.](mjs|cjs|js|ts)$/i.test(path)) return '业务代码'
    return '其他文件'
}

/** @param {Change[]} changes */
export function updatePlan(changes) {
    const counts = { added: 0, deleted: 0, modified: 0, renamed: 0 }
    const kinds = new Set()
    for (const { status, path, from } of changes) {
        if (status === 'A') counts.added++
        else if (status === 'D') counts.deleted++
        else if (status === 'R') counts.renamed++
        else counts.modified++
        kinds.add(category(path))
        if (from) kinds.add(category(from))
    }
    const reasons = ['依赖', '业务代码', '配置', '其他文件'].filter(kind => kinds.has(kind))
    const restart = reasons.length > 0
    return { ...counts, total: changes.length, restart, reasons, reload: !restart && kinds.has('曲库') }
}
