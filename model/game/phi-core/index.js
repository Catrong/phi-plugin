/**
 * phi-core —— Phigros 评分 / 推分核心（纯 ESM、零依赖、不读存档也不读曲库）。
 *
 * 兼容契约：本文件的函数签名与 `phib19/src/core/var/scoring.ts` 1:1 对齐，
 * 便于 Web / API / Bot 三端逐步把各自重复实现换成同一份代码。
 *
 * 计分口径（三端必须一致）：
 *   - 单曲 rks = difficulty * ((acc - 55) / 45)²，acc ∈ [70, 100]；acc === 100 时即为 difficulty。
 *   - B30 = P3 + B27：phi 为 acc === 100 的前 3 条，best 为全部成绩的前 27 条，两者允许重复。
 *   - total = (Σphi + Σbest) / 30，未满池同样除以 30。
 *   - 排名全序：rks 降序 → id 码点升序 → level 升序（同分不再依赖输入顺序）。
 *
 * 与 legacy `scoring.ts` 的差异（均已在下文逐项注明，属有意为之）：
 *   1. 同分排序改为按 id 码点、再 level 升序，跨端结果确定可复现。
 *   2. 同一 id + level 的重复成绩只保留 rks 最高的一条（个人最佳，避免重复计分）。
 *   3. 非法成绩（level 非 0..3 整数 / acc ∉ [0, 100] / difficulty ≤ 0）整条忽略，不占用名额。
 *   4. 数字字符串（如 "15.2"）按数字处理，便于各端直接消费 JSON 载荷。
 *   - 另新增 `simulateSeries()`：多曲连续「个人最佳」模拟，返回新池、排名变化与进出榜。
 *
 * 约定：全部为纯函数，不修改入参；返回的记录是 `{ ...原记录, level, acc, difficulty, rks }`，
 * 其余业务字段（fc / score / song / rank / ...）原样透传。
 */

/** Best 27 名额。 */
export const BEST_SLOTS = 27
/** Phi 3 名额。 */
export const PHI_SLOTS = 3
/** 合法难度下标上限：0 EZ / 1 HD / 2 IN / 3 AT（4 = LEGACY，不计入 B30）。 */
export const LEVEL_MAX = 3
/** 合法难度下标表。 */
export const LEVELS = Object.freeze([0, 1, 2, 3])
/** 计入 rks 的最低 ACC（百分数）。 */
export const MIN_ACC = 70
/** ACC 上界 / 满分。 */
export const MAX_ACC = 100

/**
 * 归一化数字：接受 number 与「非空数字字符串」，其余（NaN / Infinity / null / 对象 / 空串）一律 null。
 * @param {unknown} value
 * @returns {number | null}
 */
function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

/**
 * 合法难度下标：整数且 0 <= level <= 3（数字字符串按数字处理）。
 * @param {unknown} level
 * @returns {boolean}
 */
export function isValidLevel(level) {
  const value = toNumber(level)
  return value !== null && Number.isInteger(value) && value >= 0 && value <= LEVEL_MAX
}

/**
 * 合法 ACC：有限数字且 0 <= acc <= 100。
 * @param {unknown} acc
 * @returns {boolean}
 */
export function isValidAcc(acc) {
  const value = toNumber(acc)
  return value !== null && value >= 0 && value <= MAX_ACC
}

/**
 * 把任意输入归一化成合法成绩；非法返回 null（调用方据此整条忽略）。
 * @param {unknown} chart
 * @returns {{ id: string, level: number, acc: number, difficulty: number } | null}
 */
