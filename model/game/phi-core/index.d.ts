/**
 * phi-core —— Phigros 评分 / 推分核心的类型声明（对应 ./index.js，纯 ESM、零依赖）。
 *
 * 兼容契约：与 `phib19/src/core/var/scoring.ts` 的函数签名 1:1 对齐。
 * 口径见 README.md。
 */

/** Best 27 名额。 */
export declare const BEST_SLOTS: 27
/** Phi 3 名额。 */
export declare const PHI_SLOTS: 3
/** 合法难度下标上限：0 EZ / 1 HD / 2 IN / 3 AT（4 = LEGACY，不计入 B30）。 */
export declare const LEVEL_MAX: 3
/** 合法难度下标表。 */
export declare const LEVELS: readonly [0, 1, 2, 3]
/** 计入 rks 的最低 ACC（百分数）。 */
export declare const MIN_ACC: 70
/** ACC 上界 / 满分。 */
export declare const MAX_ACC: 100

/** 一条单曲成绩。 */
export interface ChartScore {
  /** 曲目 id。 */
  id: string
  /** 难度下标 0..3（数字字符串按数字处理）。 */
  level: number
  /** ACC 百分数，0..100。 */
  acc: number
  /** 曲目定数，必须 > 0。 */
  difficulty: number
}

/** 计分后的成绩：附加单曲 rks，其余业务字段原样透传。 */
export type ScoredChart<T extends ChartScore = ChartScore> = T & { rks: number }

/** 榜单中的一条引用（进榜 / 出榜用）。 */
export interface ChartRef {
  id: string
  level: number
  acc: number
  rks: number
}

/** B30 池。 */
export interface Pool<T extends ChartScore = ChartScore> {
  /** 全部合法成绩（去重后）按 rks 降序 → id 码点升序 → level 升序排列。 */
  ranked: ScoredChart<T>[]
  /** 前 27 名。 */
  best: ScoredChart<T>[]
  /** acc === 100 的前 3 名（可与 best 重复）。 */
  phi: ScoredChart<T>[]
  /** phi 与 best 的 rks 之和。 */
  sum: number
  /** sum / 30（未满池同样除以 30）。 */
  total: number
  /** 第 27 名的 rks，未满为 0。 */
  bestFloor: number
  /** 第 3 个满分的 rks，未满为 0。 */
  phiFloor: number
  /** "id:level" -> 记录。 */
  byChart: Map<string, ScoredChart<T>>
}

/** 单局模拟结果。 */
export interface SimulateResult {
  /** 单曲 rks 增量（≥0）。 */
  chartGain: number
  /** 总分增量。 */
  totalGain: number
}

/** 推分建议。 */
export interface SuggestResult {
  /** 已有个人最佳 ACC，未游玩为 null。 */
  currentAcc: number | null
  /** 目标 ACC。 */
  targetAcc: number
  /** 单曲 rks 增量。 */
  chartGain: number
  /** 总分增量。 */
  totalGain: number
}

/** 多曲连续模拟中的一步。 */
export interface SeriesStep {
  /** 本条提交的原始成绩。 */
  chart: ChartScore
  /** "id:level"，非法时为 null。 */
  key: string | null
  id: string | null
  level: number | null
  /** 提交前的个人最佳 ACC，未游玩为 null。 */
  previousAcc: number | null
  /** 提交前的个人最佳 rks，未游玩为 0。 */
  previousRks: number
  /** 提交后的个人最佳 ACC。 */
  acc: number | null
  /** 提交后的个人最佳 rks。 */
  rks: number
  /** 是否刷新了个人最佳。 */
  improved: boolean
  /** 单曲 rks 增量（≥0）。 */
  chartGain: number
  /** 本步带来的总分增量。 */
  totalGain: number
  totalBefore: number
  totalAfter: number
  /** ranked 中的 1-based 位次，null 表示不在榜。 */
  rankBefore: number | null
  rankAfter: number | null
  /** B27 内位次。 */
  bestBefore: number | null
  bestAfter: number | null
  /** P3 内位次。 */
  phiBefore: number | null
  phiAfter: number | null
  /** 非法原因，null 表示已应用。 */
  ignored: string | null
}

/** 榜内换位。 */
export interface RankShift extends ChartRef {
  before: number
  after: number
  /** before - after，正数表示名次上升。 */
  delta: number
}

/** 单个榜单的进出榜与换位。 */
export interface ListDiff {
  entered: ChartRef[]
  left: ChartRef[]
  changed: RankShift[]
}

/** 三类榜单（ranked / best / phi）的差异。 */
export interface SeriesChanges {
  ranked: ListDiff
  best: ListDiff
  phi: ListDiff
}

/** 多曲连续模拟结果。 */
export interface SeriesResult {
  /** 模拟后的新池（入参 pool 不被修改）。 */
  pool: Pool
  steps: SeriesStep[]
  changes: SeriesChanges
  totalBefore: number
  totalAfter: number
  totalGain: number
}

/** 合法难度下标：整数且 0 <= level <= 3（数字字符串按数字处理）。 */
export declare function isValidLevel(level: unknown): boolean
/** 合法 ACC：有限数字且 0 <= acc <= 100。 */
export declare function isValidAcc(acc: unknown): boolean
/** 归一化成合法成绩，非法返回 null。 */
export declare function normalizeChart(chart: unknown): ChartScore | null
/** 成绩是否可用于计分。 */
export declare function isValidChart(chart: unknown): boolean
/** 成绩唯一键 "id:level"。 */
export declare function chartKey(chart: { id: string, level: number }): string
/** 按 Unicode 码点比较（非 UTF-16 码元、非 locale 序）。 */
export declare function compareCodePoints(left: string, right: string): number
/** 排名全序：rks 降序 → id 码点升序 → level 升序。 */
export declare function compareScores(a: { rks: number, id: string, level: number }, b: { rks: number, id: string, level: number }): number

/** 单曲等效 rks；无效输入返回 0。 */
export declare function rks(acc: number, difficulty: number): number

/** 反算达到目标 rks 所需 ACC；指定 digits 时向上取整。 */
export declare function requiredAcc(target: number, difficulty: number, digits?: number): number | null

/** 构建 B30 池；非法记录整条忽略，同 id + level 重复只保留 rks 最高的一条。 */
export declare function buildPool<T extends ChartScore>(records: Iterable<T>): Pool<T>

/** 只模拟一局的个人最佳；非法 chart 返回 { chartGain: 0, totalGain: 0 }。 */
export declare function simulate(pool: Pool, chart: ChartScore): SimulateResult

/** 多曲连续个人最佳模拟：返回新池、逐步位次、进出榜与换位。 */
export declare function simulateSeries(pool: Pool, charts: Iterable<ChartScore>): SeriesResult

/** 以存档 RKS 为显示基准，恰在半分点已进位，需再涨 0.01。 */
export declare function minUpRks(total: number): number

/** 推分建议；默认以 pool.total 为基准，可达时返回 null。 */
export declare function suggest(
  pool: Pool,
  chart: Omit<ChartScore, 'acc'>,
  digits?: number,
  total?: number,
): SuggestResult | null