export function normalizeChart(chart) {
  if (!chart || typeof chart !== 'object') return null
  const rawId = /** @type {{ id?: unknown }} */ (chart).id
  const id = typeof rawId === 'string'
    ? rawId
    : toNumber(rawId) === null ? null : String(toNumber(rawId))
  if (id === null || id === '') return null
  const level = toNumber(/** @type {{ level?: unknown }} */ (chart).level)
  if (level === null || !Number.isInteger(level) || level < 0 || level > LEVEL_MAX) return null
  const acc = toNumber(/** @type {{ acc?: unknown }} */ (chart).acc)
  if (acc === null || acc < 0 || acc > MAX_ACC) return null
  const difficulty = toNumber(/** @type {{ difficulty?: unknown }} */ (chart).difficulty)
  if (difficulty === null || !(difficulty > 0)) return null
  return { id, level, acc, difficulty }
}

/**
 * 成绩是否可用于计分。
 * @param {unknown} chart
 * @returns {boolean}
 */
export function isValidChart(chart) {
  return normalizeChart(chart) !== null
}

/**
 * 成绩唯一键，与 legacy `key()` 完全一致。
 * @param {{ id: string, level: number }} chart
 * @returns {string}
 */
export function chartKey(chart) {
  const level = toNumber(/** @type {{ level?: unknown }} */ (chart)?.level)
  const raw = /** @type {{ id?: unknown, level?: unknown }} */ (chart)
  return `${raw?.id}:${level ?? raw?.level}`
}

/**
 * 按 Unicode 码点比较两个字符串（不是 UTF-16 码元、也不受 locale 影响）。
 * 例：'\uE000' < '\u{10000}'（码点序），而 UTF-16 码元序会得到相反结果。
 * @param {string} left
 * @param {string} right
 * @returns {number} 负数表示 left 在前
 */
export function compareCodePoints(left, right) {
  const a = String(left)
  const b = String(right)
  if (a === b) return 0
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    const ca = /** @type {number} */ (a.codePointAt(i))
    const cb = /** @type {number} */ (b.codePointAt(j))
    if (ca !== cb) return ca < cb ? -1 : 1
    i += ca > 0xffff ? 2 : 1
    j += cb > 0xffff ? 2 : 1
  }
  const restA = a.length - i
  const restB = b.length - j
  if (restA === restB) return 0
  return restA < restB ? -1 : 1
}

/**
 * 排名全序：rks 降序 → id 码点升序 → level 升序。
 * @param {{ rks: number, id: string, level: number }} a
 * @param {{ rks: number, id: string, level: number }} b
 * @returns {number}
 */
export function compareScores(a, b) {
  if (a.rks !== b.rks) return b.rks - a.rks
  const byId = compareCodePoints(a.id, b.id)
  if (byId !== 0) return byId
  const levelA = toNumber(a.level) ?? 0
  const levelB = toNumber(b.level) ?? 0
  return levelA - levelB
}

/**
 * 单曲等效 rks。
 * @param {number} acc ACC 百分数
 * @param {number} difficulty 曲目定数
 * @returns {number} 无效输入统一返回 0
 */
export function rks(acc, difficulty) {
  const a = toNumber(acc)
  const d = toNumber(difficulty)
  if (a === null || d === null) return 0
  if (!(a >= MIN_ACC && a <= MAX_ACC && d > 0)) return 0
  return d * ((a - 55) / 45) ** 2
}

/**
 * 反算达到目标 rks 所需的 ACC（含向上取整，避免展示一个实际达不到目标的 ACC）。
 * @param {number} target 目标 rks
 * @param {number} difficulty 曲目定数
 * @param {number} [digits] 指定小数位时向上取整到该精度
 * @returns {number | null} 目标不可达时返回 null
 */
export function requiredAcc(target, difficulty, digits) {
  const t = toNumber(target)
  const d = toNumber(difficulty)
  if (t === null || d === null) return null
  if (!(t >= 0 && t <= d && d > 0)) return null
  const acc = Math.max(MIN_ACC, 55 + 45 * Math.sqrt(t / d))
  if (digits === undefined) return acc
  const scale = 10 ** digits
  if (!Number.isFinite(scale) || scale <= 0) return acc
  const ticks = Math.floor(acc * scale)
  return rks(ticks / scale, d) + 1e-13 >= t ? ticks / scale : (ticks + 1) / scale
}

/**
 * 构建 B30 池。
 *
 * - 非法记录整条忽略；同 id + level 重复只保留 rks 最高的一条。
 * - `ranked` 为全部合法成绩（去重后）按全序排列，不受 27 名额限制。
 * - `byChart` 键为 `"id:level"`。
 *
 * @template {ChartScore} T
 * @param {Iterable<T>} records
 * @returns {Pool<T>}
 */
export function buildPool(records) {
  const source = records === null || records === undefined ? [] : records
  if (typeof source === 'string' || typeof (/** @type {any} */ (source)[Symbol.iterator]) !== 'function') {
    throw new TypeError('buildPool(records)：records 必须是可迭代的成绩集合')
  }
  /** @type {Map<string, ScoredChart<T>>} */
  const unique = new Map()
  for (const record of source) {
    const chart = normalizeChart(record)
    if (!chart) continue
    const key = `${chart.id}:${chart.level}`
    const scored = /** @type {ScoredChart<T>} */ ({
      .../** @type {any} */ (record),
      id: chart.id,
      level: chart.level,
      acc: chart.acc,
      difficulty: chart.difficulty,
      rks: rks(chart.acc, chart.difficulty),
    })
    const current = unique.get(key)
    if (!current || scored.rks > current.rks) unique.set(key, scored)
  }
  const ranked = /** @type {ScoredChart<T>[]} */ ([...unique.values()].sort(compareScores))
  const best = ranked.slice(0, BEST_SLOTS)
  const phi = /** @type {ScoredChart<T>[]} */ (ranked.filter(item => item.acc === MAX_ACC).slice(0, PHI_SLOTS))
  const sum = [...phi, ...best].reduce((total, item) => total + item.rks, 0)
  return {
    ranked,
    best,
    phi,
    sum,
    total: sum / (BEST_SLOTS + PHI_SLOTS),
    bestFloor: best[BEST_SLOTS - 1]?.rks ?? 0,
    phiFloor: phi[PHI_SLOTS - 1]?.rks ?? 0,
    byChart: new Map(ranked.map(item => [`${item.id}:${item.level}`, item])),
  }
}

/**
 * 只模拟一局的「个人最佳」：满分可同时替换 B27 和 P3 的末位。
 * 非法 chart（level 非 0..3 整数 / acc ∉ [0,100] / difficulty ≤ 0）返回全 0，不会产生假收益。
 * @param {Pool} pool
 * @param {ChartScore} chart
 * @returns {{ chartGain: number, totalGain: number }}
 */
export function simulate(pool, chart) {
  const empty = { chartGain: 0, totalGain: 0 }
  const normalized = normalizeChart(chart)
  if (!normalized) return empty
  const byChart = pool?.byChart
  if (!byChart || typeof byChart.get !== 'function') return empty
  const old = byChart.get(`${normalized.id}:${normalized.level}`)
  const next = rks(normalized.acc, normalized.difficulty)
  const previous = old?.rks ?? 0
  const bestFloor = toNumber(pool?.bestFloor) ?? 0
  const phiFloor = toNumber(pool?.phiFloor) ?? 0
  const bestGain = Math.max(0, next - Math.max(previous, bestFloor))
  const phiGain = normalized.acc === MAX_ACC && old?.acc !== MAX_ACC ? Math.max(0, next - phiFloor) : 0
  return { chartGain: Math.max(0, next - previous), totalGain: (bestGain + phiGain) / (BEST_SLOTS + PHI_SLOTS) }
}

/**
 * 1-based 位置表，用于比较排名变化。
 * @param {Pool} pool
 */
function positions(pool) {
  const index = (list, kind) => {
    /** @type {Map<string, any>} */
    const map = new Map()
    const source = Array.isArray(list) ? list : []
    source.forEach((item, offset) => {
      map.set(`${item.id}:${toNumber(item.level) ?? item.level}`, {
        key: `${item.id}:${toNumber(item.level) ?? item.level}`,
        kind,
        rank: offset + 1,
        id: item.id,
        level: toNumber(item.level) ?? item.level,
        acc: item.acc,
        rks: item.rks,
      })
    })
    return map
  }
  return {
    ranked: index(pool.ranked, 'ranked'),
    best: index(pool.best, 'best'),
    phi: index(pool.phi, 'phi'),
  }
}

/**
 * 比较两份位置表：谁进榜、谁出榜、谁换位。
 * @param {Map<string, any>} before
 * @param {Map<string, any>} after
 */
function diffPositions(before, after) {
  /** @type {any[]} */
  const entered = []
  /** @type {any[]} */
  const left = []
  /** @type {any[]} */
  const changed = []
  for (const [key, next] of after) {
    const prev = before.get(key)
    const ref = { id: next.id, level: next.level, acc: next.acc, rks: next.rks }
    if (!prev) {
      entered.push({ ...ref, rank: next.rank })
      continue
    }
    if (prev.rank !== next.rank) {
      changed.push({ ...ref, before: prev.rank, after: next.rank, delta: prev.rank - next.rank })
    }
  }
  for (const [key, prev] of before) {
    if (!after.has(key)) left.push({ id: prev.id, level: prev.level, acc: prev.acc, rks: prev.rks, rank: prev.rank })
  }
  return { entered, left, changed }
}

/**
 * 多曲连续「个人最佳」模拟：按顺序把每局成绩当作一次提交，只有刷新个人最佳才计入。
 *
 * - 返回**新池**（入参 pool 不被修改），每步都按重建池计算，故 `totalGain` 恒等于
 *   `新池.total - 入参总池.total`，逐步 `totalGain` 之和与之一致。
 * - `steps[i]` 给出该曲在 ranked / best / phi 的 1-based 位次变化（null 表示不在榜）。
 * - `changes` 给出整体进出榜与换位：`{ ranked, best, phi }`，各含 `entered` / `left` / `changed`。
 * - 个人最佳语义：提交 ACC 不高于已有 ACC 时不覆盖（`improved: false`）；非法成绩 `ignored` 记录原因。
 * - 注意：只更新 acc / difficulty，无法由 ACC 推出 score / fc，其余业务字段沿用原记录。
 *
 * @param {Pool} pool
 * @param {Iterable<ChartScore>} charts
 * @returns {SeriesResult}
 */
export function simulateSeries(pool, charts) {
  if (!pool || !Array.isArray(pool.ranked) || !pool.byChart || typeof pool.byChart.get !== 'function') {
    throw new TypeError('simulateSeries(pool, charts)：pool 必须来自 buildPool()')
  }
  if (charts === null || charts === undefined || typeof (/** @type {any} */ (charts)[Symbol.iterator]) !== 'function' || typeof charts === 'string') {
    throw new TypeError('simulateSeries(pool, charts)：charts 必须是可迭代的成绩集合')
  }
  /** @type {Map<string, any>} */
  const records = new Map()
  for (const scored of pool.ranked) {
    const { rks: _rks, ...rest } = /** @type {any} */ (scored)
    const chart = normalizeChart(rest)
    if (chart) records.set(`${chart.id}:${chart.level}`, { ...rest, ...chart })
  }
  const totalBefore = pool.total
  let current = /** @type {Pool} */ (pool)
  /** @type {SeriesStep[]} */
  const steps = []
  let tick = 0
  for (const raw of charts) {
    tick += 1
    const before = current
    const beforePos = positions(before)
    const chart = normalizeChart(raw)
    if (!chart) {
      steps.push({
        chart: /** @type {any} */ (raw),
        key: null,
        id: null,
        level: null,
        previousAcc: null,
        previousRks: 0,
        acc: null,
        rks: 0,
        improved: false,
        chartGain: 0,
        totalGain: 0,
        totalBefore: before.total,
        totalAfter: before.total,
        rankBefore: null,
        rankAfter: null,
        bestBefore: null,
        bestAfter: null,
        phiBefore: null,
        phiAfter: null,
        ignored: 'invalid-chart',
      })
      continue
    }
    const key = `${chart.id}:${chart.level}`
    const previous = records.get(key)
    const previousAcc = previous ? /** @type {number} */ (previous.acc) : null
    const previousRks = previous ? rks(previous.acc, previous.difficulty) : 0
    const nextRks = rks(chart.acc, chart.difficulty)
    const improved = previousAcc === null || chart.acc > previousAcc
    let after = before
    if (improved) {
      records.set(key, { ...previous, ...chart })
      after = buildPool(records.values())
    }
    const afterPos = positions(after)
    steps.push({
      chart: /** @type {any} */ (raw),
      key,
      id: chart.id,
      level: chart.level,
      previousAcc,
      previousRks,
      acc: improved ? chart.acc : previousAcc,
      rks: improved ? nextRks : previousRks,
      improved,
      chartGain: improved ? Math.max(0, nextRks - previousRks) : 0,
      totalGain: after.total - before.total,
      totalBefore: before.total,
      totalAfter: after.total,
      rankBefore: beforePos.ranked.get(key)?.rank ?? null,
      rankAfter: afterPos.ranked.get(key)?.rank ?? null,
      bestBefore: beforePos.best.get(key)?.rank ?? null,
      bestAfter: afterPos.best.get(key)?.rank ?? null,
      phiBefore: beforePos.phi.get(key)?.rank ?? null,
      phiAfter: afterPos.phi.get(key)?.rank ?? null,
      ignored: null,
    })
    current = after
  }
  const beforePositions = positions(pool)
  const afterPositions = positions(current)
  return {
    pool: current,
    steps,
    changes: {
      ranked: diffPositions(beforePositions.ranked, afterPositions.ranked),
      best: diffPositions(beforePositions.best, afterPositions.best),
      phi: diffPositions(beforePositions.phi, afterPositions.phi),
    },
    totalBefore,
    totalAfter: current.total,
    totalGain: current.total - totalBefore,
  }
}

/**
 * 以存档 RKS 为显示基准，恰在半分点时已进位，需再涨 0.01。
 * @param {number} total
 * @returns {number}
 */
export function minUpRks(total) {
  const value = toNumber(total)
  if (value === null) return Number.NaN
  return (Math.floor(value * 100 + 0.5 + 1e-10) + 0.5) / 100 - value
}

/**
 * 推分建议：给出该曲把总分推上 0.01 所需的 ACC。
 *
 * - 默认以 `pool.total` 为基准，可显式传入 `total` 覆盖（部分端用存档显示的 RKS）。
 * - 两池（B27 与 P3）各自不足但合计足够时，仍会建议 100%。
 * - 非法 chart / 已满分 / 无法提升时返回 null。
 *
 * @param {Pool} pool
 * @param {Omit<ChartScore, 'acc'>} chart
 * @param {number} [digits] 目标 ACC 的小数位
 * @param {number} [total] 基准总分，默认 `pool.total`
 * @returns {SuggestResult | null}
 */
export function suggest(pool, chart, digits, total = pool?.total) {
  const normalized = normalizeChart({ ...chart, acc: 0 })
  if (!normalized) return null
  if (!pool || !pool.byChart || typeof pool.byChart.get !== 'function') return null
  if (typeof total !== 'number' || !Number.isFinite(total)) return null
  const key = `${normalized.id}:${normalized.level}`
  const old = pool.byChart.get(key)
  if (old?.acc === MAX_ACC) return null
  const needed = minUpRks(total)
  const target = Math.max(old?.rks ?? 0, pool.bestFloor) + needed * (BEST_SLOTS + PHI_SLOTS)
  // 普通途径达不到时仍需尝试满分：P3 可能独立或与 B27 合计达标。
  const targetAcc = requiredAcc(target, normalized.difficulty, digits) ?? MAX_ACC
  const gain = simulate(pool, {
    id: normalized.id,
    level: normalized.level,
    difficulty: normalized.difficulty,
    acc: targetAcc,
  })
  if (gain.totalGain <= 0 || gain.totalGain + 1e-12 < needed) return null
  return { currentAcc: old?.acc ?? null, targetAcc, ...gain }
}

/**
 * @typedef {Object} ChartScore
 * @property {string} id 曲目 id
 * @property {number} level 难度下标 0..3
 * @property {number} acc ACC 百分数，0..100
 * @property {number} difficulty 曲目定数
 */

/**
 * @template {ChartScore} T
 * @typedef {T & { rks: number }} ScoredChart
 */

/**
 * @template {ChartScore} T
 * @typedef {Object} Pool
 * @property {ScoredChart<T>[]} ranked 全部合法成绩（去重后）按全序排列
 * @property {ScoredChart<T>[]} best 前 27 名
 * @property {ScoredChart<T>[]} phi acc === 100 的前 3 名（可与 best 重复）
 * @property {number} sum phi 与 best 的 rks 之和
 * @property {number} total sum / 30
 * @property {number} bestFloor 第 27 名的 rks（未满为 0）
 * @property {number} phiFloor 第 3 个满分的 rks（未满为 0）
 * @property {Map<string, ScoredChart<T>>} byChart "id:level" -> 记录
 */

/**
 * @typedef {Object} SimulateResult
 * @property {number} chartGain 单曲 rks 增量
 * @property {number} totalGain 总分增量
 */

/**
 * @typedef {Object} SuggestResult
 * @property {number | null} currentAcc 已有个人最佳 ACC（未游玩为 null）
 * @property {number} targetAcc 目标 ACC
 * @property {number} chartGain 单曲 rks 增量
 * @property {number} totalGain 总分增量
 */

/**
 * @typedef {Object} ChartRef
 * @property {string} id
 * @property {number} level
 * @property {number} acc
 * @property {number} rks
 */

/**
 * @typedef {Object} SeriesStep
 * @property {ChartScore} chart 本条提交的原始成绩
 * @property {string | null} key "id:level"，非法时为 null
 * @property {string | null} id
 * @property {number | null} level
 * @property {number | null} previousAcc 提交前的个人最佳 ACC（未游玩为 null）
 * @property {number} previousRks 提交前的个人最佳 rks（未游玩为 0）
 * @property {number | null} acc 提交后的个人最佳 ACC
 * @property {number} rks 提交后的个人最佳 rks
 * @property {boolean} improved 是否刷新了个人最佳
 * @property {number} chartGain 单曲 rks 增量（≥0）
 * @property {number} totalGain 本步带来的总分增量
 * @property {number} totalBefore
 * @property {number} totalAfter
 * @property {number | null} rankBefore ranked 中的 1-based 位次
 * @property {number | null} rankAfter
 * @property {number | null} bestBefore B27 内位次
 * @property {number | null} bestAfter
 * @property {number | null} phiBefore P3 内位次
 * @property {number | null} phiAfter
 * @property {string | null} ignored 非法原因，null 表示已应用
 */

/**
 * @typedef {Object} RankShift
 * @property {string} id
 * @property {number} level
 * @property {number} acc
 * @property {number} rks
 * @property {number} before 旧位次
 * @property {number} after 新位次
 * @property {number} delta before - after（正数表示名次上升）
 */

/**
 * @typedef {Object} ListDiff
 * @property {ChartRef[]} entered 进榜
 * @property {ChartRef[]} left 出榜
 * @property {RankShift[]} changed 榜内换位
 */

/**
 * @typedef {Object} SeriesChanges
 * @property {ListDiff} ranked
 * @property {ListDiff} best
 * @property {ListDiff} phi
 */

/**
 * @typedef {Object} SeriesResult
 * @property {Pool} pool 模拟后的新池（入参 pool 不被修改）
 * @property {SeriesStep[]} steps
 * @property {SeriesChanges} changes
 * @property {number} totalBefore
 * @property {number} totalAfter
 * @property {number} totalGain
 */
